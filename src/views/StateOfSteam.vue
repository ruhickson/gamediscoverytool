<template>
  <div class="state-of-steam">
    <div class="card">
      <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
        <h5 class="mb-0"><i class="fas fa-chart-area"></i> State of Steam</h5>
        <div class="d-flex flex-wrap align-items-center gap-2">
          <label class="time-machine-label mb-0" for="timeMachine">
            <i class="fas fa-clock"></i> Time Machine
          </label>
          <select
            id="timeMachine"
            class="form-select form-select-sm time-machine-select"
            v-model="selectedMonth"
            :disabled="isLoading && !metrics"
            @change="loadMetrics"
          >
            <option
              v-for="opt in timeMachineOptions"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </option>
          </select>
          <button
            class="btn btn-outline-light btn-sm"
            type="button"
            :disabled="isLoading && !metrics"
            @click="loadMetrics"
            title="Refresh metrics"
          >
            <i class="fas fa-sync-alt" :class="{ 'fa-spin': isLoading }"></i>
            Refresh
          </button>
        </div>
      </div>
      <div class="card-body">
        <div v-if="error" class="error">{{ error }}</div>

        <div v-if="isLoading && !metrics" class="loading">
          Loading Steam metrics for {{ periodLabel }}…
        </div>

        <template v-if="metrics">
          <p class="period-banner text-muted">
            Showing metrics for <strong>{{ metrics.period.label }}</strong>
            <span v-if="metrics.period.isCurrent"> (through today)</span>
            <span v-if="metrics.source === 'snapshot'" class="source-pill">snapshot</span>
            <span v-else-if="metrics.source === 'live'" class="source-pill">live</span>
          </p>

          <div class="metric-grid mb-4">
            <div class="metric-card" v-for="card in bigNumberCards" :key="card.label">
              <div class="metric-label">{{ card.label }}</div>
              <div class="metric-value">
                <span v-if="card.pending" class="metric-pending">…</span>
                <span v-else>{{ formatNumber(card.value) }}</span>
              </div>
            </div>
          </div>
          <p v-if="historicalError" class="historical-note text-muted">{{ historicalError }}</p>

          <div class="metric-grid mb-4">
            <div class="metric-card" v-for="card in reviewStatCards" :key="card.label">
              <div class="metric-label">{{ card.label }}</div>
              <div class="metric-value">{{ card.display }}</div>
            </div>
          </div>

          <div class="row g-3 mb-4">
            <div class="col-12">
              <div
                class="chart-panel"
                data-drill-root="released"
                @pointerdown.stop
              >
                <h6 class="chart-title">Games released: {{ metrics.period.label }}</h6>
                <p class="chart-subtitle text-muted">
                  Daily count · total {{ formatNumber(releasedMonthTotal) }}
                  <span v-if="drill?.chart !== 'released'"> · click a bar for games</span>
                </p>
                <div v-if="drill?.chart === 'released'" class="drilldown-panel">
                  <div class="drilldown-header">
                    <button type="button" class="btn btn-outline-light btn-sm" @click="clearDrill">
                      <i class="fas fa-arrow-left"></i> Back to chart
                    </button>
                    <span class="drilldown-title">{{ drill.title }}</span>
                  </div>
                  <div v-if="drill.loading" class="drilldown-status">Loading games…</div>
                  <div v-else-if="drill.error" class="drilldown-status error">{{ drill.error }}</div>
                  <ul v-else class="drilldown-list">
                    <li v-for="game in drill.games" :key="game.appId" class="drilldown-item">
                      <div class="drilldown-game-name">{{ game.name }}</div>
                      <div class="drilldown-meta">
                        <span v-if="game.reviewScoreDesc" class="text-muted">{{ game.reviewScoreDesc }}</span>
                        <span v-if="game.totalReviews" class="text-muted">{{ formatNumber(game.totalReviews) }} reviews</span>
                      </div>
                      <div class="drilldown-links">
                        <a
                          :href="getSteamStoreUrl(game.appId, { surface: 'trends' })"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="game-link"
                        >Steam</a>
                        <a
                          :href="getItadUrl(game.name)"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="game-link"
                        >ITAD</a>
                      </div>
                    </li>
                    <li v-if="!drill.games.length" class="drilldown-status text-muted">No games for this day.</li>
                  </ul>
                </div>
                <div v-else class="chart-wrap" :class="{ 'chart-wrap-clickable': metrics.releasedInMonthDaily != null }">
                  <div v-if="metrics.releasedInMonthDaily == null" class="chart-loader" role="status" aria-label="Loading chart">
                    <i class="fas fa-spinner fa-spin"></i>
                  </div>
                  <canvas v-show="metrics.releasedInMonthDaily != null" ref="releasedChartEl"></canvas>
                </div>
              </div>
            </div>
          </div>

          <div class="row g-3 mb-4">
            <div class="col-lg-6">
              <div
                class="chart-panel"
                data-drill-root="genres"
                @pointerdown.stop
              >
                <h6 class="chart-title">Genres released: {{ metrics.period.label }}</h6>
                <p class="chart-subtitle text-muted">
                  Games released that month by genre
                  <span v-if="drill?.chart !== 'genres'"> · click a bar for games</span>
                </p>
                <div class="chart-filter">
                  <input
                    type="text"
                    class="form-control form-control-sm chart-filter-input"
                    v-model="genreFilter.query"
                    placeholder="Search genres…"
                    autocomplete="off"
                    role="combobox"
                    aria-label="Search genres"
                    :aria-expanded="genreFilter.open ? 'true' : 'false'"
                    aria-controls="genreFilterList"
                    @focus="openCategoryFilter('genre')"
                    @click="openCategoryFilter('genre')"
                    @input="onCategoryFilterInput('genre')"
                    @keydown="onCategoryFilterKeydown('genre', $event)"
                    @blur="closeCategoryFilterSoon('genre')"
                  >
                  <ul
                    v-if="genreFilter.open"
                    id="genreFilterList"
                    class="chart-filter-menu"
                    role="listbox"
                  >
                    <li v-if="genreFilter.loading && !genreFilter.options.length" class="chart-filter-status">Searching…</li>
                    <li v-else-if="!genreFilter.options.length" class="chart-filter-status">No matching genres</li>
                    <li
                      v-for="(option, index) in genreFilter.options"
                      :key="option.name"
                      role="option"
                      class="chart-filter-option"
                      :class="{ active: index === genreFilter.active }"
                      @mousedown.prevent="selectCategory('genre', option.name)"
                    >
                      <span>{{ option.name }}</span>
                      <span class="text-muted">{{ formatNumber(option.count) }}</span>
                    </li>
                  </ul>
                </div>
                <div v-if="drill?.chart === 'genres'" class="drilldown-panel">
                  <div class="drilldown-header">
                    <button type="button" class="btn btn-outline-light btn-sm" @click="clearDrill">
                      <i class="fas fa-arrow-left"></i> Back to chart
                    </button>
                    <span class="drilldown-title">{{ drill.title }}</span>
                  </div>
                  <div v-if="drill.loading" class="drilldown-status">Loading games…</div>
                  <div v-else-if="drill.error" class="drilldown-status error">{{ drill.error }}</div>
                  <ul v-else class="drilldown-list">
                    <li v-for="game in drill.games" :key="game.appId" class="drilldown-item">
                      <div class="drilldown-game-name">{{ game.name }}</div>
                      <div class="drilldown-meta">
                        <span v-if="game.releaseDate" class="text-muted">{{ game.releaseDate }}</span>
                        <span v-if="game.reviewScoreDesc" class="text-muted">{{ game.reviewScoreDesc }}</span>
                      </div>
                      <div class="drilldown-links">
                        <a
                          :href="getSteamStoreUrl(game.appId, { surface: 'trends' })"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="game-link"
                        >Steam</a>
                        <a
                          :href="getItadUrl(game.name)"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="game-link"
                        >ITAD</a>
                      </div>
                    </li>
                    <li v-if="!drill.games.length" class="drilldown-status text-muted">No games for this genre.</li>
                  </ul>
                </div>
                <div
                  v-else
                  class="chart-wrap chart-wrap-genres"
                  :class="{ 'chart-wrap-clickable': metrics.genresInMonth != null }"
                  :style="{ '--genre-count': metrics.genresInMonth?.length || 8 }"
                >
                  <div v-if="metrics.genresInMonth == null" class="chart-loader" role="status" aria-label="Loading chart">
                    <i class="fas fa-spinner fa-spin"></i>
                  </div>
                  <canvas v-show="metrics.genresInMonth != null" ref="genresChartEl"></canvas>
                </div>
              </div>
            </div>
            <div class="col-lg-6">
              <div
                class="chart-panel"
                data-drill-root="tags"
                @pointerdown.stop
              >
                <h6 class="chart-title">Popular tags: {{ metrics.period.label }}</h6>
                <p class="chart-subtitle text-muted">
                  Top tags on games released that month
                  <span v-if="drill?.chart !== 'tags'"> · click a bar for games</span>
                </p>
                <div class="chart-filter">
                  <input
                    type="text"
                    class="form-control form-control-sm chart-filter-input"
                    v-model="tagFilter.query"
                    placeholder="Search tags…"
                    autocomplete="off"
                    role="combobox"
                    aria-label="Search tags"
                    :aria-expanded="tagFilter.open ? 'true' : 'false'"
                    aria-controls="tagFilterList"
                    @focus="openCategoryFilter('tag')"
                    @click="openCategoryFilter('tag')"
                    @input="onCategoryFilterInput('tag')"
                    @keydown="onCategoryFilterKeydown('tag', $event)"
                    @blur="closeCategoryFilterSoon('tag')"
                  >
                  <ul
                    v-if="tagFilter.open"
                    id="tagFilterList"
                    class="chart-filter-menu"
                    role="listbox"
                  >
                    <li v-if="tagFilter.loading && !tagFilter.options.length" class="chart-filter-status">Searching…</li>
                    <li v-else-if="!tagFilter.options.length" class="chart-filter-status">No matching tags</li>
                    <li
                      v-for="(option, index) in tagFilter.options"
                      :key="option.name"
                      role="option"
                      class="chart-filter-option"
                      :class="{ active: index === tagFilter.active }"
                      @mousedown.prevent="selectCategory('tag', option.name)"
                    >
                      <span>{{ option.name }}</span>
                      <span class="text-muted">{{ formatNumber(option.count) }}</span>
                    </li>
                  </ul>
                </div>
                <div v-if="drill?.chart === 'tags'" class="drilldown-panel">
                  <div class="drilldown-header">
                    <button type="button" class="btn btn-outline-light btn-sm" @click="clearDrill">
                      <i class="fas fa-arrow-left"></i> Back to chart
                    </button>
                    <span class="drilldown-title">{{ drill.title }}</span>
                  </div>
                  <div v-if="drill.loading" class="drilldown-status">Loading games…</div>
                  <div v-else-if="drill.error" class="drilldown-status error">{{ drill.error }}</div>
                  <ul v-else class="drilldown-list">
                    <li v-for="game in drill.games" :key="game.appId" class="drilldown-item">
                      <div class="drilldown-game-name">{{ game.name }}</div>
                      <div class="drilldown-meta">
                        <span v-if="game.releaseDate" class="text-muted">{{ game.releaseDate }}</span>
                        <span v-if="game.reviewScoreDesc" class="text-muted">{{ game.reviewScoreDesc }}</span>
                      </div>
                      <div class="drilldown-links">
                        <a
                          :href="getSteamStoreUrl(game.appId, { surface: 'trends' })"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="game-link"
                        >Steam</a>
                        <a
                          :href="getItadUrl(game.name)"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="game-link"
                        >ITAD</a>
                      </div>
                    </li>
                    <li v-if="!drill.games.length" class="drilldown-status text-muted">No games for this tag.</li>
                  </ul>
                </div>
                <div
                  v-else
                  class="chart-wrap chart-wrap-genres"
                  :class="{ 'chart-wrap-clickable': metrics.tagsInMonth != null }"
                  :style="{ '--genre-count': metrics.tagsInMonth?.length || 8 }"
                >
                  <div v-if="metrics.tagsInMonth == null" class="chart-loader" role="status" aria-label="Loading chart">
                    <i class="fas fa-spinner fa-spin"></i>
                  </div>
                  <canvas v-show="metrics.tagsInMonth != null" ref="tagsChartEl"></canvas>
                </div>
              </div>
            </div>
          </div>

          <div class="row g-3 mb-4">
            <div class="col-lg-4">
              <div
                class="chart-panel"
                data-drill-root="freePaid"
                @pointerdown.stop
              >
                <h6 class="chart-title">Free vs paid</h6>
                <p class="chart-subtitle text-muted">
                  {{ metrics.period.label }}
                  <span v-if="drill?.chart !== 'freePaid'"> · click a slice for games</span>
                </p>
                <div v-if="drill?.chart === 'freePaid'" class="drilldown-panel">
                  <div class="drilldown-header">
                    <button type="button" class="btn btn-outline-light btn-sm" @click="clearDrill">
                      <i class="fas fa-arrow-left"></i> Back to chart
                    </button>
                    <span class="drilldown-title">{{ drill.title }}</span>
                  </div>
                  <div v-if="drill.loading" class="drilldown-status">Loading games…</div>
                  <div v-else-if="drill.error" class="drilldown-status error">{{ drill.error }}</div>
                  <ul v-else class="drilldown-list">
                    <li v-for="game in drill.games" :key="game.appId" class="drilldown-item">
                      <div class="drilldown-game-name">{{ game.name }}</div>
                      <div class="drilldown-meta">
                        <span v-if="game.releaseDate" class="text-muted">{{ game.releaseDate }}</span>
                        <span v-if="game.reviewScoreDesc" class="text-muted">{{ game.reviewScoreDesc }}</span>
                      </div>
                      <div class="drilldown-links">
                        <a
                          :href="getSteamStoreUrl(game.appId, { surface: 'trends' })"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="game-link"
                        >Steam</a>
                        <a
                          :href="getItadUrl(game.name)"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="game-link"
                        >ITAD</a>
                      </div>
                    </li>
                    <li v-if="!drill.games.length" class="drilldown-status text-muted">No games in this category.</li>
                  </ul>
                </div>
                <div v-else class="chart-wrap chart-wrap-doughnut" :class="{ 'chart-wrap-clickable': metrics.freeVsPaid != null }">
                  <div v-if="metrics.freeVsPaid == null" class="chart-loader" role="status" aria-label="Loading chart">
                    <i class="fas fa-spinner fa-spin"></i>
                  </div>
                  <canvas v-show="metrics.freeVsPaid != null" ref="freePaidChartEl"></canvas>
                </div>
              </div>
            </div>
            <div class="col-lg-4">
              <div class="chart-panel">
                <h6 class="chart-title">Review score mix</h6>
                <p class="chart-subtitle text-muted">Games by Steam review band</p>
                <div
                  class="chart-wrap chart-wrap-genres"
                  :style="{ '--genre-count': metrics.reviewScoreMix?.length || 8 }"
                >
                  <div v-if="metrics.reviewScoreMix == null" class="chart-loader" role="status" aria-label="Loading chart">
                    <i class="fas fa-spinner fa-spin"></i>
                  </div>
                  <canvas v-show="metrics.reviewScoreMix != null" ref="scoreMixChartEl"></canvas>
                </div>
              </div>
            </div>
            <div class="col-lg-4">
              <div class="chart-panel">
                <h6 class="chart-title">Positive vs negative reviews</h6>
                <p class="chart-subtitle text-muted">
                  Review volume for games released in {{ metrics.period.label }}
                </p>
                <div class="chart-wrap chart-wrap-doughnut">
                  <div v-if="metrics.reviewTotals == null" class="chart-loader" role="status" aria-label="Loading chart">
                    <i class="fas fa-spinner fa-spin"></i>
                  </div>
                  <canvas v-show="metrics.reviewTotals != null" ref="sentimentChartEl"></canvas>
                </div>
              </div>
            </div>
          </div>

          <div class="row g-3 mb-4">
            <div class="col-lg-4" v-for="board in sentimentBoards" :key="board.title">
              <div class="chart-panel">
                <h6 class="chart-title">{{ board.title }}</h6>
                <p class="chart-subtitle text-muted">{{ board.subtitle }}</p>
                <div class="table-responsive leaderboard">
                  <table class="table table-sm mb-0">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Game</th>
                        <th>{{ board.metricHeader }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(game, idx) in board.rows" :key="game.appId || idx">
                        <td>{{ idx + 1 }}</td>
                        <td>
                          <a
                            class="game-link"
                            :href="getSteamStoreUrl(game.appId, { surface: 'trends' })"
                            target="_blank"
                            rel="noopener noreferrer"
                          >{{ game.name }}</a>
                        </td>
                        <td>{{ board.format(game) }}</td>
                      </tr>
                      <tr v-if="board.rows == null">
                        <td colspan="3" class="chart-loader-cell">
                          <i class="fas fa-spinner fa-spin" aria-label="Loading"></i>
                        </td>
                      </tr>
                      <tr v-else-if="!board.rows.length">
                        <td colspan="3" class="text-muted">No games met the review threshold.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          <div class="row g-3">
            <div class="col-lg-6" v-for="board in studioBoards" :key="board.title">
              <div class="chart-panel">
                <h6 class="chart-title">{{ board.title }}</h6>
                <p class="chart-subtitle text-muted">{{ board.subtitle }}</p>
                <div class="table-responsive leaderboard">
                  <table class="table table-sm mb-0">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>{{ board.nameHeader }}</th>
                        <th>Games</th>
                        <th>{{ board.metricHeader }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(studio, idx) in board.rows" :key="studio.name + idx">
                        <td>{{ idx + 1 }}</td>
                        <td>{{ studio.name }}</td>
                        <td>{{ formatNumber(studio.games) }}</td>
                        <td>{{ board.format(studio) }}</td>
                      </tr>
                      <tr v-if="board.rows == null">
                        <td colspan="4" class="chart-loader-cell">
                          <i class="fas fa-spinner fa-spin" aria-label="Loading"></i>
                        </td>
                      </tr>
                      <tr v-else-if="!board.rows.length">
                        <td colspan="4" class="text-muted">No studios found for this period.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          <div class="ai-section">
            <h6 class="chart-title">Games released with AI declaration</h6>
            <p v-if="metrics.aiError" class="text-muted">{{ metrics.aiError }}</p>
            <div v-else class="metric-grid mb-4">
              <div class="metric-card" v-for="card in aiNumberCards" :key="card.label">
                <div class="metric-label">{{ card.label }}</div>
                <div class="metric-value">
                  <span v-if="card.pending" class="metric-pending">…</span>
                  <span v-else>{{ card.display }}</span>
                </div>
                <div v-if="card.trend" class="metric-trend" :class="'trend-' + card.trend.direction">
                  <span v-if="card.trend.pending" class="metric-pending">…</span>
                  <template v-else>
                    <i class="fas" :class="card.trend.icon" aria-hidden="true"></i>
                    {{ card.trend.label }}
                  </template>
                </div>
              </div>
            </div>
            <div v-if="!metrics.aiError" class="chart-panel">
              <h6 class="chart-title">Games released with AI declaration: {{ metrics.period.label }}</h6>
              <p class="chart-subtitle text-muted">Daily releases in the selected month</p>
              <div class="chart-wrap">
                <div v-if="metrics.aiDaily == null" class="chart-loader" role="status" aria-label="Loading chart">
                  <i class="fas fa-spinner fa-spin"></i>
                </div>
                <canvas v-show="metrics.aiDaily != null" ref="aiChartEl"></canvas>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed, inject, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import {
  Chart,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  DoughnutController,
  ArcElement
} from 'chart.js'
import cubeService from '../services/cubeService'
import { getItadUrl } from '../services/itadService'
import { getSteamStoreUrl } from '../services/outboundLinks'
import { getTimeMachineOptions } from '../utils/timeMachine'

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  DoughnutController,
  ArcElement
)

const GOLD = '#d4af37'
const GOLD_SOFT = 'rgba(212, 175, 55, 0.75)'
const MUTED = '#94a3b8'
const GRID = 'rgba(148, 163, 184, 0.18)'
const SLATE = '#64748b'
const POSITIVE_GREEN = '#6ee7b7'
const NEGATIVE_RED = '#fca5a5'
const HC_WHITE = '#ffffff'
const HC_WHITE_SOFT = 'rgba(255, 255, 255, 0.9)'
const HC_GREY = '#c0c0c0'
const HC_GRID = 'rgba(255, 255, 255, 0.28)'

/** Soft multi-hue palette for genre/tag bars (dark theme friendly) */
const CATEGORY_PALETTE = [
  { fill: 'rgba(212, 175, 55, 0.78)', stroke: '#d4af37' },
  { fill: 'rgba(110, 231, 183, 0.78)', stroke: '#6ee7b7' },
  { fill: 'rgba(125, 211, 252, 0.78)', stroke: '#7dd3fc' },
  { fill: 'rgba(253, 164, 175, 0.78)', stroke: '#fda4af' },
  { fill: 'rgba(253, 186, 116, 0.78)', stroke: '#fdba74' },
  { fill: 'rgba(163, 230, 53, 0.78)', stroke: '#a3e635' },
  { fill: 'rgba(103, 232, 249, 0.78)', stroke: '#67e8f9' },
  { fill: 'rgba(249, 168, 212, 0.78)', stroke: '#f9a8d4' },
  { fill: 'rgba(147, 197, 253, 0.78)', stroke: '#93c5fd' },
  { fill: 'rgba(252, 211, 77, 0.78)', stroke: '#fcd34d' },
  { fill: 'rgba(134, 239, 172, 0.78)', stroke: '#86efac' },
  { fill: 'rgba(165, 180, 252, 0.78)', stroke: '#a5b4fc' }
]

const HC_CATEGORY_PALETTE = [
  { fill: HC_WHITE_SOFT, stroke: HC_WHITE },
  { fill: 'rgba(192, 192, 192, 0.9)', stroke: HC_GREY }
]

function categoryColors(count, highContrast = false) {
  const palette = highContrast ? HC_CATEGORY_PALETTE : CATEGORY_PALETTE
  return Array.from({ length: count }, (_, i) => palette[i % palette.length])
}

function formatDayLabel(ymd) {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric'
  })
}

