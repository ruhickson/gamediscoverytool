// Netlify Function: Reads one-time Steam OpenID handoff cookie, returns library directly to browser, and immediately clears the cookie.
// Zero user or library data is stored on the server.
const { loadLocalEnv } = require('./lib/env')
const {
  getRequestOrigin,
  readSessionFromEvent,
  buildClearSessionCookie,
  fetchSteamOwnedGames,
  fetchSteamWishlist
} = require('./lib/steamAuth')

loadLocalEnv()

function createSteamLibraryHandler({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  return async function handler(event) {
    if (event.httpMethod !== 'GET') {
      return {
        statusCode: 405,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Method not allowed' })
      }
    }

    const session = readSessionFromEvent(event, env)
    if (!session) {
      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        },
        body: JSON.stringify({
          authenticated: false,
          user: null,
          libraryPrivate: false,
          totalCount: 0,
          totalPlaytimeMinutes: 0,
          unplayedCount: 0,
          ownedAppIds: [],
          games: [],
          wishlistPrivate: false,
          wishlistCount: 0,
          wishlist: []
        })
      }
    }

    const origin = getRequestOrigin(event, env)
    const isHttps = origin.startsWith('https://')

    try {
      const [library, wishlistData] = await Promise.all([
        fetchSteamOwnedGames(session.steamId, { env, fetchImpl }),
        fetchSteamWishlist(session.steamId, { fetchImpl })
      ])
      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'Set-Cookie': buildClearSessionCookie({ secure: isHttps })
        },
        body: JSON.stringify({
          authenticated: true,
          user: {
            steamId: session.steamId,
            personaName: session.personaName,
            avatar: session.avatar,
            profileUrl: session.profileUrl
          },
          ...library,
          ...wishlistData
        })
      }
    } catch (error) {
      console.error('Steam library fetch error:', error)
      return {
        statusCode: error.statusCode || 502,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        },
        body: JSON.stringify({
          authenticated: true,
          user: {
            steamId: session.steamId,
            personaName: session.personaName,
            avatar: session.avatar,
            profileUrl: session.profileUrl
          },
          error: error.message || 'Could not fetch Steam library right now.'
        })
      }
    }
  }
}

exports.handler = createSteamLibraryHandler()
exports.createSteamLibraryHandler = createSteamLibraryHandler
