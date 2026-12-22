// Steam OpenID 2.0 authentication, signed HttpOnly session cookies, and Steam Web API helpers.
// Zero external npm dependencies (uses Node built-in crypto + global fetch).

const crypto = require('crypto')

const STEAM_OPENID_ENDPOINT = 'https://steamcommunity.com/openid/login'
const STEAM_API_BASE = 'https://api.steampowered.com'
const SESSION_COOKIE_NAME = 'gdt_steam_session'
const NONCE_COOKIE_NAME = 'gdt_steam_nonce'
// Short-lived one-time OpenID handoff token (2 minutes); cleared immediately once the browser receives its library
const SESSION_TTL_SECONDS = 2 * 60

function getSessionSecret(env = process.env) {
  const explicit = (env.STEAM_SESSION_SECRET || '').trim()
  if (explicit) return explicit
  // Derive a domain-separated key from existing server secrets so local/dev works out of the box
  const fallbackSeed = (env.AFFILIATE_REDIRECT_SECRET || env.STEAM_API_KEY || env.ITAD_SECRET || '').trim()
  if (!fallbackSeed) return ''
  return crypto.createHash('sha256').update(`gdt-steam-session-v1:${fallbackSeed}`).digest('hex')
}

function getSteamApiKey(env = process.env) {
  return (env.STEAM_API_KEY || '').trim()
}

function sanitizeReturnTo(raw, fallback = '/library') {
  if (!raw || typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback
  if (/[\r\n]/.test(trimmed)) return fallback
  return trimmed
}

function appendQueryFlag(pathStr, key, value) {
  const sep = pathStr.includes('?') ? '&' : '?'
  return `${pathStr}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}`
}

function getHeader(headers = {}, name) {
  if (!headers) return ''
  const lower = name.toLowerCase()
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return String(v || '')
  }
  return ''
}

function getRequestOrigin(event = {}, env = process.env) {
  const headers = event.headers || {}
  const forwardedHost = getHeader(headers, 'x-forwarded-host').split(',')[0].trim()
  const host = forwardedHost || getHeader(headers, 'host').split(',')[0].trim()
  const forwardedProto = getHeader(headers, 'x-forwarded-proto').split(',')[0].trim()

  if (host) {
    const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)
    const proto = forwardedProto || (isLocal ? 'http' : 'https')
    return `${proto}://${host}`
  }

  const envUrl = (env.URL || env.DEPLOY_PRIME_URL || '').trim().replace(/\/+$/, '')
  if (envUrl) return envUrl
  return 'http://localhost:8888'
}

function generateAuthNonce() {
  return crypto.randomBytes(16).toString('hex')
}

function buildNonceCookie(nonce, { secure = true } = {}) {
  const attrs = [
    `${NONCE_COOKIE_NAME}=${encodeURIComponent(nonce)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=300'
  ]
  if (secure) attrs.push('Secure')
  return attrs.join('; ')
}

function buildClearNonceCookie({ secure = true } = {}) {
  const attrs = [
    `${NONCE_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ]
  if (secure) attrs.push('Secure')
  return attrs.join('; ')
}

function verifyAuthNonce(event = {}, queryParams = {}) {
  const cookieHeader = getHeader(event.headers, 'cookie')
  const cookies = parseCookies(cookieHeader)
  const expected = String(cookies[NONCE_COOKIE_NAME] || '')
  const received = String(queryParams.nonce || '')
  if (!expected || !received || expected.length !== received.length) return false
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received))
  } catch {
    return false
  }
}

function buildSteamOpenIdUrl({ origin, returnTo = '/library', nonce = '' }) {
  const safeReturn = sanitizeReturnTo(returnTo, '/library')
  const cbParams = new URLSearchParams({ returnTo: safeReturn })
  if (nonce) cbParams.set('nonce', nonce)
  const callbackUrl = `${origin}/.netlify/functions/steam-auth-callback?${cbParams.toString()}`
  const params = new URLSearchParams({
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'checkid_setup',
    'openid.return_to': callbackUrl,
    'openid.realm': origin,
    'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
    'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select'
  })
  return `${STEAM_OPENID_ENDPOINT}?${params.toString()}`
}

function extractSteamIdFromClaimedId(claimedId) {
  const match = String(claimedId || '').match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})\/?$/)
  return match ? match[1] : null
}

