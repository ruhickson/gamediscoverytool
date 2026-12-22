<template>
  <div class="recommender">
    <!-- Game Search Card -->
    <div class="card game-search-card">
      <div class="card-header d-flex justify-content-between align-items-center">
        <h5 class="mb-0"><i class="fas fa-search"></i> Find Similar Games</h5>
        <button class="btn btn-outline-light btn-sm" @click="copyCurrentUrl" title="Copy shareable link">
          <i class="fas fa-link me-1"></i> Share
        </button>
      </div>
      <div class="card-body">
        <div class="row mb-3">
          <div class="col-md-8">
            <label for="gameSearch" class="form-label">Search for a Game</label>
            <div class="game-search-container">
              <div class="position-relative">
                <input 
                  type="text" 
                  class="form-control" 
                  id="gameSearch" 
                  v-model="gameSearchQuery"
                  @input="searchGames"
                  placeholder="Type at least 3 characters to search for games..."
                  :disabled="isLoading"
                >
                <div v-if="isSearching" class="search-loading-indicator">
                  <i class="fas fa-spinner fa-spin"></i>
                </div>
              </div>
              <div v-if="showGameDropdown && filteredGames.length > 0" class="game-dropdown">
                <div 
                  v-for="game in filteredGames.slice(0, 10)" 
                  :key="game.appId"
                  class="game-option"
                  @click="selectGame(game)"
                >
                  {{ game.name }}
                  <span class="game-app-id">({{ game.appId }})</span>
                </div>
              </div>
            </div>
          </div>
          <div class="col-md-4">
            <div style="margin-top: 25px;">
              <button 
                class="btn btn-primary w-100" 
                @click="findSimilarGames"
                :disabled="!selectedGame || isLoading"
              >
                <i class="fas fa-magic me-2"></i>
                {{ isLoading ? 'Finding...' : 'Find Similar Games' }}
              </button>
            </div>
          </div>
        </div>
        
        <div v-if="selectedGame" class="selected-game-info">
          <div class="alert alert-info">
            <strong>Selected Game:</strong> {{ selectedGame.name }} ({{ selectedGame.appId }})
            <button 
              type="button" 
              class="btn-close float-end" 
              @click="clearSelection"
              aria-label="Clear selection"
            ></button>
          </div>
          
          <!-- Tighten/Loosen Controls -->
          <div class="row mb-3">
            <div class="col-md-8">
              <div class="d-flex justify-content-between align-items-center">
                <div>
                  <label class="form-label mb-1">Similarity Filter</label>
                  <div class="text-white">Minimum {{ minCommonTags }} common tags required</div>
                </div>
                <div class="btn-group" role="group">
                  <button 
                    class="btn btn-outline-primary btn-sm" 
                    @click="loosenResults"
                    :disabled="minCommonTags <= 5"
                    title="Loosen results (lower minimum tags)"
                  >
                    <i class="fas fa-expand-arrows-alt me-1"></i>
                    Loosen
                  </button>
                  <button 
                    class="btn btn-outline-primary btn-sm" 
                    @click="tightenResults"
                    :disabled="minCommonTags >= 20"
                    title="Tighten results (higher minimum tags)"
                  >
                    <i class="fas fa-compress-arrows-alt me-1"></i>
                    Tighten
                  </button>
                </div>
              </div>
            </div>
            <div class="col-md-4">
              <div class="form-check mt-3">
                <input 
                  class="form-check-input" 
                  type="checkbox" 
                  id="includeAdultGames" 
                  v-model="includeAdultGames"
                >
                <label class="form-check-label" for="includeAdultGames">
                  Include adult games
                </label>
                <div class="form-text text-muted">
                  <small>By default, games with "Sexual Content" or "Hentai" tags are excluded</small>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="isLoading" class="card">
      <div class="card-body text-center py-5">
        <div class="loading-spinner mb-3">
          <i class="fas fa-spinner fa-spin fa-3x text-primary"></i>
        </div>
        <h5>Finding Similar Games...</h5>
        <p class="text-muted">Still searching. The list appears when the comparison finishes.</p>
        <div class="alert alert-info mt-3">
          <i class="fas fa-clock me-2"></i>
          <strong>This can take a minute the first time</strong>
          <p class="mb-0 small">A slow search stays on this screen. An empty result is a separate message, after the search finishes.</p>
        </div>
        <div class="progress mt-3" style="height: 6px;">
          <div class="progress-bar progress-bar-striped progress-bar-animated" 
               role="progressbar" 
               style="width: 100%"
               aria-valuenow="100" 
               aria-valuemin="0" 
               aria-valuemax="100">
          </div>
        </div>
      </div>
    </div>

    <!-- Similar Games Results -->
    <div v-else-if="similarGames.length > 0" class="card">
      <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
        <h5 class="mb-0"><i class="fas fa-thumbs-up"></i> Similar Games ({{ visibleSimilarGames.length }})</h5>
        <div class="d-flex flex-wrap align-items-center gap-2">
          <div v-if="steamState.authenticated && !steamState.libraryPrivate && steamState.totalCount > 0" class="form-check form-switch mb-0 me-2">
            <input
              id="recHideOwned"
              v-model="hideOwnedGames"
              class="form-check-input"
              type="checkbox"
            >
            <label class="form-check-label small text-light" for="recHideOwned">
              Hide owned ({{ ownedSimilarCount }})
            </label>
          </div>
          <button 
            class="btn btn-outline-light btn-sm" 
            @click="copyCurrentUrl"
            title="Copy link to this search"
          >
            <i class="fas fa-link me-1"></i> Share Search
          </button>
          <button 
            class="btn btn-outline-light btn-sm" 
            @click="exportResults"
            title="Copy top results to clipboard"
          >
            <i class="fas fa-copy me-1"></i> Export Results
          </button>
        </div>
      </div>
      <div class="card-body">
        <div class="table-responsive">
                <table class="table table-striped table-hover">
                  <thead>
                    <tr>
                      <th @click="sortBy('name')" class="sortable">
                        Game 
                        <i v-if="sortField === 'name'" :class="sortDirection === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down'"></i>
                        <i v-else class="fas fa-sort text-muted"></i>
                      </th>
                      <th @click="sortBy('reviewScoreDesc')" class="sortable">
                        Steam Review Score 
                        <i v-if="sortField === 'reviewScoreDesc'" :class="sortDirection === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down'"></i>
                        <i v-else class="fas fa-sort text-muted"></i>
                      </th>
                      <th @click="sortBy('totalReviews')" class="sortable">
                        Total Reviews 
                        <i v-if="sortField === 'totalReviews'" :class="sortDirection === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down'"></i>
                        <i v-else class="fas fa-sort text-muted"></i>
                      </th>
                      <th @click="sortBy('releaseDate')" class="sortable">
                        Release Date 
                        <i v-if="sortField === 'releaseDate'" :class="sortDirection === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down'"></i>
                        <i v-else class="fas fa-sort text-muted"></i>
                      </th>
                      <th>ITAD Price</th>
                      <th @click="sortBy('similarityScore')" class="sortable">
                        Similarity Score 
                        <i v-if="sortField === 'similarityScore'" :class="sortDirection === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down'"></i>
                        <i v-else class="fas fa-sort text-muted"></i>
                      </th>
                      <th>Common Tags</th>
                      <th>Common Tag List</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="game in visibleSimilarGames" :key="game.appId">
                      <td>
                        <a
                          :href="getSteamStoreUrl(game.appId, { surface: 'recommender' })"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="game-link"
                        >
                          {{ game.name }}
                        </a>
                        <span v-if="game.isFree" class="badge bg-success ms-2">Free</span>
                        <span v-if="ownsGame(game.appId)" class="badge bg-info text-dark ms-2" title="In your Steam library">Owned</span>
                      </td>
                      <td>
                        <span v-if="game.reviewScoreDesc && game.reviewScoreDesc !== 'N/A'" 
                              :class="getScoreTextClass(game.reviewScoreDesc)">
                          {{ game.reviewScoreDesc }}
                        </span>
                        <span v-else class="text-muted">N/A</span>
                      </td>
                      <td>
                        <span v-if="game.totalPositive && game.totalNegative">
                          {{ (game.totalPositive + game.totalNegative).toLocaleString() }}
                        </span>
                        <span v-else class="text-muted">N/A</span>
                      </td>
                      <td>
                        <span v-if="game.releaseDate">
                          {{ formatDate(game.releaseDate) }}
                        </span>
                        <span v-else class="text-muted">N/A</span>
                      </td>
                      <td>
                        <a 
                          :href="game.itadUrl || getItadUrl(game.name)" 
                          target="_blank"
                          rel="noopener noreferrer"
                          class="itad-link"
                          :title="game.itadPrice ? `Current lowest price: ${game.itadPrice}${game.itadShop ? ' at ' + game.itadShop : ''}` : 'View on IsThereAnyDeal'"
                        >
                          {{ game.itadPrice || 'ITAD' }}
                        </a>
                      </td>
                      <td>
                        <div class="similarity-score">
                          <div class="score-bar" 
                               :class="getSimilarityScoreClass(game.similarityScore)"
                               :style="{ width: game.similarityScore + '%' }">
                            {{ game.similarityScore }}%
                          </div>
                        </div>
                      </td>
                      <td>{{ game.commonTags }}</td>
                      <td>
                        <div class="tag-list">
                          <span
                            v-for="tag in game.commonTagList"
                            :key="tag"
                            class="tag-badge"
                          >
                            {{ tag }}
                          </span>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p class="small text-muted mb-0 mt-2">
                  <i class="fas fa-handshake me-1"></i>
                  Some store links include partner referral tags or Steamworks attribution (<code>utm_source=gamediscoverytool</code>) at no extra cost to you — deals are always ranked strictly by lowest price first.
                </p>
        </div>
      </div>
    </div>

    <!-- Search did not finish (timeout / Cube still working) -->
    <div v-else-if="similarSearchError" class="card">
      <div class="card-body text-center text-white py-4">
        <i class="fas fa-hourglass-half fa-3x mb-3"></i>
        <h5>Search still running</h5>
        <p class="mb-3">{{ similarSearchError }}</p>
        <button class="btn btn-primary btn-sm" @click="findSimilarGames">
          <i class="fas fa-redo me-1"></i>
          Try again
        </button>
      </div>
    </div>

    <!-- No Results Message: query finished and nothing matched -->
    <div v-else-if="hasSearched && selectedGame && similarGames.length === 0" class="card">
      <div class="card-body text-center text-white py-4">
        <i class="fas fa-search fa-3x mb-3"></i>
        <h5>No similar games found</h5>
        <p class="mb-3">No games meet the current similarity requirements.</p>
        <div v-if="minCommonTags > 5" class="alert alert-info">
          <i class="fas fa-lightbulb me-2"></i>
          <strong>No results? Try to Loosen the similarity</strong>
          <p class="mb-2">Lower the minimum common tags requirement to find more similar games.</p>
          <button 
            class="btn btn-outline-primary btn-sm" 
            @click="loosenResults"
            :disabled="minCommonTags <= 5"
          >
            <i class="fas fa-expand-arrows-alt me-1"></i>
            Loosen Results ({{ minCommonTags - 2 }} tags)
          </button>
        </div>
        <p v-else class="text-white">Try selecting a different game or adjust your search criteria.</p>
      </div>
    </div>
  </div>
