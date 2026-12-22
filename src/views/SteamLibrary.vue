<template>
  <div class="steam-library">
    <!-- Error Banner -->
    <div v-if="steamState.error" class="alert alert-warning mb-3 d-flex justify-content-between align-items-center">
      <span><i class="fas fa-exclamation-triangle me-2"></i>{{ steamState.error }}</span>
      <button type="button" class="btn btn-sm btn-outline-dark" @click="refreshLibrary">Retry</button>
    </div>

    <!-- Loading State -->
    <div v-if="steamState.loading && !steamState.loaded" class="card">
      <div class="card-body text-center py-5">
        <i class="fas fa-spinner fa-spin fa-3x text-primary mb-3"></i>
        <h5>Connecting to Steam...</h5>
        <p class="text-muted mb-0">Checking your Steam session and library.</p>
      </div>
    </div>

    <!-- Logged-Out Onboarding Card -->
    <div v-else-if="!steamState.authenticated" class="card steam-hero-card">
      <div class="card-body p-4 p-md-5">
        <h2 class="mb-4">Connect Your Steam Library</h2>

        <div class="row g-3 mb-4">
          <div class="col-md-4">
            <div class="p-3 rounded steam-perk-box h-100 d-flex align-items-center">
              <h6 class="mb-0"><i class="fas fa-chart-bar text-danger me-2"></i>Library Analytics</h6>
            </div>
          </div>
          <div class="col-md-4">
            <div class="p-3 rounded steam-perk-box h-100 d-flex align-items-center">
              <h6 class="mb-0"><i class="fas fa-gem text-info me-2"></i>Oust Your Unplayed Gems</h6>
            </div>
          </div>
          <div class="col-md-4">
            <div class="p-3 rounded steam-perk-box h-100 d-flex align-items-center">
              <h6 class="mb-0"><i class="fas fa-satellite-dish text-warning me-2"></i>On Your Radar</h6>
            </div>
          </div>
        </div>

        <button type="button" class="btn btn-primary btn-lg" @click="handleLogin">
          <i class="fab fa-steam me-2"></i>Sign in through Steam
        </button>
        <p class="small text-muted mt-3 mb-1">
          Note: To read your owned games, your Steam profile’s <strong>Game details</strong> privacy setting must be set to <strong>Public</strong>.
        </p>
        <p class="small text-muted mb-2">
          <i class="fas fa-shield-alt me-1 text-info"></i>
          <strong>Privacy first:</strong> Your Steam profile and game library are never stored on our servers, in cookies, or in browser storage—they stay strictly in temporary browser memory and are automatically cleared when you sign out or leave the page. Only anonymous, aggregate statistics (no Steam ID, username, or game lists) are recorded to improve the tool.
          <router-link to="/about#privacy" class="ms-1">Privacy &amp; Data Notice</router-link>
        </p>
        <p class="small text-muted mb-0">
          Powered by Steam. Not affiliated with Valve Corporation. Steam and the Steam logo are trademarks of Valve Corporation.
        </p>
      </div>
    </div>

    <!-- Logged-In Dashboard -->
    <template v-else>
      <!-- Compact Profile Header -->
      <div class="card mb-3">
        <div class="card-body py-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div class="d-flex align-items-center gap-3" data-analytics-private="steam_profile">
            <img
              v-if="steamState.user?.avatar"
              :src="steamState.user.avatar"
              :alt="steamState.user.personaName"
              class="steam-avatar-md rounded"
            >
            <div>
              <div class="d-flex flex-wrap align-items-center gap-2">
                <h4 class="mb-0">
                  <a
                    :href="steamState.user?.profileUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-decoration-none text-reset"
                  >
                    {{ steamState.user?.personaName }}
                  </a>
                </h4>
                <span class="badge bg-secondary">{{ summaryTotalCount.toLocaleString() }} games</span>
              </div>
              <span class="small text-muted">
                SteamID64: <code>{{ steamState.user?.steamId }}</code> | Client-side memory only | Cleared on sign out or exit
              </span>
            </div>
          </div>

          <div class="d-flex flex-wrap gap-2">
            <button
              type="button"
              class="btn btn-outline-light btn-sm"
              :disabled="steamState.loading"
              @click="refreshLibrary"
              title="Re-read your live Steam library without storing a persistent session"
            >
              <i class="fas fa-sync-alt me-1" :class="{ 'fa-spin': steamState.loading }"></i>
              Re-sync with Steam
            </button>
            <button type="button" class="btn btn-outline-danger btn-sm" @click="handleLogout">
              <i class="fas fa-sign-out-alt me-1"></i>Sign Out
            </button>
          </div>
        </div>
      </div>

      <!-- Private Library Helper -->
      <div v-if="steamState.libraryPrivate" class="card mb-4 border-warning">
        <div class="card-body">
          <h5 class="text-warning mb-2">
            <i class="fas fa-lock me-2"></i>Your Steam Game Details Are Currently Private
          </h5>
          <p class="mb-3">
            You’re signed in, but Steam didn’t return your owned games list because your profile’s <strong>Game details</strong> setting is set to Private or Friends Only.
          </p>
          <ol class="mb-3">
            <li>Open your <a href="https://steamcommunity.com/my/edit/settings" target="_blank" rel="noopener noreferrer">Steam Privacy Settings</a>.</li>
            <li>Set <strong>My profile</strong> and <strong>Game details</strong> to <strong>Public</strong>.</li>
            <li>Come back here and click <strong>Re-check Library</strong>.</li>
          </ol>
          <div class="d-flex flex-wrap gap-2">
            <a
              href="https://steamcommunity.com/my/edit/settings"
              target="_blank"
              rel="noopener noreferrer"
              class="btn btn-warning btn-sm text-dark fw-bold"
            >
              <i class="fab fa-steam me-1"></i>Open Steam Privacy Settings
            </a>
            <button type="button" class="btn btn-outline-light btn-sm" @click="refreshLibrary">
              <i class="fas fa-sync-alt me-1"></i>Re-check Library
            </button>
          </div>
        </div>
      </div>

      <template v-else>
        <!-- SECTION 1: YOUR STEAM SUMMARY -->
        <div class="section-heading">
          <h3>Your Steam Summary</h3>
        </div>

        <div class="row g-2 mb-3">
          <div class="col-6 col-md-4 col-xl-2">
            <div class="card h-100 kpi-card">
              <div class="card-body p-2 px-3">
                <div class="kpi-label">Owned Games</div>
                <div class="kpi-value kpi-bright">{{ summaryTotalCount.toLocaleString() }}</div>
                <div class="kpi-sub">{{ playedPct }}% played ({{ playedCount.toLocaleString() }})</div>
              </div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="card h-100 kpi-card">
              <div class="card-body p-2 px-3">
                <div class="kpi-label">Total Hours</div>
                <div class="kpi-value kpi-bright">{{ totalHours.toLocaleString() }}h</div>
                <div class="kpi-sub">Avg {{ avgPlayedHours }}h | Med {{ medianPlayedHours }}h</div>
              </div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="card h-100 kpi-card kpi-hot">
              <div class="card-body p-2 px-3">
                <div class="kpi-label">Active (12m)</div>
                <div class="kpi-value kpi-crimson">{{ recent12mGames.length.toLocaleString() }}</div>
                <div class="kpi-sub">{{ recent12mHours.toLocaleString() }}h across these titles</div>
              </div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="card h-100 kpi-card">
              <div class="card-body p-2 px-3">
                <div class="kpi-label">Unplayed (0h)</div>
                <div class="kpi-value kpi-gold">{{ summaryUnplayedCount.toLocaleString() }}</div>
                <div class="kpi-sub">{{ unplayedPct }}% backlog | {{ under1hCount }} under 1h</div>
              </div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="card h-100 kpi-card">
              <div class="card-body p-2 px-3">
                <div class="kpi-label">Demos Played</div>
                <div class="kpi-value kpi-blue">{{ demosPlayedCount.toLocaleString() }}</div>
                <div class="kpi-sub">{{ demosPlayedHours }}h across {{ demosTotalCount }} demos</div>
              </div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="card h-100 kpi-card">
              <div class="card-body p-2 px-3">
                <div class="kpi-label">Most Played Game</div>
                <div class="kpi-value kpi-bright fs-6 text-truncate" :title="topGame?.name || '—'">{{ topGame?.name || '—' }}</div>
                <div class="kpi-sub" v-if="topGame">{{ formatHours(topGame.playtimeMinutes) }} ({{ top1SharePct }}%)</div>
              </div>
            </div>
          </div>
        </div>

        <!-- Analytics Charts Grid -->
        <div class="row g-3 mb-4">
          <div class="col-md-6 col-xl-3">
            <div class="card h-100 analytics-card">
              <div class="card-header py-2 px-3">
                <h6 class="mb-0 text-uppercase small fw-bold"><i class="fas fa-chart-pie me-2 text-danger"></i>% Played of Owned Games</h6>
              </div>
              <div class="card-body p-3">
                <div class="chart-box">
                  <canvas ref="playedPieChartRef"></canvas>
                </div>
              </div>
            </div>
          </div>
          <div class="col-md-6 col-xl-3">
            <div class="card h-100 analytics-card">
              <div class="card-header py-2 px-3">
                <h6 class="mb-0 text-uppercase small fw-bold"><i class="fas fa-chart-column me-2 text-danger"></i>Playtime Distribution</h6>
              </div>
              <div class="card-body p-3">
                <div class="chart-box">
                  <canvas ref="playtimeChartRef"></canvas>
                </div>
              </div>
            </div>
          </div>
          <div class="col-md-6 col-xl-3">
            <div class="card h-100 analytics-card">
              <div class="card-header py-2 px-3">
                <h6 class="mb-0 text-uppercase small fw-bold"><i class="fas fa-clock me-2 text-info"></i>Recency Breakdown</h6>
              </div>
              <div class="card-body p-3">
                <div class="chart-box">
                  <canvas ref="recencyChartRef"></canvas>
                </div>
              </div>
            </div>
          </div>
          <div class="col-md-6 col-xl-3">
            <div class="card h-100 analytics-card">
              <div class="card-header py-2 px-3">
                <h6 class="mb-0 text-uppercase small fw-bold"><i class="fas fa-trophy me-2 text-warning"></i>Top 8 Most Played Games</h6>
              </div>
              <div class="card-body p-3">
                <div class="chart-box">
                  <canvas ref="topGamesChartRef"></canvas>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- SECTION 2: YOUR PERSONALISED DISCOVERY -->
        <div class="section-heading">
          <h3>Your Personalised Discovery</h3>
        </div>

        <div class="card mb-4 taste-card">
          <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 px-3">
            <div>
              <h5 class="mb-0">
                <i class="fas fa-dna me-2 text-danger"></i>Analysing the types of games you played in the last 12 months
              </h5>
            </div>
            <div class="d-flex flex-wrap align-items-center gap-3">
              <div class="form-check form-switch mb-0 d-flex align-items-center gap-1">
                <input
                  id="tasteExcludeGeneric"
                  v-model="excludeGenericTags"
                  class="form-check-input"
                  type="checkbox"
                  @change="onToggleGenericTags"
                >
                <label class="form-check-label small" for="tasteExcludeGeneric">
                  Filter generic tags
                </label>
                <span class="info-tip-wrap" tabindex="0" aria-label="Generic tags excluded: Singleplayer, Indie, Action, Adventure, 2D, 3D, Casual">
                  <i class="fas fa-info-circle text-info"></i>
                  <span class="info-tip-box">
                    <strong>Filtered generic tags:</strong><br>
                    {{ genericTagListText }}
                  </span>
                </span>
              </div>
              <div class="form-check form-switch mb-0">
                <input
                  id="tasteHideOwned"
                  v-model="tasteHideOwned"
                  class="form-check-input"
                  type="checkbox"
                >
                <label class="form-check-label small" for="tasteHideOwned">
                  Hide owned
                </label>
              </div>
            </div>
          </div>

          <div class="card-body p-3">
            <!-- Only show fallback prompt if Steam reported zero 12m played games -->
            <div v-if="recent12mGames.length === 0 && !useTopPlayedFallback" class="mb-3 small text-muted">
              Steam didn’t report any games with a <code>last_played</code> timestamp in the last 12 calendar months.
              <button type="button" class="btn btn-link btn-sm p-0 align-baseline" @click="enableFallbackAndRun">
                Use my Top 25 most-played games instead
              </button>
            </div>

            <!-- Taste Error -->
            <div v-if="tasteError" class="alert alert-danger py-2 small mb-3">
              <i class="fas fa-exclamation-triangle me-2"></i>{{ tasteError }}
            </div>

            <!-- Taste Loading -->
            <div v-if="tasteLoading" class="text-center py-4">
              <i class="fas fa-spinner fa-spin fa-2x text-danger mb-2"></i>
              <div class="small text-muted">{{ tasteStatus }}</div>
            </div>

            <!-- Taste Results -->
            <template v-else-if="tasteHasRun">
              <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div class="btn-group btn-group-sm taste-mode-tabs" role="tablist" aria-label="Discovery release status">
                  <button
                    type="button"
                    role="tab"
                    class="btn"
                    :class="tasteTab === 'released' ? 'btn-danger' : 'btn-outline-light'"
                    :aria-selected="tasteTab === 'released'"
                    @click="switchTasteTab('released')"
                  >
                    <i class="fas fa-check-circle me-1"></i>
                    Released (Last 12m | 100+ Pos)
                    <span class="badge bg-dark ms-1">{{ visibleTasteGames.length }}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    class="btn"
                    :class="tasteTab === 'upcoming' ? 'btn-danger' : 'btn-outline-light'"
                    :aria-selected="tasteTab === 'upcoming'"
                    @click="switchTasteTab('upcoming')"
                  >
                    <i class="fas fa-rocket me-1"></i>
                    Upcoming (Popular on Steam)
                    <span v-if="upcomingLoaded" class="badge bg-dark ms-1">{{ upcomingGames.length }}</span>
                  </button>
                </div>
              </div>

              <!-- Top Tags Bar + 10 3-Tag Combos -->
              <div class="row g-3 mb-3">
                <div class="col-lg-5">
                  <div class="p-2 px-3 rounded taste-subbox h-100">
                    <div class="small text-uppercase fw-bold text-muted mb-2">
                      Your Top 10 Tags ({{ tasteSourceCount }} played games | Top 5 highlighted)
                    </div>
                    <div v-for="(item, idx) in top10Tags" :key="item.tag" class="mb-1">
                      <div class="d-flex justify-content-between align-items-center small">
                        <span :class="idx < 5 ? 'fw-bold text-white' : 'text-muted'">
                          <span v-if="idx < 5" class="badge bg-danger me-1">#{{ idx + 1 }}</span>
                          {{ item.tag }}
                        </span>
                        <span class="mono-num text-muted">{{ item.count }} games</span>
                      </div>
                      <div class="progress" style="height: 5px;">
                        <div
                          class="progress-bar"
                          :class="idx < 5 ? 'bg-danger' : 'bg-primary'"
                          :style="{ width: Math.round((item.count / Math.max(1, top10Tags[0]?.count || 1)) * 100) + '%' }"
                        ></div>
                      </div>
                    </div>
                  </div>
                </div>

                <div class="col-lg-7">
                  <div class="p-2 px-3 rounded taste-subbox h-100">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                      <span class="small text-uppercase fw-bold text-muted">
                        All 10 3-Tag Combinations of Your Top 5 (click to filter {{ tasteTab === 'upcoming' ? 'upcoming' : 'released' }})
                      </span>
                      <button
                        v-if="selectedComboKey"
                        type="button"
                        class="btn btn-outline-light btn-xs"
                        @click="selectedComboKey = ''"
                      >
                        Show All ({{ activeTasteList.length }})
                      </button>
                    </div>
                    <div class="d-flex flex-wrap gap-2">
                      <button
                        v-for="combo in activeCombos"
                        :key="combo.key"
                        type="button"
                        class="btn btn-sm combo-chip"
                        :class="{
                          'active': selectedComboKey === combo.key,
                          'empty': comboCountForView(combo.key) === 0
                        }"
                        @click="selectedComboKey = selectedComboKey === combo.key ? '' : combo.key"
                      >
                        <span>{{ combo.key }}</span>
                        <span class="badge ms-1" :class="comboCountForView(combo.key) > 0 ? 'bg-danger' : 'bg-secondary'">
                          {{ comboCountForView(combo.key) }}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Upcoming Loading / Error -->
              <div v-if="tasteTab === 'upcoming' && upcomingLoading" class="text-center py-4">
                <i class="fas fa-spinner fa-spin fa-2x text-danger mb-2"></i>
                <div class="small text-muted">Fetching live Popular Upcoming Steam games across all 10 3-tag combos...</div>
              </div>
              <div v-else-if="tasteTab === 'upcoming' && upcomingError" class="alert alert-warning py-2 small mb-3">
                <i class="fas fa-exclamation-triangle me-2"></i>{{ upcomingError }}
              </div>

              <!-- Matching Releases Compact Table (Released OR Upcoming) -->
              <div v-else-if="filteredTasteGames.length === 0" class="text-center py-4 text-muted small">
                <template v-if="tasteTab === 'upcoming'">
                  No upcoming Steam games matched this exact combination filter. Try clearing the combo filter or toggling "Filter generic tags".
                </template>
                <template v-else>
                  No recent releases with 100+ positive reviews matched this combination filter. Try clearing the combo filter or toggling "Filter generic tags".
                </template>
              </div>
              <div v-else class="table-responsive">
                <!-- Released Tab Table -->
                <table v-if="tasteTab === 'released'" class="table table-sm table-striped table-hover align-middle compact-table mb-0">
                  <thead>
                    <tr>
                      <th>Recommended Game (Last 12m | 100+ Pos)</th>
                      <th>Matched Top-5 Tags</th>
                      <th class="text-end">Combos</th>
                      <th class="text-end">Pos Reviews</th>
                      <th class="text-end">Score</th>
                      <th>Released</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="game in paginatedTasteGames" :key="game.appId">
                      <td class="game-name-cell">
                        <a
                          :href="getSteamStoreUrl(game.appId, { surface: 'steam_taste_12m' })"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="game-link"
                        >
                          {{ game.name }}
                        </a>
                        <span v-if="ownsGame(game.appId)" class="badge bg-success ms-1">Owned</span>
                        <span v-if="game.aiDisclosed" class="badge bg-warning text-dark ms-1">AI</span>
                      </td>
                      <td>
                        <span
                          v-for="tag in game.matchedTags"
                          :key="tag"
                          class="badge bg-dark border border-secondary me-1"
                        >
                          {{ tag }}
                        </span>
                      </td>
                      <td class="text-end mono-num">
                        <span class="badge bg-danger">{{ game.comboMatchCount }}/10</span>
                      </td>
                      <td class="text-end mono-num">{{ game.positiveReviews.toLocaleString() }}</td>
                      <td class="text-end mono-num">
                        <span v-if="game.scorePercent != null" :class="game.scorePercent >= 85 ? 'text-success fw-bold' : game.scorePercent >= 70 ? 'text-info' : 'text-warning'">
                          {{ game.scorePercent }}%
                        </span>
                        <span v-else class="text-muted">—</span>
                      </td>
                      <td class="mono-num text-muted">{{ game.releaseDate }}</td>
                    </tr>
                  </tbody>
                </table>

                <!-- Upcoming Tab Table -->
                <table v-else class="table table-sm table-striped table-hover align-middle compact-table mb-0">
                  <thead>
                    <tr>
                      <th>Upcoming Game (Popular on Steam)</th>
                      <th>Matched Top-5 Tags</th>
                      <th class="text-end">Combos</th>
                      <th class="text-end">Pop Rank</th>
                      <th>Planned Release</th>
                      <th class="text-end">Steam</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="game in paginatedTasteGames" :key="game.appId">
                      <td class="game-name-cell">
                        <div class="d-flex align-items-center gap-2 min-w-0">
                          <img
                            v-if="game.capsuleUrl"
                            :src="game.capsuleUrl"
                            alt=""
                            class="steam-capsule-xs rounded"
                            loading="lazy"
                          >
                          <a
                            :href="getSteamStoreUrl(game.appId, { surface: 'steam_upcoming_12m' })"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="game-link text-truncate"
                          >
                            {{ game.name }}
                          </a>
                        </div>
                      </td>
                      <td>
                        <span
                          v-for="tag in game.matchedTags"
                          :key="tag"
                          class="badge bg-dark border border-secondary me-1"
                        >
                          {{ tag }}
                        </span>
                      </td>
                      <td class="text-end mono-num">
                        <span class="badge bg-danger">{{ game.comboMatchCount }}/10</span>
                      </td>
                      <td class="text-end mono-num text-info">#{{ game.bestRank }}</td>
                      <td class="mono-num text-muted">{{ game.releaseText || 'Coming soon' }}</td>
                      <td class="text-end">
                        <a
                          :href="getSteamStoreUrl(game.appId, { surface: 'steam_upcoming_12m' })"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="btn btn-outline-light btn-xs"
                          title="Open on Steam to wishlist"
                        >
                          <i class="fab fa-steam me-1"></i>Wishlist
                        </a>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div v-if="tasteTotalPages > 1" class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-2 border-top border-secondary">
                  <span class="small text-muted mono-num">
                    Showing {{ tasteRangeStart }}–{{ tasteRangeEnd }} of {{ filteredTasteGames.length.toLocaleString() }} matches
                  </span>
                  <nav aria-label="Personalised discovery pagination">
                    <ul class="pagination pagination-sm mb-0">
                      <li class="page-item" :class="{ disabled: tastePage <= 1 }">
                        <button type="button" class="page-link" :disabled="tastePage <= 1" @click="tastePage = Math.max(1, tastePage - 1)">
                          <i class="fas fa-chevron-left"></i> Prev
                        </button>
                      </li>
                      <li
                        v-for="p in tasteVisiblePages"
                        :key="p"
                        class="page-item"
                        :class="{ active: p === tastePage, disabled: p === '…' }"
                      >
                        <span v-if="p === '…'" class="page-link">…</span>
                        <button v-else type="button" class="page-link" @click="tastePage = p">
                          {{ p }}
                        </button>
                      </li>
                      <li class="page-item" :class="{ disabled: tastePage >= tasteTotalPages }">
                        <button type="button" class="page-link" :disabled="tastePage >= tasteTotalPages" @click="tastePage = Math.min(tasteTotalPages, tastePage + 1)">
                          Next <i class="fas fa-chevron-right"></i>
                        </button>
                      </li>
                    </ul>
                  </nav>
                </div>
              </div>
            </template>
          </div>
        </div>

        <!-- SECTION 3: UNPLAYED COLLECTION & WISHLIST -->
        <div class="section-heading">
          <h3>Unplayed Collection &amp; Wishlist</h3>
        </div>

        <div class="row g-3 mb-4">
          <!-- Top-rated games in your collection with 0 hours played -->
          <div class="col-xl-6">
            <div class="card h-100 gems-card">
              <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 px-3">
                <div>
                  <h5 class="mb-0">
                    <i class="fas fa-gem me-2 text-info"></i>Top-rated games in your collection with 0 hours played
                  </h5>
                </div>
                <select v-model="backlogSort" class="form-select form-select-sm" style="width: 160px;">
                  <option value="quality">Sort: Best Rated</option>
                  <option value="reviews">Sort: Most Reviewed</option>
                  <option value="shortest">Sort: Quickest (Hours)</option>
                </select>
              </div>
              <div class="card-body p-2 px-3">
                <div v-if="gemsLoading" class="text-center py-4 small text-muted">
                  <i class="fas fa-spinner fa-spin me-2 text-info"></i>Scoring your {{ summaryUnplayedCount.toLocaleString() }} unplayed games against Steam reviews...
                </div>
                <div v-else-if="gemsError" class="alert alert-warning py-2 small mb-2">
                  {{ gemsError }}
                </div>
                <div v-else-if="bestUnplayedCollection.length === 0" class="text-center py-4 text-muted small">
                  No rated unplayed games found in your Steam collection—nice backlog discipline!
                </div>
                <template v-else>
                  <div class="table-responsive">
                    <table class="table table-sm table-striped table-hover align-middle compact-table mb-0">
                      <thead>
                        <tr>
                          <th>Game</th>
                          <th class="text-end">Score</th>
                          <th class="text-end">Reviews</th>
                          <th class="text-end">Est. Hrs</th>
                          <th class="text-end">Similar</th>
                        </tr>
                      </thead>
                      <tbody data-analytics-private="backlog_gem">
                        <tr v-for="game in paginatedBacklogGems" :key="game.appId">
                          <td class="game-name-cell-narrow">
                            <div class="d-flex align-items-center gap-2 min-w-0">
                              <img
                                v-if="game.iconUrl"
                                :src="game.iconUrl"
                                alt=""
                                class="steam-game-icon-sm rounded"
                                loading="lazy"
                              >
                              <a
                                :href="getSteamStoreUrl(game.appId, { surface: 'steam_backlog_gems' })"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="game-link text-truncate"
                                :title="game.reviewScoreDesc"
                              >
                                {{ game.name }}
                              </a>
                            </div>
                          </td>
                          <td class="text-end mono-num">
                            <span :class="game.scorePercent >= 90 ? 'text-success fw-bold' : game.scorePercent >= 75 ? 'text-info' : 'text-warning'" :title="game.reviewScoreDesc">
                              {{ game.scorePercent != null ? game.scorePercent + '%' : '—' }}
                            </span>
                          </td>
                          <td class="text-end mono-num text-muted">{{ game.totalReviews.toLocaleString() }}</td>
                          <td class="text-end mono-num text-muted">{{ game.hours != null ? game.hours + 'h' : '—' }}</td>
                          <td class="text-end">
                            <router-link
                              :to="{ name: 'Recommender', query: { appId: String(game.appId), name: game.name } }"
                              class="btn btn-outline-primary btn-xs"
                              title="Find games similar to this title"
                            >
                              <i class="fas fa-magic"></i>
                            </router-link>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div v-if="backlogTotalPages > 1" class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top border-secondary">
                    <span class="small text-muted mono-num">
                      Page {{ backlogPage }} / {{ backlogTotalPages }} ({{ bestUnplayedCollection.length.toLocaleString() }} rated)
                    </span>
                    <div class="btn-group btn-group-sm">
                      <button type="button" class="btn btn-outline-light btn-xs" :disabled="backlogPage <= 1" @click="backlogPage -= 1">
                        <i class="fas fa-chevron-left"></i> Prev
                      </button>
                      <button type="button" class="btn btn-outline-light btn-xs" :disabled="backlogPage >= backlogTotalPages" @click="backlogPage += 1">
                        Next <i class="fas fa-chevron-right"></i>
                      </button>
                    </div>
                  </div>
                </template>
              </div>
            </div>
          </div>

          <!-- Best Games You Haven't Played on Your Wishlist -->
          <div class="col-xl-6">
            <div class="card h-100 gems-card wishlist-card">
              <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 px-3">
                <div>
                  <h5 class="mb-0">
                    <i class="fas fa-star me-2 text-warning"></i>Best Games You Haven’t Played on Your Wishlist
                  </h5>
                </div>
                <select v-model="wishlistSort" class="form-select form-select-sm" style="width: 165px;">
                  <option value="quality">Sort: Best Rated</option>
                  <option value="reviews">Sort: Most Reviewed</option>
                  <option value="added">Sort: Recently Added</option>
                  <option value="priority">Sort: Wishlist Rank</option>
                </select>
              </div>
              <div class="card-body p-2 px-3">
                <div v-if="gemsLoading" class="text-center py-4 small text-muted">
                  <i class="fas fa-spinner fa-spin me-2 text-warning"></i>Scoring your {{ steamState.wishlistCount.toLocaleString() }} wishlisted games...
                </div>
                <div v-else-if="steamState.wishlistPrivate && steamState.wishlistCount === 0" class="text-center py-4 text-muted small">
                  <i class="fas fa-lock me-1 text-warning"></i>
                  Steam didn’t return any public wishlist items (your wishlist may be empty or set to Private under
                  <a href="https://steamcommunity.com/my/edit/settings" target="_blank" rel="noopener noreferrer">Steam Privacy Settings</a>).
                </div>
                <div v-else-if="bestUnplayedWishlist.length === 0" class="text-center py-4 text-muted small">
                  <template v-if="steamState.wishlistCount > 0">
                    None of your {{ steamState.wishlistCount }} wishlisted titles have released Steam reviews yet (they may be unreleased/upcoming).
                  </template>
                  <template v-else>
                    Your Steam wishlist is currently empty.
                  </template>
                </div>
                <template v-else>
                  <div class="table-responsive">
                    <table class="table table-sm table-striped table-hover align-middle compact-table mb-0">
                      <thead>
                        <tr>
                          <th>Game</th>
                          <th class="text-end">Score</th>
                          <th class="text-end">Reviews</th>
                          <th class="text-end">Best Deal</th>
                        </tr>
                      </thead>
                      <tbody data-analytics-private="wishlist_gem">
                        <tr v-for="game in paginatedWishlistGems" :key="game.appId">
                          <td class="game-name-cell-narrow">
                            <div class="d-flex align-items-center gap-2 min-w-0">
                              <img
                                :src="`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.appId}/capsule_231x87.jpg`"
                                alt=""
                                class="steam-capsule-xs rounded"
                                loading="lazy"
                              >
                              <a
                                :href="getSteamStoreUrl(game.appId, { surface: 'steam_wishlist_gems' })"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="game-link text-truncate"
                                :title="game.reviewScoreDesc"
                              >
                                {{ game.name }}
                              </a>
                            </div>
                          </td>
                          <td class="text-end mono-num">
                            <span :class="game.scorePercent >= 90 ? 'text-success fw-bold' : game.scorePercent >= 75 ? 'text-info' : 'text-warning'" :title="game.reviewScoreDesc">
                              {{ game.scorePercent != null ? game.scorePercent + '%' : '—' }}
                            </span>
                          </td>
                          <td class="text-end mono-num text-muted">{{ game.totalReviews.toLocaleString() }}</td>
                          <td class="text-end mono-num">
                            <a
                              :href="wishlistDeals[game.name]?.url || getItadUrl(game.name)"
                              target="_blank"
                              rel="noopener noreferrer"
                              class="itad-link"
                              :title="wishlistDeals[game.name]?.price ? `Lowest deal: ${wishlistDeals[game.name].price}${wishlistDeals[game.name].shop ? ' at ' + wishlistDeals[game.name].shop : ''}` : 'Check lowest storefront deal'"
                            >
                              {{ wishlistDeals[game.name]?.price || 'Deals' }}
                            </a>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2 pt-2 border-top border-secondary">
                    <span class="small text-muted mono-num">
                      Page {{ wishlistPage }} / {{ wishlistTotalPages }} ({{ bestUnplayedWishlist.length.toLocaleString() }} rated of {{ steamState.wishlistCount }} wishlisted)
                    </span>
                    <div v-if="wishlistTotalPages > 1" class="btn-group btn-group-sm">
                      <button type="button" class="btn btn-outline-light btn-xs" :disabled="wishlistPage <= 1" @click="wishlistPage -= 1">
                        <i class="fas fa-chevron-left"></i> Prev
                      </button>
                      <button type="button" class="btn btn-outline-light btn-xs" :disabled="wishlistPage >= wishlistTotalPages" @click="wishlistPage += 1">
                        Next <i class="fas fa-chevron-right"></i>
                      </button>
                    </div>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>

        <!-- SECTION 4: LIBRARY -->
        <div class="section-heading">
          <h3>Library</h3>
        </div>

        <div class="card mb-4">
          <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2 py-2 px-3">
            <h5 class="mb-0">
              <i class="fab fa-steam me-2"></i>All Items ({{ filteredGames.length.toLocaleString() }})
            </h5>
            <div class="d-flex flex-wrap align-items-center gap-3">
              <div class="form-check form-switch mb-0">
                <input
                  id="libHideNonGames"
                  v-model="libHideNonGames"
                  class="form-check-input"
                  type="checkbox"
                >
                <label class="form-check-label small" for="libHideNonGames">
                  Hide non-games
                </label>
              </div>
              <div class="form-check form-switch mb-0">
                <input
                  id="libHideDemos"
                  v-model="libHideDemos"
                  class="form-check-input"
                  type="checkbox"
                >
                <label class="form-check-label small" for="libHideDemos">
                  Hide demos
                </label>
              </div>
              <input
                v-model="searchQuery"
                type="search"
                class="form-control form-control-sm"
                style="width: 190px;"
                placeholder="Filter by title..."
              >
              <select v-model="timeFilter" class="form-select form-select-sm" style="width: 170px;" aria-label="Filter library by last played time">
                <option value="all">Beginning of Time</option>
                <option value="3y">Last 3 Years</option>
                <option value="2y">Last 2 Years</option>
                <option value="1y">Last Year</option>
                <option value="6m">Last 6 Months</option>
                <option value="3m">Last 3 Months</option>
                <option value="1m">Last Month</option>
                <option value="2w">Last 2 Weeks</option>
                <option value="1w">Last Week</option>
                <option value="24h">Last 24 Hours</option>
              </select>
              <select v-model="filterMode" class="form-select form-select-sm" style="width: 155px;" aria-label="Filter library by play status">
                <option value="all">All Play Status</option>
                <option value="played">Played &gt;0h</option>
                <option value="unplayed">Unplayed 0h</option>
              </select>
              <select v-model="sortMode" class="form-select form-select-sm" style="width: 150px;">
                <option value="playtime">Sort: Most Played</option>
                <option value="recent">Sort: Last Played</option>
                <option value="name">Sort: A–Z</option>
              </select>
            </div>
          </div>
          <div class="card-body p-2 px-3">
            <div v-if="filteredGames.length === 0" class="text-center py-3 text-muted small">
              No games in your library match that filter.
            </div>
            <div v-else class="table-responsive">
              <table class="table table-sm table-striped table-hover align-middle compact-table mb-0">
                <thead>
                  <tr>
                    <th style="width: 48%;">Game</th>
                    <th class="text-end">Hours</th>
                    <th class="text-end">2w</th>
                    <th>Last Played</th>
                    <th class="text-end">Similar</th>
                  </tr>
                </thead>
                <tbody data-analytics-private="owned_library">
                  <tr v-for="game in displayedGames" :key="game.appId">
                    <td class="game-name-cell">
                      <div class="d-flex align-items-center gap-2 min-w-0">
                        <img
                          v-if="game.iconUrl"
                          :src="game.iconUrl"
                          alt=""
                          class="steam-game-icon-sm rounded"
                          loading="lazy"
                        >
                        <a
                          :href="getSteamStoreUrl(game.appId, { surface: 'steam_library' })"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="game-link text-truncate"
                        >
                          {{ game.name }}
                        </a>
                      </div>
                    </td>
                    <td class="text-end mono-num">{{ formatHours(game.playtimeMinutes) }}</td>
                    <td class="text-end mono-num">
                      <span v-if="game.playtime2Weeks > 0" class="badge bg-info text-dark">
                        {{ formatHours(game.playtime2Weeks) }}
                      </span>
                      <span v-else class="text-muted">—</span>
                    </td>
                    <td class="mono-num text-muted">{{ formatLastPlayed(game.lastPlayed) }}</td>
                    <td class="text-end">
                      <router-link
                        :to="{ name: 'Recommender', query: { appId: String(game.appId), name: game.name } }"
                        class="btn btn-outline-primary btn-xs"
                        title="Find games similar to this title"
                      >
                        <i class="fas fa-magic"></i>
                      </router-link>
                    </td>
                  </tr>
                </tbody>
              </table>

              <div v-if="filteredGames.length > displayLimit" class="text-center py-2">
                <button type="button" class="btn btn-outline-light btn-sm me-2" @click="displayLimit += 100">
                  Show +100 ({{ (filteredGames.length - displayLimit).toLocaleString() }} left)
                </button>
                <button type="button" class="btn btn-outline-secondary btn-sm" @click="displayLimit = filteredGames.length">
                  Show All
                </button>
              </div>
            </div>
          </div>
        </div>

        <p class="small text-muted text-center mb-4">
          Powered by Steam | Not affiliated with Valve Corporation | Steam and the Steam logo are trademarks of Valve Corporation |
          <router-link to="/about#privacy">Privacy &amp; Data Notice</router-link>
        </p>
      </template>
    </template>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Chart, registerables } from 'chart.js'
