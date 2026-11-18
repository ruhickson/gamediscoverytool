// Storefront Affiliate & Steam UTM Attribution Engine
//
// Principles:
// 1. Player-first: NEVER pick a more expensive deal for an affiliate cut.
//    Only prefer an affiliated storefront when tied at the exact lowest price.
// 2. Zero extra hops until configured: if no affiliate env var is set for a
//    winning shop, return the direct/ITAD URL untouched.
// 3. Open-redirect safe: any opaque ITAD redirect routed through deal-redirect
//    is HMAC-signed and domain-allowlisted.

const crypto = require('crypto')

const DEFAULT_UTM_SOURCE = 'gamediscoverytool'

// Canonical storefront definitions and how partner attribution is attached.
const STOREFRONTS = [
  {
    key: 'steam',
    matchShop: /\bsteam\b/i,
    hosts: ['store.steampowered.com', 'steampowered.com'],
    isPartnerConfigured: () => false // Steam uses Steamworks UTM attribution rather than affiliate cuts
  },
  {
    key: 'humble',
    matchShop: /\bhumble\b/i,
    hosts: ['humblebundle.com', 'www.humblebundle.com'],
    stripParams: ['partner', 'Ch', 'charity'],
    isPartnerConfigured: (env) => Boolean(env.AFFILIATE_HUMBLE_PARTNER || env.AFFILIATE_HUMBLE_TEMPLATE),
    decorateDirect: (urlObj, env) => {
      if (env.AFFILIATE_HUMBLE_TEMPLATE) {
        return applyTemplate(env.AFFILIATE_HUMBLE_TEMPLATE, urlObj.toString())
      }
      urlObj.searchParams.set('partner', env.AFFILIATE_HUMBLE_PARTNER)
      return urlObj.toString()
    }
  },
  {
    key: 'gog',
    matchShop: /\bgog\b/i,
    hosts: ['gog.com', 'www.gog.com'],
    stripParams: ['pp', 'utm_source', 'utm_medium', 'utm_campaign'],
    isPartnerConfigured: (env) => Boolean(env.AFFILIATE_GOG_PP || env.AFFILIATE_GOG_TEMPLATE),
    decorateDirect: (urlObj, env) => {
      if (env.AFFILIATE_GOG_TEMPLATE) {
        return applyTemplate(env.AFFILIATE_GOG_TEMPLATE, urlObj.toString())
      }
      urlObj.searchParams.set('pp', env.AFFILIATE_GOG_PP)
      return urlObj.toString()
    }
  },
  {
    key: 'fanatical',
    matchShop: /\bfanatical\b/i,
    hosts: ['fanatical.com', 'www.fanatical.com'],
    stripParams: ['aff_track', 'ref', 'utm_source', 'utm_medium'],
    isPartnerConfigured: (env) => Boolean(env.AFFILIATE_FANATICAL_REF || env.AFFILIATE_FANATICAL_TEMPLATE),
    decorateDirect: (urlObj, env) => {
      if (env.AFFILIATE_FANATICAL_TEMPLATE) {
        return applyTemplate(env.AFFILIATE_FANATICAL_TEMPLATE, urlObj.toString())
      }
      urlObj.searchParams.set('aff_track', env.AFFILIATE_FANATICAL_REF)
      return urlObj.toString()
    }
  },
  {
    key: 'greenmangaming',
    matchShop: /\bgreen\s*man\s*gaming\b|\bgmg\b/i,
    hosts: ['greenmangaming.com', 'www.greenmangaming.com'],
    stripParams: ['utm_source', 'utm_medium', 'utm_campaign', 'irclickid', 'irgwc'],
    isPartnerConfigured: (env) => Boolean(env.AFFILIATE_GMG_TEMPLATE || env.AFFILIATE_GMG_REF),
    decorateDirect: (urlObj, env) => {
      if (env.AFFILIATE_GMG_TEMPLATE) {
        return applyTemplate(env.AFFILIATE_GMG_TEMPLATE, urlObj.toString())
      }
      urlObj.searchParams.set('affsrc', env.AFFILIATE_GMG_REF)
      return urlObj.toString()
    }
  },
  {
    key: 'gamesplanet',
    matchShop: /\bgamesplanet\b/i,
    hosts: [
      'gamesplanet.com',
      'us.gamesplanet.com',
      'uk.gamesplanet.com',
      'de.gamesplanet.com',
      'fr.gamesplanet.com'
    ],
    stripParams: ['ref'],
    isPartnerConfigured: (env) => Boolean(env.AFFILIATE_GAMESPLANET_REF || env.AFFILIATE_GAMESPLANET_TEMPLATE),
    decorateDirect: (urlObj, env) => {
      if (env.AFFILIATE_GAMESPLANET_TEMPLATE) {
        return applyTemplate(env.AFFILIATE_GAMESPLANET_TEMPLATE, urlObj.toString())
      }
      urlObj.searchParams.set('ref', env.AFFILIATE_GAMESPLANET_REF)
      return urlObj.toString()
    }
  },
  {
    key: 'epic',
    matchShop: /\bepic\b/i,
    hosts: ['store.epicgames.com', 'epicgames.com', 'www.epicgames.com'],
    stripParams: ['epic_creator_id', 'epic_affiliate'],
    isPartnerConfigured: (env) => Boolean(env.AFFILIATE_EPIC_CREATOR_TAG || env.AFFILIATE_EPIC_TEMPLATE),
    decorateDirect: (urlObj, env) => {
      if (env.AFFILIATE_EPIC_TEMPLATE) {
        return applyTemplate(env.AFFILIATE_EPIC_TEMPLATE, urlObj.toString())
      }
      urlObj.searchParams.set('epic_creator_id', env.AFFILIATE_EPIC_CREATOR_TAG)
      return urlObj.toString()
    }
  }
]

