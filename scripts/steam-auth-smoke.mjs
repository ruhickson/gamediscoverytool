import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const {
  sanitizeReturnTo,
  signSession,
  verifySession,
  extractSteamIdFromClaimedId
} = require(join(root, 'netlify/functions/lib/steamAuth.js'))
const { createSteamAuthStartHandler } = require(join(root, 'netlify/functions/steam-auth-start.js'))
const { createSteamAuthCallbackHandler } = require(join(root, 'netlify/functions/steam-auth-callback.js'))
const { createSteamAuthLogoutHandler } = require(join(root, 'netlify/functions/steam-auth-logout.js'))
const { createSteamLibraryHandler } = require(join(root, 'netlify/functions/steam-library.js'))
const { createSteamUpcomingHandler, parseSteamSearchRows } = require(join(root, 'netlify/functions/steam-upcoming-matches.js'))

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

const testEnv = {
  STEAM_API_KEY: 'TEST_STEAM_WEB_API_KEY',
  STEAM_SESSION_SECRET: 'super-secret-steam-session-key-32chars'
}

// 1. Safe returnTo & SteamID extraction
assert(sanitizeReturnTo('/find?tags=Roguelike') === '/find?tags=Roguelike', 'valid relative path rejected')
assert(sanitizeReturnTo('//evil.example/phish', '/library') === '/library', 'protocol-relative open redirect not blocked')
assert(sanitizeReturnTo('https://evil.example', '/library') === '/library', 'absolute open redirect not blocked')
assert(
  extractSteamIdFromClaimedId('https://steamcommunity.com/openid/id/76561198000000001') === '76561198000000001',
  'SteamID64 extraction failed'
)
assert(extractSteamIdFromClaimedId('https://evil.com/openid/id/76561198000000001') === null, 'invalid OpenID host accepted')

// 2. Auth start builds proper OpenID 2.0 redirect + CSRF nonce cookie
const startHandler = createSteamAuthStartHandler({ env: testEnv })
const startRes = await startHandler({
  httpMethod: 'GET',
  headers: { host: 'gamediscoverytool.com', 'x-forwarded-proto': 'https' },
  queryStringParameters: { returnTo: '/find' }
})
assert(startRes.statusCode === 302, `expected 302 from start, got ${startRes.statusCode}`)
const startLoc = new URL(startRes.headers.Location)
assert(startLoc.origin === 'https://steamcommunity.com', `unexpected redirect origin: ${startLoc.origin}`)
assert(startLoc.searchParams.get('openid.mode') === 'checkid_setup', 'missing checkid_setup')
assert(startLoc.searchParams.get('openid.realm') === 'https://gamediscoverytool.com', 'realm mismatch')
const nonceCookieHeader = startRes.headers['Set-Cookie'] || ''
assert(nonceCookieHeader.includes('gdt_steam_nonce=') && nonceCookieHeader.includes('HttpOnly'), `missing CSRF nonce cookie: ${nonceCookieHeader}`)
const nonceCookiePair = nonceCookieHeader.split(';')[0]
const startReturnToUrl = new URL(startLoc.searchParams.get('openid.return_to'))
const nonceVal = startReturnToUrl.searchParams.get('nonce')
assert(
  startReturnToUrl.origin === 'https://gamediscoverytool.com' &&
  startReturnToUrl.pathname === '/.netlify/functions/steam-auth-callback' &&
  startReturnToUrl.searchParams.get('returnTo') === '/find' &&
  Boolean(nonceVal),
  `unexpected return_to: ${startLoc.searchParams.get('openid.return_to')}`
)

// 3. Callback verifies CSRF nonce + OpenID with Steam, fetches profile, and sets one-time HttpOnly cookie
const callbackHandler = createSteamAuthCallbackHandler({
  env: testEnv,
  fetchImpl: async (url) => {
    if (String(url).includes('steamcommunity.com/openid/login')) {
      return { ok: true, text: async () => 'ns:http://specs.openid.net/auth/2.0\nis_valid:true\n' }
    }
    if (String(url).includes('GetPlayerSummaries')) {
      return {
        ok: true,
        json: async () => ({
          response: {
            players: [{
              steamid: '76561198000000001',
              personaname: 'TestPlayer',
              avatarmedium: 'https://avatars.steamstatic.com/test_medium.jpg',
              profileurl: 'https://steamcommunity.com/id/testplayer/'
            }]
          }
        })
      }
    }
    throw new Error(`Unexpected fetch URL: ${url}`)
  }
})

// Missing nonce cookie must be rejected (CSRF protection)
const badNonceRes = await callbackHandler({
  httpMethod: 'GET',
  headers: { host: 'gamediscoverytool.com', 'x-forwarded-proto': 'https' },
  queryStringParameters: {
    returnTo: '/library',
    nonce: nonceVal,
    'openid.mode': 'id_res',
    'openid.claimed_id': 'https://steamcommunity.com/openid/id/76561198000000001',
    'openid.return_to': `https://gamediscoverytool.com/.netlify/functions/steam-auth-callback?returnTo=%2Flibrary&nonce=${nonceVal}`
  }
})
assert(badNonceRes.statusCode === 302 && badNonceRes.headers.Location.includes('steam_error='), 'missing CSRF nonce cookie was not rejected')