function tooltipDefaults(highContrast = false) {
  if (highContrast) {
    return {
      backgroundColor: '#000000',
      titleColor: HC_WHITE,
      bodyColor: HC_WHITE,
      borderColor: HC_WHITE,
      borderWidth: 1
    }
  }
  return {
    backgroundColor: '#1e293b',
    titleColor: GOLD,
    bodyColor: '#e8eef7',
    borderColor: 'rgba(212, 175, 55, 0.45)',
    borderWidth: 1
  }
}

function buildDayBarChart(canvas, series, label, onSelect, highContrast = false) {
  const tick = highContrast ? HC_WHITE : MUTED
  const grid = highContrast ? HC_GRID : GRID
  return new Chart(canvas, {
    type: 'bar',
    data: {
      labels: series.map((row) => formatDayLabel(row.date)),
      datasets: [{
        label,
        data: series.map((row) => row.count),
        backgroundColor: highContrast ? HC_WHITE_SOFT : GOLD_SOFT,
        borderColor: highContrast ? HC_WHITE : GOLD,
        borderWidth: 1,
        borderRadius: 4,
        maxBarThickness: 36
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onClick: (_event, elements) => {
        if (!onSelect || !elements.length) return
        const idx = elements[0].index
        const row = series[idx]
        if (row) onSelect(row, idx)
      },
      plugins: { legend: { display: false }, tooltip: tooltipDefaults(highContrast) },
      scales: {
        x: {
          ticks: { color: tick, maxRotation: 45, minRotation: 0, autoSkip: true, maxTicksLimit: 16 },
          grid: { color: grid },
          border: { display: false }
        },
        y: {
          beginAtZero: true,
          ticks: { color: tick, precision: 0 },
          grid: { color: grid },
          border: { display: false }
        }
      }
    }
  })
}

function buildHorizontalBarChart(canvas, labels, values, datasetLabel, onSelect, { multicolor = false, highContrast = false } = {}) {
  const colors = multicolor
    ? categoryColors(labels.length, highContrast)
    : null
  const tick = highContrast ? HC_WHITE : MUTED
  const grid = highContrast ? HC_GRID : GRID
  return new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: datasetLabel,
        data: values,
        backgroundColor: colors
          ? colors.map((c) => c.fill)
          : (highContrast ? HC_WHITE_SOFT : GOLD_SOFT),
        borderColor: colors
          ? colors.map((c) => c.stroke)
          : (highContrast ? HC_WHITE : GOLD),
        borderWidth: 1,
        borderRadius: 4,
        maxBarThickness: 28
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      onClick: (_event, elements) => {
        if (!onSelect || !elements.length) return
        onSelect(labels[elements[0].index], elements[0].index)
      },
      plugins: { legend: { display: false }, tooltip: tooltipDefaults(highContrast) },
      scales: {
        x: {
          beginAtZero: true,
          ticks: { color: tick, precision: 0 },
          grid: { color: grid },
          border: { display: false }
        },
        y: {
          ticks: { color: tick, autoSkip: false },
          grid: { display: false },
          border: { display: false }
        }
      }
    }
  })
}

