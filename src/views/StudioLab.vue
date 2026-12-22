<template>
  <div class="studio-lab">
    <!-- Hero / Positioning Header -->
    <div class="card mb-4 studio-hero-card">
      <div class="card-body p-4">
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-3">
          <div>
            <span class="studio-kicker">B2B MARKET INTELLIGENCE · FOR STUDIOS, PUBLISHERS &amp; INVESTORS</span>
            <h2 class="mt-1 mb-2">Studio &amp; Publisher Comp-Set Lab</h2>
            <p class="text-muted mb-0 studio-lede">
              Data-driven greenlight, Steam tag positioning, and AI-noise benchmarking across 100,000+ Steam releases.
              Test a tag combination to measure commercial hit rates (&gt;1,000 reviews), median playtime, live storefront pricing, and AI disclosure saturation.
            </p>
          </div>
          <div class="d-flex flex-column align-items-end gap-2">
            <span class="badge" :class="isPro ? 'bg-warning text-dark' : 'bg-secondary'">
              <i class="fas" :class="isPro ? 'fa-crown' : 'fa-unlock'"></i>
              {{ isPro ? 'Pro Tier Active (250k row cap · PriceHistory)' : 'Public Preview Tier' }}
            </span>
            <button
              type="button"
              class="btn btn-outline-light btn-sm"
              @click="showKeyModal = !showKeyModal"
            >
              <i class="fas fa-key me-1"></i>
              {{ isPro ? 'Manage Pro API Key' : 'Enter Pro API Key' }}
            </button>
          </div>
        </div>

        <!-- Optional Pro API Key Drawer -->
        <div v-if="showKeyModal" class="studio-key-drawer mt-3 p-3">
          <div class="row align-items-end g-2">
            <div class="col-md-7">
              <label class="form-label small text-uppercase text-warning fw-bold mb-1">
                Studio / Partner API Key
              </label>
              <input
                v-model="apiKeyInput"
                type="password"
                class="form-control form-control-sm"
                placeholder="Paste your PRO_API_KEY to unlock bulk exports & PriceHistory..."
              >
            </div>
            <div class="col-md-5 d-flex gap-2">
              <button type="button" class="btn btn-primary btn-sm" @click="applyApiKey">
                Activate Key
              </button>
              <button v-if="isPro" type="button" class="btn btn-outline-secondary btn-sm" @click="clearApiKey">
                Clear
              </button>
              <a
                href="mailto:woof@hotbottledog.com?subject=Game%20Discovery%20Tool%20-%20Studio%20%26%20Partner%20API%20Access"
                class="btn btn-outline-light btn-sm ms-auto"
              >
                Request Partner Key
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Comp-Set Builder Controls -->
    <div class="card mb-4 studio-controls-card">
      <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
        <h5 class="mb-0"><i class="fas fa-sliders-h me-2"></i>1. Define Your Comp-Set &amp; Tag Positioning</h5>
        <div class="d-flex flex-wrap align-items-center gap-2">
          <span class="small text-muted me-1">Quick Presets:</span>
          <button
            v-for="preset in presets"
            :key="preset.label"
            type="button"
            class="btn btn-outline-light btn-sm preset-btn"
            @click="applyPreset(preset)"
          >
            {{ preset.label }}
          </button>
        </div>
      </div>
      <div class="card-body">
        <div class="row g-3">
          <!-- Tag Stack Selector -->
          <div class="col-lg-7">
            <label class="form-label fw-bold">Steam Tag Stack (intersecting tags — pick 1 to 4)</label>
            <div class="tag-selector-container">
              <div class="selected-tags mb-2" v-if="selectedTags.length > 0">
                <span
                  v-for="tag in selectedTags"
                  :key="tag"
                  class="badge bg-primary me-1 mb-1"
                >
                  {{ tag }}
                  <button
                    type="button"
                    class="btn-close btn-close-white ms-1"
                    @click="removeTag(tag)"
                    aria-label="Remove tag"
                  ></button>
                </span>
              </div>
              <div class="tag-input-container">
                <input
                  v-model="tagSearchQuery"
                  type="text"
                  class="form-control"
                  placeholder="Type a Steam tag (e.g. Survival, Crafting, Roguelite, Choices Matter)..."
                  @input="onTagInput"
                  @focus="onTagInput"
                  @keydown.enter.prevent="addFirstMatchingTag"
                >
                <div v-if="showTagDropdown && filteredTags.length > 0" class="tag-dropdown">
                  <div
                    v-for="tag in filteredTags.slice(0, 12)"
                    :key="tag"
                    class="tag-option"
                    @click="addTag(tag)"
                  >
                    {{ tag }}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Release Window -->
          <div class="col-sm-6 col-lg-3">
            <label class="form-label fw-bold" for="studioWindow">Release Window</label>
            <select id="studioWindow" v-model="windowKey" class="form-select">
              <option value="since2024">Post-AI Disclosure Era (2024 – Present)</option>
              <option value="last12m">Last 12 Months</option>
              <option value="y2026">2026 Releases YTD</option>
              <option value="since2022">Last 5 Years (2022 – Present)</option>
            </select>
          </div>

          <!-- Run Benchmark CTA -->
          <div class="col-sm-6 col-lg-2 d-flex align-items-end">
            <button
              type="button"
              class="btn btn-primary w-100"
              :disabled="isLoading || selectedTags.length === 0"
              @click="runCompAnalysis"
            >
              <i class="fas" :class="isLoading ? 'fa-spinner fa-spin' : 'fa-bolt'"></i>
              {{ isLoading ? 'Analyzing...' : 'Run Benchmark' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Error Notice -->
    <div v-if="error" class="alert alert-danger mb-4">
      <i class="fas fa-exclamation-triangle me-2"></i>{{ error }}
    </div>

    <!-- Loading Skeleton -->
    <div v-if="isLoading" class="card mb-4">
      <div class="card-body text-center py-5">
        <i class="fas fa-spinner fa-spin fa-3x text-primary mb-3"></i>
        <h5>Computing Comp-Set Telemetry...</h5>
        <p class="text-muted mb-0">
          Intersecting <strong>{{ selectedTags.join(' + ') }}</strong> across organic and AI-disclosed Steam releases.
        </p>
      </div>
    </div>

    <!-- Benchmark Telemetry Results -->
    <template v-else-if="hasRun">
      <!-- KPI Summary Cards -->
      <div class="row g-3 mb-4">
        <div class="col-sm-6 col-xl-3">
          <div class="card h-100 kpi-card">
            <div class="card-body">
              <div class="kpi-label">Total Competing Releases</div>
              <div class="kpi-value">{{ metrics.totalCount.toLocaleString() }}</div>
              <div class="kpi-sub">
                <span class="text-info">{{ metrics.organicCount.toLocaleString() }} Non-AI</span>
                ·
                <span class="text-warning">{{ metrics.aiCount.toLocaleString() }} AI-Disclosed</span>
              </div>
            </div>
          </div>
        </div>

        <div class="col-sm-6 col-xl-3">
          <div class="card h-100 kpi-card">
            <div class="card-body">
              <div class="kpi-label">Commercial Hit Rate (&gt;1,000 Reviews)</div>
              <div class="kpi-value text-success">{{ metrics.hitRate1k }}%</div>
              <div class="kpi-sub">
                {{ metrics.hits1kCount.toLocaleString() }} breakout titles · {{ metrics.traction100Rate }}% reach 100+ reviews
              </div>
            </div>
          </div>
        </div>

        <div class="col-sm-6 col-xl-3">
          <div class="card h-100 kpi-card">
            <div class="card-body">
              <div class="kpi-label">AI-Slop Saturation Index</div>
              <div class="kpi-value" :class="metrics.aiShareNum >= 35 ? 'text-danger' : metrics.aiShareNum >= 18 ? 'text-warning' : 'text-info'">
                {{ metrics.aiShare }}%
              </div>
              <div class="kpi-sub">
                <span class="badge" :class="metrics.aiBadgeClass">{{ metrics.aiRiskLabel }}</span>
                <span class="ms-1">of launches disclose AI</span>
              </div>
            </div>
          </div>
        </div>

        <div class="col-sm-6 col-xl-3">
          <div class="card h-100 kpi-card">
            <div class="card-body">
              <div class="kpi-label">Scored Comp Benchmarks (10+ Reviews)</div>
              <div class="kpi-value">{{ metrics.medianPositive }}% <small class="fs-6 text-muted">pos</small></div>
              <div class="kpi-sub">
                Median reviews (10+): <strong>{{ metrics.medianReviewsScored.toLocaleString() }}</strong>
                <span v-if="metrics.medianHours != null"> · Median play: <strong>{{ metrics.medianHours }}h</strong></span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Strategic Diagnosis & Reception Split -->
      <div class="row g-4 mb-4">
        <div class="col-lg-7">
          <div class="card h-100">
            <div class="card-header">
              <h5 class="mb-0"><i class="fas fa-compass me-2"></i>Positioning &amp; Discovery Diagnosis</h5>
            </div>
            <div class="card-body">
              <p class="mb-3">{{ metrics.diagnosisLead }}</p>
              <div class="row g-3">
                <div class="col-md-6">
                  <div class="p-3 rounded studio-stat-box">
                    <div class="small text-uppercase text-info fw-bold mb-1">Non-AI Cohort ({{ metrics.organicCount.toLocaleString() }})</div>
                    <div class="small mb-1">100+ Reviews Traction: <strong>{{ metrics.organicTraction100 }}%</strong></div>
                    <div class="small mb-1">1,000+ Reviews Breakout: <strong>{{ metrics.organicHit1k }}%</strong></div>
                    <div class="small">≤10 Reviews (Low Engagement): <strong>{{ metrics.organicLowEng }}%</strong></div>
                  </div>
                </div>
                <div class="col-md-6">
                  <div class="p-3 rounded studio-stat-box">
                    <div class="small text-uppercase text-warning fw-bold mb-1">AI-Disclosed Cohort ({{ metrics.aiCount.toLocaleString() }})</div>
                    <div class="small mb-1">100+ Reviews Traction: <strong>{{ metrics.aiTraction100 }}%</strong></div>
                    <div class="small mb-1">1,000+ Reviews Breakout: <strong>{{ metrics.aiHit1k }}%</strong></div>
                    <div class="small">≤10 Reviews (Low Engagement): <strong>{{ metrics.aiLowEng }}%</strong></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-lg-5">
          <div class="card h-100">
            <div class="card-header">
              <h5 class="mb-0"><i class="fas fa-layer-group me-2"></i>Review Tier Distribution</h5>
            </div>
            <div class="card-body">
              <div
                v-for="tier in metrics.tierBreakdown"
                :key="tier.label"
                class="mb-2"
              >
                <div class="d-flex justify-content-between small mb-1">
                  <span>{{ tier.label }}</span>
                  <span class="text-muted">{{ tier.count.toLocaleString() }} ({{ tier.share }}%)</span>
                </div>
                <div class="progress" style="height: 8px;">
                  <div
                    class="progress-bar"
                    :class="tier.barClass"
                    role="progressbar"
                    :style="{ width: tier.share + '%' }"
                  ></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Top Benchmark Comp Games Table -->
      <div class="card mb-4">
        <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div>
            <h5 class="mb-0">
              <i class="fas fa-trophy me-2"></i>Top Comp-Set Benchmark Titles ({{ topComps.length }} of {{ allComps.length.toLocaleString() }})
            </h5>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <button
              type="button"
              class="btn btn-outline-light btn-sm"
              @click="exportCompCsv"
            >
              <i class="fas fa-file-csv me-1"></i>
              {{ isPro ? `Export Full Comp-Set CSV (${allComps.length})` : 'Export Top 25 Comp CSV (Preview)' }}
            </button>
            <router-link
              :to="{ name: 'GameFinder', query: { tags: selectedTags.join(','), dateMode: 'custom', minDate: activeDateRange.minDate, maxDate: activeDateRange.maxDate } }"
              class="btn btn-outline-primary btn-sm"
            >
              <i class="fas fa-external-link-alt me-1"></i>Open in Game Finder
            </router-link>
          </div>
        </div>
        <div class="card-body">
          <div v-if="topComps.length === 0" class="text-center py-4 text-muted">
            No releases matched this exact tag stack and date window. Try removing one tag or widening the release window.
          </div>
          <div v-else class="table-responsive">
            <table class="table table-striped table-hover align-middle mb-2">
              <thead>
                <tr>
                  <th>Game</th>
                  <th>AI Status</th>
                  <th>Steam Reception</th>
                  <th>Positive %</th>
                  <th>Total Reviews</th>
                  <th>Est. Playtime</th>
                  <th>Release Date</th>
                  <th>Best Storefront Deal</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="game in topComps" :key="game.appId">
                  <td>
                    <a
                      :href="getSteamStoreUrl(game.appId, { surface: 'studio_lab' })"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="game-link"
                    >
                      {{ game.name }}
                    </a>
                  </td>
                  <td>
                    <span
                      class="badge"
                      :class="game.aiDisclosed ? 'bg-warning text-dark' : 'bg-info text-dark'"
                    >
                      {{ game.aiDisclosed ? 'AI Disclosed' : 'No AI Disclosure' }}
                    </span>
                  </td>
                  <td>{{ game.reviewScoreDesc || 'N/A' }}</td>
                  <td>{{ game.scorePercent != null ? game.scorePercent + '%' : 'N/A' }}</td>
                  <td>{{ formatNumber(game.totalReviews) }}</td>
                  <td>{{ game.hours != null ? formatNumber(game.hours) + 'h' : 'N/A' }}</td>
                  <td>{{ formatDate(game.releaseDate) }}</td>
                  <td>
                    <a
                      :href="game.itadUrl || getItadUrl(game.name)"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="itad-link"
                      :title="game.itadPrice ? `Lowest deal: ${game.itadPrice}${game.itadShop ? ' at ' + game.itadShop : ''}` : 'Compare prices across storefronts'"
                    >
                      {{ game.itadPrice ? `${game.itadPrice}${game.itadShop ? ' · ' + game.itadShop : ''}` : 'Check Deals' }}
                    </a>
                  </td>
                </tr>
              </tbody>
            </table>
            <p class="small text-muted mb-0 mt-2">
              <i class="fas fa-handshake me-1"></i>
              Outbound store links include Steamworks UTM attribution (<code>utm_source=gamediscoverytool</code>) and partner referral tags where available, always ranked strictly by lowest player price first.
            </p>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import axios from 'axios'
import cubeService from '../services/cubeService'
import { getItadUrl } from '../services/itadService'
import { getSteamStoreUrl } from '../services/outboundLinks'
import { track } from '../services/analytics'
import {
  TIERS,
  FEATURES,
  getCurrentTier,
  getAccessToken,
  setEntitlementSession,
  canAccessFeature
} from '../services/entitlements'

const presets = [
  { label: 'Craft-Survival & Dark Fantasy', tags: ['Survival', 'Crafting', 'Dark Fantasy'], windowKey: 'since2022' },
  { label: 'Narrative & Choices Matter RPG', tags: ['Choices Matter', 'Story Rich', 'RPG'], windowKey: 'since2024' },
  { label: 'Open-World Sandbox & Co-Op', tags: ['Sandbox', 'Open World', 'Online Co-Op'], windowKey: 'since2022' },
  { label: 'Tactical Roguelite Deckbuilder', tags: ['Roguelite', 'Deckbuilding', 'Turn-Based Tactics'], windowKey: 'since2024' }
]

const selectedTags = ref(['Survival', 'Crafting', 'Dark Fantasy'])
const windowKey = ref('since2022')
const tagSearchQuery = ref('')
const filteredTags = ref([])
const showTagDropdown = ref(false)

const isLoading = ref(false)
const hasRun = ref(false)
const error = ref('')
const allComps = ref([])
const topComps = ref([])

const currentTier = ref(getCurrentTier())
const showKeyModal = ref(false)
const apiKeyInput = ref(getAccessToken())

const isPro = computed(() => currentTier.value === TIERS.PRO || canAccessFeature(FEATURES.FULL_CSV_EXPORT))

const activeDateRange = computed(() => {
  const today = new Date().toISOString().split('T')[0]
  switch (windowKey.value) {
    case 'y2026':
      return { minDate: '2026-01-01', maxDate: today }
    case 'last12m': {
      const d = new Date()
      d.setFullYear(d.getFullYear() - 1)
      return { minDate: d.toISOString().split('T')[0], maxDate: today }
    }
    case 'since2022':
      return { minDate: '2022-01-01', maxDate: today }
    case 'since2024':
    default:
      return { minDate: '2024-01-01', maxDate: today }
  }
})

function applyApiKey() {
  const cleaned = apiKeyInput.value.trim()
  if (!cleaned) return
  setEntitlementSession({ token: cleaned, tier: TIERS.PRO })
  currentTier.value = getCurrentTier()
  showKeyModal.value = false
}

function clearApiKey() {
  apiKeyInput.value = ''
  setEntitlementSession({ token: '', tier: TIERS.FREE })
  currentTier.value = getCurrentTier()
}

let tagTimeout = null
function onTagInput() {
  if (tagTimeout) clearTimeout(tagTimeout)
  tagTimeout = setTimeout(async () => {
    const q = tagSearchQuery.value.trim()
    if (!q) {
      filteredTags.value = []
      showTagDropdown.value = false
      return
    }
    try {
      const matches = await cubeService.searchTagsByName(q, 15)
      filteredTags.value = matches.filter((t) => !selectedTags.value.includes(t))
      showTagDropdown.value = filteredTags.value.length > 0
    } catch {
      filteredTags.value = []
      showTagDropdown.value = false
    }
  }, 180)
}

function addTag(tag) {
  if (tag && !selectedTags.value.includes(tag) && selectedTags.value.length < 4) {
    selectedTags.value.push(tag)
  }
  tagSearchQuery.value = ''
  showTagDropdown.value = false
}

function addFirstMatchingTag() {
  if (filteredTags.value.length > 0) {
    addTag(filteredTags.value[0])
  }
}

function removeTag(tag) {
  selectedTags.value = selectedTags.value.filter((t) => t !== tag)
}

function applyPreset(preset) {
  selectedTags.value = [...preset.tags]
  windowKey.value = preset.windowKey
  runCompAnalysis()
}

function medianOf(values) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10
}

function normalizeGameRow(row, aiDisclosed) {
  const pos = Number(row['Games.totalPositiveReviews']) || 0
  const neg = Number(row['Games.totalNegativeReviews']) || 0
  const total = Number(row['Games.totalReviewsValue']) || (pos + neg) || 0
  const scorePercent = (pos + neg) > 0 ? Math.round((pos / (pos + neg)) * 1000) / 10 : null
  const hours = row['Games.hours'] != null && Number(row['Games.hours']) > 0 ? Math.round(Number(row['Games.hours']) * 10) / 10 : null
  return {
    appId: row['Games.appId'],
    name: row['Games.name'],
    reviewScoreDesc: row['Games.reviewScoreDesc'] || 'No user reviews',
    releaseDate: row['Games.releaseDate'],
    totalReviews: total,
    scorePercent,
    hours,
    aiDisclosed,
    itadPrice: null,
    itadUrl: null,
    itadShop: null
  }
}

const metrics = computed(() => {
  const all = allComps.value
  const totalCount = all.length
  const organic = all.filter((g) => !g.aiDisclosed)
  const ai = all.filter((g) => g.aiDisclosed)

  const pct = (num, den) => (den > 0 ? Math.round((num / den) * 1000) / 10 : 0)

  const hits1kCount = all.filter((g) => g.totalReviews >= 1000).length
  const traction100Count = all.filter((g) => g.totalReviews >= 100).length
  const hitRate1k = pct(hits1kCount, totalCount)
  const traction100Rate = pct(traction100Count, totalCount)

  const aiShareNum = pct(ai.length, totalCount)
  let aiRiskLabel = 'Low AI Noise'
  let aiBadgeClass = 'bg-info text-dark'
  if (aiShareNum >= 35) {
    aiRiskLabel = 'High AI Saturation'
    aiBadgeClass = 'bg-danger'
  } else if (aiShareNum >= 18) {
    aiRiskLabel = 'Moderate AI Noise'
    aiBadgeClass = 'bg-warning text-dark'
  }

  const scored = all.filter((g) => g.totalReviews > 10 && g.scorePercent != null)
  const medianPositive = scored.length ? medianOf(scored.map((g) => g.scorePercent)) : 0
  const medianReviewsScored = scored.length ? Math.round(medianOf(scored.map((g) => g.totalReviews))) : 0
  const withHours = all.filter((g) => g.hours != null && g.hours > 0)
  const medianHours = withHours.length ? medianOf(withHours.map((g) => g.hours)) : null

  const organicTraction100 = pct(organic.filter((g) => g.totalReviews >= 100).length, organic.length)
  const organicHit1k = pct(organic.filter((g) => g.totalReviews >= 1000).length, organic.length)
  const organicLowEng = pct(organic.filter((g) => g.totalReviews <= 10).length, organic.length)

  const aiTraction100 = pct(ai.filter((g) => g.totalReviews >= 100).length, ai.length)
  const aiHit1k = pct(ai.filter((g) => g.totalReviews >= 1000).length, ai.length)
  const aiLowEng = pct(ai.filter((g) => g.totalReviews <= 10).length, ai.length)

  const tiers = [
    { label: 'Overwhelmingly / Very Positive', match: (d) => d === 'Overwhelmingly Positive' || d === 'Very Positive', barClass: 'bg-success' },
    { label: 'Mostly Positive / Positive', match: (d) => d === 'Mostly Positive' || d === 'Positive', barClass: 'bg-info' },
    { label: 'Mixed', match: (d) => d === 'Mixed', barClass: 'bg-warning' },
    { label: 'Negative Tiers', match: (d) => /Negative/i.test(d || ''), barClass: 'bg-danger' },
    { label: '≤10 Reviews (1–9 or No Reviews)', match: (d) => d === '1–9 reviews' || d === 'No user reviews' || !d, barClass: 'bg-secondary' }
  ]

  const tierBreakdown = tiers.map((t) => {
    const count = all.filter((g) => t.match(g.reviewScoreDesc)).length
    return {
      label: t.label,
      count,
      share: pct(count, totalCount),
      barClass: t.barClass
    }
  })

  const tagLabel = selectedTags.value.join(' + ')
  const diagnosisLead = totalCount === 0
    ? `No releases found for ${tagLabel} in this release window.`
    : `Across ${totalCount.toLocaleString()} releases tagged with ${tagLabel}, ${traction100Rate}% reach 100+ reviews and ${hitRate1k}% break out past 1,000+ reviews. Non-AI releases reach 100+ reviews at ${organicTraction100}% vs. ${aiTraction100}% for AI-disclosed releases.`

  return {
    totalCount,
    organicCount: organic.length,
    aiCount: ai.length,
    hits1kCount,
    hitRate1k,
    traction100Rate,
    aiShare: aiShareNum.toFixed(1),
    aiShareNum,
    aiRiskLabel,
    aiBadgeClass,
    medianPositive,
    medianReviewsScored,
    medianHours,
    organicTraction100,
    organicHit1k,
    organicLowEng,
    aiTraction100,
    aiHit1k,
    aiLowEng,
    tierBreakdown,
    diagnosisLead
  }
})

async function fetchTopCompDeals(gamesList) {
  const subset = gamesList.slice(0, 15)
  if (!subset.length) return
  try {
    const res = await axios.post(
      '/.netlify/functions/itad-price',
      {
        games: subset.map((g) => g.name),
        appIds: Object.fromEntries(subset.map((g) => [g.name, g.appId])),
        surface: 'studio_lab',
        country: 'US'
      },
      { timeout: 20000, headers: { 'Content-Type': 'application/json' } }
    )
    const priceMap = res.data?.data || {}
    topComps.value = topComps.value.map((game) => {
      const entry = priceMap[game.name]
      if (!entry?.price?.amount) return game
      const currency = entry.price.currency || 'USD'
      const symbols = { USD: '$', EUR: '€', GBP: '£', JPY: '¥' }
      const sym = symbols[currency] || currency
      return {
        ...game,
        itadPrice: `${sym}${Number(entry.price.amount).toFixed(2)}`,
        itadUrl: entry.price.url || entry.url,
        itadShop: entry.price.shop || null
      }
    })
  } catch {
    // Non-fatal if local ITAD secret isn't configured
  }
}

async function runCompAnalysis() {
  if (selectedTags.value.length === 0) return
  isLoading.value = true
  error.value = ''
  hasRun.value = true

  const { minDate, maxDate } = activeDateRange.value
  track('studio_comp_benchmark', {
    tags: [...selectedTags.value],
    windowKey: windowKey.value,
    minDate,
    maxDate
  }, 'studio_lab')

  try {
    const [organicRows, aiRows] = await Promise.all([
      cubeService.findGames({
        tags: selectedTags.value,
        minDate,
        maxDate,
        aiDeclaration: 'not_declared',
        includeAdultGames: false,
        limit: 2500,
        orderBy: 'total_reviews_desc'
      }),
      cubeService.findGames({
        tags: selectedTags.value,
        minDate,
        maxDate,
        aiDeclaration: 'declared',
        includeAdultGames: false,
        limit: 2500,
        orderBy: 'total_reviews_desc'
      })
    ])

    const seen = new Set()
    const combined = []
    for (const row of organicRows || []) {
      const id = row['Games.appId']
      if (!seen.has(id)) {
        seen.add(id)
        combined.push(normalizeGameRow(row, false))
      }
    }
    for (const row of aiRows || []) {
      const id = row['Games.appId']
      if (!seen.has(id)) {
        seen.add(id)
        combined.push(normalizeGameRow(row, true))
      }
    }

    combined.sort((a, b) => (b.totalReviews || 0) - (a.totalReviews || 0))
    allComps.value = combined
    topComps.value = combined.slice(0, 25)
    fetchTopCompDeals(topComps.value)
  } catch (err) {
    error.value = err?.message || 'Could not complete Comp-Set query. Please try again.'
  } finally {
    isLoading.value = false
  }
}

function exportCompCsv() {
  const rows = isPro.value ? allComps.value : topComps.value
  if (!rows.length) return
  const header = ['app_id', 'name', 'ai_disclosed', 'review_tier', 'positive_pct', 'total_reviews', 'hours', 'release_date', 'steam_url']
  const csvLines = [
    header.join(','),
    ...rows.map((g) => [
      g.appId,
      `"${String(g.name || '').replace(/"/g, '""')}"`,
      g.aiDisclosed ? 'true' : 'false',
      `"${String(g.reviewScoreDesc || '').replace(/"/g, '""')}"`,
      g.scorePercent ?? '',
      g.totalReviews ?? 0,
      g.hours ?? '',
      g.releaseDate instanceof Date ? g.releaseDate.toISOString().split('T')[0] : String(g.releaseDate || '').slice(0, 10),
      `"${getSteamStoreUrl(g.appId, { surface: 'studio_csv' })}"`
    ].join(','))
  ]
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `gdt-compset-${selectedTags.value.join('-').toLowerCase().replace(/[^a-z0-9-]+/g, '')}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  track('studio_csv_export', { tags: [...selectedTags.value], count: rows.length, pro: isPro.value }, 'studio_lab')
}

function formatDate(d) {
  if (!d) return 'N/A'
  const dateObj = d instanceof Date ? d : new Date(d)
  if (Number.isNaN(dateObj.getTime())) return 'N/A'
  return dateObj.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

function formatNumber(n) {
  if (n == null || Number.isNaN(Number(n))) return 'N/A'
  return Number(n).toLocaleString()
}

onMounted(() => {
  runCompAnalysis()
})
</script>

<style scoped>
.studio-kicker {
  display: inline-block;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-accent, #d4af37);
}

.studio-lede {
  max-width: 78ch;
  line-height: 1.55;
}

.studio-key-drawer {
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
}

.preset-btn {
  font-size: 0.78rem;
}

.studio-controls-card,
.studio-controls-card .card-body {
  overflow: visible;
}

.tag-selector-container {
  position: relative;
}

.tag-input-container {
  position: relative;
}

.tag-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: 0 0 var(--radius) var(--radius);
  z-index: 1050;
  max-height: 260px;
  overflow-y: auto;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
}

.tag-option {
  padding: 0.45rem 0.75rem;
  cursor: pointer;
  border-bottom: 1px solid var(--color-border-light);
}

.tag-option:hover {
  background: var(--color-bg-alt);
}

.kpi-card {
  border-left: 3px solid var(--color-accent, #d4af37);
}

.kpi-label {
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
  margin-bottom: 0.35rem;
}

.kpi-value {
  font-size: 1.85rem;
  font-weight: 700;
  line-height: 1.15;
  margin-bottom: 0.35rem;
}

.kpi-sub {
  font-size: 0.82rem;
  color: var(--color-text-muted);
}

.studio-stat-box {
  background: rgba(15, 23, 42, 0.45);
  border: 1px solid var(--color-border);
}
</style>