import { steamState, bucketCount, initSteamSession, loginWithSteam, logoutSteam, ownsGame } from '../services/steamAuth'
import { getSteamStoreUrl } from '../services/outboundLinks'
import { getItadUrl } from '../services/itadService'
import cubeService from '../services/cubeService'
import { track } from '../services/analytics'
import axios from 'axios'

Chart.register(...registerables)

const GENERIC_TAGS = new Set(['Singleplayer', 'Indie', 'Action', 'Adventure', '2D', '3D', 'Casual'])
const genericTagListText = [...GENERIC_TAGS].join(', ')

// Known Steam non-game software / engines / utilities
const KNOWN_NON_GAME_APP_IDS = new Set([
  404790,  // Godot Engine
  365670,  // Blender
  431960,  // Wallpaper Engine
  431730,  // Aseprite
  1905180, // OBS Studio
  993090,  // Lossless Scaling
  629520,  // Soundpad
  1840,    // Source Filmmaker
  250820,  // SteamVR
  388080,  // Borderless Gaming
  223850,  // 3DMark
  363890,  // RPG Maker MV
  1096900, // RPG Maker MZ
  220700,  // RPG Maker VX Ace
  1670460, // GameMaker
  274920   // FaceRig
])

const NON_GAME_NAME_RE = /\b(godot engine|wallpaper engine|blender|aseprite|obs studio|lossless scaling|soundpad|source filmmaker|steamvr|dedicated server|sdk|benchmark|soundtrack|rpg maker|gamemaker|unreal engine|unity hub|3dmark|borderless gaming|displayfusion|vtube studio|live2d|substance 3d)\b/i
const DEMO_NAME_RE = /\b(demo|prologue|playtest)\b/i

