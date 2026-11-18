// Cube.js query policy & entitlement gate.
// Keeps consumer game discovery 100% free while locking down warehouse
// enumeration, row-dumping, and Pro-only B2B cubes (e.g. PriceHistory).

const crypto = require('crypto')

const FREE_CUBES = new Set([
  'Developers',
  'GameTags',
  'Games',
  'Genres',
  'Publishers',
  'RecentTopGames',
  'SimilarGames',
  'StateOfSteamMonthly',
  'TrendReleaseCounts',
  'all_tags'
])

const PRO_CUBES = new Set([
  ...FREE_CUBES,
  'PriceHistory'
])

const ALLOWED_QUERY_KEYS = new Set([
  'dimensions',
  'measures',
  'filters',
  'timeDimensions',
  'segments',
  'order',
  'limit',
  'offset',
  'timezone',
  'renewQuery',
  'ungrouped'
])

const MAX_FREE_LIMIT = 50000
const MAX_PRO_LIMIT = 250000

function timingSafeMatch(candidate, secret) {
  const a = Buffer.from(String(candidate || ''))
  const b = Buffer.from(String(secret || ''))
  if (!a.length || a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function parseProApiKeys(env = process.env) {
  const raw = env.PRO_API_KEYS || ''
  return raw
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean)
}

function extractBearerToken(headers = {}) {
  const auth = headers.authorization || headers.Authorization || ''
  const match = String(auth).match(/^Bearer\s+(.+)$/i)
  if (match) return match[1].trim()
  const apiKey = headers['x-gdt-key'] || headers['X-Gdt-Key'] || ''
  return String(apiKey).trim()
}

/**
 * Resolves the caller's tier ('free' | 'supporter' | 'pro').
 * Ready to verify Supabase JWT / Stripe subscription claims next; supports
 * PRO_API_KEYS immediately for B2B data partners and internal scripts.
 */
function resolveEntitlement(headers = {}, env = process.env) {
  const token = extractBearerToken(headers)
  if (!token) return { tier: 'free', authenticated: false }

  const proKeys = parseProApiKeys(env)
  if (proKeys.some((key) => timingSafeMatch(token, key))) {
    return { tier: 'pro', authenticated: true, method: 'api_key' }
  }

  return { tier: 'free', authenticated: false }
}

function cubeNameOf(member) {
  if (typeof member !== 'string') return null
  const parts = member.split('.')
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null
  if (!/^[A-Za-z0-9_]+$/.test(parts[0]) || !/^[A-Za-z0-9_]+$/.test(parts[1])) return null
  return parts[0]
}

function collectFilterMembers(filters, out) {
  if (!Array.isArray(filters)) return
  for (const filter of filters) {
    if (!filter || typeof filter !== 'object') continue
    if (filter.member) out.push(filter.member)
    if (filter.dimension) out.push(filter.dimension)
    if (Array.isArray(filter.and)) collectFilterMembers(filter.and, out)
    if (Array.isArray(filter.or)) collectFilterMembers(filter.or, out)
  }
}

function collectOrderMembers(order, out) {
  if (!order) return
  if (Array.isArray(order)) {
    for (const item of order) {
      if (Array.isArray(item) && typeof item[0] === 'string') {
        out.push(item[0])
      }
    }
    return
  }
  if (typeof order === 'object') {
    for (const key of Object.keys(order)) out.push(key)
  }
}

function evaluateCubeQuery(query, entitlement = { tier: 'free' }) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) {
    return { allowed: false, statusCode: 400, error: 'Invalid Cube query object' }
  }

  for (const key of Object.keys(query)) {
    if (!ALLOWED_QUERY_KEYS.has(key)) {
      return { allowed: false, statusCode: 400, error: `Unsupported query field: ${key}` }
    }
  }

  const members = []
  for (const listKey of ['dimensions', 'measures', 'segments']) {
    if (query[listKey] != null) {
      if (!Array.isArray(query[listKey])) {
        return { allowed: false, statusCode: 400, error: `${listKey} must be an array` }
      }
      members.push(...query[listKey])
    }
  }

  if (query.timeDimensions != null) {
    if (!Array.isArray(query.timeDimensions)) {
      return { allowed: false, statusCode: 400, error: 'timeDimensions must be an array' }
    }
    for (const td of query.timeDimensions) {
      if (td && td.dimension) members.push(td.dimension)
    }
  }

  collectFilterMembers(query.filters, members)
  collectOrderMembers(query.order, members)

  if (members.length === 0) {
    return { allowed: false, statusCode: 400, error: 'Query must reference at least one cube member' }
  }

  const isPro = entitlement?.tier === 'pro'
  const allowedSet = isPro ? PRO_CUBES : FREE_CUBES

  for (const member of members) {
    const cube = cubeNameOf(member)
    if (!cube) {
      return { allowed: false, statusCode: 400, error: `Invalid member identifier: ${String(member)}` }
    }
    if (!allowedSet.has(cube)) {
      if (PRO_CUBES.has(cube)) {
        return {
          allowed: false,
          statusCode: 403,
          code: 'PRO_REQUIRED',
          error: `Access to ${cube} requires a Game Discovery Tool Pro subscription.`
        }
      }
      return { allowed: false, statusCode: 403, error: `Cube not permitted: ${cube}` }
    }
  }

  const maxLimit = isPro ? MAX_PRO_LIMIT : MAX_FREE_LIMIT
  const sanitizedQuery = { ...query }
  if (sanitizedQuery.limit === null) {
    delete sanitizedQuery.limit
  }
  if (sanitizedQuery.limit != null) {
    const numericLimit = Number(sanitizedQuery.limit)
    if (!Number.isFinite(numericLimit) || numericLimit < 1) {
      return { allowed: false, statusCode: 400, error: 'limit must be a positive integer' }
    }
    if (numericLimit > maxLimit) {
      if (!isPro && numericLimit <= MAX_PRO_LIMIT) {
        return {
          allowed: false,
          statusCode: 403,
          code: 'PRO_REQUIRED',
          error: `Row limits above ${MAX_FREE_LIMIT} require a Pro subscription.`
        }
      }
      sanitizedQuery.limit = maxLimit
    } else {
      sanitizedQuery.limit = Math.floor(numericLimit)
    }
  }

  return {
    allowed: true,
    tier: entitlement?.tier || 'free',
    query: sanitizedQuery
  }
}

module.exports = {
  FREE_CUBES,
  PRO_CUBES,
  MAX_FREE_LIMIT,
  MAX_PRO_LIMIT,
  resolveEntitlement,
  evaluateCubeQuery
}
