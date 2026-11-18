import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { readFileSync } from 'node:fs'
import { getSteamStoreUrl, getOutboundDealUrl } from '../src/services/outboundLinks.js'
import { linkDetails } from '../src/services/analytics.js'
import { TIERS, FEATURES, canAccessFeature } from '../src/services/entitlements.js'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const { resolveEntitlement, evaluateCubeQuery } = require(join(root, 'netlify/functions/lib/cubePolicy.js'))
const { createCubeProxyHandler } = require(join(root, 'netlify/functions/cube-proxy.js'))
const {
  selectBestDeal,
  decorateDealUrl,
  verifyRedirectParams
} = require(join(root, 'netlify/functions/lib/affiliate.js'))
const { createDealRedirectHandler } = require(join(root, 'netlify/functions/deal-redirect.js'))

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

// 1. Client bundle safety check: cubeService.js must not reference VITE_CUBEJS_AUTH_TOKEN
const cubeServiceSource = readFileSync(join(root, 'src/services/cubeService.js'), 'utf8')
assert(!cubeServiceSource.includes('VITE_CUBEJS_AUTH_TOKEN'), 'cubeService.js still references VITE_CUBEJS_AUTH_TOKEN')
assert(!cubeServiceSource.includes('VITE_CUBEJS_API_URL'), 'cubeService.js still references VITE_CUBEJS_API_URL')

// 2. Cube.js policy & server proxy tests
const testEnv = {
  CUBEJS_API_URL: 'https://warehouse.example.cubecloudapp.dev/cubejs-api/v1',
  CUBEJS_AUTH_TOKEN: 'server-only-cube-secret',
  PRO_API_KEYS: 'pro_live_key_123, pro_partner_456',
  AFFILIATE_HUMBLE_PARTNER: 'gdtpartner',
  AFFILIATE_GOG_PP: 'goghash999',
  AFFILIATE_REDIRECT_SECRET: 'hmac-signing-secret-xyz',
  UTM_SOURCE: 'gamediscoverytool'
}

assert(resolveEntitlement({}, testEnv).tier === 'free', 'anonymous caller should default to free tier')
assert(
  resolveEntitlement({ Authorization: 'Bearer pro_live_key_123' }, testEnv).tier === 'pro',
  'valid PRO_API_KEYS bearer token should resolve to pro tier'
)

const freeDiscoveryCheck = evaluateCubeQuery({
  dimensions: ['Games.name', 'Games.appId', 'Games.releaseDate'],
  measures: ['Games.totalReviewsValue'],
  filters: [{ member: 'GameTags.tag', operator: 'equals', values: ['Roguelike'] }],
  order: [['Games.totalReviewsValue', 'desc']],
  limit: 100
}, { tier: 'free' })
assert(freeDiscoveryCheck.allowed, 'free discovery query was blocked')

const freePriceHistoryCheck = evaluateCubeQuery({
  dimensions: ['PriceHistory.appId', 'PriceHistory.price'],
  limit: 50
}, { tier: 'free' })
assert(!freePriceHistoryCheck.allowed && freePriceHistoryCheck.code === 'PRO_REQUIRED', 'PriceHistory should be gated for free callers')

const proPriceHistoryCheck = evaluateCubeQuery({
  dimensions: ['PriceHistory.appId', 'PriceHistory.price'],
  limit: 100000
}, { tier: 'pro' })
assert(proPriceHistoryCheck.allowed, 'Pro caller should be allowed to query PriceHistory and >50k rows')

let forwardedCall = null
const proxyHandler = createCubeProxyHandler({
  env: testEnv,
  fetchImpl: async (url, options) => {
    forwardedCall = { url, options }
    return {
      status: 200,
      text: async () => JSON.stringify({ data: [{ 'Games.name': 'Hades', 'Games.appId': 1145360 }] })
    }
  }
})

const proxyRes = await proxyHandler({
  httpMethod: 'POST',
  headers: {},
  body: JSON.stringify({
    query: { dimensions: ['Games.name', 'Games.appId'], limit: 5 }
  })
})
assert(proxyRes.statusCode === 200, `expected 200 from cube-proxy, got ${proxyRes.statusCode}`)
assert(forwardedCall.url === 'https://warehouse.example.cubecloudapp.dev/cubejs-api/v1/load', `unexpected upstream URL: ${forwardedCall.url}`)
assert(forwardedCall.options.headers.Authorization === 'server-only-cube-secret', 'server secret was not attached upstream')

const blockedRes = await proxyHandler({
  httpMethod: 'POST',
  headers: {},
  body: JSON.stringify({
    query: { dimensions: ['PriceHistory.appId'], limit: 10 }
  })
})
assert(blockedRes.statusCode === 403, `expected 403 for unauthenticated PriceHistory query, got ${blockedRes.statusCode}`)

// 3. Player-first deal selection & affiliate decoration tests
const cheaperUnpartnered = selectBestDeal([
  { shop: { name: 'Humble Store' }, price: { amount: 14.99, amountInt: 1499 }, url: 'https://www.humblebundle.com/store/hades' },
  { shop: { name: 'Fanatical' }, price: { amount: 11.99, amountInt: 1199 }, url: 'https://www.fanatical.com/en/game/hades' }
], testEnv)
assert(cheaperUnpartnered.shop.name === 'Fanatical', 'player-first rule violated: must never pick a pricier deal for an affiliate cut')

const tiedPartnered = selectBestDeal([
  { shop: { name: 'Fanatical' }, price: { amount: 12.49, amountInt: 1249 }, url: 'https://www.fanatical.com/en/game/hades' },
  { shop: { name: 'Humble Store' }, price: { amount: 12.49, amountInt: 1249 }, url: 'https://www.humblebundle.com/store/hades' }
], testEnv)
assert(tiedPartnered.shop.name === 'Humble Store', 'on an exact price tie, partner-configured shop should win')