const cbRes = await callbackHandler({
  httpMethod: 'GET',
  headers: { host: 'gamediscoverytool.com', 'x-forwarded-proto': 'https', Cookie: nonceCookiePair },
  queryStringParameters: {
    returnTo: '/library',
    nonce: nonceVal,
    'openid.mode': 'id_res',
    'openid.claimed_id': 'https://steamcommunity.com/openid/id/76561198000000001',
    'openid.return_to': `https://gamediscoverytool.com/.netlify/functions/steam-auth-callback?returnTo=%2Flibrary&nonce=${nonceVal}`,
    'openid.sig': 'fakesig',
    'openid.signed': 'claimed_id,return_to'
  }
})
assert(cbRes.statusCode === 302, `expected 302 from callback, got ${cbRes.statusCode}`)
assert(cbRes.headers.Location === 'https://gamediscoverytool.com/library?steam=connected', `unexpected callback Location: ${cbRes.headers.Location}`)
const setCookies = cbRes.multiValueHeaders?.['Set-Cookie'] || (cbRes.headers['Set-Cookie'] ? [cbRes.headers['Set-Cookie']] : [])
const setCookie = setCookies.find((c) => c.startsWith('gdt_steam_session=')) || ''
const clearNonceHeader = setCookies.find((c) => c.startsWith('gdt_steam_nonce=')) || ''
assert(setCookie.includes('gdt_steam_session=') && setCookie.includes('HttpOnly') && setCookie.includes('Secure'), `bad Set-Cookie: ${setCookie}`)
assert(!setCookie.includes('Max-Age='), `session handoff cookie must be session-only (no Max-Age): ${setCookie}`)
assert(clearNonceHeader.includes('Max-Age=0'), `callback must clear CSRF nonce cookie: ${clearNonceHeader}`)

const cookiePair = setCookie.split(';')[0]
const rawToken = decodeURIComponent(cookiePair.split('=').slice(1).join('='))
const verified = verifySession(rawToken, testEnv)
assert(verified && verified.steamId === '76561198000000001' && verified.personaName === 'TestPlayer', 'signed session cookie failed verification')
assert(verified.exp - verified.iat <= 180, `handoff token TTL should be short-lived (<=180s), got ${verified.exp - verified.iat}`)
assert(verifySession(`${rawToken}tamper`, testEnv) === null, 'tampered cookie was accepted')

// 4. Library endpoint: anonymous, public library + wishlist, and private library
const publicLibHandler = createSteamLibraryHandler({
  env: testEnv,
  fetchImpl: async (url) => {
    if (String(url).includes('GetWishlist')) {
      return {
        ok: true,
        json: async () => ({
          response: {
            items: [
              { appid: 367520, priority: 1, date_added: 1760000000 },
              { appid: 2379780, priority: 2, date_added: 1765000000 }
            ]
          }
        })
      }
    }
    assert(String(url).includes('GetOwnedGames'), `unexpected URL: ${url}`)
    return {
      ok: true,
      json: async () => ({
        response: {
          game_count: 2,
          games: [
            { appid: 620, name: 'Portal 2', playtime_forever: 0, img_icon_url: 'abc' },
            { appid: 1145360, name: 'Hades', playtime_forever: 4200, playtime_2weeks: 120, rtime_last_played: 1790000000, img_icon_url: 'def' }
          ]
        }
      })
    }
  }
})

const anonRes = await publicLibHandler({ httpMethod: 'GET', headers: {} })
assert(JSON.parse(anonRes.body).authenticated === false, 'anonymous call should return authenticated=false')

const libRes = await publicLibHandler({ httpMethod: 'GET', headers: { host: 'gamediscoverytool.com', 'x-forwarded-proto': 'https', Cookie: cookiePair } })
const libBody = JSON.parse(libRes.body)
assert(libBody.authenticated === true && libBody.libraryPrivate === false, 'authenticated public library failed')
assert(libRes.headers['Cache-Control'] === 'no-store', `library response must not be cached: ${libRes.headers['Cache-Control']}`)
assert((libRes.headers['Set-Cookie'] || '').includes('Max-Age=0'), `library handoff must clear cookie immediately: ${libRes.headers['Set-Cookie']}`)
assert(libBody.totalCount === 2 && libBody.unplayedCount === 1 && libBody.totalPlaytimeMinutes === 4200, 'library aggregates wrong')
assert(libBody.games[0].appId === 1145360 && libBody.ownedAppIds.includes(620), 'library sort or ownedAppIds wrong')
assert(libBody.wishlistPrivate === false && libBody.wishlistCount === 2 && libBody.wishlist[0].appId === 367520, 'wishlist parsing failed')

