<template>
  <div class="admin-analytics">
    <!-- Passcode Gate -->
    <div v-if="!unlocked" class="card gate-card mx-auto my-5">
      <div class="card-body p-4 p-md-5">
        <span class="dash-kicker">PRIVATE ANALYTICS | AGGREGATE ONLY</span>
        <h2 class="mt-2 mb-3">Analytics Dashboard</h2>
        <p class="small text-muted mb-4">
          Enter your dashboard passcode to load live usage metrics and anonymous Steam Library benchmarks. Your passcode stays in page memory only.
        </p>

        <div v-if="error" class="alert alert-danger py-2 small mb-3">
          <i class="fas fa-exclamation-triangle me-2"></i>{{ error }}
        </div>

        <form @submit.prevent="unlockAndLoad" class="d-flex flex-column gap-3">
          <div>
            <label for="dashPasscode" class="form-label small text-muted">Dashboard Passcode</label>
            <input
              id="dashPasscode"
              v-model="passcode"
              type="password"
              class="form-control"
              autocomplete="current-password"
              placeholder="Enter passcode..."
              required
            >
          </div>
          <button type="submit" class="btn btn-danger" :disabled="loading || !passcode.trim()">
            <i class="fas" :class="loading ? 'fa-spinner fa-spin me-2' : 'fa-lock-open me-2'"></i>
            {{ loading ? 'Loading Analytics...' : 'Unlock Dashboard' }}
          </button>
        </form>
      </div>
    </div>

    <!-- Unlocked Dashboard -->
    <template v-else-if="data">
      <!-- Top Control Bar -->
      <div class="card mb-3">
        <div class="card-body py-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div>
            <h4 class="mb-0"><i class="fas fa-chart-line me-2 text-danger"></i>Analytics Dashboard</h4>
            <span class="small text-muted">
              Updated {{ formatTimestamp(data.generatedAt) }} | Aggregate anonymous metrics only
            </span>
          </div>
          <div class="d-flex flex-wrap align-items-center gap-2">
            <select v-model.number="rangeDays" class="form-select form-select-sm" style="width: 150px;" @change="fetchDashboard">
              <option :value="7">Last 7 Days</option>
              <option :value="30">Last 30 Days</option>
              <option :value="90">Last 90 Days</option>
              <option :value="0">All Time</option>
            </select>
            <button type="button" class="btn btn-outline-light btn-sm" :disabled="loading" @click="fetchDashboard">
              <i class="fas fa-sync-alt me-1" :class="{ 'fa-spin': loading }"></i>Refresh
            </button>
            <button type="button" class="btn btn-outline-danger btn-sm" @click="lockDashboard">
              <i class="fas fa-lock me-1"></i>Lock
            </button>
          </div>
        </div>
      </div>

      <div v-if="error" class="alert alert-warning py-2 small mb-3">
        <i class="fas fa-exclamation-triangle me-2"></i>{{ error }}
      </div>

      <!-- SECTION 1: STEAM LIBRARY USAGE & FUNNEL -->
      <div class="section-heading">
        <h3>My Steam Library — Adoption &amp; Funnel</h3>
      </div>

      <div class="row g-2 mb-3">
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">/library Visits</div>
              <div class="kpi-value kpi-bright">{{ funnel.visitSessions.toLocaleString() }}</div>
              <div class="kpi-sub">{{ funnel.pageViews.toLocaleString() }} page views</div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">Sign-In Clicks</div>
              <div class="kpi-value kpi-blue">{{ funnel.loginStarts.toLocaleString() }}</div>
              <div class="kpi-sub">{{ pct(funnel.loginStartSessions, funnel.visitSessions) }} of visits</div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card kpi-hot">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">Connected</div>
              <div class="kpi-value kpi-crimson">{{ funnel.connectedEvents.toLocaleString() }}</div>
              <div class="kpi-sub">{{ funnel.publicLibraries }} public | {{ funnel.privateLibraries }} private</div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">Discovery Runs</div>
              <div class="kpi-value kpi-bright">{{ funnel.tasteRuns.toLocaleString() }}</div>
              <div class="kpi-sub">Avg {{ funnel.avgTasteMatches ?? '—' }} matches</div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">Upcoming Tab</div>
              <div class="kpi-value kpi-gold">{{ funnel.upcomingRuns.toLocaleString() }}</div>
              <div class="kpi-sub">{{ pct(funnel.upcomingSessions, funnel.connectedSessions) }} of connected</div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">Outbound Clicks</div>
              <div class="kpi-value kpi-blue">{{ funnel.outboundClicks.toLocaleString() }}</div>
              <div class="kpi-sub">{{ funnel.logouts }} manual sign-outs</div>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-lg-7">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold"><i class="fas fa-chart-bar me-2 text-danger"></i>Daily Steam Library Activity</h6>
            </div>
            <div class="card-body p-3">
              <div class="chart-box">
                <canvas ref="steamDailyChartRef"></canvas>
              </div>
            </div>
          </div>
        </div>
        <div class="col-lg-5">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold"><i class="fas fa-filter me-2 text-info"></i>Conversion Funnel (Sessions)</h6>
            </div>
            <div class="card-body p-3">
              <div class="chart-box">
                <canvas ref="funnelChartRef"></canvas>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- SECTION 2: COMMUNITY STEAM BENCHMARKS -->
      <div class="section-heading">
        <h3>Community Steam Benchmarks (Anonymous Aggregate)</h3>
      </div>

      <div class="row g-2 mb-3">
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">Sample Size</div>
              <div class="kpi-value kpi-bright">{{ benchmarks.sampleSize.toLocaleString() }}</div>
              <div class="kpi-sub">Public libraries</div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">Owned Games</div>
              <div class="kpi-value kpi-bright">{{ fmtNum(benchmarks.avgOwnedGames) }}</div>
              <div class="kpi-sub">Median {{ fmtNum(benchmarks.medianOwnedGames) }}</div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card kpi-hot">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">Avg Unplayed</div>
              <div class="kpi-value kpi-gold">{{ benchmarks.avgUnplayedPct != null ? benchmarks.avgUnplayedPct + '%' : '—' }}</div>
              <div class="kpi-sub">{{ benchmarks.avgPlayedPct != null ? benchmarks.avgPlayedPct + '% played' : '—' }}</div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">Avg Total Hours</div>
              <div class="kpi-value kpi-crimson">{{ benchmarks.avgTotalHours != null ? Math.round(benchmarks.avgTotalHours).toLocaleString() + 'h' : '—' }}</div>
              <div class="kpi-sub">Median {{ benchmarks.medianTotalHours != null ? Math.round(benchmarks.medianTotalHours).toLocaleString() + 'h' : '—' }}</div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">Active (12m)</div>
              <div class="kpi-value kpi-blue">{{ fmtNum(benchmarks.avgActive12m) }}</div>
              <div class="kpi-sub">Avg {{ fmtNum(benchmarks.avgHoursPerPlayedGame) }}h / played</div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="card h-100 kpi-card">
            <div class="card-body p-2 px-3">
              <div class="kpi-label">Demos | Wishlist</div>
              <div class="kpi-value kpi-bright">{{ fmtNum(benchmarks.avgDemosPlayed) }}</div>
              <div class="kpi-sub">Avg {{ fmtNum(benchmarks.avgWishlistCount) }} wishlisted</div>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-md-6 col-xl-4">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold"><i class="fas fa-chart-column me-2 text-danger"></i>Aggregate Playtime Buckets</h6>
            </div>
            <div class="card-body p-3">
              <div class="chart-box">
                <canvas ref="playtimeChartRef"></canvas>
              </div>
            </div>
          </div>
        </div>
        <div class="col-md-6 col-xl-4">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold"><i class="fas fa-clock me-2 text-info"></i>Aggregate Recency Buckets</h6>
            </div>
            <div class="card-body p-3">
              <div class="chart-box">
                <canvas ref="recencyChartRef"></canvas>
              </div>
            </div>
          </div>
        </div>
        <div class="col-md-12 col-xl-4">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold"><i class="fas fa-tags me-2 text-warning"></i>Top Audience Tags (Last 12m)</h6>
            </div>
            <div class="card-body p-3">
              <div v-if="data.steamLibrary.topTags.length === 0" class="text-center py-5 text-muted small">
                No tag runs recorded in this window yet.
              </div>
              <div v-else class="chart-box">
                <canvas ref="topTagsChartRef"></canvas>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- SECTION 3: FEATURE INTERACTIONS & CLICKS -->
      <div class="section-heading">
        <h3>Library Feature Interactions &amp; Outbound Clicks</h3>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-lg-4">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold">Clicks by Surface (/library)</h6>
            </div>
            <div class="card-body p-2 px-3">
              <div v-if="data.steamLibrary.surfaceClicks.length === 0" class="text-muted small py-3 text-center">No clicks recorded yet.</div>
              <table v-else class="table table-sm table-striped align-middle compact-table mb-0">
                <thead>
                  <tr>
                    <th>Surface</th>
                    <th class="text-end">Clicks</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in data.steamLibrary.surfaceClicks" :key="row.surface">
                    <td><code>{{ row.surface }}</code></td>
                    <td class="text-end mono-num">{{ row.clicks.toLocaleString() }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="col-lg-4">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold">Filter &amp; Tab Usage</h6>
            </div>
            <div class="card-body p-2 px-3">
              <div v-if="data.steamLibrary.filterUsage.length === 0" class="text-muted small py-3 text-center">No filter toggles recorded yet.</div>
              <table v-else class="table table-sm table-striped align-middle compact-table mb-0">
                <thead>
                  <tr>
                    <th>Control</th>
                    <th>Value</th>
                    <th class="text-end">Uses</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, idx) in data.steamLibrary.filterUsage" :key="idx">
                    <td><code>{{ row.control }}</code></td>
                    <td class="text-muted">{{ row.setting || '—' }}</td>
                    <td class="text-end mono-num">{{ row.uses.toLocaleString() }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="col-lg-4">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold">Top Clicked Discovery Matches</h6>
            </div>
            <div class="card-body p-2 px-3">
              <div v-if="data.steamLibrary.topDiscoveryClicks.length === 0" class="text-muted small py-3 text-center">No discovery clicks yet.</div>
              <table v-else class="table table-sm table-striped align-middle compact-table mb-0">
                <thead>
                  <tr>
                    <th>Game</th>
                    <th class="text-end">Clicks</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in data.steamLibrary.topDiscoveryClicks" :key="row.gameName + row.appId">
                    <td class="text-truncate" style="max-width: 220px;">{{ row.gameName }}</td>
                    <td class="text-end mono-num">{{ row.clicks.toLocaleString() }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <!-- SECTION 4: WHOLE-SITE ROLLUP -->
      <div class="section-heading">
        <h3>Whole-Site Rollup</h3>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-lg-6">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold"><i class="fas fa-globe me-2 text-info"></i>Daily Site Sessions &amp; Page Views</h6>
            </div>
            <div class="card-body p-3">
              <div class="chart-box">
                <canvas ref="siteDailyChartRef"></canvas>
              </div>
            </div>
          </div>
        </div>
        <div class="col-lg-6">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold">Tools Breakdown</h6>
            </div>
            <div class="card-body p-2 px-3">
              <table class="table table-sm table-striped align-middle compact-table mb-0">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th class="text-end">Sessions</th>
                    <th class="text-end">Page Views</th>
                    <th class="text-end">Searches</th>
                    <th class="text-end">Events</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in data.site.products" :key="row.product">
                    <td><code>{{ row.product }}</code></td>
                    <td class="text-end mono-num">{{ row.sessions.toLocaleString() }}</td>
                    <td class="text-end mono-num">{{ row.pageViews.toLocaleString() }}</td>
                    <td class="text-end mono-num">{{ row.searches.toLocaleString() }}</td>
                    <td class="text-end mono-num">{{ row.events.toLocaleString() }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-lg-7">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold">Top Pages</h6>
            </div>
            <div class="card-body p-2 px-3">
              <table class="table table-sm table-striped align-middle compact-table mb-0">
                <thead>
                  <tr>
                    <th>Path</th>
                    <th class="text-end">Views</th>
                    <th class="text-end">Sessions</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in data.site.topPages" :key="row.path">
                    <td class="text-truncate" style="max-width: 340px;"><code>{{ row.path }}</code></td>
                    <td class="text-end mono-num">{{ row.views.toLocaleString() }}</td>
                    <td class="text-end mono-num">{{ row.sessions.toLocaleString() }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div class="col-lg-5">
          <div class="card h-100">
            <div class="card-header py-2 px-3">
              <h6 class="mb-0 text-uppercase small fw-bold">Outbound Store &amp; Affiliate Clicks</h6>
            </div>
            <div class="card-body p-2 px-3">
              <div v-if="data.site.outboundStores.length === 0" class="text-muted small py-3 text-center">No store clicks in this window.</div>
              <table v-else class="table table-sm table-striped align-middle compact-table mb-0">
                <thead>
                  <tr>
                    <th>Destination</th>
                    <th>Shop</th>
                    <th>Affil.</th>
                    <th class="text-end">Clicks</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, idx) in data.site.outboundStores" :key="idx">
                    <td><code>{{ row.destination }}</code></td>
                    <td>{{ row.shop || '—' }}</td>
                    <td>
                      <span v-if="row.affiliated" class="badge bg-success">Yes</span>
                      <span v-else class="text-muted">No</span>
                    </td>
                    <td class="text-end mono-num">{{ row.clicks.toLocaleString() }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { Chart, registerables } from 'chart.js'

Chart.register(...registerables)

const passcode = ref('')
const unlocked = ref(false)
const loading = ref(false)
const error = ref('')
const rangeDays = ref(30)
const data = ref(null)

const steamDailyChartRef = ref(null)
const funnelChartRef = ref(null)
const playtimeChartRef = ref(null)
const recencyChartRef = ref(null)
const topTagsChartRef = ref(null)
const siteDailyChartRef = ref(null)
let chartInstances = []

const funnel = computed(() => data.value?.steamLibrary?.funnel || {})
const benchmarks = computed(() => data.value?.steamLibrary?.benchmarks || {})

function pct(part, total) {
  if (!total) return '0%'
  return `${Math.round((part / total) * 100)}%`
}

function fmtNum(val) {
  if (val == null || Number.isNaN(Number(val))) return '—'
  return Number(val).toLocaleString()
}

function formatTimestamp(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return iso
  }
}

function destroyCharts() {
  chartInstances.forEach((c) => c.destroy())
  chartInstances = []
}

function lockDashboard() {
  destroyCharts()
  passcode.value = ''
  unlocked.value = false
  data.value = null
  error.value = ''
}

async function fetchDashboard() {
  loading.value = true
  error.value = ''
  try {
    const res = await fetch('/.netlify/functions/analytics-dashboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        password: passcode.value.trim(),
        days: rangeDays.value
      })
    })
    const payload = await res.json().catch(() => null)
    if (!res.ok || !payload) {
      throw new Error(payload?.error || `HTTP ${res.status}`)
    }
    data.value = payload
    unlocked.value = true
    await nextTick()
    renderCharts()
  } catch (err) {
    error.value = err?.message || 'Failed to load dashboard.'
    if (String(error.value).toLowerCase().includes('passcode')) {
      unlocked.value = false
    }
  } finally {
    loading.value = false
  }
}

