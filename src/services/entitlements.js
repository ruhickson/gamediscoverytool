// Client-side entitlement & capability registry.
// Player discovery tools stay 100% free ('free' tier).
// B2B deep analytics, PriceHistory queries, and bulk CSV/JSON exports map to 'pro';
// optional reader/community perks map to 'supporter'.

const TOKEN_STORAGE_KEY = 'gdt_access_token'
const TIER_STORAGE_KEY = 'gdt_access_tier'

export const TIERS = Object.freeze({
  FREE: 'free',
  SUPPORTER: 'supporter',
  PRO: 'pro'
})

export const FEATURES = Object.freeze({
  // Always free for players
  GAME_DISCOVERY: TIERS.FREE,
  DIIIG: TIERS.FREE,
  RECOMMENDER: TIERS.FREE,
  PUBLIC_TRENDS: TIERS.FREE,

  // Supporter perks
  SUPPORTER_BADGE: TIERS.SUPPORTER,
  EARLY_ESSAYS: TIERS.SUPPORTER,

  // B2B / Industry Pro features
  FULL_CSV_EXPORT: TIERS.PRO,
  PRICE_HISTORY_ANALYTICS: TIERS.PRO,
  COMP_SET_BENCHMARKS: TIERS.PRO,
  BULK_API_ACCESS: TIERS.PRO
})

const TIER_RANK = {
  [TIERS.FREE]: 0,
  [TIERS.SUPPORTER]: 1,
  [TIERS.PRO]: 2
}

function browserStorage() {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage || null
  } catch {
    return null
  }
}

export function getCurrentTier() {
  const storage = browserStorage()
  if (!storage) return TIERS.FREE
  const stored = storage.getItem(TIER_STORAGE_KEY)
  if (stored === TIERS.PRO || stored === TIERS.SUPPORTER) return stored
  return TIERS.FREE
}

export function getAccessToken() {
  const storage = browserStorage()
  if (!storage) return ''
  return storage.getItem(TOKEN_STORAGE_KEY) || ''
}

export function setEntitlementSession({ token = '', tier = TIERS.FREE } = {}) {
  const storage = browserStorage()
  if (!storage) return
  if (token) {
    storage.setItem(TOKEN_STORAGE_KEY, token)
  } else {
    storage.removeItem(TOKEN_STORAGE_KEY)
  }
  const cleanTier = TIER_RANK[tier] != null ? tier : TIERS.FREE
  if (cleanTier === TIERS.FREE) {
    storage.removeItem(TIER_STORAGE_KEY)
  } else {
    storage.setItem(TIER_STORAGE_KEY, cleanTier)
  }
}

export function canAccessFeature(feature) {
  const required = FEATURES[feature] || feature || TIERS.FREE
  const currentRank = TIER_RANK[getCurrentTier()] ?? 0
  const requiredRank = TIER_RANK[required] ?? 0
  return currentRank >= requiredRank
}

export function getAuthHeaders() {
  const token = getAccessToken()
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export default {
  TIERS,
  FEATURES,
  getCurrentTier,
  getAccessToken,
  setEntitlementSession,
  canAccessFeature,
  getAuthHeaders
}