function buildDoughnutChart(canvas, labels, values, colors, onSelect, highContrast = false) {
  const safeValues = values.map((v) => Number(v) || 0)
  if (safeValues.every((v) => v <= 0)) {
    return null
  }
  const hcColors = labels.map((_, i) => (i % 2 === 0 ? HC_WHITE : HC_GREY))
  return new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data: safeValues,
        backgroundColor: highContrast ? hcColors : colors,
        borderColor: highContrast ? '#000000' : '#0f172a',
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onClick: (_event, elements) => {
        if (!onSelect || !elements.length) return
        onSelect(labels[elements[0].index], elements[0].index)
      },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: highContrast ? HC_WHITE : MUTED, boxWidth: 12 }
        },
        tooltip: tooltipDefaults(highContrast)
      }
    }
  })
}

function buildAiStackedChart(canvas, series, highContrast = false) {
  const tick = highContrast ? HC_WHITE : MUTED
  const grid = highContrast ? HC_GRID : GRID
  return new Chart(canvas, {
    type: 'bar',
    data: {
      labels: series.map((row) => formatDayLabel(row.date)),
      datasets: [
        {
          label: 'With AI declaration',
          data: series.map((row) => row.withAi),
          backgroundColor: highContrast ? HC_WHITE_SOFT : GOLD_SOFT,
          borderColor: highContrast ? HC_WHITE : GOLD,
          borderWidth: 1,
          stack: 'releases',
          maxBarThickness: 36
        },
        {
          label: 'Without AI declaration',
          data: series.map((row) => row.withoutAi),
          backgroundColor: highContrast ? 'rgba(192, 192, 192, 0.9)' : 'rgba(100, 116, 139, 0.8)',
          borderColor: highContrast ? HC_GREY : SLATE,
          borderWidth: 1,
          stack: 'releases',
          maxBarThickness: 36
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: tick, boxWidth: 12 }
        },
        tooltip: tooltipDefaults(highContrast)
      },
      scales: {
        x: {
          stacked: true,
          ticks: { color: tick, maxRotation: 45, minRotation: 0, autoSkip: true, maxTicksLimit: 16 },
          grid: { color: grid },
          border: { display: false }
        },
        y: {
          stacked: true,
          beginAtZero: true,
          ticks: { color: tick, precision: 0 },
          grid: { color: grid },
          border: { display: false }
        }
      }
    }
  })
}