function unlockAndLoad() {
  if (!passcode.value.trim()) return
  fetchDashboard()
}

function renderCharts() {
  destroyCharts()
  if (!data.value) return

  const axisColor = '#ffffff'
  const gridColor = 'rgba(255, 255, 255, 0.14)'
  const baseScales = {
    x: {
      ticks: { color: axisColor, font: { size: 10.5 } },
      grid: { color: gridColor },
      border: { color: axisColor }
    },
    y: {
      beginAtZero: true,
      ticks: { color: axisColor, font: { size: 10.5 } },
      grid: { color: gridColor },
      border: { color: axisColor }
    }
  }

  // 1. Daily Steam Library Activity
  if (steamDailyChartRef.value) {
    const rows = data.value.steamLibrary.daily || []
    chartInstances.push(new Chart(steamDailyChartRef.value, {
      type: 'bar',
      data: {
        labels: rows.map((r) => r.day.slice(5)),
        datasets: [
          { label: 'Visits', data: rows.map((r) => r.visits), backgroundColor: '#4b83f2', borderColor: '#ffffff', borderWidth: 1 },
          { label: 'Connected', data: rows.map((r) => r.connected), backgroundColor: '#ff2a4b', borderColor: '#ffffff', borderWidth: 1 },
          { label: 'Upcoming Runs', data: rows.map((r) => r.upcomingRuns), backgroundColor: '#fbbf24', borderColor: '#ffffff', borderWidth: 1 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#ffffff', font: { size: 11 } } } },
        scales: baseScales
      }
    }))
  }

  // 2. Conversion Funnel
  if (funnelChartRef.value) {
    const f = funnel.value
    chartInstances.push(new Chart(funnelChartRef.value, {
      type: 'bar',
      data: {
        labels: ['Visits', 'Sign-In Clicked', 'Connected', 'Discovery Run', 'Upcoming Tab', 'Outbound Click'],
        datasets: [{
          data: [
            f.visitSessions || 0,
            f.loginStartSessions || 0,
            f.connectedSessions || 0,
            f.tasteSessions || 0,
            f.upcomingSessions || 0,
            f.outboundClickSessions || 0
          ],
          backgroundColor: ['#4b83f2', '#60a5fa', '#ff2a4b', '#e63946', '#fbbf24', '#22c55e'],
          borderColor: '#ffffff',
          borderWidth: 1
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: baseScales.x,
          y: { ticks: { color: axisColor, font: { size: 10.5 } }, grid: { display: false }, border: { color: axisColor } }
        }
      }
    }))
  }

  // 3. Aggregate Playtime Buckets
  if (playtimeChartRef.value) {
    const pt = benchmarks.value.playtimeBuckets || {}
    chartInstances.push(new Chart(playtimeChartRef.value, {
      type: 'bar',
      data: {
        labels: ['0h', '<1h', '1–5h', '5–20h', '20–100h', '100h+'],
        datasets: [{
          data: [pt.h0 || 0, pt.lt1h || 0, pt.h1_5 || 0, pt.h5_20 || 0, pt.h20_100 || 0, pt.h100plus || 0],
          backgroundColor: ['#64748b', '#4b83f2', '#60a5fa', '#93c5fd', '#e63946', '#ff2a4b'],
          borderColor: '#ffffff',
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: baseScales
      }
    }))
  }

  // 4. Aggregate Recency Buckets
  if (recencyChartRef.value) {
    const rec = benchmarks.value.recencyBuckets || {}
    chartInstances.push(new Chart(recencyChartRef.value, {
      type: 'bar',
      data: {
        labels: ['Last 2w', '2w–3m', '3–12m', '1y+ Ago', 'Never'],
        datasets: [{
          data: [rec.last2w || 0, rec.w2_3m || 0, rec.m3_12m || 0, rec.over1y || 0, rec.never || 0],
          backgroundColor: ['#ff2a4b', '#e63946', '#4b83f2', '#1d4ed8', '#475569'],
          borderColor: '#ffffff',
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: baseScales
      }
    }))
  }

  // 5. Top Audience Tags
  if (topTagsChartRef.value && (data.value.steamLibrary.topTags || []).length > 0) {
    const tags = data.value.steamLibrary.topTags.slice(0, 10)
    chartInstances.push(new Chart(topTagsChartRef.value, {
      type: 'bar',
      data: {
        labels: tags.map((t) => t.tag),
        datasets: [{
          data: tags.map((t) => t.appearances),
          backgroundColor: tags.map((_, idx) => idx < 3 ? '#ff2a4b' : '#4b83f2'),
          borderColor: '#ffffff',
          borderWidth: 1
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: baseScales.x,
          y: { ticks: { color: axisColor, font: { size: 10 } }, grid: { display: false }, border: { color: axisColor } }
        }
      }
    }))
  }

  // 6. Whole-Site Daily Sessions & Views
  if (siteDailyChartRef.value) {
    const rows = data.value.site.daily || []
    chartInstances.push(new Chart(siteDailyChartRef.value, {
      type: 'line',
      data: {
        labels: rows.map((r) => r.day.slice(5)),
        datasets: [
          { label: 'Sessions', data: rows.map((r) => r.sessions), borderColor: '#ff2a4b', backgroundColor: 'rgba(255, 42, 75, 0.2)', tension: 0.25, fill: true },
          { label: 'Page Views', data: rows.map((r) => r.pageViews), borderColor: '#60a5fa', backgroundColor: 'rgba(96, 165, 250, 0.12)', tension: 0.25, fill: false }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#ffffff', font: { size: 11 } } } },
        scales: baseScales
      }
    }))
  }
}

onBeforeUnmount(() => {
  destroyCharts()
})
</script>

<style scoped>
.gate-card {
  max-width: 460px;
  border-left: 4px solid #ff2a4b;
}

.dash-kicker {
  display: inline-block;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #ff2a4b;
}

.section-heading {
  margin: 1.5rem 0 0.75rem;
  padding-bottom: 0.4rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.2);
}

.section-heading h3 {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 700;
  color: #ffffff;
}

.kpi-card {
  border-left: 3px solid var(--color-accent, #d4af37);
}

.kpi-card.kpi-hot {
  border-left-color: #ff2a4b;
}

.kpi-label {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #cbd5e1;
  margin-bottom: 0.2rem;
}

.kpi-value {
  font-size: 1.4rem;
  font-weight: 700;
  line-height: 1.1;
  margin-bottom: 0.2rem;
  color: #ffffff;
}

.kpi-bright { color: #ffffff !important; }
.kpi-crimson { color: #ff4d6d !important; }
.kpi-gold { color: #fbbf24 !important; }
.kpi-blue { color: #7dd3fc !important; }

.kpi-sub {
  font-size: 0.74rem;
  color: #cbd5e1;
}

.chart-box {
  position: relative;
  height: 220px;
  width: 100%;
}

.compact-table th,
.compact-table td {
  padding: 0.28rem 0.5rem;
  font-size: 0.84rem;
}

.mono-num {
  font-variant-numeric: tabular-nums;
  font-size: 0.8rem;
}
</style>
