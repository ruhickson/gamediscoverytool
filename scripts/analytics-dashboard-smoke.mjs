import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { createAnalyticsDashboardHandler } = require(join(root, 'netlify/functions/analytics-dashboard.js'))

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

// 1. Fails closed if secret is missing
const unconfigured = createAnalyticsDashboardHandler({ env: {} })
const res503 = await unconfigured({ httpMethod: 'POST', body: JSON.stringify({ password: 'test' }) })
assert(res503.statusCode === 503, `expected 503 when secret missing, got ${res503.statusCode}`)

// 2. Rejects GET
const env = { ANALYTICS_DASHBOARD_SECRET: 'test-dashboard-passcode-123' }
const mockHandler = createAnalyticsDashboardHandler({
  env,
  queryImpl: async (sql) => {
    if (sql.includes('visit_sessions')) {
      return {
        rows: [{
          page_views: 42,
          visit_sessions: 30,
          login_starts: 18,
          login_start_sessions: 16,
          connected_events: 14,
          connected_sessions: 13,
          public_libraries: 12,
          private_libraries: 2,
          taste_runs: 12,
          taste_sessions: 12,
          avg_taste_matches: 38.5,
          upcoming_runs: 7,
          upcoming_sessions: 7,
          logouts: 4,
          library_outbound_clicks: 25,
          outbound_click_sessions: 10
        }]
      }
    }
    if (sql.includes('WITH summaries')) {
      return {
        rows: [{
          sample_size: 12,
          avg_owned_games: 245.5,
          median_owned_games: 180,
          avg_played_pct: 46.2,
          avg_unplayed_pct: 53.8,
          avg_total_hours: 1420.4,
          median_total_hours: 980,
          avg_hours_per_played_game: 12.6,
          avg_median_game_hours: 3.1,
          avg_active_12m: 28.4,
          avg_demos_played: 6.2,
          avg_wishlist_count: 54.0,
          pt_h0: 1500, pt_lt1h: 400, pt_h1_5: 380, pt_h5_20: 320, pt_h20_100: 210, pt_h100plus: 45,
          rec_last2w: 60, rec_w2_3m: 140, rec_m3_12m: 290, rec_over1y: 865, rec_never: 1500
        }]
      }
    }
    if (sql.includes('tag_name')) {
      return { rows: [{ tag: 'Roguelike', appearances: 8 }, { tag: 'RPG', appearances: 6 }] }
    }
    return { rows: [] }
  }
})

const res405 = await mockHandler({ httpMethod: 'GET', body: '' })
assert(res405.statusCode === 405, `expected 405 for GET, got ${res405.statusCode}`)

// 3. Rejects wrong passcode
const res401 = await mockHandler({ httpMethod: 'POST', body: JSON.stringify({ password: 'wrong' }) })
assert(res401.statusCode === 401, `expected 401 for wrong passcode, got ${res401.statusCode}`)

// 4. Accepts valid passcode and returns expected aggregate payload with no-store + noindex
const res200 = await mockHandler({ httpMethod: 'POST', body: JSON.stringify({ password: env.ANALYTICS_DASHBOARD_SECRET, days: 30 }) })
assert(res200.statusCode === 200, `expected 200, got ${res200.statusCode}: ${res200.body}`)
assert(res200.headers['Cache-Control'] === 'no-store', 'missing Cache-Control: no-store')
assert(res200.headers['X-Robots-Tag'] === 'noindex, nofollow', 'missing X-Robots-Tag')
const payload = JSON.parse(res200.body)
assert(payload.steamLibrary.funnel.connectedEvents === 14, 'funnel connectedEvents wrong')
assert(payload.steamLibrary.benchmarks.avgUnplayedPct === 53.8, 'benchmarks avgUnplayedPct wrong')
assert(payload.steamLibrary.topTags[0].tag === 'Roguelike', 'topTags wrong')

console.log('analytics dashboard smoke test passed!')
