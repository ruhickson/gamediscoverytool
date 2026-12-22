// Netlify Function: Live Steam Popular Upcoming games matching all 3-tag combos of a player's Top 5 tags.
// Uses Steam's official public tag catalog + Popular Upcoming search endpoint (sorted by Steam popularity/wishlists).

const TAGS_URL = 'https://store.steampowered.com/tagdata/populartags/english'
const SEARCH_BASE = 'https://store.steampowered.com/search/results/'
const TAG_CACHE_TTL_MS = 6 * 60 * 60 * 1000 // 6 hours
const COMBO_CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutes
const COMBO_CACHE_MAX_ENTRIES = 300

let cachedTagMap = null
let cachedTagMapAt = 0
const comboResultCache = new Map()

function readHeader(headers = {}, name) {
  if (!headers) return ''
  const target = name.toLowerCase()
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return String(v || '')
  }
  return ''
}

function isAllowedOrigin(event = {}) {
  const headers = event.headers || {}
  const originHeader = readHeader(headers, 'origin').trim()
  if (!originHeader) return true
  const host = (readHeader(headers, 'x-forwarded-host') || readHeader(headers, 'host')).split(',')[0].trim().toLowerCase()
  if (!host) return true
  try {
    const parsed = new URL(originHeader)
    return parsed.host.toLowerCase() === host
  } catch {
    return false
  }
}

function getCachedCombo(cacheKey) {
  const hit = comboResultCache.get(cacheKey)
  if (!hit) return null
  if (Date.now() - hit.ts > COMBO_CACHE_TTL_MS) {
    comboResultCache.delete(cacheKey)
    return null
  }
  return hit.value
}

function setCachedCombo(cacheKey, value) {
  if (comboResultCache.size >= COMBO_CACHE_MAX_ENTRIES) {
    const oldestKey = comboResultCache.keys().next().value
    if (oldestKey) comboResultCache.delete(oldestKey)
  }
  comboResultCache.set(cacheKey, { ts: Date.now(), value })
}

function decodeHtml(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&trade;/g, '™')
    .replace(/&reg;/g, '®')
    .trim()
}

function combinationsOf(items, k) {
  const out = []
  function walk(start, chosen) {
    if (chosen.length === k) {
      out.push([...chosen])
      return
    }
    for (let i = start; i < items.length; i++) {
      chosen.push(items[i])
      walk(i + 1, chosen)
      chosen.pop()
    }
  }
  walk(0, [])
  return out
}

async function getSteamTagMap(fetchImpl = globalThis.fetch) {
  if (cachedTagMap && Date.now() - cachedTagMapAt < TAG_CACHE_TTL_MS) {
    return cachedTagMap
  }
  const res = await fetchImpl(TAGS_URL, {
    headers: { 'User-Agent': 'GameDiscoveryTool/1.0' },
    signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
  })
  if (!res.ok) throw new Error(`Failed to fetch Steam tags (HTTP ${res.status})`)
  const list = await res.json()
  const map = new Map()
  for (const item of Array.isArray(list) ? list : []) {
    if (item?.name && item?.tagid) {
      map.set(String(item.name).toLowerCase(), Number(item.tagid))
    }
  }
  cachedTagMap = map
  cachedTagMapAt = Date.now()
  return map
}

function parseSteamSearchRows(html, { includeAdult = false } = {}) {
  const rows = []
  const anchorRegex = /<a\b[^>]*class="[^"]*search_result_row[^"]*"[\s\S]*?<\/a>/gi
  let match
  let rank = 0

  while ((match = anchorRegex.exec(html || '')) !== null) {
    const block = match[0]
    const appIdMatch = block.match(/data-ds-appid="(\d+)"/)
    if (!appIdMatch) continue
    const appId = Number(appIdMatch[1])
    if (!Number.isFinite(appId) || appId <= 0) continue

    // Exclude adult-only content descriptors (3 = Adult Only Sexual Content, 4 = Frequent Nudity/Sexual Content)
    if (!includeAdult) {
      const descMatch = block.match(/data-ds-descids="\[([^\]]*)\]"/)
      if (descMatch) {
        const descIds = descMatch[1].split(',').map((n) => Number(n.trim()))
        if (descIds.includes(3) || descIds.includes(4)) continue
      }
    }

    const titleMatch = block.match(/<span class="title">([\s\S]*?)<\/span>/)
    if (!titleMatch) continue
    const name = decodeHtml(titleMatch[1])

    const relMatch = block.match(/<div class="[^"]*search_released[^"]*">([\s\S]*?)<\/div>/)
    const releaseText = relMatch ? decodeHtml(relMatch[1]) || 'Coming soon' : 'Coming soon'

    const imgMatch = block.match(/<div class="search_capsule">\s*<img[^>]*src="([^"]+)"/)
    const capsuleUrl = imgMatch ? imgMatch[1] : `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/capsule_231x87.jpg`

    const tagIdsMatch = block.match(/data-ds-tagids="\[([^\]]*)\]"/)
    const tagIds = tagIdsMatch
      ? tagIdsMatch[1].split(',').map((n) => Number(n.trim())).filter(Number.isFinite)
      : []

    rank += 1
    rows.push({
      appId,
      name,
      releaseText,
      capsuleUrl,
      tagIds,
      rank
    })
  }
  return rows
}