async function verifySteamOpenId(queryParams = {}, { expectedOrigin = '', fetchImpl = globalThis.fetch } = {}) {
  if (queryParams['openid.mode'] !== 'id_res') {
    return { valid: false, error: 'Steam login was cancelled or invalid.' }
  }

  const claimedId = queryParams['openid.claimed_id'] || ''
  const steamId = extractSteamIdFromClaimedId(claimedId)
  if (!steamId) {
    return { valid: false, error: 'Could not extract Steam ID from OpenID assertion.' }
  }

  // Verify the callback return_to belongs to our own origin
  if (expectedOrigin) {
    const returnedTo = String(queryParams['openid.return_to'] || '')
    const expectedPrefix = `${expectedOrigin}/.netlify/functions/steam-auth-callback`
    if (!returnedTo.startsWith(expectedPrefix)) {
      return { valid: false, error: 'OpenID return_to origin mismatch.' }
    }
  }

  // Send check_authentication back to Steam to cryptographically validate the assertion
  const verifyParams = new URLSearchParams()
  for (const [key, value] of Object.entries(queryParams)) {
    if (key.startsWith('openid.')) {
      verifyParams.set(key, String(value))
    }
  }
  verifyParams.set('openid.mode', 'check_authentication')

  const response = await fetchImpl(STEAM_OPENID_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: verifyParams.toString()
  })

  const text = await response.text()
  const isValid = /is_valid\s*:\s*true/i.test(text)
  if (!response.ok || !isValid) {
    return { valid: false, error: 'Steam OpenID signature verification failed.' }
  }

  return { valid: true, steamId }
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlDecode(input) {
  const padded = String(input || '').replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(input || '').length + 3) % 4)
  return Buffer.from(padded, 'base64').toString('utf8')
}

function signSession(payload, env = process.env) {
  const secret = getSessionSecret(env)
  if (!secret) throw new Error('Missing STEAM_SESSION_SECRET or STEAM_API_KEY')
  const now = Math.floor(Date.now() / 1000)
  const fullPayload = {
    ...payload,
    iat: payload.iat || now,
    exp: payload.exp || now + SESSION_TTL_SECONDS
  }
  const encoded = base64UrlEncode(JSON.stringify(fullPayload))
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url')
  return `${encoded}.${sig}`
}

function verifySession(token, env = process.env) {
  const secret = getSessionSecret(env)
  if (!secret || !token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [encoded, sig] = parts
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const parsed = JSON.parse(base64UrlDecode(encoded))
    if (!parsed || !parsed.steamId) return null
    if (parsed.exp && parsed.exp < Math.floor(Date.now() / 1000)) return null
    return parsed
  } catch (_) {
    return null
  }
}

function parseCookies(cookieHeader = '') {
  const out = {}
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const key = part.slice(0, idx).trim()
    const val = part.slice(idx + 1).trim()
    if (key) out[key] = decodeURIComponent(val)
  }
  return out
}

function readSessionFromEvent(event = {}, env = process.env) {
  const cookieHeader = getHeader(event.headers, 'cookie')
  const cookies = parseCookies(cookieHeader)
  const raw = cookies[SESSION_COOKIE_NAME]
  if (!raw) return null
  return verifySession(raw, env)
}

function buildSessionCookie(token, { secure = true } = {}) {
  // Intentionally omit Max-Age/Expires so the cookie is strictly session-only in memory
  // and is cleared immediately by steam-library after the one-time handoff.
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax'
  ]
  if (secure) attrs.push('Secure')
  return attrs.join('; ')
}

function buildClearSessionCookie({ secure = true } = {}) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ]
  if (secure) attrs.push('Secure')
  return attrs.join('; ')
}

async function fetchSteamProfile(steamId, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const apiKey = getSteamApiKey(env)
  if (!apiKey) {
    return {
      steamId,
      personaName: `Steam User ${steamId.slice(-4)}`,
      avatar: '',
      profileUrl: `https://steamcommunity.com/profiles/${steamId}`,
      visibilityState: null
    }
  }
  try {
    const url = `${STEAM_API_BASE}/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(apiKey)}&steamids=${encodeURIComponent(steamId)}`
    const res = await fetchImpl(url)
    if (!res.ok) throw new Error(`Steam profile HTTP ${res.status}`)
    const data = await res.json()
    const p = data?.response?.players?.[0]
    if (!p) throw new Error('No player found')
    return {
      steamId,
      personaName: p.personaname || `Steam User ${steamId.slice(-4)}`,
      avatar: p.avatarmedium || p.avatar || '',
      avatarFull: p.avatarfull || p.avatarmedium || '',
      profileUrl: p.profileurl || `https://steamcommunity.com/profiles/${steamId}`,
      visibilityState: p.communityvisibilitystate ?? null
    }
  } catch (_) {
    return {
      steamId,
      personaName: `Steam User ${steamId.slice(-4)}`,
      avatar: '',
      profileUrl: `https://steamcommunity.com/profiles/${steamId}`,
      visibilityState: null
    }
  }
}

