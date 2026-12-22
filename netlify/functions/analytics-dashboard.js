// Netlify Function: Password-protected aggregate analytics dashboard endpoint.
// Queries Supabase Postgres (analytics_events / analytics_sessions) server-side and returns strictly aggregated metrics.
const crypto = require('crypto')
const { loadLocalEnv } = require('./lib/env')

loadLocalEnv()

let cachedPool = null
let cachedPoolUrl = ''

function getDatabaseUrl(env = process.env) {
  return (
    env.ANALYTICS_DATABASE_URL ||
    env.SUPABASE_CONNECTION_STRING ||
    env.DATABASE_URL ||
    ''
  ).trim()
}

function getDashboardSecret(env = process.env) {
  return (env.ANALYTICS_DASHBOARD_SECRET || '').trim()
}

function verifySecret(provided, expected) {
  if (!provided || !expected) return false
  const a = Buffer.from(String(provided))
  const b = Buffer.from(String(expected))
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function getPool(connectionString) {
  if (cachedPool && cachedPoolUrl === connectionString) return cachedPool
  const { Pool } = require('pg')
  const isLocal = /localhost|127\.0\.0\.1/i.test(connectionString)
  cachedPool = new Pool({
    connectionString,
    max: 3,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 15000,
    ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } })
  })
  cachedPoolUrl = connectionString
  return cachedPool
}