const ALLOWED_REDIRECT_HOSTS = [
  'isthereanydeal.com',
  'humblebundle.com',
  'gog.com',
  'fanatical.com',
  'greenmangaming.com',
  'gamesplanet.com',
  'epicgames.com',
  'steampowered.com',
  'itch.io'
]

function applyTemplate(template, targetUrl) {
  return String(template)
    .replace(/\{encodedUrl\}/g, encodeURIComponent(targetUrl))
    .replace(/\{url\}/g, targetUrl)
}

function hostMatches(hostname, candidates) {
  const clean = String(hostname || '').toLowerCase().replace(/^www\./, '')
  return candidates.some((candidate) => {
    const c = candidate.toLowerCase().replace(/^www\./, '')
    return clean === c || clean.endsWith(`.${c}`)
  })
}

function isAllowedDestinationHost(hostname) {
  return hostMatches(hostname, ALLOWED_REDIRECT_HOSTS)
}

function findStorefront({ shopName = '', url = '' } = {}) {
  let parsed = null
  try {
    if (url) parsed = new URL(url)
  } catch (_) {
    parsed = null
  }
  if (parsed) {
    const byHost = STOREFRONTS.find((s) => hostMatches(parsed.hostname, s.hosts))
    if (byHost) return byHost
  }
  if (shopName) {
    const byName = STOREFRONTS.find((s) => s.matchShop.test(shopName))
    if (byName) return byName
  }
  return null
}

function dealPriceCents(deal) {
  if (Number.isFinite(deal?.price?.amountInt)) return Math.round(deal.price.amountInt)
  if (Number.isFinite(deal?.price?.amount)) return Math.round(deal.price.amount * 100)
  return Number.POSITIVE_INFINITY
}

/**
 * Player-first deal selector:
 * 1. Strictly lowest price in cents wins.
 * 2. When tied at the exact same lowest price, prefer a partner-configured shop.
 */
function selectBestDeal(deals, env = process.env) {
  if (!Array.isArray(deals) || deals.length === 0) return null
  const ranked = [...deals].sort((a, b) => {
    const diff = dealPriceCents(a) - dealPriceCents(b)
    if (diff !== 0) return diff
    const storeA = findStorefront({ shopName: a?.shop?.name, url: a?.url })
    const storeB = findStorefront({ shopName: b?.shop?.name, url: b?.url })
    const partnerA = storeA?.isPartnerConfigured(env) ? 1 : 0
    const partnerB = storeB?.isPartnerConfigured(env) ? 1 : 0
    return partnerB - partnerA
  })
  return ranked[0]
}

function buildSteamUtmUrl(appId, { surface = 'deal', medium = 'referral', env = process.env } = {}) {
  const id = Number(appId)
  if (!Number.isFinite(id) || id <= 0) return null
  const utmSource = (env.UTM_SOURCE || env.VITE_UTM_SOURCE || DEFAULT_UTM_SOURCE).trim()
  const url = new URL(`https://store.steampowered.com/app/${Math.round(id)}/`)
  url.searchParams.set('utm_source', utmSource)
  url.searchParams.set('utm_medium', medium)
  url.searchParams.set('utm_campaign', surface)
  return url.toString()
}

