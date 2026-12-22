import { readFileSync, writeFileSync } from 'node:fs'

const envPath = new URL('../.env', import.meta.url)
const outJsonPath = new URL('../public/blog/gta-impact-data.json', import.meta.url)

const env = Object.fromEntries(
  readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')]
    })
)

const base = (env.CUBEJS_API_URL || env.VITE_CUBEJS_API_URL || '').replace(/\/+$/, '')
const token = env.CUBEJS_AUTH_TOKEN || env.VITE_CUBEJS_AUTH_TOKEN
if (!base || !token) {
  console.error('Missing CUBEJS_API_URL / CUBEJS_AUTH_TOKEN in .env')
  process.exit(1)
}

async function load(query, retries = 30) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    const res = await fetch(`${base}/load`, {
      method: 'POST',
      headers: { Authorization: token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: { ...query, renewQuery: attempt === 1 } }),
      signal: AbortSignal.timeout(120000)
    })
    const body = await res.json().catch(() => ({}))
    const msg = typeof body.error === 'string' ? body.error : body.error?.message || ''
    if (res.ok && Array.isArray(body.data)) return body.data
    if (/continue wait|timeout/i.test(msg) && attempt < retries) {
      await new Promise((r) => setTimeout(r, 1500))
      continue
    }
    throw new Error(`Cube error (${res.status}): ${msg}`)
  }
  throw new Error('Cube retries exhausted')
}

function aiFlag(v) {
  return v === true || v === 'true' || v === 1 || v === '1'
}

const START = '2026-10-19'
const END = '2026-12-19'
const TYPE = { member: 'Games.type', operator: 'equals', values: ['game'] }

console.log(`Fetching Steam games (${START} to ${END}) from Cube.js...`)
const rawGames = []
for (let offset = 0; ; offset += 15000) {
  const batch = await load({
    measures: ['Games.totalPositiveReviews', 'Games.totalNegativeReviews'],
    dimensions: [
      'Games.appId',
      'Games.name',
      'Games.releaseDate',
      'Games.madeWithAi',
      'Games.isFree',
      'Games.reviewScoreDesc',
      'Games.totalReviewsValue'
    ],
    timeDimensions: [{ dimension: 'Games.releaseDate', dateRange: [START, END] }],
    filters: [TYPE],
    order: [['Games.releaseDate', 'asc'], ['Games.appId', 'asc']],
    limit: 15000,
    offset
  })
  rawGames.push(...batch)
  if (batch.length < 15000) break
}

console.log(`Fetched ${rawGames.length} game rows; fetching tags...`)
const tagRows = []
for (let offset = 0; ; offset += 20000) {
  const batch = await load({
    dimensions: ['Games.appId', 'Games.releaseDate', 'GameTags.tag'],
    timeDimensions: [{ dimension: 'Games.releaseDate', dateRange: [START, END] }],
    filters: [TYPE, { member: 'GameTags.tag', operator: 'set' }],
    order: [['Games.appId', 'asc'], ['GameTags.tag', 'asc']],
    limit: 20000,
    offset
  })
  tagRows.push(...batch)
  if (batch.length < 20000) break
}

console.log(`Fetched ${tagRows.length} tag rows; fetching 2025 daily baseline...`)
const prevYearDaily = await load({
  measures: ['Games.count'],
  timeDimensions: [{
    dimension: 'Games.releaseDate',
    granularity: 'day',
    dateRange: ['2025-10-19', '2025-12-19']
  }],
  filters: [TYPE],
  order: [['Games.releaseDate', 'asc']],
  limit: 100
})

// Deduplicate games by appId
const gameMap = new Map()
for (const r of rawGames) {
  const appId = Number(r['Games.appId'])
  const date = String(r['Games.releaseDate'] || '').slice(0, 10)
  if (!appId || !date) continue
  const pos = Number(r['Games.totalPositiveReviews']) || 0
  const neg = Number(r['Games.totalNegativeReviews']) || 0
  const totalRev = Number(r['Games.totalReviewsValue']) || (pos + neg) || 0
  const existing = gameMap.get(appId)
  if (!existing || totalRev > existing.totalReviews) {
    gameMap.set(appId, {
      appId,
      name: r['Games.name'] || 'Unknown',
      date,
      ai: aiFlag(r['Games.madeWithAi']),
      isFree: aiFlag(r['Games.isFree']),
      reviewScoreDesc: r['Games.reviewScoreDesc'] || 'No user reviews',
      totalReviews: totalRev,
      pos,
      neg
    })
  }
}

