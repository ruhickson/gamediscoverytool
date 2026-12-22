import { reactive } from 'vue'
import { track } from './analytics'

const LEGACY_CACHE_KEYS = ['gdt_steam_library_cache_v1', 'gdt_steam_library_cache_v2']

// Strictly volatile in-memory state only — zero localStorage, zero sessionStorage, zero server DB.
export const steamState = reactive({
  loading: false,
  loaded: false,
  authenticated: false,
  user: null,
  libraryPrivate: false,
  totalCount: 0,
  totalPlaytimeMinutes: 0,
  unplayedCount: 0,
  games: [],
  ownedAppIds: new Set(),
  wishlistPrivate: false,
  wishlistCount: 0,
  wishlist: [],
  summaryReported: false,
  error: ''
})

let inFlight = null
let unloadHookInstalled = false

export function bucketCount(n) {
  const count = Number(n) || 0
  if (count <= 0) return '0'
  if (count <= 25) return '1-25'
  if (count <= 100) return '26-100'
  if (count <= 250) return '101-250'
  if (count <= 500) return '251-500'
  if (count <= 1000) return '501-1000'
  return '1000+'
}

function purgeBrowserStorage() {
  if (typeof window === 'undefined') return
  for (const key of LEGACY_CACHE_KEYS) {
    try {
      window.sessionStorage.removeItem(key)
    } catch {
      // Ignore storage access errors
    }
    try {
      window.localStorage.removeItem(key)
    } catch {
      // Ignore storage access errors
    }
  }
}

function clearAuthQueryParams() {
  if (typeof window === 'undefined' || !window.history?.replaceState) return
  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('steam') && !url.searchParams.has('steam_error')) return
    url.searchParams.delete('steam')
    url.searchParams.delete('steam_error')
    const clean = `${url.pathname}${url.search}${url.hash}`
    window.history.replaceState(window.history.state, '', clean)
  } catch {
    // Ignore history errors
  }
}

function applyPayload(data) {
  const authed = Boolean(data?.authenticated)
  steamState.authenticated = authed
  steamState.user = authed ? (data?.user || null) : null
  steamState.libraryPrivate = authed ? Boolean(data?.libraryPrivate) : false
  steamState.totalCount = authed ? (Number(data?.totalCount) || 0) : 0
  steamState.totalPlaytimeMinutes = authed ? (Number(data?.totalPlaytimeMinutes) || 0) : 0
  steamState.unplayedCount = authed ? (Number(data?.unplayedCount) || 0) : 0
  steamState.games = authed && Array.isArray(data?.games) ? data.games : []
  steamState.ownedAppIds = new Set(
    authed
      ? (Array.isArray(data?.ownedAppIds) ? data.ownedAppIds : steamState.games.map((g) => g.appId))
          .map(Number)
          .filter(Number.isFinite)
      : []
  )
  steamState.wishlistPrivate = authed ? Boolean(data?.wishlistPrivate) : false
  steamState.wishlistCount = authed ? (Number(data?.wishlistCount) || 0) : 0
  steamState.wishlist = authed && Array.isArray(data?.wishlist) ? data.wishlist : []
  steamState.summaryReported = false
  steamState.error = data?.error || ''
  steamState.loaded = true
}

export function clearSteamDataLocal() {
  purgeBrowserStorage()
  applyPayload({
    authenticated: false,
    user: null,
    games: [],
    ownedAppIds: [],
    wishlist: [],
    wishlistCount: 0
  })
}

function installUnloadCleanup() {
  if (unloadHookInstalled || typeof window === 'undefined') return
  unloadHookInstalled = true
  window.addEventListener('pagehide', () => {
    const wasActive = steamState.authenticated || steamState.loading
    clearSteamDataLocal()
    if (wasActive && typeof navigator !== 'undefined' && navigator.sendBeacon) {
      try {
        navigator.sendBeacon('/.netlify/functions/steam-auth-logout')
      } catch {
        // Ignore beacon errors on unload
      }
    }
  })
}

export async function initSteamSession({ force = false } = {}) {
  if (typeof window === 'undefined') return steamState
  purgeBrowserStorage()
  installUnloadCleanup()

  const params = new URLSearchParams(window.location.search)
  const justConnected = params.get('steam') === 'connected'
  const steamErr = params.get('steam_error')
  if (justConnected || steamErr) {
    clearAuthQueryParams()
  }
  if (steamErr) {
    steamState.error = steamErr
  }

  if (!force && !justConnected && steamState.loaded) {
    return steamState
  }

  if (inFlight && !force) return inFlight

  steamState.loading = true
  steamState.error = steamErr || ''

  inFlight = fetch('/.netlify/functions/steam-library', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  })
    .then(async (res) => {
      const data = await res.json().catch(() => null)
      if (!data) throw new Error(`Unexpected response (HTTP ${res.status})`)
      applyPayload(data)
      if (justConnected && data.authenticated) {
        track('steam_connected', {
          surface: 'steam_library',
          libraryPrivate: Boolean(data.libraryPrivate),
          wishlistPrivate: Boolean(data.wishlistPrivate),
          ownedGamesBucket: bucketCount(data.totalCount)
        }, 'site')
      }
      return steamState
    })
    .catch((err) => {
      // Keep UI functional when running pure Vite without Netlify Functions
      steamState.loaded = true
      if (!steamState.authenticated) {
        steamState.error = ''
      } else {
        steamState.error = err?.message || 'Could not reach Steam library service.'
      }
      return steamState
    })
    .finally(() => {
      steamState.loading = false
      inFlight = null
    })

  return inFlight
}

export function loginWithSteam(returnTo) {
  if (typeof window === 'undefined') return
  const raw = returnTo || window.location.pathname || '/library'
  const target = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/library'
  purgeBrowserStorage()
  track('steam_login_start', { surface: 'steam_library' }, 'site')
  window.location.href = `/.netlify/functions/steam-auth-start?returnTo=${encodeURIComponent(target)}`
}

export async function logoutSteam(reason = 'manual') {
  clearSteamDataLocal()
  try {
    await fetch('/.netlify/functions/steam-auth-logout', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store'
    })
  } catch {
    // Local volatile memory is already cleared
  }
  track('steam_logout', { surface: 'steam_library', reason }, 'site')
}

export function ownsGame(appId) {
  const num = Number(appId)
  if (!Number.isFinite(num)) return false
  return steamState.ownedAppIds.has(num)
}

export default {
  steamState,
  bucketCount,
  initSteamSession,
  loginWithSteam,
  logoutSteam,
  clearSteamDataLocal,
  ownsGame
}
