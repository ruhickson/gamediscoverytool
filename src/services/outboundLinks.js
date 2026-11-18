// Central outbound URL builder for Steamworks UTM attribution and ITAD / partner deal links.
// Pure zero-dependency module so both Vite and bare Node smoke tests can import it directly.

const DEFAULT_UTM_SOURCE = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_UTM_SOURCE)
  ? String(import.meta.env.VITE_UTM_SOURCE).trim()
  : 'gamediscoverytool'

export function formatItadUrl(gameName) {
  if (!gameName) return 'https://isthereanydeal.com/'
  const sanitized = String(gameName)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
  return `https://isthereanydeal.com/game/${sanitized}/info/`
}

/**
 * Builds a Steam store URL tagged with UTM parameters so studios & publishers
 * see Game Discovery Tool directly inside their Steamworks Traffic Breakdown.
 */
export function getSteamStoreUrl(appId, { surface = 'site', medium = 'referral' } = {}) {
  const id = Number(appId)
  if (!Number.isFinite(id) || id <= 0) return 'https://store.steampowered.com/'
  const url = new URL(`https://store.steampowered.com/app/${Math.round(id)}/`)
  if (DEFAULT_UTM_SOURCE) {
    url.searchParams.set('utm_source', DEFAULT_UTM_SOURCE)
    if (medium) url.searchParams.set('utm_medium', medium)
    if (surface) url.searchParams.set('utm_campaign', surface)
  }
  return url.toString()
}

/**
 * Returns the decorated deal URL from ITAD/affiliate lookup if present,
 * otherwise falls back to the game's ITAD info page.
 */
export function getOutboundDealUrl({ dealUrl = '', gameName = '' } = {}) {
  if (dealUrl) return dealUrl
  return formatItadUrl(gameName)
}

export default {
  formatItadUrl,
  getSteamStoreUrl,
  getOutboundDealUrl
}
