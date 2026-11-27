import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', name: 'home', component: HomeView, meta: { title: 'New research' } },
    { path: '/research', name: 'history', component: () => import('../views/HistoryView.vue'), meta: { title: 'Research' } },
    {
      path: '/research/:id',
      component: () => import('../views/research/ResearchLayout.vue'),
      props: true,
      children: [
        { path: '', name: 'overview', component: () => import('../views/research/OverviewView.vue'), meta: { title: 'Overview' } },
        { path: 'competitors', name: 'competitors', component: () => import('../views/research/CompetitorsView.vue'), meta: { title: 'Competitors' } },
        { path: 'strategy', name: 'strategy', component: () => import('../views/research/StrategyView.vue'), meta: { title: 'Strategy' } },
        { path: 'channels', name: 'channels', component: () => import('../views/research/ChannelsView.vue'), meta: { title: 'Channels' } },
        { path: 'content', name: 'content', component: () => import('../views/research/ContentView.vue'), meta: { title: 'Content' } },
        { path: 'opportunities', name: 'opportunities', component: () => import('../views/research/OpportunitiesView.vue'), meta: { title: 'Opportunities' } },
        { path: 'changes', name: 'changes', component: () => import('../views/research/ChangesView.vue'), meta: { title: 'Changes' } },
      ],
    },
    { path: '/experiments', name: 'experiments', component: () => import('../views/ExperimentsView.vue'), meta: { title: 'Experiments' } },
    { path: '/monitor', name: 'monitor', component: () => import('../views/MonitorView.vue'), meta: { title: 'Monitor' } },
    { path: '/reports', name: 'reports', component: () => import('../views/ReportsView.vue'), meta: { title: 'Reports' } },
    { path: '/settings', name: 'settings', component: () => import('../views/SettingsView.vue'), meta: { title: 'Settings' } },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('../views/NotFoundView.vue'), meta: { title: 'Not found' } },
  ],
})

router.afterEach(to => {
  document.title = to.meta.title ? `${to.meta.title} · Vesper` : 'Vesper'
})

export default router