const privateLibHandler = createSteamLibraryHandler({
  env: testEnv,
  fetchImpl: async () => ({ ok: true, json: async () => ({ response: {} }) })
})
const privRes = await privateLibHandler({ httpMethod: 'GET', headers: { Cookie: cookiePair } })
const privBody = JSON.parse(privRes.body)
assert(privBody.libraryPrivate === true && privBody.wishlistPrivate === true, 'private Steam library/wishlist not detected')

// 5. Logout clears cookie
const logoutHandler = createSteamAuthLogoutHandler({ env: testEnv })
const logoutRes = await logoutHandler({ httpMethod: 'POST', headers: { host: 'gamediscoverytool.com', 'x-forwarded-proto': 'https' } })
assert(logoutRes.statusCode === 200 && logoutRes.headers['Set-Cookie'].includes('Max-Age=0'), 'logout did not clear cookie')

// 6. Expired session rejected
const expiredToken = signSession({ steamId: '76561198000000001', exp: Math.floor(Date.now() / 1000) - 10 }, testEnv)
assert(verifySession(expiredToken, testEnv) === null, 'expired session was accepted')

// 7. Steam Popular Upcoming parser & 3-tag combo handler
const sampleHtml = `
  <a href="https://store.steampowered.com/app/5007890/CHAINSPIRE/" data-ds-appid="5007890" data-ds-tagids="[122,4166,4026,1716]" class="search_result_row">
    <div class="search_capsule"><img src="https://shared.fastly.steamstatic.com/cap1.jpg"></div>
    <span class="title">CHAINSPIRE &amp; Co</span>
    <div class="search_released responsive_secondrow">Q1 2027</div>
  </a>
  <a href="https://store.steampowered.com/app/9999999/ADULT/" data-ds-appid="9999999" data-ds-descids="[3]" data-ds-tagids="[122,4166,4026]" class="search_result_row">
    <div class="search_capsule"><img src="https://shared.fastly.steamstatic.com/cap2.jpg"></div>
    <span class="title">Adult Only Title</span>
    <div class="search_released responsive_secondrow">2027</div>
  </a>
`
const parsedRows = parseSteamSearchRows(sampleHtml, { includeAdult: false })
assert(parsedRows.length === 1 && parsedRows[0].appId === 5007890 && parsedRows[0].name === 'CHAINSPIRE & Co' && parsedRows[0].releaseText === 'Q1 2027', 'upcoming HTML parser failed')

let searchFetchCount = 0
const upcomingHandler = createSteamUpcomingHandler({
  fetchImpl: async (url) => {
    if (String(url).includes('populartags')) {
      return {
        ok: true,
        json: async () => [
          { tagid: 122, name: 'RPG' },
          { tagid: 4166, name: 'Atmospheric' },
          { tagid: 4026, name: 'Difficult' },
          { tagid: 1716, name: 'Roguelike' },
          { tagid: 9, name: 'Strategy' }
        ]
      }
    }
    searchFetchCount += 1
    return { ok: true, json: async () => ({ total_count: 12, results_html: sampleHtml }) }
  }
})
// Cross-origin requests must be rejected
const crossOriginRes = await upcomingHandler({
  httpMethod: 'POST',
  headers: { host: 'gamediscoverytool.com', origin: 'https://evil.example' },
  body: JSON.stringify({ topTags: ['RPG', 'Atmospheric', 'Difficult', 'Roguelike', 'Strategy'] })
})
assert(crossOriginRes.statusCode === 403, `cross-origin upcoming request was not blocked: ${crossOriginRes.statusCode}`)

const upRes = await upcomingHandler({
  httpMethod: 'POST',
  headers: { host: 'gamediscoverytool.com', origin: 'https://gamediscoverytool.com' },
  body: JSON.stringify({ topTags: ['RPG', 'Atmospheric', 'Difficult', 'Roguelike', 'Strategy'] })
})
const upBody = JSON.parse(upRes.body)
assert(upRes.statusCode === 200 && upBody.combos.length === 10 && upBody.games.length === 1, 'upcoming handler failed')
assert(upBody.games[0].matchedTags.length === 5 && upBody.games[0].comboMatchCount === 10, `unexpected combo matches: ${JSON.stringify(upBody.games[0])}`)
assert(searchFetchCount === 10, `expected 10 Steam searches on cold cache, got ${searchFetchCount}`)

// Second identical call should hit the 30-min per-combo cache (0 additional Steam fetches!)
const upResCached = await upcomingHandler({
  httpMethod: 'POST',
  headers: { host: 'gamediscoverytool.com', origin: 'https://gamediscoverytool.com' },
  body: JSON.stringify({ topTags: ['RPG', 'Atmospheric', 'Difficult', 'Roguelike', 'Strategy'] })
})
assert(upResCached.statusCode === 200 && searchFetchCount === 10, `expected cached combos without extra Steam fetches, got ${searchFetchCount}`)

console.log('steam auth, library & upcoming smoke test passed!')