function isDemoItem(game, metaMap) {
  if (!game) return false
  const meta = metaMap?.get?.(Number(game.appId))
  if (meta && meta.type === 'demo') return true
  return DEMO_NAME_RE.test(String(game.name || ''))
}

function isNonGameItem(game, metaMap) {
  if (!game) return false
  const id = Number(game.appId)
  if (KNOWN_NON_GAME_APP_IDS.has(id)) return true
  if (NON_GAME_NAME_RE.test(String(game.name || ''))) return true
  const meta = metaMap?.get?.(id)
  if (meta && meta.type && meta.type !== 'game' && meta.type !== 'demo') return true
  return false
}

// Actual full games (excludes non-game software AND demos) for Most Played Game
function isActualGame(game, metaMap) {
  return !isNonGameItem(game, metaMap) && !isDemoItem(game, metaMap)
}

// Compact Library List State
const searchQuery = ref('')
const timeFilter = ref('all')
const filterMode = ref('all')
const sortMode = ref('playtime')
const libHideNonGames = ref(true)
const libHideDemos = ref(true)
const displayLimit = ref(100)

// Analytics Chart Refs & Instances
const playedPieChartRef = ref(null)
const playtimeChartRef = ref(null)
const recencyChartRef = ref(null)
const topGamesChartRef = ref(null)
let chartInstances = []