async function fetchSteamOwnedGames(steamId, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const apiKey = getSteamApiKey(env)
  if (!apiKey) {
    const err = new Error('STEAM_API_KEY is not configured on the server.')
    err.statusCode = 503
    throw err
  }

  const params = new URLSearchParams({
    key: apiKey,
    steamid: steamId,
    include_appinfo: '1',
    include_played_free_games: '1',
    format: 'json'
  })

  const url = `${STEAM_API_BASE}/IPlayerService/GetOwnedGames/v1/?${params.toString()}`
  const res = await fetchImpl(url)
  if (!res.ok) {
    const err = new Error(`Steam GetOwnedGames failed with HTTP ${res.status}`)
    err.statusCode = 502
    throw err
  }

  const data = await res.json()
  const resp = data?.response || {}

  // When a user's Steam "Game details" privacy setting is Private or Friends-Only,
  // Steam returns `{ response: {} }` with neither `game_count` nor `games`.
  if (!Array.isArray(resp.games) && resp.game_count == null) {
    return {
      libraryPrivate: true,
      totalCount: 0,
      totalPlaytimeMinutes: 0,
      unplayedCount: 0,
      ownedAppIds: [],
      games: []
    }
  }

  const rawGames = Array.isArray(resp.games) ? resp.games : []
  const games = rawGames
    .map((g) => {
      const appId = Number(g.appid)
      const playtimeMinutes = Number(g.playtime_forever) || 0
      const playtime2Weeks = Number(g.playtime_2weeks) || 0
      const lastPlayed = Number(g.rtime_last_played) || 0
      return {
        appId,
        name: g.name || `App ${appId}`,
        playtimeMinutes,
        playtime2Weeks,
        lastPlayed,
        iconUrl: g.img_icon_url
          ? `https://media.steampowered.com/steamcommunity/public/images/apps/${appId}/${g.img_icon_url}.jpg`
          : '',
        capsuleUrl: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/capsule_231x87.jpg`
      }
    })
    .filter((g) => Number.isFinite(g.appId) && g.appId > 0)
    .sort((a, b) => b.playtimeMinutes - a.playtimeMinutes || a.name.localeCompare(b.name))

  const totalPlaytimeMinutes = games.reduce((sum, g) => sum + g.playtimeMinutes, 0)
  const unplayedCount = games.filter((g) => g.playtimeMinutes === 0).length

  return {
    libraryPrivate: false,
    totalCount: games.length,
    totalPlaytimeMinutes,
    unplayedCount,
    ownedAppIds: games.map((g) => g.appId),
    games
  }
}

async function fetchSteamWishlist(steamId, { fetchImpl = globalThis.fetch } = {}) {
  try {
    const url = `${STEAM_API_BASE}/IWishlistService/GetWishlist/v1/?steamid=${encodeURIComponent(steamId)}`
    const res = await fetchImpl(url)
    if (!res.ok) {
      return { wishlistPrivate: false, wishlistCount: 0, wishlist: [] }
    }
    const data = await res.json()
    const resp = data?.response || {}
    if (!Array.isArray(resp.items)) {
      // Steam returns `{ response: {} }` when wishlist is private or empty
      return { wishlistPrivate: true, wishlistCount: 0, wishlist: [] }
    }
    const wishlist = resp.items
      .map((item) => ({
        appId: Number(item.appid),
        priority: Number(item.priority) || 0,
        dateAdded: Number(item.date_added) || 0
      }))
      .filter((item) => Number.isFinite(item.appId) && item.appId > 0)
    return {
      wishlistPrivate: false,
      wishlistCount: wishlist.length,
      wishlist
    }
  } catch (_) {
    return { wishlistPrivate: false, wishlistCount: 0, wishlist: [] }
  }
}

module.exports = {
  STEAM_OPENID_ENDPOINT,
  SESSION_COOKIE_NAME,
  NONCE_COOKIE_NAME,
  sanitizeReturnTo,
  appendQueryFlag,
  getRequestOrigin,
  generateAuthNonce,
  buildNonceCookie,
  buildClearNonceCookie,
  verifyAuthNonce,
  buildSteamOpenIdUrl,
  extractSteamIdFromClaimedId,
  verifySteamOpenId,
  signSession,
  verifySession,
  parseCookies,
  readSessionFromEvent,
  buildSessionCookie,
  buildClearSessionCookie,
  fetchSteamProfile,
  fetchSteamOwnedGames,
  fetchSteamWishlist
}