async function queryDashboardData(queryFn, days) {
  const safeDays = days === 0 ? 0 : Math.min(365, Math.max(1, Number(days) || 30))
  const sinceIso = safeDays === 0
    ? '2020-01-01T00:00:00.000Z'
    : new Date(Date.now() - safeDays * 86400 * 1000).toISOString()

  const [
    funnelRes,
    dailySteamRes,
    benchmarksRes,
    topTagsRes,
    filtersRes,
    surfaceClicksRes,
    topDiscoveryClicksRes,
    siteProductsRes,
    siteDailyRes,
    topPagesRes,
    outboundStoresRes
  ] = await Promise.all([
    // 1. Steam Library adoption funnel
    queryFn(
      `SELECT
         count(*) FILTER (WHERE event_name = 'page_view' AND (path = '/library' OR path LIKE '/library?%'))::int AS page_views,
         count(DISTINCT session_id) FILTER (WHERE event_name = 'page_view' AND (path = '/library' OR path LIKE '/library?%'))::int AS visit_sessions,
         count(*) FILTER (WHERE event_name = 'steam_login_start')::int AS login_starts,
         count(DISTINCT session_id) FILTER (WHERE event_name = 'steam_login_start')::int AS login_start_sessions,
         count(*) FILTER (WHERE event_name = 'steam_connected')::int AS connected_events,
         count(DISTINCT session_id) FILTER (WHERE event_name = 'steam_connected')::int AS connected_sessions,
         count(*) FILTER (WHERE event_name = 'steam_connected' AND COALESCE((properties->>'libraryPrivate')::boolean, false) = false)::int AS public_libraries,
         count(*) FILTER (WHERE event_name = 'steam_connected' AND COALESCE((properties->>'libraryPrivate')::boolean, false) = true)::int AS private_libraries,
         count(*) FILTER (WHERE event_name = 'steam_taste_12m_run')::int AS taste_runs,
         count(DISTINCT session_id) FILTER (WHERE event_name = 'steam_taste_12m_run')::int AS taste_sessions,
         round(avg((properties->>'matchCount')::numeric) FILTER (WHERE event_name = 'steam_taste_12m_run' AND (properties->>'matchCount') ~ '^[0-9]+$'), 1) AS avg_taste_matches,
         count(*) FILTER (WHERE event_name = 'steam_upcoming_12m_run')::int AS upcoming_runs,
         count(DISTINCT session_id) FILTER (WHERE event_name = 'steam_upcoming_12m_run')::int AS upcoming_sessions,
         count(*) FILTER (WHERE event_name = 'steam_logout')::int AS logouts,
         count(*) FILTER (
           WHERE event_name = 'click'
             AND (path = '/library' OR path LIKE '/library?%')
             AND (
               properties->>'destination' IN ('steam', 'itad', 'affiliate', 'storefront')
               OR properties->>'surface' IN ('backlog_gem', 'wishlist_gem', 'owned_library')
             )
         )::int AS library_outbound_clicks,
         count(DISTINCT session_id) FILTER (
           WHERE event_name = 'click'
             AND (path = '/library' OR path LIKE '/library?%')
             AND (
               properties->>'destination' IN ('steam', 'itad', 'affiliate', 'storefront')
               OR properties->>'surface' IN ('backlog_gem', 'wishlist_gem', 'owned_library')
             )
         )::int AS outbound_click_sessions
       FROM analytics_events
       WHERE occurred_at >= $1`,
      [sinceIso]
    ),

    // 2. Daily Steam Library trend
    queryFn(
      `SELECT
         to_char(date_trunc('day', occurred_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
         count(DISTINCT session_id) FILTER (WHERE event_name = 'page_view' AND (path = '/library' OR path LIKE '/library?%'))::int AS visits,
         count(*) FILTER (WHERE event_name = 'steam_login_start')::int AS login_starts,
         count(*) FILTER (WHERE event_name = 'steam_connected')::int AS connected,
         count(*) FILTER (WHERE event_name = 'steam_taste_12m_run')::int AS taste_runs,
         count(*) FILTER (WHERE event_name = 'steam_upcoming_12m_run')::int AS upcoming_runs
       FROM analytics_events
       WHERE occurred_at >= $1
         AND (
           (path = '/library' OR path LIKE '/library?%')
           OR event_name LIKE 'steam_%'
         )
       GROUP BY 1
       ORDER BY 1 ASC`,
      [sinceIso]
    ),

    // 3. Aggregate community Steam benchmarks (from steam_library_summary)
    queryFn(
      `WITH summaries AS (
         SELECT properties
         FROM analytics_events
         WHERE occurred_at >= $1
           AND event_name = 'steam_library_summary'
           AND COALESCE((properties->>'libraryPrivate')::boolean, false) = false
       )
       SELECT
         count(*)::int AS sample_size,
         round(avg((properties->>'ownedGamesCount')::numeric), 1) AS avg_owned_games,
         round(percentile_cont(0.5) WITHIN GROUP (ORDER BY (properties->>'ownedGamesCount')::numeric)::numeric, 0) AS median_owned_games,
         round(avg((properties->>'playedPct')::numeric), 1) AS avg_played_pct,
         round(avg((properties->>'unplayedPct')::numeric), 1) AS avg_unplayed_pct,
         round(avg((properties->>'totalHours')::numeric), 1) AS avg_total_hours,
         round(percentile_cont(0.5) WITHIN GROUP (ORDER BY (properties->>'totalHours')::numeric)::numeric, 0) AS median_total_hours,
         round(avg((properties->>'avgPlayedHours')::numeric), 1) AS avg_hours_per_played_game,
         round(avg((properties->>'medianPlayedHours')::numeric), 1) AS avg_median_game_hours,
         round(avg((properties->>'active12mCount')::numeric), 1) AS avg_active_12m,
         round(avg((properties->>'demosPlayedCount')::numeric), 1) AS avg_demos_played,
         round(avg((properties->>'wishlistCount')::numeric) FILTER (WHERE COALESCE((properties->>'wishlistPrivate')::boolean, false) = false), 1) AS avg_wishlist_count,
         COALESCE(sum((properties->'playtimeBuckets'->>'h0')::int), 0)::int AS pt_h0,
         COALESCE(sum((properties->'playtimeBuckets'->>'lt1h')::int), 0)::int AS pt_lt1h,
         COALESCE(sum((properties->'playtimeBuckets'->>'h1_5')::int), 0)::int AS pt_h1_5,
         COALESCE(sum((properties->'playtimeBuckets'->>'h5_20')::int), 0)::int AS pt_h5_20,
         COALESCE(sum((properties->'playtimeBuckets'->>'h20_100')::int), 0)::int AS pt_h20_100,
         COALESCE(sum((properties->'playtimeBuckets'->>'h100plus')::int), 0)::int AS pt_h100plus,
         COALESCE(sum((properties->'recencyBuckets'->>'last2w')::int), 0)::int AS rec_last2w,
         COALESCE(sum((properties->'recencyBuckets'->>'w2_3m')::int), 0)::int AS rec_w2_3m,
         COALESCE(sum((properties->'recencyBuckets'->>'m3_12m')::int), 0)::int AS rec_m3_12m,
         COALESCE(sum((properties->'recencyBuckets'->>'over1y')::int), 0)::int AS rec_over1y,
         COALESCE(sum((properties->'recencyBuckets'->>'never')::int), 0)::int AS rec_never
       FROM summaries`,
      [sinceIso]
    ),

    // 4. Top 15 tags across audience's last 12m taste runs
    queryFn(
      `SELECT
         tag_name AS tag,
         count(*)::int AS appearances
       FROM analytics_events
       CROSS JOIN LATERAL jsonb_array_elements_text(
         COALESCE(properties->'top5Tags', properties->'top5', '[]'::jsonb)
       ) AS tag_name
       WHERE occurred_at >= $1
         AND event_name = 'steam_taste_12m_run'
       GROUP BY 1
       ORDER BY 2 DESC, 1 ASC
       LIMIT 15`,
      [sinceIso]
    ),

    // 5. Filter & tab usage inside Steam Library
    queryFn(
      `SELECT
         event_name,
         COALESCE(properties->>'filter', properties->>'tab', 'other') AS control,
         COALESCE(properties->>'value', properties->>'enabled', '') AS setting,
         count(*)::int AS uses
       FROM analytics_events
       WHERE occurred_at >= $1
         AND event_name IN ('steam_filter_toggle', 'steam_tab_switch')
       GROUP BY 1, 2, 3
       ORDER BY 4 DESC
       LIMIT 25`,
      [sinceIso]
    ),

    // 6. Clicks by surface on /library (including redacted personal backlog/wishlist/library counts)
    queryFn(
      `SELECT
         COALESCE(NULLIF(properties->>'surface', ''), NULLIF(properties->>'destination', ''), 'ui_control') AS surface,
         count(*)::int AS clicks
       FROM analytics_events
       WHERE occurred_at >= $1
         AND event_name = 'click'
         AND (path = '/library' OR path LIKE '/library?%')
       GROUP BY 1
       ORDER BY 2 DESC
       LIMIT 12`,
      [sinceIso]
    ),

    // 7. Top public recommended games clicked from /library Personalised Discovery
    queryFn(
      `SELECT
         properties->>'gameName' AS game_name,
         (properties->>'appId')::int AS app_id,
         count(*)::int AS clicks
       FROM analytics_events
       WHERE occurred_at >= $1
         AND event_name = 'click'
         AND (path = '/library' OR path LIKE '/library?%')
         AND COALESCE((properties->>'privateRedacted')::boolean, false) = false
         AND NULLIF(properties->>'gameName', '') IS NOT NULL
       GROUP BY 1, 2
       ORDER BY 3 DESC, 1 ASC
       LIMIT 15`,
      [sinceIso]
    ),

    // 8. Whole-site rollup by product
    queryFn(
      `SELECT
         product,
         count(*)::int AS events,
         count(DISTINCT session_id)::int AS sessions,
         count(*) FILTER (WHERE event_name = 'page_view')::int AS page_views,
         count(*) FILTER (WHERE event_name IN ('search', 'recommender_search'))::int AS searches
       FROM analytics_events
       WHERE occurred_at >= $1
       GROUP BY 1
       ORDER BY 3 DESC`,
      [sinceIso]
    ),

    // 9. Whole-site daily sessions
    queryFn(
      `SELECT
         to_char(date_trunc('day', occurred_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
         count(DISTINCT session_id)::int AS sessions,
         count(*) FILTER (WHERE event_name = 'page_view')::int AS page_views
       FROM analytics_events
       WHERE occurred_at >= $1
       GROUP BY 1
       ORDER BY 1 ASC`,
      [sinceIso]
    ),

    // 10. Top site pages / blog posts
    queryFn(
      `SELECT
         split_part(COALESCE(path, '/'), '?', 1) AS path,
         count(*)::int AS views,
         count(DISTINCT session_id)::int AS sessions
       FROM analytics_events
       WHERE occurred_at >= $1
         AND event_name = 'page_view'
       GROUP BY 1
       ORDER BY 2 DESC
       LIMIT 15`,
      [sinceIso]
    ),

    // 11. Outbound store & affiliate clickouts site-wide
    queryFn(
      `SELECT
         COALESCE(properties->>'destination', 'other') AS destination,
         COALESCE(properties->>'shop', '') AS shop,
         COALESCE((properties->>'affiliated')::boolean, false) AS affiliated,
         count(*)::int AS clicks
       FROM analytics_events
       WHERE occurred_at >= $1
         AND event_name = 'click'
         AND properties->>'destination' IN ('steam', 'itad', 'affiliate', 'storefront')
       GROUP BY 1, 2, 3
       ORDER BY 4 DESC
       LIMIT 15`,
      [sinceIso]
    )
  ])

  const f = funnelRes.rows?.[0] || {}
  const b = benchmarksRes.rows?.[0] || {}

  return {
    rangeDays: safeDays,
    generatedAt: new Date().toISOString(),
    steamLibrary: {
      funnel: {
        pageViews: Number(f.page_views) || 0,
        visitSessions: Number(f.visit_sessions) || 0,
        loginStarts: Number(f.login_starts) || 0,
        loginStartSessions: Number(f.login_start_sessions) || 0,
        connectedEvents: Number(f.connected_events) || 0,
        connectedSessions: Number(f.connected_sessions) || 0,
        publicLibraries: Number(f.public_libraries) || 0,
        privateLibraries: Number(f.private_libraries) || 0,
        tasteRuns: Number(f.taste_runs) || 0,
        tasteSessions: Number(f.taste_sessions) || 0,
        avgTasteMatches: f.avg_taste_matches != null ? Number(f.avg_taste_matches) : null,
        upcomingRuns: Number(f.upcoming_runs) || 0,
        upcomingSessions: Number(f.upcoming_sessions) || 0,
        logouts: Number(f.logouts) || 0,
        outboundClicks: Number(f.library_outbound_clicks) || 0,
        outboundClickSessions: Number(f.outbound_click_sessions) || 0
      },
      daily: (dailySteamRes.rows || []).map((r) => ({
        day: r.day,
        visits: Number(r.visits) || 0,
        loginStarts: Number(r.login_starts) || 0,
        connected: Number(r.connected) || 0,
        tasteRuns: Number(r.taste_runs) || 0,
        upcomingRuns: Number(r.upcoming_runs) || 0
      })),
      benchmarks: {
        sampleSize: Number(b.sample_size) || 0,
        avgOwnedGames: b.avg_owned_games != null ? Number(b.avg_owned_games) : null,
        medianOwnedGames: b.median_owned_games != null ? Number(b.median_owned_games) : null,
        avgPlayedPct: b.avg_played_pct != null ? Number(b.avg_played_pct) : null,
        avgUnplayedPct: b.avg_unplayed_pct != null ? Number(b.avg_unplayed_pct) : null,
        avgTotalHours: b.avg_total_hours != null ? Number(b.avg_total_hours) : null,
        medianTotalHours: b.median_total_hours != null ? Number(b.median_total_hours) : null,
        avgHoursPerPlayedGame: b.avg_hours_per_played_game != null ? Number(b.avg_hours_per_played_game) : null,
        avgMedianGameHours: b.avg_median_game_hours != null ? Number(b.avg_median_game_hours) : null,
        avgActive12m: b.avg_active_12m != null ? Number(b.avg_active_12m) : null,
        avgDemosPlayed: b.avg_demos_played != null ? Number(b.avg_demos_played) : null,
        avgWishlistCount: b.avg_wishlist_count != null ? Number(b.avg_wishlist_count) : null,
        playtimeBuckets: {
          h0: Number(b.pt_h0) || 0,
          lt1h: Number(b.pt_lt1h) || 0,
          h1_5: Number(b.pt_h1_5) || 0,
          h5_20: Number(b.pt_h5_20) || 0,
          h20_100: Number(b.pt_h20_100) || 0,
          h100plus: Number(b.pt_h100plus) || 0
        },
        recencyBuckets: {
          last2w: Number(b.rec_last2w) || 0,
          w2_3m: Number(b.rec_w2_3m) || 0,
          m3_12m: Number(b.rec_m3_12m) || 0,
          over1y: Number(b.rec_over1y) || 0,
          never: Number(b.rec_never) || 0
        }
      },
      topTags: (topTagsRes.rows || []).map((r) => ({
        tag: r.tag,
        appearances: Number(r.appearances) || 0
      })),
      filterUsage: (filtersRes.rows || []).map((r) => ({
        eventName: r.event_name,
        control: r.control,
        setting: r.setting,
        uses: Number(r.uses) || 0
      })),
      surfaceClicks: (surfaceClicksRes.rows || []).map((r) => ({
        surface: r.surface,
        clicks: Number(r.clicks) || 0
      })),
      topDiscoveryClicks: (topDiscoveryClicksRes.rows || []).map((r) => ({
        gameName: r.game_name,
        appId: r.app_id ? Number(r.app_id) : null,
        clicks: Number(r.clicks) || 0
      }))
    },
    site: {
      products: (siteProductsRes.rows || []).map((r) => ({
        product: r.product,
        events: Number(r.events) || 0,
        sessions: Number(r.sessions) || 0,
        pageViews: Number(r.page_views) || 0,
        searches: Number(r.searches) || 0
      })),
      daily: (siteDailyRes.rows || []).map((r) => ({
        day: r.day,
        sessions: Number(r.sessions) || 0,
        pageViews: Number(r.page_views) || 0
      })),
      topPages: (topPagesRes.rows || []).map((r) => ({
        path: r.path,
        views: Number(r.views) || 0,
        sessions: Number(r.sessions) || 0
      })),
      outboundStores: (outboundStoresRes.rows || []).map((r) => ({
        destination: r.destination,
        shop: r.shop,
        affiliated: Boolean(r.affiliated),
        clicks: Number(r.clicks) || 0
      }))
    }
  }
}

