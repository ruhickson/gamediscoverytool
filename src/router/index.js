import { createRouter, createWebHistory } from 'vue-router'
import Home from '../views/Home.vue'
import StateOfSteam from '../views/StateOfSteam.vue'
import TrendAnalysis from '../views/TrendAnalysis.vue'
import GameFinder from '../views/GameFinder.vue'
import Recommender from '../views/Recommender.vue'
import About from '../views/About.vue'
import Blog from '../views/Blog.vue'
import BlogPost from '../views/BlogPost.vue'
import Newsletter from '../views/Newsletter.vue'
import YouTube from '../views/YouTube.vue'
import Podcast from '../views/Podcast.vue'
import DigGame from '../views/DigGame.vue'
import StudioLab from '../views/StudioLab.vue'
import SteamLibrary from '../views/SteamLibrary.vue'
import AdminAnalytics from '../views/AdminAnalytics.vue'

const routes = [
  {
    path: '/',
    name: 'Home',
    component: Home
  },
  {
    path: '/library',
    name: 'SteamLibrary',
    component: SteamLibrary
  },
  {
    path: '/admin/analytics',
    name: 'AdminAnalytics',
    component: AdminAnalytics
  },
  {
    path: '/studio',
    name: 'StudioLab',
    component: StudioLab
  },
  {
    path: '/pro',
    redirect: '/studio'
  },
  {
    path: '/trends',
    name: 'StateOfSteam',
    component: StateOfSteam
  },
  {
    path: '/trend-analysis',
    name: 'TrendAnalysis',
    component: TrendAnalysis
  },
  {
    path: '/find',
    name: 'GameFinder',
    component: GameFinder
  },
  {
    path: '/recommender',
    name: 'Recommender',
    component: Recommender
  },
  {
    path: '/how-to-use',
    redirect: '/trends'
  },
  {
    path: '/about',
    name: 'About',
    component: About
  },
  {
    path: '/blog',
    name: 'Blog',
    component: Blog
  },
  {
    path: '/blog/:slug',
    name: 'BlogPost',
    component: BlogPost
  },
  {
    path: '/newsletter',
    name: 'Newsletter',
    component: Newsletter
  },
  {
    path: '/youtube',
    name: 'YouTube',
    component: YouTube
  },
  {
    path: '/podcast',
    name: 'Podcast',
    component: Podcast
  },
  {
    path: '/diiig',
    name: 'DigGame',
    component: DigGame
  },
  {
    path: '/dig',
    redirect: '/diiig'
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

// Preserve old shared Game Finder links that used query params on /
router.beforeEach((to) => {
  if (to.path !== '/') return true
  const q = to.query || {}
  const looksLikeFinderShare = [
    'tags', 'exclude', 'reviewScore', 'minReviews', 'maxReviews',
    'minDate', 'maxDate', 'orderBy', 'quickDateRange', 'dateMode'
  ].some((key) => q[key] != null && q[key] !== '')
  if (looksLikeFinderShare) {
    return { path: '/find', query: q, hash: to.hash }
  }
  return true
})

export default router
