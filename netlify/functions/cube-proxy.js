// Netlify Function: Server-side Cube.js proxy
// Keeps CUBEJS_API_URL and CUBEJS_AUTH_TOKEN out of the client bundle and
// enforces Free vs. Pro tier access rules in cubePolicy.js.

const { loadLocalEnv } = require('./lib/env')
const { resolveEntitlement, evaluateCubeQuery } = require('./lib/cubePolicy')

loadLocalEnv()

function getCubeConfig(env = process.env) {
  // Prefer server-only CUBEJS_* variables; fall back to VITE_CUBEJS_* so existing
  // Netlify environments keep working before variables are renamed.
  const apiUrl = (env.CUBEJS_API_URL || env.VITE_CUBEJS_API_URL || '').trim()
  const authToken = (env.CUBEJS_AUTH_TOKEN || env.VITE_CUBEJS_AUTH_TOKEN || '').trim()
  return { apiUrl, authToken }
}

function buildLoadUrl(apiUrl) {
  const trimmed = apiUrl.replace(/\/+$/, '')
  if (trimmed.endsWith('/load')) return trimmed
  if (trimmed.endsWith('/cubejs-api/v1')) return `${trimmed}/load`
  return `${trimmed}/cubejs-api/v1/load`
}

function createCubeProxyHandler({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  return async function handler(event) {
    if (event.httpMethod === 'OPTIONS') {
      return {
        statusCode: 204,
        headers: {
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Gdt-Key'
        },
        body: ''
      }
    }

    if (event.httpMethod !== 'POST') {
      return {
        statusCode: 405,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Method not allowed' })
      }
    }

    const { apiUrl, authToken } = getCubeConfig(env)
    if (!apiUrl || !authToken) {
      return {
        statusCode: 503,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error: 'Cube.js proxy is not configured. Set CUBEJS_API_URL and CUBEJS_AUTH_TOKEN.'
        })
      }
    }

    let parsed
    try {
      parsed = JSON.parse(event.body || '{}')
    } catch (_) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Invalid JSON body' })
      }
    }

    const entitlement = resolveEntitlement(event.headers || {}, env)
    const check = evaluateCubeQuery(parsed.query, entitlement)
    if (!check.allowed) {
      return {
        statusCode: check.statusCode || 403,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error: check.error,
          ...(check.code ? { code: check.code } : {})
        })
      }
    }

    const timeoutMs = parsed.analytics ? 25000 : 20000
    const loadUrl = buildLoadUrl(apiUrl)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const response = await fetchImpl(loadUrl, {
        method: 'POST',
        headers: {
          Authorization: authToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ query: check.query }),
        signal: controller.signal
      })

      const text = await response.text()
      return {
        statusCode: response.status || 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        },
        body: text || '{}'
      }
    } catch (error) {
      const isTimeout = error?.name === 'AbortError' || /timeout|aborted/i.test(error?.message || '')
      return {
        statusCode: isTimeout ? 200 : 502,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error: isTimeout ? 'Continue wait' : 'Upstream Cube.js request failed'
        })
      }
    } finally {
      clearTimeout(timer)
    }
  }
}

exports.handler = createCubeProxyHandler()
exports.createCubeProxyHandler = createCubeProxyHandler
exports.buildLoadUrl = buildLoadUrl
