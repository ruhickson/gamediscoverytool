// Netlify Function: Verifies Steam OpenID 2.0 callback + CSRF nonce, loads profile, sets one-time HttpOnly handoff cookie
const { loadLocalEnv } = require('./lib/env')
const {
  getRequestOrigin,
  sanitizeReturnTo,
  appendQueryFlag,
  verifyAuthNonce,
  buildClearNonceCookie,
  verifySteamOpenId,
  fetchSteamProfile,
  signSession,
  buildSessionCookie
} = require('./lib/steamAuth')

loadLocalEnv()

function createSteamAuthCallbackHandler({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  return async function handler(event) {
    if (event.httpMethod !== 'GET') {
      return {
        statusCode: 405,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Method not allowed' })
      }
    }

    const origin = getRequestOrigin(event, env)
    const isHttps = origin.startsWith('https://')
    const q = event.queryStringParameters || {}
    const returnTo = sanitizeReturnTo(q.returnTo, '/library')
    const clearNonce = buildClearNonceCookie({ secure: isHttps })

    if (!verifyAuthNonce(event, q)) {
      return {
        statusCode: 302,
        headers: {
          Location: `${origin}${appendQueryFlag(returnTo, 'steam_error', 'Session check expired. Please try signing in again.')}`,
          'Set-Cookie': clearNonce,
          'Cache-Control': 'no-store'
        },
        body: ''
      }
    }

    try {
      const check = await verifySteamOpenId(q, { expectedOrigin: origin, fetchImpl })
      if (!check.valid || !check.steamId) {
        return {
          statusCode: 302,
          headers: {
            Location: `${origin}${appendQueryFlag(returnTo, 'steam_error', check.error || 'auth_failed')}`,
            'Set-Cookie': clearNonce,
            'Cache-Control': 'no-store'
          },
          body: ''
        }
      }

      const profile = await fetchSteamProfile(check.steamId, { env, fetchImpl })
      const token = signSession({
        steamId: profile.steamId,
        personaName: profile.personaName,
        avatar: profile.avatar,
        profileUrl: profile.profileUrl
      }, env)

      return {
        statusCode: 302,
        headers: {
          Location: `${origin}${appendQueryFlag(returnTo, 'steam', 'connected')}`,
          'Cache-Control': 'no-store'
        },
        multiValueHeaders: {
          'Set-Cookie': [
            buildSessionCookie(token, { secure: isHttps }),
            clearNonce
          ]
        },
        body: ''
      }
    } catch (error) {
      console.error('Steam OpenID callback error:', error)
      return {
        statusCode: 302,
        headers: {
          Location: `${origin}${appendQueryFlag(returnTo, 'steam_error', 'server_error')}`,
          'Set-Cookie': clearNonce,
          'Cache-Control': 'no-store'
        },
        body: ''
      }
    }
  }
}

exports.handler = createSteamAuthCallbackHandler()
exports.createSteamAuthCallbackHandler = createSteamAuthCallbackHandler