function createAnalyticsDashboardHandler({ env = process.env, queryImpl = null } = {}) {
  const baseHeaders = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow'
  }

  return async function handler(event) {
    if (!event || event.httpMethod !== 'POST') {
      return {
        statusCode: 405,
        headers: baseHeaders,
        body: JSON.stringify({ error: 'Method not allowed' })
      }
    }

    const expectedSecret = getDashboardSecret(env)
    if (!expectedSecret) {
      return {
        statusCode: 503,
        headers: baseHeaders,
        body: JSON.stringify({ error: 'ANALYTICS_DASHBOARD_SECRET is not configured on the server.' })
      }
    }

    let body = {}
    try {
      body = JSON.parse(event.body || '{}')
    } catch {
      return {
        statusCode: 400,
        headers: baseHeaders,
        body: JSON.stringify({ error: 'Invalid JSON body' })
      }
    }

    const provided = String(body.password || '').trim()
    if (!verifySecret(provided, expectedSecret)) {
      return {
        statusCode: 401,
        headers: baseHeaders,
        body: JSON.stringify({ error: 'Invalid dashboard passcode.' })
      }
    }

    let queryFn = queryImpl
    if (!queryFn) {
      const dbUrl = getDatabaseUrl(env)
      if (!dbUrl) {
        return {
          statusCode: 503,
          headers: baseHeaders,
          body: JSON.stringify({ error: 'Analytics database connection string is not configured.' })
        }
      }
      const pool = getPool(dbUrl)
      queryFn = (sql, params) => pool.query(sql, params)
    }

    try {
      const days = body.days === 0 ? 0 : (Number(body.days) || 30)
      const data = await queryDashboardData(queryFn, days)
      return {
        statusCode: 200,
        headers: baseHeaders,
        body: JSON.stringify(data)
      }
    } catch (err) {
      console.error('analytics-dashboard query error:', err)
      return {
        statusCode: 500,
        headers: baseHeaders,
        body: JSON.stringify({ error: 'Failed to load analytics metrics.' })
      }
    }
  }
}

exports.handler = createAnalyticsDashboardHandler()
exports.createAnalyticsDashboardHandler = createAnalyticsDashboardHandler
exports.queryDashboardData = queryDashboardData