const directHumble = decorateDealUrl({
  url: 'https://www.humblebundle.com/store/hades?partner=itad',
  shopName: 'Humble Store',
  gameId: '018d937f-1234',
  appId: 1145360,
  surface: 'finder',
  env: testEnv
})
assert(directHumble.affiliated === true, 'direct Humble deal should be marked affiliated')
assert(directHumble.url === 'https://www.humblebundle.com/store/hades?partner=gdtpartner', `unexpected Humble URL: ${directHumble.url}`)

const steamBestDeal = decorateDealUrl({
  url: 'https://isthereanydeal.com/r/steam-hop',
  shopName: 'Steam',
  gameId: '018d937f-1234',
  appId: 1145360,
  surface: 'finder',
  env: testEnv
})
assert(
  steamBestDeal.url === 'https://store.steampowered.com/app/1145360/?utm_source=gamediscoverytool&utm_medium=referral&utm_campaign=finder',
  `Steam deal with known appId should link straight to Steam with UTMs, got: ${steamBestDeal.url}`
)

const unpartneredOpaque = decorateDealUrl({
  url: 'https://isthereanydeal.com/r/fanatical-hop',
  shopName: 'Fanatical',
  gameId: '018d937f-1234',
  env: testEnv // Fanatical key is NOT set in testEnv
})
assert(unpartneredOpaque.url === 'https://isthereanydeal.com/r/fanatical-hop', 'unconfigured shop must not add a redirect hop')
assert(unpartneredOpaque.affiliated === false, 'unconfigured shop must report affiliated=false')

const partneredOpaque = decorateDealUrl({
  url: 'https://isthereanydeal.com/r/gog-hop',
  shopName: 'GOG',
  gameId: '018d937f-1234',
  appId: 1145360,
  env: testEnv
})
assert(partneredOpaque.url.startsWith('/.netlify/functions/deal-redirect?'), 'configured shop with opaque ITAD URL should use signed deal-redirect')
assert(partneredOpaque.affiliated === true, 'signed redirect should report affiliated=true')

// 4. Signed deal-redirect verification & open-redirect protection
const redirectUrlObj = new URL(partneredOpaque.url, 'https://gamediscoverytool.com')
const queryParams = Object.fromEntries(redirectUrlObj.searchParams.entries())
assert(
  verifyRedirectParams({
    targetUrl: queryParams.u,
    shopKey: queryParams.shop,
    appId: queryParams.appId,
    sig: queryParams.sig
  }, testEnv),
  'valid redirect signature failed verification'
)

const redirectHandler = createDealRedirectHandler({
  env: testEnv,
  fetchImpl: async () => ({
    status: 302,
    headers: new Headers({ location: 'https://www.gog.com/en/game/hades?pp=someone_elses_tag' })
  })
})

const validHop = await redirectHandler({
  httpMethod: 'GET',
  queryStringParameters: queryParams
})
assert(validHop.statusCode === 302, `expected 302 from deal-redirect, got ${validHop.statusCode}`)
assert(
  validHop.headers.Location === 'https://www.gog.com/en/game/hades?pp=goghash999',
  `expected GOG tag swap, got ${validHop.headers.Location}`
)

const tamperedHop = await redirectHandler({
  httpMethod: 'GET',
  queryStringParameters: { ...queryParams, u: 'https://evil.example.com/phish' }
})
assert(tamperedHop.statusCode === 400, 'tampered redirect URL must be rejected with 400')

// 5. Frontend outbound links, analytics attribution, and free-first entitlements
const steamFinderUrl = getSteamStoreUrl(1145360, { surface: 'finder' })
assert(
  steamFinderUrl === 'https://store.steampowered.com/app/1145360/?utm_source=gamediscoverytool&utm_medium=referral&utm_campaign=finder',
  `unexpected getSteamStoreUrl output: ${steamFinderUrl}`
)
assert(
  getOutboundDealUrl({ dealUrl: '', gameName: 'Disco Elysium' }) === 'https://isthereanydeal.com/game/disco-elysium/info/',
  'fallback ITAD URL failed'
)

const steamDetails = linkDetails(steamFinderUrl, 'https://gamediscoverytool.com')
assert(steamDetails.destination === 'steam' && steamDetails.appId === 1145360, 'Steam destination broken')
assert(steamDetails.utmSource === 'gamediscoverytool' && steamDetails.utmCampaign === 'finder', 'Steam UTM analytics fields missing')

const redirectDetails = linkDetails(partneredOpaque.url, 'https://gamediscoverytool.com')
assert(redirectDetails.destination === 'affiliate' && redirectDetails.shop === 'gog' && redirectDetails.affiliated === true, 'affiliate redirect analytics fields missing')

const directStoreDetails = linkDetails(directHumble.url, 'https://gamediscoverytool.com')
assert(directStoreDetails.destination === 'storefront' && directStoreDetails.shop === 'humble' && directStoreDetails.affiliated === true, 'direct storefront analytics fields missing')

assert(canAccessFeature(FEATURES.GAME_DISCOVERY) === true, 'player discovery must remain free')
assert(canAccessFeature(FEATURES.DIIIG) === true, 'DIIIG must remain free')
assert(canAccessFeature(FEATURES.FULL_CSV_EXPORT) === false, 'Pro CSV export should default to false on anonymous tier')
assert(TIERS.PRO === 'pro', 'PRO tier constant missing')

console.log('monetisation & security groundwork smoke test passed!')