// 12-Month Calendar Cutoff Helpers
function getTwelveMonthsAgoDate() {
  const d = new Date()
  d.setMonth(d.getMonth() - 12)
  return d
}
const twelveMonthsAgoDate = getTwelveMonthsAgoDate()
const twelveMonthsAgoUnix = Math.floor(twelveMonthsAgoDate.getTime() / 1000)
const twelveMonthsAgoYmd = twelveMonthsAgoDate.toISOString().slice(0, 10)
const todayYmd = new Date().toISOString().slice(0, 10)

// Core Library Analytics (excludes non-games, includes demos!)
const summaryGames = computed(() =>
  steamState.games.filter((g) => !isNonGameItem(g, enrichedMetadataMap.value))
)
const summaryTotalCount = computed(() => summaryGames.value.length)
const summaryTotalPlaytimeMinutes = computed(() =>
  summaryGames.value.reduce((sum, g) => sum + (Number(g.playtimeMinutes) || 0), 0)
)
const summaryUnplayedCount = computed(() =>
  summaryGames.value.filter((g) => g.playtimeMinutes === 0).length
)
const totalHours = computed(() => Math.round(summaryTotalPlaytimeMinutes.value / 60))
const playedGames = computed(() => summaryGames.value.filter((g) => g.playtimeMinutes > 0))
const playedCount = computed(() => playedGames.value.length)
const playedPct = computed(() => summaryTotalCount.value ? ((playedCount.value / summaryTotalCount.value) * 100).toFixed(0) : '0')
const unplayedPct = computed(() => summaryTotalCount.value ? ((summaryUnplayedCount.value / summaryTotalCount.value) * 100).toFixed(1) : '0.0')
const under1hCount = computed(() => summaryGames.value.filter((g) => g.playtimeMinutes > 0 && g.playtimeMinutes < 60).length)