function sharePercent(part, total) {
  if (part == null || total == null) return null
  const numerator = Number(part)
  const denominator = Number(total)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null
  return (numerator / denominator) * 100
}

function comparisonTrendLabel(period) {
  if (!period?.isCurrent) return 'vs last month'
  const end = period.prevMonthToDateRange?.[1]
  const day = end ? Number(String(end).slice(8, 10)) : null
  if (!day || !period.prevMonthLabel) return 'vs last month to date'
  return `vs ${period.prevMonthLabel} 1–${day}`
}

function trendVsPrevious(current, previous) {
  if (current == null || previous == null) return { pending: true, direction: 'flat', icon: 'fa-minus', label: '' }
  if (previous === 0) {
    if (current === 0) return { pending: false, direction: 'flat', icon: 'fa-minus', label: '0% vs last month' }
    return { pending: false, direction: 'up', icon: 'fa-arrow-up', label: 'New vs last month' }
  }
  const change = ((current - previous) / previous) * 100
  if (Math.abs(change) < 0.05) {
    return { pending: false, direction: 'flat', icon: 'fa-minus', label: '0% vs last month' }
  }
  const direction = change > 0 ? 'up' : 'down'
  return {
    pending: false,
    direction,
    icon: direction === 'up' ? 'fa-arrow-up' : 'fa-arrow-down',
    label: `${Math.abs(change).toFixed(1)}% vs last month`
  }
}

