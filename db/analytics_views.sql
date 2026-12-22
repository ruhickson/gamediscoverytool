-- Ready-to-run SQL views for inspecting Steam Library & site analytics in Supabase SQL Editor.
-- Safe to re-run; all views return strictly aggregated, anonymous metrics (zero Steam PII).

CREATE OR REPLACE VIEW v_steam_library_daily AS
SELECT
  date_trunc('day', occurred_at AT TIME ZONE 'UTC')::date AS day_utc,
  count(DISTINCT session_id) FILTER (WHERE event_name = 'page_view' AND (path = '/library' OR path LIKE '/library?%')) AS visit_sessions,
  count(*) FILTER (WHERE event_name = 'steam_login_start') AS login_starts,
  count(*) FILTER (WHERE event_name = 'steam_connected') AS connected,
  count(*) FILTER (WHERE event_name = 'steam_connected' AND COALESCE((properties->>'libraryPrivate')::boolean, false) = false) AS connected_public,
  count(*) FILTER (WHERE event_name = 'steam_connected' AND COALESCE((properties->>'libraryPrivate')::boolean, false) = true) AS connected_private,
  count(*) FILTER (WHERE event_name = 'steam_taste_12m_run') AS taste_runs,
  count(*) FILTER (WHERE event_name = 'steam_upcoming_12m_run') AS upcoming_runs,
  count(*) FILTER (WHERE event_name = 'steam_logout') AS logouts
FROM analytics_events
WHERE (path = '/library' OR path LIKE '/library?%')
   OR event_name LIKE 'steam_%'
GROUP BY 1
ORDER BY 1 DESC;

CREATE OR REPLACE VIEW v_steam_library_benchmarks AS
SELECT
  count(*) AS libraries_sampled,
  round(avg((properties->>'ownedGamesCount')::numeric), 1) AS avg_owned_games,
  round(percentile_cont(0.5) WITHIN GROUP (ORDER BY (properties->>'ownedGamesCount')::numeric)::numeric, 0) AS median_owned_games,
  round(avg((properties->>'playedPct')::numeric), 1) AS avg_played_pct,
  round(avg((properties->>'unplayedPct')::numeric), 1) AS avg_unplayed_pct,
  round(avg((properties->>'totalHours')::numeric), 1) AS avg_total_hours,
  round(percentile_cont(0.5) WITHIN GROUP (ORDER BY (properties->>'totalHours')::numeric)::numeric, 0) AS median_total_hours,
  round(avg((properties->>'active12mCount')::numeric), 1) AS avg_active_12m_games,
  round(avg((properties->>'demosPlayedCount')::numeric), 1) AS avg_demos_played,
  round(avg((properties->>'wishlistCount')::numeric) FILTER (WHERE COALESCE((properties->>'wishlistPrivate')::boolean, false) = false), 1) AS avg_wishlist_count
FROM analytics_events
WHERE event_name = 'steam_library_summary'
  AND COALESCE((properties->>'libraryPrivate')::boolean, false) = false;

CREATE OR REPLACE VIEW v_steam_library_top_tags AS
SELECT
  tag_name AS tag,
  count(*) AS appearances
FROM analytics_events
CROSS JOIN LATERAL jsonb_array_elements_text(
  COALESCE(properties->'top5Tags', properties->'top5', '[]'::jsonb)
) AS tag_name
WHERE event_name = 'steam_taste_12m_run'
GROUP BY 1
ORDER BY 2 DESC, 1 ASC;