</template>

<script>
import { computed, ref, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import cubeService from '../services/cubeService'
import { track } from '../services/analytics'
import { getItadUrl } from '../services/itadService'
import { getSteamStoreUrl } from '../services/outboundLinks'
import { steamState, ownsGame } from '../services/steamAuth'
import axios from 'axios'

export default {
  name: 'Recommender',
  setup() {
    // Reactive data
    const gameSearchQuery = ref('')
    const filteredGames = ref([])
    const showGameDropdown = ref(false)
    const selectedGame = ref(null)
    const similarGames = ref([])
    const hideOwnedGames = ref(false)
    const visibleSimilarGames = computed(() => (
      hideOwnedGames.value ? similarGames.value.filter((g) => !ownsGame(g.appId)) : similarGames.value
    ))
    const ownedSimilarCount = computed(() => similarGames.value.filter((g) => ownsGame(g.appId)).length)
    const isLoading = ref(false)
    const hasSearched = ref(false)
    const similarSearchError = ref('')
    const allGames = ref([]) // Used for client-side fallback search (lazy loaded)
    const minCommonTags = ref(11) // Minimum common tags requirement
    const isSearching = ref(false) // Loading indicator for game search
    const includeAdultGames = ref(false) // Default: exclude adult games
    
    // Sorting state
    const sortField = ref('')
    const sortDirection = ref('desc')

    // Debounce timer
    let searchTimeout = null
    let urlSyncTimeout = null

    // Router
    const route = useRoute()
    const router = useRouter()

    // Methods
    const searchGames = async () => {
      if (gameSearchQuery.value.trim().length < 3) {
        filteredGames.value = []
        showGameDropdown.value = false
        isSearching.value = false
        return
      }

      // Clear previous timeout
      if (searchTimeout) {
        clearTimeout(searchTimeout)
      }

      // Show loading indicator immediately
      isSearching.value = true

      // Debounce search by 300ms
      searchTimeout = setTimeout(async () => {
        try {
          // Use Algolia-style client-side search (no database queries)
          const query = gameSearchQuery.value.trim()
          track('recommender_query', { query }, 'recommender')
          const results = await cubeService.searchGamesByName(query, 100)
          filteredGames.value = results
          showGameDropdown.value = true
        } catch (error) {
          console.error('Error searching games:', error)
          filteredGames.value = []
          showGameDropdown.value = false
        } finally {
          isSearching.value = false
        }
      }, 300)
    }

    const selectGame = (game) => {
      selectedGame.value = game
      gameSearchQuery.value = game.name
      showGameDropdown.value = false
      similarGames.value = []
      similarSearchError.value = ''
      hasSearched.value = false
      track('recommender_select', {
        gameName: game.name,
        appId: game.appId
      }, 'recommender')
    }

    const clearSelection = () => {
      selectedGame.value = null
      gameSearchQuery.value = ''
      similarGames.value = []
      hasSearched.value = false
      similarSearchError.value = ''
    }

    const findSimilarGames = async () => {
      if (!selectedGame.value) return

      isLoading.value = true
      hasSearched.value = true
      similarSearchError.value = ''
      similarGames.value = [] // Clear previous results
      
      try {
        // Parameters only. The similar games that come back are not stored.
        track('recommender_search', {
          gameName: selectedGame.value.name,
          appId: selectedGame.value.appId,
          minCommonTags: minCommonTags.value,
          includeAdultGames: includeAdultGames.value
        }, 'recommender')
        let results = await cubeService.findSimilarGames(selectedGame.value.appId, minCommonTags.value)
        
        // Apply cached adult-content exclusions (same sets as homepage search)
        if (!includeAdultGames.value) {
          const excludedAppIds = await cubeService.resolveExcludedAppIds({ includeAdultGames: false })
          if (excludedAppIds.length > 0) {
            const excluded = new Set(excludedAppIds.map(String))
            results = results.filter(game => !excluded.has(String(game.appId)))
            console.log('After adult content filter:', results.length, 'similar games')
          }
        }
        
        similarGames.value = results
        console.log('Found', results.length, 'similar games')
        
        // Asynchronously hydrate top 25 similar games with live ITAD lowest deal + affiliate link
        const topBatch = results.slice(0, 25).filter(g => !g.isFree && g.name)
        if (topBatch.length > 0) {
          const getUserCountry = () => {
            try {
              const locale = navigator.language || navigator.userLanguage || 'en-US'
              return (locale.split('-')[1] || 'US').toUpperCase()
            } catch {
              return 'US'
            }
          }
          axios.post(
            '/.netlify/functions/itad-price',
            {
              games: topBatch.map(g => g.name),
              appIds: Object.fromEntries(topBatch.map(g => [g.name, g.appId])),
              surface: 'recommender',
              country: getUserCountry()
            },
            { timeout: 20000, headers: { 'Content-Type': 'application/json' } }
          ).then((res) => {
            const priceMap = res.data?.data || {}
            const symbols = { USD: '$', EUR: '€', GBP: '£', JPY: '¥' }
            similarGames.value = similarGames.value.map((game) => {
              const entry = priceMap[game.name]
              if (!entry?.price?.amount) return game
              const sym = symbols[entry.price.currency || 'USD'] || (entry.price.currency || '$')
              return {
                ...game,
                itadPrice: `${sym}${Number(entry.price.amount).toFixed(2)}`,
                itadUrl: entry.price.url || entry.url,
                itadShop: entry.price.shop || null
              }
            })
          }).catch(() => {
            // Keep fallback ITAD info links when price service is unavailable
          })
        }
      } catch (error) {
        console.error('Error finding similar games:', error)
        const msg = String(error?.message || '').toLowerCase()
        const stillRunning = msg.includes('continue wait') || msg.includes('timeout') || msg.includes('network')
        similarSearchError.value = stillRunning
          ? 'The comparison is still running. Try again in a moment. This is not an empty result.'
          : 'The search did not finish. Try again. This is not an empty result.'
        similarGames.value = []
      } finally {
        isLoading.value = false
      }
    }

    const tightenResults = () => {
      minCommonTags.value = Math.min(minCommonTags.value + 2, 20) // Max 20 tags
      if (selectedGame.value) {
        findSimilarGames() // Re-run search with new criteria
      }
    }

    const loosenResults = () => {
      minCommonTags.value = Math.max(minCommonTags.value - 2, 5) // Min 5 tags
      if (selectedGame.value) {
        findSimilarGames() // Re-run search with new criteria
      }
    }

    // Helper methods for formatting
    const formatDate = (dateString) => {
      if (!dateString) return 'N/A'
      const date = new Date(dateString)
      return date.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric' 
      })
    }

    const getScoreClass = (score) => {
      if (!score || score === 'N/A') return 'na'
      const scoreMap = {
        'Overwhelmingly Positive': 'overwhelmingly-positive',
        'Very Positive': 'very-positive',
        'Mostly Positive': 'mostly-positive',
        'Positive': 'positive',
        'Mixed': 'mixed',
        'Mostly Negative': 'mostly-negative',
        'Negative': 'negative',
        'Very Negative': 'very-negative',
        'Overwhelmingly Negative': 'overwhelmingly-negative'
      }
      return scoreMap[score] || 'na'
    }

    const getScoreTextClass = (score) => {
      if (!score || score === 'N/A') return 'text-muted'
      const scoreMap = {
        'Overwhelmingly Positive': 'text-success fw-bold',
        'Very Positive': 'text-primary fw-bold',
        'Mostly Positive': 'text-info',
        'Positive': 'text-success',
        'Mixed': 'text-warning',
        'Mostly Negative': 'text-warning',
        'Negative': 'text-danger',
        'Very Negative': 'text-danger fw-bold',
        'Overwhelmingly Negative': 'text-danger fw-bold'
      }
      return scoreMap[score] || 'text-muted'
    }

    const getSimilarityScoreClass = (score) => {
      if (score >= 80) return 'similarity-excellent' // Green
      if (score >= 60) return 'similarity-good' // Gold
      if (score >= 40) return 'similarity-fair' // Orange
      return 'similarity-poor' // Red
    }

    const sortBy = (field) => {
      if (sortField.value === field) {
        // Toggle direction if same field
        sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc'
      } else {
        // New field, default to descending
        sortField.value = field
        sortDirection.value = 'desc'
      }
      
      // Sort the similarGames array
      similarGames.value.sort((a, b) => {
        let aVal = a[field]
        let bVal = b[field]
        
        // Handle different data types
        if (field === 'releaseDate') {
          aVal = aVal ? new Date(aVal) : new Date(0)
          bVal = bVal ? new Date(bVal) : new Date(0)
        } else if (field === 'similarityScore' || field === 'totalReviews') {
          aVal = aVal || 0
          bVal = bVal || 0
        } else if (field === 'name' || field === 'reviewScoreDesc') {
          aVal = (aVal || '').toString()
          bVal = (bVal || '').toString()
        }
        
        let comparison = 0
        if (aVal < bVal) comparison = -1
        else if (aVal > bVal) comparison = 1
        
        return sortDirection.value === 'asc' ? comparison : -comparison
      })
    }

    // Hydration and URL sync
    onMounted(async () => {
      // Preload search index for instant searches
      cubeService.ensureDailyCache().catch(() => {})
      
      // Preload search index early for instant dropdowns
      cubeService.prefetchWarmNames(10000).catch(() => {})

      const initialAppId = Number(route.query.appId)
      const initialName = typeof route.query.name === 'string' ? route.query.name : ''
      if (Number.isFinite(initialAppId) && initialAppId > 0) {
        selectedGame.value = { appId: initialAppId, name: initialName || `App ${initialAppId}` }
        gameSearchQuery.value = selectedGame.value.name
        await findSimilarGames()
        return
      }

      const initialQ = typeof route.query.q === 'string' ? route.query.q : ''
      if (initialQ && initialQ.trim().length >= 3) {
        gameSearchQuery.value = initialQ
        // Trigger immediate search and show dropdown
        await searchGames()
      }
    })

    // Keep URL in sync with search term (debounced)
    watch(gameSearchQuery, (val) => {
      if (urlSyncTimeout) clearTimeout(urlSyncTimeout)
      urlSyncTimeout = setTimeout(() => {
        const q = (val && val.trim().length > 0) ? val.trim() : undefined
        const nextQuery = { ...route.query }
        if (q) {
          nextQuery.q = q
        } else {
          delete nextQuery.q
        }
        router.replace({ query: nextQuery }).catch(() => {})
      }, 250)
    })

    const showCopyMessage = (message = 'Copied') => {
      const toast = document.createElement('div')
      toast.textContent = message
      toast.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background-color: var(--color-accent);
        color: white;
        padding: 12px 20px;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        z-index: 9999;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        transition: opacity 0.3s ease;
      `
      document.body.appendChild(toast)
      setTimeout(() => {
        toast.style.opacity = '0'
        setTimeout(() => { if (toast.parentNode) toast.parentNode.removeChild(toast) }, 300)
      }, 2000)
    }

    const copyCurrentUrl = () => {
      const url = window.location.href
      navigator.clipboard.writeText(url).then(() => {
        showCopyMessage('Copied')
      }).catch(() => {
        showCopyMessage('Failed to copy')
      })
    }

    const exportResults = () => {
      if (similarGames.value.length === 0) return

      // Take top 10 results
      const first10Games = similarGames.value.slice(0, 10)

      // Compute shared tags across the top 10 (intersection)
      let sharedTags = []
      if (first10Games.length > 0) {
        const tagSets = first10Games
          .map(g => Array.isArray(g.commonTagList) ? g.commonTagList : [])
          .filter(arr => arr.length > 0)
        if (tagSets.length > 0) {
          sharedTags = tagSets.reduce((acc, tags) => acc.filter(t => tags.includes(t)))
        }
      }
      // Fallback to most frequent tags if no strict intersection exists
      if (sharedTags.length === 0 && first10Games.length > 0) {
        const freq = new Map()
        first10Games.forEach(g => {
          (Array.isArray(g.commonTagList) ? g.commonTagList : []).forEach(tag => {
            freq.set(tag, (freq.get(tag) || 0) + 1)
          })
        })
        sharedTags = [...freq.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([tag]) => tag)
      }

      const tagText = sharedTags.length > 0 ? sharedTags.join(', ') : 'similar games'

      const gameList = first10Games.map(game => {
        const steamLink = getSteamStoreUrl(game.appId, { surface: 'recommender_export' })
        const scoreText = game.similarityScore ? `${game.similarityScore}%` : 'N/A'
        const reviewsText = game.totalPositive && game.totalNegative ?
          (game.totalPositive + game.totalNegative).toLocaleString() : 'N/A'
        return `${game.name} - ${steamLink} - ${scoreText} - ${reviewsText} reviews`
      }).join('\n')

      const recreateLink = window.location.href
      const selectedGameName = selectedGame.value ? selectedGame.value.name : 'this game'
      const header = `I found the following games similar to ${selectedGameName} with gamediscoverytool.com with at least ${minCommonTags.value} tags in common:`
      const tagSummary = sharedTags.length > 0 ? `Top shared tags: ${tagText}\n\n` : ''
      const footer = `\n\nRecreate this search:\n${recreateLink}\n`
      const shareText = `${header}\n\n${tagSummary}${gameList}${footer}`

      navigator.clipboard.writeText(shareText).then(() => {
        showCopyMessage('Top 10 copied to clipboard!')
      }).catch(() => {
        showCopyMessage('Failed to copy')
      })
    }

    return {
      gameSearchQuery,
      filteredGames,
      showGameDropdown,
      selectedGame,
      similarGames,
      visibleSimilarGames,
      hideOwnedGames,
      ownedSimilarCount,
      steamState,
      ownsGame,
      isLoading,
      hasSearched,
      similarSearchError,
      minCommonTags,
      isSearching,
      includeAdultGames,
      searchGames,
      selectGame,
      clearSelection,
      findSimilarGames,
      tightenResults,
      loosenResults,
      formatDate,
      getScoreClass,
      getScoreTextClass,
      getSimilarityScoreClass,
      getItadUrl,
      getSteamStoreUrl,
      copyCurrentUrl,
      exportResults,
      sortBy,
      sortField,
      sortDirection
    }
  }
}
</script>

<style scoped>
.game-search-container {
  position: relative;
  overflow: visible;
}

.search-loading-indicator {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--color-text-muted);
  z-index: 10;
}

.game-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-top: none;
  border-radius: 0 0 var(--radius) var(--radius);
  box-shadow: var(--shadow-md);
  z-index: 1000;
  max-height: 400px;
  overflow-y: auto;
  margin-top: 2px;
}

.game-option {
  padding: var(--spacing-sm) var(--spacing-md);
  cursor: pointer;
  border-bottom: 1px solid var(--color-border-light);
  color: var(--color-text);
  display: flex;
  justify-content: space-between;
  align-items: center;
  transition: background 0.2s ease;
}

.game-option:hover {
  background: var(--color-bg-alt);
}

.game-search-card {
  overflow: visible;
}

.game-search-card .card-body {
  overflow: visible;
}

.game-option:last-child {
  border-bottom: none;
}

.game-app-id {
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.selected-game-info {
  margin-top: var(--spacing-lg);
}

.similarity-score {
  width: 100px;
  height: 24px;
  background: var(--color-bg-alt);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  overflow: hidden;
  position: relative;
}

.score-bar {
  height: 100%;
  background: var(--color-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-weight: 500;
  font-size: 0.75rem;
  transition: width 0.3s ease;
}

/* Similarity Score Color Classes */
.similarity-excellent {
  background: var(--color-success) !important;
}

.similarity-good {
  background: #84cc16 !important;
}

.similarity-fair {
  background: var(--color-warning) !important;
}

.similarity-poor {
  background: var(--color-error) !important;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-xs);
}

.tag-badge {
  display: inline-block;
  background: var(--color-bg-alt);
  color: var(--color-accent);
  border: 1px solid var(--color-accent);
  padding: var(--spacing-xs) var(--spacing-sm);
  border-radius: var(--radius);
  font-size: 0.75rem;
  font-weight: 500;
}
</style>