export default {
  name: 'StateOfSteam',
  setup() {
    const isHighContrast = inject('isHighContrast', ref(false))
    const timeMachineOptions = getTimeMachineOptions()
    const selectedMonth = ref('this-month')
    const isLoading = ref(false)
    const error = ref('')
    const metrics = ref(null)
    const historicalError = ref('')
    let loadAbort = null

    const releasedChartEl = ref(null)
    const genresChartEl = ref(null)
    const tagsChartEl = ref(null)
    const freePaidChartEl = ref(null)
    const scoreMixChartEl = ref(null)
    const sentimentChartEl = ref(null)
    const aiChartEl = ref(null)

    /** @type {import('vue').Ref<null | { chart: string, title: string, loading: boolean, error: string, games: any[] }>} */
    const drill = ref(null)
    let drillToken = 0

    const genreFilter = reactive({ query: '', open: false, loading: false, options: [], active: 0 })
    const tagFilter = reactive({ query: '', open: false, loading: false, options: [], active: 0 })
    const categoryFilters = { genre: genreFilter, tag: tagFilter }
    const categorySearchTimers = { genre: 0, tag: 0 }
    const categorySearchAborts = { genre: null, tag: null }

    const charts = []

    const periodLabel = computed(() =>
      timeMachineOptions.find((o) => o.value === selectedMonth.value)?.label || 'This month'
    )

    const releasedMonthTotal = computed(() =>
      (metrics.value?.releasedInMonthDaily || []).reduce((sum, row) => sum + (row.count || 0), 0)
    )

    const bigNumberCards = computed(() => {
      const m = metrics.value
      if (!m) return []
      const histPending = m.historicalStatus === 'loading'
      return [
        {
          label: `Released: ${m.period.label}`,
          value: m.selectedMonthReleases,
          pending: m.selectedMonthReleases == null
        },
        {
          label: `Released: ${m.period.prevMonthLabel}`,
          value: m.previousMonthReleases,
          pending: histPending && m.previousMonthReleases == null
        },
        {
          label: `Released: ${m.period.yearLabel}`,
          value: m.selectedYearReleases,
          pending: histPending && m.selectedYearReleases == null
        },
        {
          label: `Released: ${m.period.prevYearLabel}`,
          value: m.previousYearReleases,
          pending: histPending && m.previousYearReleases == null
        }
      ]
    })

    const reviewStatCards = computed(() => {
      const t = metrics.value?.reviewTotals
      if (!t) {
        return [
          { label: 'Positive reviews', display: '…' },
          { label: 'Negative reviews', display: '…' },
          { label: 'Total reviews', display: '…' },
          { label: 'Positive share', display: '…' }
        ]
      }
      const share = Number(t.positiveShare) || 0
      return [
        { label: 'Positive reviews', display: formatNumber(t.positive) },
        { label: 'Negative reviews', display: formatNumber(t.negative) },
        { label: 'Total reviews', display: formatNumber(t.total) },
        { label: 'Positive share', display: `${share.toFixed(1)}%` }
      ]
    })

    const sentimentBoards = computed(() => {
      const m = metrics.value
      if (!m) return []
      return [
        {
          title: 'Most loved',
          subtitle: 'Min 1000 reviews · by positive %',
          metricHeader: 'Love %',
          rows: m.mostLoved,
          format: (g) => `${g.loveRate.toFixed(1)}%`
        },
        {
          title: 'Most hated',
          subtitle: 'Min 1000 reviews · by negative %',
          metricHeader: 'Hate %',
          rows: m.mostHated,
          format: (g) => `${g.hateRate.toFixed(1)}%`
        },
        {
          title: 'Most mixed',
          subtitle: 'Closest to 50/50 · min 1000 reviews',
          metricHeader: 'Pos %',
          rows: m.mostMixed,
          format: (g) => `${g.loveRate.toFixed(1)}%`
        }
      ]
    })

    const studioBoards = computed(() => {
      const m = metrics.value
      if (!m) return []
      return [
        {
          title: 'Most prolific publishers',
          subtitle: `Games released in ${m.period.label}`,
          nameHeader: 'Publisher',
          metricHeader: 'Reviews',
          rows: m.prolificPublishers,
          format: (s) => formatNumber(s.reviews)
        },
        {
          title: 'Most prolific developers',
          subtitle: `Games released in ${m.period.label}`,
          nameHeader: 'Developer',
          metricHeader: 'Reviews',
          rows: m.prolificDevelopers,
          format: (s) => formatNumber(s.reviews)
        },
        {
          title: 'Most revered publishers',
          subtitle: 'Min 100 reviews · by love rate',
          nameHeader: 'Publisher',
          metricHeader: 'Love %',
          rows: m.reveredPublishers,
          format: (s) => `${s.loveRate.toFixed(1)}%`
        },
        {
          title: 'Most revered developers',
          subtitle: 'Min 100 reviews · by love rate',
          nameHeader: 'Developer',
          metricHeader: 'Love %',
          rows: m.reveredDevelopers,
          format: (s) => `${s.loveRate.toFixed(1)}%`
        }
      ]
    })

    const aiNumberCards = computed(() => {
      const m = metrics.value
      if (!m) return []
      const monthShare = sharePercent(m.aiMonthCount, m.aiMonthTotal)
      const previousShare = sharePercent(m.aiPreviousMonthCount, m.aiPreviousMonthTotal)
      const versus = comparisonTrendLabel(m.period)
      const allTimeLabel = m.period?.isCurrent
        ? 'Games released with AI declaration: all time'
        : `Games released with AI declaration: thru ${m.period?.label || 'month'}`
      const countTrend = trendVsPrevious(m.aiMonthCount, m.aiPreviousMonthCount)
      const shareTrend = trendVsPrevious(monthShare, previousShare)
      if (!countTrend.pending) countTrend.label = countTrend.label.replace('vs last month', versus)
      if (!shareTrend.pending) shareTrend.label = shareTrend.label.replace('vs last month', versus)
      return [
        {
          label: `Games released with AI declaration: ${m.period?.label || 'this month'}`,
          pending: m.aiMonthCount == null,
          display: formatNumber(m.aiMonthCount),
          trend: countTrend
        },
        {
          label: `Share of releases with AI declaration: ${m.period?.label || 'this month'}`,
          pending: monthShare == null,
          display: monthShare == null ? '' : `${monthShare.toFixed(1)}%`,
          trend: shareTrend
        },
        {
          label: allTimeLabel,
          pending: m.aiAllTimeCount == null,
          display: formatNumber(m.aiAllTimeCount),
          trend: null
        }
      ]
    })

    const formatNumber = (value) => {
      const n = Number(value) || 0
      return n.toLocaleString()
    }

    const destroyCharts = () => {
      while (charts.length) {
        const chart = charts.pop()
        chart.destroy()
      }
    }

    const track = (chart) => {
      if (chart) charts.push(chart)
      return chart
    }

    const safeChart = (fn) => {
      try {
        return track(fn())
      } catch (err) {
        console.warn('Chart render skipped:', err)
        return null
      }
    }

    const clearDrill = async () => {
      drillToken += 1
      const wasOpen = !!drill.value
      drill.value = null
      if (wasOpen) await renderCharts()
    }

    const openDrill = async (chart, title, queryOpts) => {
      const token = ++drillToken
      drill.value = { chart, title, loading: true, error: '', games: [] }
      destroyCharts()
      try {
        const games = await cubeService.getStateOfSteamDrilldownGames({
          dateRange: metrics.value?.period?.range,
          ...queryOpts
        })
        if (token !== drillToken) return
        drill.value = { chart, title, loading: false, error: '', games }
      } catch (err) {
        console.error('Drill-down failed:', err)
        if (token !== drillToken) return
        drill.value = {
          chart,
          title,
          loading: false,
          error: 'Could not load games for this selection.',
          games: []
        }
      }
    }

    const onReleasedBarClick = (row) => {
      if (!row?.date) return
      openDrill('released', `Released ${formatDayLabel(row.date)}`, { day: row.date })
    }

    const onGenreBarClick = (genre) => {
      if (!genre) return
      openDrill('genres', `${genre}: ${metrics.value?.period?.label || ''}`, { genre })
    }

    const onTagBarClick = (tag) => {
      if (!tag) return
      openDrill('tags', `${tag}: ${metrics.value?.period?.label || ''}`, { tag })
    }

    const chartCategoryOptions = (kind, query) => {
      const q = String(query || '').trim().toLowerCase()
      const rows = kind === 'genre'
        ? (metrics.value?.genresInMonth || [])
        : (metrics.value?.tagsInMonth || [])
      return rows
        .map((row) => ({
          name: kind === 'genre' ? row.genre : row.tag,
          count: row.count
        }))
        .filter((row) => row.name && (!q || row.name.toLowerCase().includes(q)))
        .slice(0, 12)
    }

    const resetCategoryFilters = () => {
      for (const kind of ['genre', 'tag']) {
        clearTimeout(categorySearchTimers[kind])
        if (categorySearchAborts[kind]) categorySearchAborts[kind].abort()
        const filter = categoryFilters[kind]
        filter.query = ''
        filter.open = false
        filter.loading = false
        filter.options = []
        filter.active = 0
      }
    }

    const openCategoryFilter = (kind) => {
      const filter = categoryFilters[kind]
      filter.open = true
      filter.active = 0
      const q = filter.query.trim()
      if (!q) {
        filter.loading = false
        filter.options = chartCategoryOptions(kind, '')
        return
      }
      if (!filter.options.length) {
        filter.options = chartCategoryOptions(kind, q)
      }
    }

    const closeCategoryFilterSoon = (kind) => {
      setTimeout(() => {
        categoryFilters[kind].open = false
      }, 150)
    }

    const runCategorySearch = async (kind) => {
      const filter = categoryFilters[kind]
      const q = filter.query.trim()
      if (!q) return
      if (categorySearchAborts[kind]) categorySearchAborts[kind].abort()
      const controller = new AbortController()
      categorySearchAborts[kind] = controller
      filter.loading = true
      try {
        const options = await cubeService.searchStateOfSteamCategories({
          kind,
          dateRange: metrics.value?.period?.range,
          query: q,
          signal: controller.signal
        })
        if (controller.signal.aborted || filter.query.trim() !== q) return
        filter.options = options
        filter.active = 0
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return
        console.warn('Category search failed:', err)
      } finally {
        if (categorySearchAborts[kind] === controller) filter.loading = false
      }
    }

    const onCategoryFilterInput = (kind) => {
      const filter = categoryFilters[kind]
      filter.open = true
      filter.active = 0
      const q = filter.query.trim()
      filter.options = chartCategoryOptions(kind, q)
      clearTimeout(categorySearchTimers[kind])
      if (!q) {
        if (categorySearchAborts[kind]) categorySearchAborts[kind].abort()
        filter.loading = false
        return
      }
      filter.loading = true
      categorySearchTimers[kind] = setTimeout(() => runCategorySearch(kind), 250)
    }

    const selectCategory = (kind, name) => {
      if (!name) return
      const filter = categoryFilters[kind]
      filter.query = name
      filter.open = false
      if (kind === 'genre') onGenreBarClick(name)
      else onTagBarClick(name)
    }

    const onCategoryFilterKeydown = (kind, event) => {
      const filter = categoryFilters[kind]
      if (event.key === 'Escape') {
        filter.open = false
        return
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        if (!filter.open) openCategoryFilter(kind)
        if (!filter.options.length) return
        const delta = event.key === 'ArrowDown' ? 1 : -1
        filter.active = (filter.active + delta + filter.options.length) % filter.options.length
        return
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        const option = filter.options[filter.active] || filter.options[0]
        if (option) selectCategory(kind, option.name)
      }
    }

    const onFreePaidSliceClick = (label) => {
      if (label !== 'Free' && label !== 'Paid') return
      const isFree = label === 'Free'
      openDrill('freePaid', `${label} games: ${metrics.value?.period?.label || ''}`, { isFree })
    }

    const onDocumentPointerDown = (event) => {
      if (!drill.value) return
      const root = event.target?.closest?.('[data-drill-root]')
      if (root && root.getAttribute('data-drill-root') === drill.value.chart) return
      clearDrill()
    }

    const renderCharts = async () => {
      await nextTick()
      if (drill.value) return
      destroyCharts()
      const m = metrics.value
      if (!m) return
      const hc = !!isHighContrast.value

      if (releasedChartEl.value && m.releasedInMonthDaily?.length) {
        safeChart(() => buildDayBarChart(
          releasedChartEl.value,
          m.releasedInMonthDaily,
          'Released',
          onReleasedBarClick,
          hc
        ))
      }
      if (genresChartEl.value && m.genresInMonth?.length) {
        safeChart(() => buildHorizontalBarChart(
          genresChartEl.value,
          m.genresInMonth.map((r) => r.genre),
          m.genresInMonth.map((r) => r.count),
          'Games',
          onGenreBarClick,
          { multicolor: true, highContrast: hc }
        ))
      }
      if (tagsChartEl.value && m.tagsInMonth?.length) {
        safeChart(() => buildHorizontalBarChart(
          tagsChartEl.value,
          m.tagsInMonth.map((r) => r.tag),
          m.tagsInMonth.map((r) => r.count),
          'Games',
          onTagBarClick,
          { multicolor: true, highContrast: hc }
        ))
      }
      if (scoreMixChartEl.value && m.reviewScoreMix?.length) {
        safeChart(() => buildHorizontalBarChart(
          scoreMixChartEl.value,
          m.reviewScoreMix.map((r) => r.score),
          m.reviewScoreMix.map((r) => r.count),
          'Games',
          undefined,
          { highContrast: hc }
        ))
      }
      if (freePaidChartEl.value) {
        safeChart(() => buildDoughnutChart(
          freePaidChartEl.value,
          ['Free', 'Paid'],
          [m.freeVsPaid?.free, m.freeVsPaid?.paid],
          [GOLD, SLATE],
          onFreePaidSliceClick,
          hc
        ))
      }
      if (sentimentChartEl.value) {
        safeChart(() => buildDoughnutChart(
          sentimentChartEl.value,
          ['Positive', 'Negative'],
          [m.reviewTotals?.positive, m.reviewTotals?.negative],
          [POSITIVE_GREEN, NEGATIVE_RED],
          undefined,
          hc
        ))
      }
      if (aiChartEl.value && m.aiDaily?.length) {
        safeChart(() => buildAiStackedChart(aiChartEl.value, m.aiDaily, hc))
      }
    }

    watch(isHighContrast, () => {
      renderCharts()
    })

    const loadMetrics = async () => {
      if (loadAbort) loadAbort.abort()
      loadAbort = new AbortController()
      const { signal } = loadAbort

      isLoading.value = true
      error.value = ''
      historicalError.value = ''
      metrics.value = null
      drill.value = null
      drillToken += 1
      resetCategoryFilters()
      let renderChain = Promise.resolve()
      let renderTimer = null
      const scheduleRender = () => {
        clearTimeout(renderTimer)
        renderTimer = setTimeout(() => {
          renderChain = renderChain.then(async () => {
            if (signal.aborted) return
            await renderCharts()
          })
        }, 80)
      }
      try {
        const result = await cubeService.getStateOfSteamMetrics(selectedMonth.value, {
          signal,
          onUpdate: (next) => {
            if (signal.aborted || !next) return
            metrics.value = next
            historicalError.value = next.historicalError || ''
            scheduleRender()
          },
          onHistorical: (hist) => {
            if (signal.aborted || !metrics.value) return
            metrics.value = { ...metrics.value, ...hist }
            historicalError.value = hist.historicalError || ''
          }
        })
        if (signal.aborted) return
        if (!metrics.value && result) metrics.value = result
        historicalError.value = metrics.value?.historicalError || ''
        clearTimeout(renderTimer)
        await renderChain
        if (!signal.aborted) await renderCharts()
      } catch (err) {
        if (err?.name === 'AbortError' || signal.aborted) return
        console.error('State of Steam metrics failed:', err)
        metrics.value = null
        error.value = 'Could not load Steam metrics. Check your Cube connection and try again.'
      } finally {
        if (!signal.aborted) isLoading.value = false
      }
    }

    onMounted(() => {
      document.addEventListener('pointerdown', onDocumentPointerDown)
      loadMetrics()
    })

    onBeforeUnmount(() => {
      if (loadAbort) loadAbort.abort()
      resetCategoryFilters()
      document.removeEventListener('pointerdown', onDocumentPointerDown)
      destroyCharts()
    })

    return {
      timeMachineOptions,
      selectedMonth,
      isLoading,
      error,
      metrics,
      historicalError,
      periodLabel,
      releasedChartEl,
      genresChartEl,
      tagsChartEl,
      freePaidChartEl,
      scoreMixChartEl,
      sentimentChartEl,
      aiChartEl,
      drill,
      clearDrill,
      genreFilter,
      tagFilter,
      openCategoryFilter,
      onCategoryFilterInput,
      onCategoryFilterKeydown,
      closeCategoryFilterSoon,
      selectCategory,
      getItadUrl,
      getSteamStoreUrl,
      releasedMonthTotal,
      bigNumberCards,
      aiNumberCards,
      reviewStatCards,
      sentimentBoards,
      studioBoards,
      formatNumber,
      loadMetrics
    }
  }
}
</script>