const demoItems = computed(() =>
  summaryGames.value.filter((g) => isDemoItem(g, enrichedMetadataMap.value))
)
const demosTotalCount = computed(() => demoItems.value.length)
const demosPlayed = computed(() => demoItems.value.filter((g) => g.playtimeMinutes > 0))
const demosPlayedCount = computed(() => demosPlayed.value.length)
const demosPlayedHours = computed(() => (demosPlayed.value.reduce((s, g) => s + g.playtimeMinutes, 0) / 60).toFixed(1))

const actualGamesList = computed(() =>
  steamState.games.filter((g) => isActualGame(g, enrichedMetadataMap.value))
)
const topGame = computed(() => actualGamesList.value[0] || summaryGames.value[0] || null)

const avgPlayedHours = computed(() => {
  if (!playedCount.value) return '0'
  return (summaryTotalPlaytimeMinutes.value / 60 / playedCount.value).toFixed(1)
})

const medianPlayedHours = computed(() => {
  if (!playedCount.value) return '0'
  const sorted = playedGames.value.map((g) => g.playtimeMinutes).sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const medMin = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  return (medMin / 60).toFixed(1)
})

const top1SharePct = computed(() => {
  if (!summaryTotalPlaytimeMinutes.value || !topGame.value) return '0'
  return ((topGame.value.playtimeMinutes / summaryTotalPlaytimeMinutes.value) * 100).toFixed(1)
})

const recent12mGames = computed(() =>
  summaryGames.value.filter((g) => g.lastPlayed && g.lastPlayed >= twelveMonthsAgoUnix)
)
const recent12mHours = computed(() =>
  Math.round(recent12mGames.value.reduce((s, g) => s + g.playtimeMinutes, 0) / 60)
)

// Backlog & Wishlist Gems State
const GEMS_PAGE_SIZE = 10
const gemsLoading = ref(false)
const gemsLoaded = ref(false)
const gemsError = ref('')
const enrichedMetadataMap = ref(new Map())
const backlogSort = ref('quality')
const backlogPage = ref(1)
const wishlistSort = ref('quality')
const wishlistPage = ref(1)
const wishlistDeals = ref({})

const playedAppIdSet = computed(() => new Set(playedGames.value.map((g) => Number(g.appId))))

const bestUnplayedCollection = computed(() => {
  const meta = enrichedMetadataMap.value
  const list = steamState.games
    .filter((g) => g.playtimeMinutes === 0 && !isNonGameItem(g, meta))
    .map((g) => {
      const m = meta.get(Number(g.appId))
      if (!m || !m.totalReviews || m.scorePercent == null) return null
      return {
        appId: g.appId,
        name: g.name || m.name,
        iconUrl: g.iconUrl,
        reviewScoreDesc: m.reviewScoreDesc,
        scorePercent: m.scorePercent,
        qualityScore: m.qualityScore,
        totalReviews: m.totalReviews,
        hours: m.hours,
        releaseDate: m.releaseDate
      }
    })
    .filter(Boolean)

  if (backlogSort.value === 'reviews') {
    list.sort((a, b) => b.totalReviews - a.totalReviews || b.qualityScore - a.qualityScore)
  } else if (backlogSort.value === 'shortest') {
    list.sort((a, b) => {
      const ah = a.hours != null ? a.hours : Number.POSITIVE_INFINITY
      const bh = b.hours != null ? b.hours : Number.POSITIVE_INFINITY
      return ah - bh || b.qualityScore - a.qualityScore
    })
  } else {
    list.sort((a, b) => b.qualityScore - a.qualityScore || b.totalReviews - a.totalReviews)
  }
  return list
})

const backlogTotalPages = computed(() => Math.max(1, Math.ceil(bestUnplayedCollection.value.length / GEMS_PAGE_SIZE)))
const paginatedBacklogGems = computed(() => {
  const start = (Math.min(backlogPage.value, backlogTotalPages.value) - 1) * GEMS_PAGE_SIZE
  return bestUnplayedCollection.value.slice(start, start + GEMS_PAGE_SIZE)
})

const bestUnplayedWishlist = computed(() => {
  const meta = enrichedMetadataMap.value
  const played = playedAppIdSet.value
  const list = (steamState.wishlist || [])
    .filter((item) => !played.has(Number(item.appId)))
    .map((item) => {
      const m = meta.get(Number(item.appId))
      if (!m || !m.totalReviews || m.scorePercent == null) return null
      return {
        appId: item.appId,
        priority: item.priority,
        dateAdded: item.dateAdded,
        name: m.name,
        reviewScoreDesc: m.reviewScoreDesc,
        scorePercent: m.scorePercent,
        qualityScore: m.qualityScore,
        totalReviews: m.totalReviews,
        hours: m.hours,
        releaseDate: m.releaseDate
      }
    })
    .filter(Boolean)

  if (wishlistSort.value === 'reviews') {
    list.sort((a, b) => b.totalReviews - a.totalReviews || b.qualityScore - a.qualityScore)
  } else if (wishlistSort.value === 'added') {
    list.sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0) || b.qualityScore - a.qualityScore)
  } else if (wishlistSort.value === 'priority') {
    list.sort((a, b) => {
      const ap = a.priority > 0 ? a.priority : Number.POSITIVE_INFINITY
      const bp = b.priority > 0 ? b.priority : Number.POSITIVE_INFINITY
      return ap - bp || b.qualityScore - a.qualityScore
    })
  } else {
    list.sort((a, b) => b.qualityScore - a.qualityScore || b.totalReviews - a.totalReviews)
  }
  return list
})

const wishlistTotalPages = computed(() => Math.max(1, Math.ceil(bestUnplayedWishlist.value.length / GEMS_PAGE_SIZE)))
const paginatedWishlistGems = computed(() => {
  const start = (Math.min(wishlistPage.value, wishlistTotalPages.value) - 1) * GEMS_PAGE_SIZE
  return bestUnplayedWishlist.value.slice(start, start + GEMS_PAGE_SIZE)
})