function createSteamUpcomingHandler({ fetchImpl = globalThis.fetch, useComboCache = true } = {}) {
  return async function handler(event) {
    if (event.httpMethod !== 'POST') {
      return {
        statusCode: 405,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Method not allowed' })
      }
    }

    if (!isAllowedOrigin(event)) {
      return {
        statusCode: 403,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Cross-origin requests are not allowed.' })
      }
    }

    let body
    try {
      body = JSON.parse(event.body || '{}')
    } catch (_) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Invalid JSON body' })
      }
    }

    const topTags = [...new Set((Array.isArray(body.topTags) ? body.topTags : []).map((t) => String(t || '').trim()).filter(Boolean))].slice(0, 5)
    const perComboLimit = Math.min(40, Math.max(10, Number(body.perComboLimit) || 25))
    const includeAdult = Boolean(body.includeAdult)

    if (topTags.length < 3) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'At least 3 tags are required.' })
      }
    }

    try {
      const tagMap = await getSteamTagMap(fetchImpl)
      const tagEntries = topTags.map((name) => ({ name, id: tagMap.get(name.toLowerCase()) || null }))
      const validTags = tagEntries.filter((t) => t.id != null)

      if (validTags.length < 3) {
        return {
          statusCode: 200,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ combos: [], games: [], unmappedTags: tagEntries.filter((t) => !t.id).map((t) => t.name) })
        }
      }

      const combos = combinationsOf(validTags, 3).map((group) => ({
        key: group.map((g) => g.name).join(' + '),
        tags: group.map((g) => g.name),
        tagIds: group.map((g) => g.id),
        totalAvailable: 0,
        count: 0
      }))

      // Query Steam Popular Upcoming for each 3-tag combo (with 30-min per-combo cache to avoid hammering Valve)
      const comboResults = await Promise.all(
        combos.map(async (combo) => {
          const sortedTagIds = [...combo.tagIds].sort((a, b) => a - b).join(',')
          const cacheKey = `${sortedTagIds}|${perComboLimit}|${includeAdult ? 1 : 0}`
          if (useComboCache) {
            const cached = getCachedCombo(cacheKey)
            if (cached) {
              return { combo, totalCount: cached.totalCount, rows: cached.rows }
            }
          }
          const params = new URLSearchParams({
            query: '',
            start: '0',
            count: String(perComboLimit),
            filter: 'popularcomingsoon',
            category1: '998',
            tags: sortedTagIds,
            infinite: '1'
          })
          try {
            const res = await fetchImpl(`${SEARCH_BASE}?${params.toString()}`, {
              headers: { 'User-Agent': 'GameDiscoveryTool/1.0' },
              signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined
            })
            if (!res.ok) return { combo, totalCount: 0, rows: [] }
            const data = await res.json()
            const rows = parseSteamSearchRows(data.results_html || '', { includeAdult })
            const totalCount = Number(data.total_count) || rows.length
            if (useComboCache) {
              setCachedCombo(cacheKey, { totalCount, rows })
            }
            return { combo, totalCount, rows }
          } catch (_) {
            return { combo, totalCount: 0, rows: [] }
          }
        })
      )

      const byApp = new Map()
      for (const { combo, totalCount, rows } of comboResults) {
        combo.totalAvailable = totalCount
        combo.count = rows.length
        for (const row of rows) {
          let entry = byApp.get(row.appId)
          if (!entry) {
            entry = {
              appId: row.appId,
              name: row.name,
              releaseText: row.releaseText,
              capsuleUrl: row.capsuleUrl,
              bestRank: row.rank,
              matchedTagSet: new Set(),
              matchingCombos: []
            }
            byApp.set(row.appId, entry)
          } else if (row.rank < entry.bestRank) {
            entry.bestRank = row.rank
          }

          for (const t of combo.tags) entry.matchedTagSet.add(t)
          // Also check if the game's Steam tagIds match any other of the user's Top 5 tags
          for (const vt of validTags) {
            if (row.tagIds.includes(vt.id)) entry.matchedTagSet.add(vt.name)
          }
          if (!entry.matchingCombos.includes(combo.key)) {
            entry.matchingCombos.push(combo.key)
          }
        }
      }

      const games = [...byApp.values()]
        .map((g) => ({
          appId: g.appId,
          name: g.name,
          releaseText: g.releaseText,
          capsuleUrl: g.capsuleUrl,
          bestRank: g.bestRank,
          matchedTags: topTags.filter((t) => g.matchedTagSet.has(t)),
          matchingCombos: g.matchingCombos,
          comboMatchCount: g.matchingCombos.length
        }))
        .sort((a, b) =>
          b.comboMatchCount - a.comboMatchCount ||
          a.bestRank - b.bestRank ||
          a.name.localeCompare(b.name)
        )

      const cleanCombos = combos
        .map(({ key, tags, count, totalAvailable }) => ({ key, tags, count, totalAvailable }))
        .sort((a, b) => b.count - a.count || b.totalAvailable - a.totalAvailable || a.key.localeCompare(b.key))

      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=600'
        },
        body: JSON.stringify({ combos: cleanCombos, games })
      }
    } catch (error) {
      console.error('steam-upcoming-matches error:', error)
      return {
        statusCode: 502,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: error.message || 'Could not load upcoming Steam games.' })
      }
    }
  }
}

exports.handler = createSteamUpcomingHandler()
exports.createSteamUpcomingHandler = createSteamUpcomingHandler
exports.parseSteamSearchRows = parseSteamSearchRows