<style scoped>
.time-machine-label {
  color: var(--color-accent);
  font-size: 0.85rem;
  font-weight: 600;
  white-space: nowrap;
}

.time-machine-select {
  min-width: 9.5rem;
  background: var(--color-surface);
  border-color: rgba(212, 175, 55, 0.45);
  color: var(--color-text);
}

.period-banner {
  margin-bottom: var(--spacing-lg);
  font-size: 0.95rem;
}

.period-banner strong {
  color: var(--color-accent);
}

.source-pill {
  margin-left: 0.5rem;
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-accent);
  border: 1px solid rgba(212, 175, 55, 0.35);
  padding: 0.1rem 0.4rem;
  border-radius: 999px;
  vertical-align: middle;
}

.historical-note {
  margin: -0.5rem 0 1rem;
  font-size: 0.8rem;
}

.metric-pending {
  opacity: 0.55;
  letter-spacing: 0.15em;
}

.chart-panel {
  background: rgba(15, 23, 42, 0.45);
  border: 1px solid rgba(212, 175, 55, 0.28);
  border-radius: var(--radius);
  padding: var(--spacing-lg);
  height: 100%;
}

.chart-title {
  margin: 0;
  color: var(--color-accent);
  font-family: var(--font-body);
  font-size: 1.05rem;
}

