// Netlify Function: Clears the Steam OpenID session cookie
const { loadLocalEnv } = require('./lib/env')
const { getRequestOrigin, buildClearSessionCookie } = require('./lib/steamAuth')

loadLocalEnv()

function createSteamAuthLogoutHandler({ env = process.env } = {}) {
  return async function handler(event) {
    if (event.httpMethod !== 'POST' && event.httpMethod !== 'GET') {
      return {
        statusCode: 405,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Method not allowed' })
      }
    }

    const origin = getRequestOrigin(event, env)
    const isHttps = origin.startsWith('https://')

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': buildClearSessionCookie({ secure: isHttps }),
        'Cache-Control': 'no-store'
      },
      body: JSON.stringify({ ok: true })
    }
  }
}

exports.handler = createSteamAuthLogoutHandler()
exports.createSteamAuthLogoutHandler = createSteamAuthLogoutHandler