const games = [...gameMap.values()]
const lastDataDate = games.reduce((max, g) => (g.date > max ? g.date : max), START)

const dates = []
for (let d = new Date(`${START}T00:00:00Z`); d <= new Date(`${lastDataDate}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
  dates.push(d.toISOString().slice(0, 10))
}

const prev2025Map = new Map()
for (const r of prevYearDaily) {
  const md = String(r['Games.releaseDate.day'] || r['Games.releaseDate'] || '').slice(5, 10)
  prev2025Map.set(md, Number(r['Games.count']) || 0)
}

const byDay = new Map(dates.map((d) => [d, {
  date: d,
  total: 0,
  ai: 0,
  nonAi: 0,
  reviews: 0,
  aiReviews: 0,
  nonAiReviews: 0,
  over100: 0,
  over1k: 0,
  y2025: prev2025Map.get(d.slice(5, 10)) ?? null,
  topGame: null
}]))

for (const g of games) {
  const row = byDay.get(g.date)
  if (!row) continue
  row.total++
  if (g.ai) { row.ai++; row.aiReviews += g.totalReviews }
  else { row.nonAi++; row.nonAiReviews += g.totalReviews }
  row.reviews += g.totalReviews
  if (g.totalReviews >= 100) row.over100++
  if (g.totalReviews >= 1000) row.over1k++
  if (!row.topGame || g.totalReviews > row.topGame.reviews) {
    row.topGame = { name: g.name, appId: g.appId, reviews: g.totalReviews, ai: g.ai }
  }
}

const daily = dates.map((d) => byDay.get(d))
const postDays = daily.filter((d) => d.date >= '2026-11-19').length
const preDays = daily.filter((d) => d.date <= '2026-11-18').length
const equalPreStartDate = dates[Math.max(0, preDays - postDays)]

const tagsByApp = new Map()
for (const r of tagRows) {
  const appId = Number(r['Games.appId'])
  const tag = r['GameTags.tag']
  if (!appId || !tag) continue
  let set = tagsByApp.get(appId)
  if (!set) { set = new Set(); tagsByApp.set(appId, set) }
  set.add(tag)
}

const UBIQUITOUS = new Set(['Singleplayer', 'Indie', 'Action', 'Adventure', '2D', '3D', 'Casual'])
const preEq = games.filter((g) => g.date >= equalPreStartDate && g.date <= '2026-11-18')
const postEq = games.filter((g) => g.date >= '2026-11-19' && g.date <= lastDataDate)

function computePairs(gameList) {
  const counts = new Map()
  for (const g of gameList) {
    const tagSet = tagsByApp.get(g.appId)
    if (!tagSet) continue
    const tags = [...tagSet].filter((t) => !UBIQUITOUS.has(t)).sort()
    for (let i = 0; i < tags.length; i++) {
      for (let j = i + 1; j < tags.length; j++) {
        const pair = `${tags[i]} + ${tags[j]}`
        counts.set(pair, (counts.get(pair) || 0) + 1)
      }
    }
  }
  return counts
}

const prePairs = computePairs(preEq)
const postPairs = computePairs(postEq)
const allPairNames = new Set([...prePairs.keys(), ...postPairs.keys()])
const pairDiffs = []
for (const name of allPairNames) {
  const before = prePairs.get(name) || 0
  const after = postPairs.get(name) || 0
  if (before + after < 15) continue
  pairDiffs.push({
    pair: name,
    before,
    after,
    delta: after - before,
    beforePct: +(before / preEq.length * 100).toFixed(2),
    afterPct: +(after / postEq.length * 100).toFixed(2)
  })
}

const topGrowingPairs = [...pairDiffs]
  .sort((a, b) => b.delta - a.delta || b.after - a.after)
  .slice(0, 10)
const topWaningPairs = [...pairDiffs]
  .sort((a, b) => a.delta - b.delta || b.before - a.before)
  .slice(0, 5)

const preAll = games.filter((g) => g.date <= '2026-11-18')
const postAll = games.filter((g) => g.date >= '2026-11-19')
const preReviews = preAll.reduce((s, g) => s + g.totalReviews, 0)
const postReviews = postAll.reduce((s, g) => s + g.totalReviews, 0)
const launchWindowGames = games.filter((g) => g.date >= '2026-11-19' && g.date <= '2026-11-29')
const launchWindowReviews = launchWindowGames.reduce((s, g) => s + g.totalReviews, 0)

const peakReleaseDay = daily.reduce((a, b) => (b.total > a.total ? b : a))
const peakReviewDay = daily.reduce((a, b) => (b.reviews > a.reviews ? b : a))
const postPeakReviewDay = daily.filter((d) => d.date >= '2026-11-19').reduce((a, b) => (b.reviews > a.reviews ? b : a))

const y2025PreTotal = daily.filter((d) => d.date <= '2026-11-18').reduce((s, d) => s + (d.y2025 || 0), 0)
const y2025PostTotal = daily.filter((d) => d.date >= '2026-11-19').reduce((s, d) => s + (d.y2025 || 0), 0)

const formatTop = (list) => list.map((g) => ({
  appId: g.appId,
  name: g.name,
  date: g.date,
  reviews: g.totalReviews,
  ai: g.ai,
  score: g.reviewScoreDesc
}))

const payload = {
  generatedAt: new Date().toISOString().slice(0, 10),
  windowStart: START,
  windowEnd: lastDataDate,
  lastDataDate,
  gtaLaunchDate: '2026-11-19',
  totalDays: dates.length,
  tagRowCount: tagRows.length,
  kpis: {
    totalGames: games.length,
    preGames: preAll.length,
    postGames: postAll.length,
    preDays,
    postDays,
    prePerDay: +(preAll.length / preDays).toFixed(1),
    postPerDay: +(postAll.length / postDays).toFixed(1),
    y2025PrePerDay: +(y2025PreTotal / preDays).toFixed(1),
    y2025PostPerDay: +(y2025PostTotal / postDays).toFixed(1),
    preReviews,
    postReviews,
    preReviewsPerDay: Math.round(preReviews / preDays),
    postReviewsPerDay: Math.round(postReviews / postDays),
    launchWindowGames: launchWindowGames.length,
    launchWindowPerDay: +(launchWindowGames.length / 11).toFixed(1),
    launchWindowReviews,
    launchWindowReviewsPerDay: Math.round(launchWindowReviews / 11),
    preAiShare: +(preAll.filter((g) => g.ai).length / preAll.length * 100).toFixed(1),
    postAiShare: +(postAll.filter((g) => g.ai).length / postAll.length * 100).toFixed(1),
    peakReleaseDay: { date: peakReleaseDay.date, count: peakReleaseDay.total },
    peakReviewDay: { date: peakReviewDay.date, reviews: peakReviewDay.reviews, topGame: peakReviewDay.topGame?.name || '' },
    postPeakReviewDay: { date: postPeakReviewDay.date, reviews: postPeakReviewDay.reviews, topGame: postPeakReviewDay.topGame?.name || '' },
    preEqCount: preEq.length,
    postEqCount: postEq.length
  },
  daily,
  tagPairs: {
    preStart: equalPreStartDate,
    preWindowLabel: `${equalPreStartDate.slice(5)} – 11-18 (${postDays}d)`,
    postWindowLabel: `11-19 – ${lastDataDate.slice(5)} (${postDays}d)`,
    growing: topGrowingPairs,
    waning: topWaningPairs
  },
  standouts: {
    pre: formatTop([...preAll].sort((a, b) => b.totalReviews - a.totalReviews).slice(0, 6)),
    launch: formatTop(games.filter((g) => g.date >= '2026-11-19' && g.date <= '2026-11-29').sort((a, b) => b.totalReviews - a.totalReviews).slice(0, 6)),
    post: formatTop(games.filter((g) => g.date >= '2026-11-30').sort((a, b) => b.totalReviews - a.totalReviews).slice(0, 6))
  }
}

writeFileSync(outJsonPath, JSON.stringify(payload, null, 2))
console.log(`Saved ${games.length} games (${START} to ${lastDataDate}) to public/blog/gta-impact-data.json`)