function getSigningSecret(env = process.env) {
  return (env.AFFILIATE_REDIRECT_SECRET || env.ITAD_SECRET || '').trim()
}

function signRedirectParams({ targetUrl, shopKey, appId = '' }, env = process.env) {
  const secret = getSigningSecret(env)
  if (!secret) return null
  const payload = `${shopKey}|${appId || ''}|${targetUrl}`
  return crypto.createHmac('sha256', secret).update(payload).digest('hex').slice(0, 32)
}

function verifyRedirectParams({ targetUrl, shopKey, appId = '', sig = '' }, env = process.env) {
  const expected = signRedirectParams({ targetUrl, shopKey, appId }, env)
  if (!expected || !sig) return false
  const a = Buffer.from(String(sig))
  const b = Buffer.from(String(expected))
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function decorateDirectStoreUrl(rawUrl, storefront, env = process.env) {
  let urlObj
  try {
    urlObj = new URL(rawUrl)
  } catch (_) {
    return null
  }
  if (!hostMatches(urlObj.hostname, storefront.hosts)) return null
  for (const param of storefront.stripParams || []) {
    urlObj.searchParams.delete(param)
  }
  return storefront.decorateDirect(urlObj, env)
}

/**
 * Decorates a deal URL with affiliate tags or Steamworks UTMs.
 * Returns { url, affiliated, storefront }.
 */
function decorateDealUrl({
  url,
  shopName = '',
  gameId = '',
  appId = null,
  surface = 'deal',
  env = process.env
} = {}) {
  const fallback = gameId
    ? `https://isthereanydeal.com/game/${gameId}/info/`
    : 'https://isthereanydeal.com/'
  const rawUrl = url || fallback
  const storefront = findStorefront({ shopName, url: rawUrl })

  // Steam deal: point straight at Steam with UTM attribution if appId is known
  if (storefront?.key === 'steam') {
    const directSteam = buildSteamUtmUrl(appId, { surface, env })
    if (directSteam) {
      return { url: directSteam, affiliated: false, storefront: 'steam' }
    }
    try {
      const parsed = new URL(rawUrl)
      if (hostMatches(parsed.hostname, storefront.hosts)) {
        const utmSource = (env.UTM_SOURCE || env.VITE_UTM_SOURCE || DEFAULT_UTM_SOURCE).trim()
        parsed.searchParams.set('utm_source', utmSource)
        parsed.searchParams.set('utm_medium', 'referral')
        parsed.searchParams.set('utm_campaign', surface)
        return { url: parsed.toString(), affiliated: false, storefront: 'steam' }
      }
    } catch (_) {
      // Fall through
    }
  }

  // Partner storefront with an active affiliate configuration
  if (storefront && storefront.isPartnerConfigured(env)) {
    const directDecorated = decorateDirectStoreUrl(rawUrl, storefront, env)
    if (directDecorated) {
      return { url: directDecorated, affiliated: true, storefront: storefront.key }
    }

    // Opaque ITAD hop (e.g. https://isthereanydeal.com/r/...) -> route via signed deal-redirect
    try {
      const parsed = new URL(rawUrl)
      if (hostMatches(parsed.hostname, ['isthereanydeal.com'])) {
        const sig = signRedirectParams({ targetUrl: rawUrl, shopKey: storefront.key, appId }, env)
        if (sig) {
          const params = new URLSearchParams({
            u: rawUrl,
            shop: storefront.key,
            ...(appId ? { appId: String(appId) } : {}),
            sig
          })
          return {
            url: `/.netlify/functions/deal-redirect?${params.toString()}`,
            affiliated: true,
            storefront: storefront.key
          }
        }
      }
    } catch (_) {
      // Fall through to clean URL
    }
  }

  return {
    url: rawUrl,
    affiliated: false,
    storefront: storefront?.key || null
  }
}

module.exports = {
  STOREFRONTS,
  selectBestDeal,
  buildSteamUtmUrl,
  decorateDealUrl,
  decorateDirectStoreUrl,
  findStorefront,
  isAllowedDestinationHost,
  signRedirectParams,
  verifyRedirectParams
}