watch(backlogSort, () => { backlogPage.value = 1 })
watch(wishlistSort, () => { wishlistPage.value = 1 })

async function hydrateWishlistPageDeals(gamesOnPage) {
  const missing = gamesOnPage.filter((g) => g.name && !wishlistDeals.value[g.name])
  if (!missing.length) return
  try {
    const locale = navigator.language || 'en-US'
    const country = (locale.split('-')[1] || 'US').toUpperCase()
    const res = await axios.post(
      '/.netlify/functions/itad-price',
      {
        games: missing.map((g) => g.name),
        appIds: Object.fromEntries(missing.map((g) => [g.name, g.appId])),
        surface: 'steam_wishlist_gems',
        country
      },
      { timeout: 20000, headers: { 'Content-Type': 'application/json' } }
    )
    const priceMap = res.data?.data || {}
    const symbols = { USD: '$', EUR: '€', GBP: '£', JPY: '¥' }
    const next = { ...wishlistDeals.value }
    for (const g of missing) {
      const entry = priceMap[g.name]
      if (entry?.price?.amount) {
        const sym = symbols[entry.price.currency || 'USD'] || (entry.price.currency || '$')
        next[g.name] = {
          price: `${sym}${Number(entry.price.amount).toFixed(2)}`,
          url: entry.price.url || entry.url,
          shop: entry.price.shop || null
        }
      } else {
        next[g.name] = { price: null, url: entry?.url || getItadUrl(g.name), shop: null }
      }
    }
    wishlistDeals.value = next
  } catch {
    // Non-fatal fallback to ITAD link
  }
}

watch(paginatedWishlistGems, (list) => {
  if (list && list.length > 0) hydrateWishlistPageDeals(list)
})

function bucketHours(hours) {
  const h = Number(hours) || 0
  if (h <= 0) return '0h'
  if (h < 50) return '1-49h'
  if (h < 250) return '50-249h'
  if (h < 1000) return '250-999h'
  if (h < 2500) return '1000-2499h'
  if (h < 5000) return '2500-4999h'
  return '5000h+'
}

function reportAggregateLibraryStats() {
  if (!steamState.authenticated || steamState.summaryReported) return
  steamState.summaryReported = true

  if (steamState.libraryPrivate) {
    track('steam_library_summary', {
      surface: 'steam_library',
      libraryPrivate: true,
      wishlistPrivate: Boolean(steamState.wishlistPrivate),
      wishlistCount: steamState.wishlistCount
    }, 'site')
    return
  }

  const playtimeBuckets = { h0: 0, lt1h: 0, h1_5: 0, h5_20: 0, h20_100: 0, h100plus: 0 }
  const nowUnix = Math.floor(Date.now() / 1000)
  const twoWeeksAgo = nowUnix - 14 * 86400
  const threeMonthsAgo = nowUnix - 90 * 86400
  const recencyBuckets = { last2w: 0, w2_3m: 0, m3_12m: 0, over1y: 0, never: 0 }

  for (const g of summaryGames.value) {
    const m = g.playtimeMinutes
    if (m === 0) playtimeBuckets.h0++
    else if (m < 60) playtimeBuckets.lt1h++
    else if (m < 300) playtimeBuckets.h1_5++
    else if (m < 1200) playtimeBuckets.h5_20++
    else if (m < 6000) playtimeBuckets.h20_100++
    else playtimeBuckets.h100plus++

    if (g.playtime2Weeks > 0 || (g.lastPlayed && g.lastPlayed >= twoWeeksAgo)) recencyBuckets.last2w++
    else if (g.lastPlayed && g.lastPlayed >= threeMonthsAgo) recencyBuckets.w2_3m++
    else if (g.lastPlayed && g.lastPlayed >= twelveMonthsAgoUnix) recencyBuckets.m3_12m++
    else if (g.playtimeMinutes > 0) recencyBuckets.over1y++
    else recencyBuckets.never++
  }

  // Strictly anonymous aggregate numbers only — zero SteamID, username, or per-game lists.
  track('steam_library_summary', {
    surface: 'steam_library',
    libraryPrivate: false,
    wishlistPrivate: Boolean(steamState.wishlistPrivate),
    ownedGamesCount: summaryTotalCount.value,
    ownedGamesBucket: bucketCount(summaryTotalCount.value),
    playedCount: playedCount.value,
    unplayedCount: summaryUnplayedCount.value,
    playedPct: Number(playedPct.value),
    unplayedPct: Number(unplayedPct.value),
    under1hCount: under1hCount.value,
    totalHours: totalHours.value,
    totalHoursBucket: bucketHours(totalHours.value),
    avgPlayedHours: Number(avgPlayedHours.value),
    medianPlayedHours: Number(medianPlayedHours.value),
    active12mCount: recent12mGames.value.length,
    active12mHours: recent12mHours.value,
    demosTotalCount: demosTotalCount.value,
    demosPlayedCount: demosPlayedCount.value,
    demosPlayedHours: Number(demosPlayedHours.value),
    top1SharePct: Number(top1SharePct.value),
    wishlistCount: steamState.wishlistCount,
    ratedBacklogCount: bestUnplayedCollection.value.length,
    ratedWishlistCount: bestUnplayedWishlist.value.length,
    playtimeBuckets,
    recencyBuckets
  }, 'site')
}

async function loadBacklogAndWishlistGems() {
  const topPlayedIds = steamState.games.slice(0, 60).map((g) => g.appId)
  const unplayedIds = steamState.games
    .filter((g) => g.playtimeMinutes === 0)
    .map((g) => g.appId)
  const wishlistIds = (steamState.wishlist || [])
    .filter((item) => !playedAppIdSet.value.has(Number(item.appId)))
    .map((item) => item.appId)
  const combined = [...new Set([...topPlayedIds, ...unplayedIds, ...wishlistIds])]
  if (!combined.length) {
    gemsLoaded.value = true
    reportAggregateLibraryStats()
    return
  }
  gemsLoading.value = true
  gemsError.value = ''
  try {
    enrichedMetadataMap.value = await cubeService.getGamesMetadataByAppIds(combined)
    gemsLoaded.value = true
    reportAggregateLibraryStats()
    await nextTick()
    renderAnalyticsCharts()
  } catch (err) {
    gemsError.value = err?.message || 'Could not score backlog and wishlist games right now.'
    reportAggregateLibraryStats()
  } finally {
    gemsLoading.value = false
  }
}

// Taste Engine State
const excludeGenericTags = ref(true)
const tasteHideOwned = ref(true)
const useTopPlayedFallback = ref(false)
const tasteLoading = ref(false)
const tasteStatus = ref('')
const tasteHasRun = ref(false)
const tasteError = ref('')
const tasteRawTagCounts = ref([]) // [{ tag, count }]
const tasteCombos = ref([])
const tasteGames = ref([])
const tasteTab = ref('released') // 'released' | 'upcoming'
const upcomingCombos = ref([])
const upcomingGames = ref([])
const upcomingLoading = ref(false)
const upcomingLoaded = ref(false)
const upcomingError = ref('')
const selectedComboKey = ref('')
const TASTE_PAGE_SIZE = 20
const tastePage = ref(1)
const tasteSourceCount = ref(0)

const sourceLibraryGames = computed(() => {
  if (recent12mGames.value.length > 0 && !useTopPlayedFallback.value) {
    return recent12mGames.value
  }
  if (useTopPlayedFallback.value) {
    return playedGames.value.slice(0, 25)
  }
  return []
})

const top10Tags = computed(() => {
  const list = excludeGenericTags.value
    ? tasteRawTagCounts.value.filter((t) => !GENERIC_TAGS.has(t.tag))
    : tasteRawTagCounts.value
  return list.slice(0, 10)
})

const visibleTasteGames = computed(() =>
  tasteHideOwned.value ? tasteGames.value.filter((g) => !ownsGame(g.appId)) : tasteGames.value
)

const activeCombos = computed(() => (tasteTab.value === 'upcoming' && upcomingCombos.value.length ? upcomingCombos.value : tasteCombos.value))
const activeTasteList = computed(() => (tasteTab.value === 'upcoming' ? upcomingGames.value : visibleTasteGames.value))

const filteredTasteGames = computed(() => {
  if (!selectedComboKey.value) return activeTasteList.value
  return activeTasteList.value.filter((g) => g.matchingCombos.includes(selectedComboKey.value))
})

const tasteTotalPages = computed(() => Math.max(1, Math.ceil(filteredTasteGames.value.length / TASTE_PAGE_SIZE)))

const paginatedTasteGames = computed(() => {
  const safePage = Math.min(tastePage.value, tasteTotalPages.value)
  const start = (safePage - 1) * TASTE_PAGE_SIZE
  return filteredTasteGames.value.slice(start, start + TASTE_PAGE_SIZE)
})

const tasteRangeStart = computed(() => (filteredTasteGames.value.length ? (tastePage.value - 1) * TASTE_PAGE_SIZE + 1 : 0))
const tasteRangeEnd = computed(() => Math.min(tastePage.value * TASTE_PAGE_SIZE, filteredTasteGames.value.length))

const tasteVisiblePages = computed(() => {
  const total = tasteTotalPages.value
  const cur = tastePage.value
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages = [1]
  if (cur > 3) pages.push('…')
  for (let p = Math.max(2, cur - 1); p <= Math.min(total - 1, cur + 1); p++) {
    pages.push(p)
  }
  if (cur < total - 2) pages.push('…')
  pages.push(total)
  return pages
})