.chart-subtitle {
  margin: 0.25rem 0 0.75rem;
  font-size: 0.85rem;
}

.chart-filter {
  position: relative;
  margin-bottom: 0.85rem;
}

.chart-filter-input {
  background: var(--color-surface);
  border-color: rgba(212, 175, 55, 0.45);
  color: var(--color-text);
}

.chart-filter-input:focus {
  background: var(--color-surface);
  border-color: var(--color-accent);
  color: var(--color-text);
  box-shadow: 0 0 0 3px var(--color-accent-soft);
}

.chart-filter-menu {
  position: absolute;
  z-index: 20;
  top: calc(100% + 0.2rem);
  left: 0;
  right: 0;
  margin: 0;
  padding: 0.25rem 0;
  list-style: none;
  max-height: 220px;
  overflow: auto;
  background: #0f172a;
  border: 1px solid rgba(212, 175, 55, 0.45);
  border-radius: var(--radius);
  box-shadow: var(--shadow-md);
}

.chart-filter-option,
.chart-filter-status {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.4rem 0.75rem;
  font-size: 0.85rem;
}

.chart-filter-option {
  cursor: pointer;
  color: var(--color-text);
}

.chart-filter-option.active,
.chart-filter-option:hover {
  background: rgba(212, 175, 55, 0.16);
}

