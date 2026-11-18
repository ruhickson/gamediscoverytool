// Netlify Function: Signed storefront affiliate redirector
// Only invoked when an affiliate key is configured for a storefront AND ITAD
// returned an opaque isthereanydeal.com redirect link. Verifies the HMAC
// signature, resolves the upstream storefront Location, swaps in your partner
// parameter, and 302-redirects the user.

const { loadLocalEnv } = require('./lib/env')
const {
  findStorefront,
  decorateDirectStoreUrl,
  isAllowedDestinationHost,
  verifyRedirectParams
} = require('./lib/affiliate')

loadLocalEnv()

function readLocationHeader(headers) {
  if (!headers) return null
  if (typeof headers.get === 'function') {
    return headers.get('location') || headers.get('Location')
  }
  return headers.location || headers.Location || null
}

async function resolveItadHop(itadUrl, fetchImpl = globalThis.fetch) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  try {
    const response = await fetchImpl(itadUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal
    })
    const location = readLocationHeader(response?.headers)
    if (!location) return null
    return new URL(location, itadUrl).toString()
  } catch (_) {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function createDealRedirectHandler({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  return async function handler(event) {
    if (event.httpMethod !== 'GET' && event.httpMethod !== 'HEAD') {
      return {
        statusCode: 405,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Method not allowed' })
      }
    }

    const q = event.queryStringParameters || {}
    const targetUrl = q.u || ''
    const shopKey = q.shop || ''
    const appId = q.appId || ''
    const sig = q.sig || ''

    if (!targetUrl || !shopKey || !verifyRedirectParams({ targetUrl, shopKey, appId, sig }, env)) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Invalid or unsigned redirect link' })
      }
    }

    let parsedTarget
    try {
      parsedTarget = new URL(targetUrl)
    } catch (_) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Invalid target URL' })
      }
    }

    if (parsedTarget.protocol !== 'https:' || !isAllowedDestinationHost(parsedTarget.hostname)) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Destination host is not permitted' })
      }
    }

    const storefront = findStorefront({ shopName: shopKey, url: targetUrl })
    let finalUrl = targetUrl

    if (storefront && storefront.isPartnerConfigured(env)) {
      const resolved = await resolveItadHop(targetUrl, fetchImpl)
      if (resolved) {
        try {
          const parsedResolved = new URL(resolved)
          if (parsedResolved.protocol === 'https:' && isAllowedDestinationHost(parsedResolved.hostname)) {
            finalUrl = decorateDirectStoreUrl(resolved, storefront, env) || resolved
          }
        } catch (_) {
          // Keep safe original targetUrl
        }
      }
    }

    return {
      statusCode: 302,
      headers: {
        Location: finalUrl,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'strict-origin-when-cross-origin'
      },
      body: ''
    }
  }
}

exports.handler = createDealRedirectHandler()
exports.createDealRedirectHandler = createDealRedirectHandler