watch([selectedComboKey, tasteHideOwned, filteredTasteGames], () => {
  if (tastePage.value > tasteTotalPages.value) {
    tastePage.value = tasteTotalPages.value
  }
})

watch([selectedComboKey, tasteHideOwned, tasteTab], () => {
  tastePage.value = 1
})

function comboCountForView(comboKey) {
  return activeTasteList.value.filter((g) => g.matchingCombos.includes(comboKey)).length
}

async function fetchUpcomingForCurrentTop5() {
  const top5 = top10Tags.value.slice(0, 5).map((t) => t.tag)
  if (top5.length < 3) {
    upcomingCombos.value = []
    upcomingGames.value = []
    upcomingLoaded.value = true
    return
  }
  upcomingLoading.value = true
  upcomingError.value = ''
  try {
    const res = await fetch('/.netlify/functions/steam-upcoming-matches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topTags: top5, perComboLimit: 25 })
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || !data) throw new Error(data?.error || `HTTP ${res.status}`)
    upcomingCombos.value = Array.isArray(data.combos) ? data.combos : []
    upcomingGames.value = Array.isArray(data.games) ? data.games : []
    upcomingLoaded.value = true
    track('steam_upcoming_12m_run', {
      surface: 'steam_library',
      top5Tags: top5,
      matchCount: upcomingGames.value.length
    }, 'site')
  } catch (err) {
    upcomingError.value = err?.message || 'Could not load upcoming Steam matches right now.'
  } finally {
    upcomingLoading.value = false
  }
}

function switchTasteTab(nextTab) {
  if (tasteTab.value === nextTab) return
  tasteTab.value = nextTab
  selectedComboKey.value = ''
  tastePage.value = 1
  track('steam_tab_switch', { surface: 'steam_library', tab: nextTab }, 'site')
  if (nextTab === 'upcoming' && !upcomingLoaded.value && !upcomingLoading.value) {
    fetchUpcomingForCurrentTop5()
  }
}

async function fetchComboMatchesForCurrentTop5() {
  const top5 = top10Tags.value.slice(0, 5).map((t) => t.tag)
  upcomingLoaded.value = false
  upcomingCombos.value = []
  upcomingGames.value = []
  if (top5.length < 3) {
    tasteCombos.value = []
    tasteGames.value = []
    return
  }
  tasteStatus.value = `Testing all 10 3-tag combos of [${top5.join(', ')}] across releases since ${twelveMonthsAgoYmd}...`
  const { combos, games } = await cubeService.findGamesMatchingTopTagCombos({
    topTags: top5,
    minDate: twelveMonthsAgoYmd,
    maxDate: todayYmd,
    minPositiveReviews: 100,
    includeAdultGames: false
  })
  tasteCombos.value = combos
  tasteGames.value = games
  selectedComboKey.value = ''
  tastePage.value = 1
  if (tasteTab.value === 'upcoming') {
    await fetchUpcomingForCurrentTop5()
  }
}

async function runTasteEngine() {
  const src = sourceLibraryGames.value
  if (!src.length) return
  tasteLoading.value = true
  tasteError.value = ''
  tasteHasRun.value = true
  tasteSourceCount.value = src.length

  try {
    tasteStatus.value = `Aggregating Steam tags across ${src.length} games played in the last 12 months...`
    const tagsByApp = await cubeService.getTagsForAppIds(src.map((g) => g.appId))
    const counts = new Map()
    for (const tagSet of tagsByApp.values()) {
      for (const tag of tagSet) {
        counts.set(tag, (counts.get(tag) || 0) + 1)
      }
    }
    tasteRawTagCounts.value = [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))

    await fetchComboMatchesForCurrentTop5()
    track('steam_taste_12m_run', {
      surface: 'steam_library',
      sourceGames: src.length,
      excludeGeneric: excludeGenericTags.value,
      top5Tags: top10Tags.value.slice(0, 5).map((t) => t.tag),
      matchCount: tasteGames.value.length
    }, 'site')
  } catch (err) {
    tasteError.value = err?.message || 'Could not compute 12-month taste matches right now.'
  } finally {
    tasteLoading.value = false
    tasteStatus.value = ''
  }
}

async function onToggleGenericTags() {
  track('steam_filter_toggle', {
    surface: 'steam_library',
    filter: 'exclude_generic_tags',
    enabled: excludeGenericTags.value
  }, 'site')
  if (!tasteHasRun.value || tasteRawTagCounts.value.length === 0) return
  tasteLoading.value = true
  tasteError.value = ''
  try {
    await fetchComboMatchesForCurrentTop5()
  } catch (err) {
    tasteError.value = err?.message || 'Failed to update tag combinations.'
  } finally {
    tasteLoading.value = false
    tasteStatus.value = ''
  }
}

watch(libHideNonGames, (enabled) => {
  track('steam_filter_toggle', { surface: 'steam_library', filter: 'hide_non_games', enabled }, 'site')
})
watch(libHideDemos, (enabled) => {
  track('steam_filter_toggle', { surface: 'steam_library', filter: 'hide_demos', enabled }, 'site')
})
watch(tasteHideOwned, (enabled) => {
  track('steam_filter_toggle', { surface: 'steam_library', filter: 'hide_owned', enabled }, 'site')
})
watch(timeFilter, (value) => {
  track('steam_filter_toggle', { surface: 'steam_library', filter: 'time_filter', value }, 'site')
})

function getTimeFilterCutoffUnix(windowKey) {
  if (!windowKey || windowKey === 'all') return 0
  const now = new Date()
  if (windowKey === '3y') {
    now.setFullYear(now.getFullYear() - 3)
  } else if (windowKey === '2y') {
    now.setFullYear(now.getFullYear() - 2)
  } else if (windowKey === '1y') {
    now.setFullYear(now.getFullYear() - 1)
  } else if (windowKey === '6m') {
    now.setMonth(now.getMonth() - 6)
  } else if (windowKey === '3m') {
    now.setMonth(now.getMonth() - 3)
  } else if (windowKey === '1m') {
    now.setMonth(now.getMonth() - 1)
  } else if (windowKey === '2w') {
    return Math.floor(Date.now() / 1000) - 14 * 86400
  } else if (windowKey === '1w') {
    return Math.floor(Date.now() / 1000) - 7 * 86400
  } else if (windowKey === '24h') {
    return Math.floor(Date.now() / 1000) - 86400
  }
  return Math.floor(now.getTime() / 1000)
}

function enableFallbackAndRun() {
  useTopPlayedFallback.value = true
  runTasteEngine()
}

// Compact Library Filtering & Sorting
const filteredGames = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  let list = steamState.games
  if (libHideNonGames.value) {
    list = list.filter((g) => !isNonGameItem(g, enrichedMetadataMap.value))
  }
  if (libHideDemos.value) {
    list = list.filter((g) => !isDemoItem(g, enrichedMetadataMap.value))
  }
  if (timeFilter.value !== 'all') {
    const cutoff = getTimeFilterCutoffUnix(timeFilter.value)
    list = list.filter((g) => {
      if (g.lastPlayed && g.lastPlayed >= cutoff) return true
      if (timeFilter.value === '2w' && g.playtime2Weeks > 0) return true
      return false
    })
  }
  if (filterMode.value === 'played') {
    list = list.filter((g) => g.playtimeMinutes > 0)
  } else if (filterMode.value === 'unplayed') {
    list = list.filter((g) => g.playtimeMinutes === 0)
  }
  if (q) {
    list = list.filter((g) => g.name.toLowerCase().includes(q))
  }
  const sorted = [...list]
  if (sortMode.value === 'recent') {
    sorted.sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || b.playtimeMinutes - a.playtimeMinutes)
  } else if (sortMode.value === 'name') {
    sorted.sort((a, b) => a.name.localeCompare(b.name))
  } else {
    sorted.sort((a, b) => b.playtimeMinutes - a.playtimeMinutes || a.name.localeCompare(b.name))
  }
  return sorted
})

const displayedGames = computed(() => filteredGames.value.slice(0, displayLimit.value))

// Render Chart.js Analytics Charts
function destroyCharts() {
  chartInstances.forEach((c) => c.destroy())
  chartInstances = []
}

