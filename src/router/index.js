import { createRouter, createWebHistory } from 'vue-router';

const DashboardView = () => import('@/views/DashboardView.vue');
const ReservasView = () => import('@/views/ReservasView.vue');
const ReservaDetailView = () => import('@/views/ReservaDetailView.vue');
const SalasView = () => import('@/views/SalasView.vue');
const NotFoundView = () => import('@/views/NotFoundView.vue');

export const routes = [
  {
    path: '/',
    name: 'dashboard',
    component: DashboardView,
    meta: { title: 'Panel General · ReservaFlow' },
  },
  {
    path: '/reservas',
    name: 'reservas',
    component: ReservasView,
    meta: { title: 'Reservas · ReservaFlow' },
  },
  {
    path: '/reservas/:id',
    name: 'reserva-detalle',
    component: ReservaDetailView,
    props: true,
    meta: { title: 'Detalle de Reserva · ReservaFlow' },
  },
  {
    path: '/salas',
    name: 'salas',
    component: SalasView,
    meta: { title: 'Catálogo de Salas · ReservaFlow' },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: NotFoundView,
    meta: { title: 'Página no encontrada · ReservaFlow' },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 };
  },
});

router.afterEach((to) => {
  if (typeof document !== 'undefined' && to.meta?.title) {
    document.title = to.meta.title;
  }
});

export default router;
