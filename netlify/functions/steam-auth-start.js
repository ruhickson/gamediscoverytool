// Netlify Function: Starts Steam OpenID 2.0 Sign-In flow with a short-lived CSRF nonce cookie
const { loadLocalEnv } = require('./lib/env')
const {
  getRequestOrigin,
  buildSteamOpenIdUrl,
  sanitizeReturnTo,
  generateAuthNonce,
  buildNonceCookie
} = require('./lib/steamAuth')

loadLocalEnv()

function createSteamAuthStartHandler({ env = process.env } = {}) {
  return async function handler(event) {
    if (event.httpMethod !== 'GET' && event.httpMethod !== 'HEAD') {
      return {
        statusCode: 405,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Method not allowed' })
      }
    }

    const origin = getRequestOrigin(event, env)
    const isHttps = origin.startsWith('https://')
    const returnTo = sanitizeReturnTo(event.queryStringParameters?.returnTo, '/library')
    const nonce = generateAuthNonce()
    const redirectUrl = buildSteamOpenIdUrl({ origin, returnTo, nonce })

    return {
      statusCode: 302,
      headers: {
        Location: redirectUrl,
        'Set-Cookie': buildNonceCookie(nonce, { secure: isHttps }),
        'Cache-Control': 'no-store'
      },
      body: ''
    }
  }
}

exports.handler = createSteamAuthStartHandler()
exports.createSteamAuthStartHandler = createSteamAuthStartHandler