.chart-filter-status {
  color: var(--color-text-muted);
}

.chart-wrap {
  position: relative;
  height: 240px;
}

.chart-loader {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-accent);
  font-size: 1.4rem;
}

.chart-loader-cell {
  text-align: center;
  color: var(--color-accent);
  padding: 1.25rem 0;
}

.chart-wrap-clickable {
  cursor: pointer;
}

.chart-wrap-genres {
  height: min(520px, max(280px, calc(var(--genre-count, 12) * 28px)));
}

.chart-wrap-doughnut {
  height: 260px;
}

.drilldown-panel {
  min-height: 240px;
  max-height: 420px;
  display: flex;
  flex-direction: column;
}

.drilldown-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}

.drilldown-title {
  color: var(--color-text);
  font-size: 0.9rem;
  font-weight: 600;
}

.drilldown-status {
  padding: 0.5rem 0;
  font-size: 0.9rem;
}

.drilldown-list {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow: auto;
  flex: 1;
}

.drilldown-item {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.25rem 1rem;
  padding: 0.55rem 0;
  border-bottom: 1px solid rgba(148, 163, 184, 0.15);
}

.drilldown-game-name {
  grid-column: 1 / -1;
  color: var(--color-text);
  font-weight: 600;
  font-size: 0.9rem;
}

.drilldown-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 0.75rem;
  font-size: 0.75rem;
}

.drilldown-links {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  font-size: 0.8rem;
  white-space: nowrap;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: var(--spacing-md);
}

.metric-card {
  background: rgba(15, 23, 42, 0.45);
  border: 1px solid rgba(212, 175, 55, 0.28);
  border-radius: var(--radius);
  padding: var(--spacing-lg) var(--spacing-md);
  text-align: center;
}

.metric-label {
  color: var(--color-text-muted);
  font-size: 0.75rem;
  letter-spacing: 0.02em;
  margin-bottom: var(--spacing-sm);
  text-transform: uppercase;
}

.metric-value {
  color: var(--color-accent);
  font-family: var(--font-body);
  font-size: clamp(1.35rem, 2.6vw, 2rem);
  font-weight: 700;
  line-height: 1.1;
}

.ai-section {
  margin-top: 1.5rem;
  padding-top: 1.25rem;
  border-top: 1px solid rgba(212, 175, 55, 0.2);
}

.metric-trend {
  margin-top: 0.45rem;
  font-size: 0.8rem;
  color: var(--color-text-muted);
}

.metric-trend i {
  margin-right: 0.25rem;
}

.trend-up {
  color: #6ee7b7;
}

.trend-down {
  color: #fca5a5;
}

.trend-flat {
  color: var(--color-text-muted);
}

.leaderboard {
  max-height: 360px;
  overflow: auto;
}

.leaderboard .table {
  font-size: 0.85rem;
}
</style>
