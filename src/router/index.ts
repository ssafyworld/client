import { createRouter, createWebHistory } from 'vue-router'

import { hasAvatar } from '@/api/auth'
import { useAuthStore } from '@/stores/auth'
import LoginView from '@/views/LoginView.vue'
import SignupView from '@/views/SignupView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    guestOnly?: boolean
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue'), meta: { requiresAuth: true } },
    {
      path: '/avatar',
      name: 'avatar',
      component: () => import('@/views/AvatarCreateView.vue'),
      meta: { requiresAuth: true },
    },
    { path: '/login', name: 'login', component: LoginView, meta: { guestOnly: true } },
    { path: '/signup', name: 'signup', component: SignupView, meta: { guestOnly: true } },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.init()
  if (to.meta.requiresAuth && !auth.user) return { name: 'login' }
  if (to.meta.guestOnly && auth.user) return { name: 'home' }
  if (auth.user && !hasAvatar(auth.user) && to.name !== 'avatar') return { name: 'avatar' }
  if (auth.user && hasAvatar(auth.user) && to.name === 'avatar') return { name: 'home' }
})

const CHUNK_RELOAD_KEY = 'chunk-reload-target'
const CHUNK_LOAD_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/

router.onError((error, to) => {
  if (!(error instanceof Error) || !CHUNK_LOAD_ERROR.test(error.message)) return
  const target = router.resolve(to).href
  if (sessionStorage.getItem(CHUNK_RELOAD_KEY) === target) return
  sessionStorage.setItem(CHUNK_RELOAD_KEY, target)
  window.location.assign(target)
})

router.afterEach((_to, _from, failure) => {
  if (!failure) sessionStorage.removeItem(CHUNK_RELOAD_KEY)
})

export default router