function renderAnalyticsCharts() {
  destroyCharts()
  if (!steamState.authenticated || steamState.libraryPrivate || steamState.games.length === 0) return

  const axisColor = '#ffffff'
  const gridColor = 'rgba(255, 255, 255, 0.14)'
  const baseScales = {
    x: {
      ticks: { color: axisColor, font: { size: 10.5 } },
      grid: { color: gridColor },
      border: { color: axisColor }
    },
    y: {
      ticks: { color: axisColor, font: { size: 10.5 } },
      grid: { color: gridColor },
      border: { color: axisColor }
    }
  }

  // 0. % Played of Owned Games (Pie Chart — excludes non-games, includes demos)
  if (playedPieChartRef.value) {
    const played = playedCount.value
    const unplayed = summaryUnplayedCount.value
    const total = Math.max(1, played + unplayed)
    const pPct = Math.round((played / total) * 100)
    const uPct = 100 - pPct
    chartInstances.push(new Chart(playedPieChartRef.value, {
      type: 'pie',
      data: {
        labels: [`Played (${pPct}%)`, `Unplayed (${uPct}%)`],
        datasets: [{
          data: [played, unplayed],
          backgroundColor: ['#ff2a4b', '#334d7a'],
          borderColor: '#ffffff',
          borderWidth: 1.5,
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#ffffff',
              font: { size: 11, weight: 'bold' },
              padding: 12,
              boxWidth: 12
            }
          },
          tooltip: {
            callbacks: {
              label(ctx) {
                const val = Number(ctx.raw) || 0
                const pct = ((val / total) * 100).toFixed(1)
                return ` ${ctx.label.split(' ')[0]}: ${val.toLocaleString()} games (${pct}%)`
              }
            }
          }
        }
      }
    }))
  }

  // 1. Playtime Buckets (excludes non-games, includes demos)
  if (playtimeChartRef.value) {
    const buckets = [
      { label: '0h', count: 0, color: '#64748b' },
      { label: '<1h', count: 0, color: '#4b83f2' },
      { label: '1–5h', count: 0, color: '#60a5fa' },
      { label: '5–20h', count: 0, color: '#93c5fd' },
      { label: '20–100h', count: 0, color: '#e63946' },
      { label: '100h+', count: 0, color: '#ff2a4b' }
    ]
    for (const g of summaryGames.value) {
      const m = g.playtimeMinutes
      if (m === 0) buckets[0].count++
      else if (m < 60) buckets[1].count++
      else if (m < 300) buckets[2].count++
      else if (m < 1200) buckets[3].count++
      else if (m < 6000) buckets[4].count++
      else buckets[5].count++
    }
    chartInstances.push(new Chart(playtimeChartRef.value, {
      type: 'bar',
      data: {
        labels: buckets.map((b) => b.label),
        datasets: [{
          data: buckets.map((b) => b.count),
          backgroundColor: buckets.map((b) => b.color),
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

  // 2. Recency Breakdown (excludes non-games, includes demos)
  if (recencyChartRef.value) {
    const nowUnix = Math.floor(Date.now() / 1000)
    const twoWeeksAgo = nowUnix - 14 * 86400
    const threeMonthsAgo = nowUnix - 90 * 86400
    const rec = [
      { label: 'Last 2w', count: 0, color: '#ff2a4b' },
      { label: '2w–3m', count: 0, color: '#e63946' },
      { label: '3–12m', count: 0, color: '#4b83f2' },
      { label: '1y+ Ago', count: 0, color: '#1d4ed8' },
      { label: 'Never', count: 0, color: '#475569' }
    ]
    for (const g of summaryGames.value) {
      if (g.playtime2Weeks > 0 || (g.lastPlayed && g.lastPlayed >= twoWeeksAgo)) rec[0].count++
      else if (g.lastPlayed && g.lastPlayed >= threeMonthsAgo) rec[1].count++
      else if (g.lastPlayed && g.lastPlayed >= twelveMonthsAgoUnix) rec[2].count++
      else if (g.playtimeMinutes > 0) rec[3].count++
      else rec[4].count++
    }
    chartInstances.push(new Chart(recencyChartRef.value, {
      type: 'bar',
      data: {
        labels: rec.map((r) => r.label),
        datasets: [{
          data: rec.map((r) => r.count),
          backgroundColor: rec.map((r) => r.color),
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

  // 3. Top 8 Most Played Games (excludes non-games, includes demos)
  if (topGamesChartRef.value) {
    const top8 = summaryGames.value.slice(0, 8)
    chartInstances.push(new Chart(topGamesChartRef.value, {
      type: 'bar',
      data: {
        labels: top8.map((g) => g.name.length > 18 ? g.name.slice(0, 17) + '…' : g.name),
        datasets: [{
          data: top8.map((g) => +(g.playtimeMinutes / 60).toFixed(1)),
          backgroundColor: top8.map((_, idx) => idx < 3 ? '#ff2a4b' : '#4b83f2'),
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
          y: {
            ticks: { color: axisColor, font: { size: 10 } },
            grid: { display: false },
            border: { color: axisColor }
          }
        }
      }
    }))
  }
}

function formatHours(minutes) {
  const mins = Number(minutes) || 0
  if (mins === 0) return '0h'
  if (mins < 60) return `${mins}m`
  return `${(mins / 60).toFixed(1)}h`
}

function formatLastPlayed(unixSeconds) {
  if (!unixSeconds) return 'Never'
  const d = new Date(unixSeconds * 1000)
  return d.toLocaleDateString('en-US', { year: '2-digit', month: 'short', day: 'numeric' })
}

function handleLogin() {
  loginWithSteam('/library')
}

function clearLocalDerivedState() {
  destroyCharts()
  enrichedMetadataMap.value = new Map()
  tasteRawTagCounts.value = []
  tasteCombos.value = []
  tasteGames.value = []
  upcomingCombos.value = []
  upcomingGames.value = []
  wishlistDeals.value = {}
  tasteHasRun.value = false
  gemsLoaded.value = false
}

async function handleLogout() {
  clearLocalDerivedState()
  await logoutSteam('manual_library')
}

function refreshLibrary() {
  // Because we never keep a persistent server cookie, re-syncing runs a quick Steam OpenID check
  loginWithSteam('/library')
}

watch(
  () => [steamState.authenticated, steamState.libraryPrivate, steamState.games.length, steamState.wishlistCount],
  async ([auth, priv, count]) => {
    if (!auth) {
      clearLocalDerivedState()
      return
    }
    if (auth && priv) {
      reportAggregateLibraryStats()
      return
    }
    if (auth && !priv && count > 0) {
      await nextTick()
      renderAnalyticsCharts()
      if (!gemsLoaded.value && !gemsLoading.value) {
        loadBacklogAndWishlistGems()
      }
      if (!tasteHasRun.value && recent12mGames.value.length > 0) {
        runTasteEngine()
      }
    }
  }
)

onMounted(async () => {
  await initSteamSession()
  if (steamState.authenticated && steamState.libraryPrivate) {
    reportAggregateLibraryStats()
    return
  }
  if (steamState.authenticated && !steamState.libraryPrivate && steamState.games.length > 0) {
    await nextTick()
    renderAnalyticsCharts()
    if (!gemsLoaded.value && !gemsLoading.value) {
      loadBacklogAndWishlistGems()
    }
    if (!tasteHasRun.value && recent12mGames.value.length > 0) {
      runTasteEngine()
    }
  }
})

onBeforeUnmount(() => {
  destroyCharts()
})
</script>

<style scoped>
.section-heading {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin: 1.5rem 0 0.75rem;
  padding-bottom: 0.4rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.2);
}

.section-heading h3 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: #ffffff;
}

.info-tip-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  cursor: help;
  margin-left: 2px;
}

.info-tip-box {
  visibility: hidden;
  opacity: 0;
  pointer-events: none;
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  width: 245px;
  padding: 8px 10px;
  border-radius: 6px;
  background: #071022;
  border: 1px solid #ffffff;
  color: #f4f7fc;
  font-size: 0.75rem;
  line-height: 1.4;
  z-index: 1200;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.55);
  transition: opacity 0.15s ease;
}

.info-tip-wrap:hover .info-tip-box,
.info-tip-wrap:focus .info-tip-box {
  visibility: visible;
  opacity: 1;
}

.steam-kicker {
  display: inline-block;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #ff2a4b;
}

.steam-lede {
  max-width: 72ch;
  line-height: 1.58;
}

.steam-perk-box {
  background: rgba(15, 23, 42, 0.55);
  border: 1px solid var(--color-border);
}

.steam-avatar-md {
  width: 44px;
  height: 44px;
  border: 2px solid #ff2a4b;
}

.steam-game-icon-sm {
  width: 18px;
  height: 18px;
  object-fit: cover;
  flex-shrink: 0;
}

.steam-capsule-xs {
  width: 58px;
  height: 22px;
  object-fit: cover;
  flex-shrink: 0;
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
  font-size: 1.45rem;
  font-weight: 700;
  line-height: 1.1;
  margin-bottom: 0.2rem;
  color: #ffffff;
}

.kpi-bright {
  color: #ffffff !important;
}

.kpi-crimson {
  color: #ff4d6d !important;
}

.kpi-gold {
  color: #fbbf24 !important;
}

.kpi-blue {
  color: #7dd3fc !important;
}

.kpi-sub {
  font-size: 0.74rem;
  color: #cbd5e1;
}

.chart-box {
  position: relative;
  height: 195px;
  width: 100%;
}

.taste-card {
  border-left: 4px solid #ff2a4b;
}

.gems-card {
  border-left: 3px solid #4b83f2;
}

.gems-card.wishlist-card {
  border-left-color: #d4af37;
}

.compact-table .game-name-cell-narrow {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.taste-subbox {
  background: rgba(10, 18, 36, 0.55);
  border: 1px solid var(--color-border);
}

.combo-chip {
  font-size: 0.76rem;
  padding: 0.24rem 0.55rem;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(15, 23, 42, 0.75);
  color: #f4f7fc;
}

.combo-chip:hover {
  border-color: #ff2a4b;
  color: #ffffff;
}

.combo-chip.active {
  background: #ff2a4b;
  border-color: #ffffff;
  color: #ffffff;
}

.combo-chip.empty {
  opacity: 0.55;
}

.compact-table th,
.compact-table td {
  padding: 0.28rem 0.5rem;
  font-size: 0.85rem;
  white-space: nowrap;
}

.compact-table .game-name-cell {
  max-width: 340px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mono-num {
  font-variant-numeric: tabular-nums;
  font-size: 0.8rem;
}

.btn-xs {
  padding: 0.14rem 0.42rem;
  font-size: 0.75rem;
  line-height: 1.2;
}

.min-w-0 {
  min-width: 0;
}
</style>
