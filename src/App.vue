<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import AppHeader from '@/components/common/AppHeader.vue';
import OfflineBanner from '@/components/common/OfflineBanner.vue';
import ToastContainer from '@/components/common/ToastContainer.vue';
import { healthService } from '@/services/healthService';
import { conectarTiempoReal, desconectarTiempoReal, suscribirEventos } from '@/services/realtimeService';
import { useNetworkStatus } from '@/composables/useNetworkStatus';
import { useSalas } from '@/composables/useSalas';
import { useToast } from '@/composables/useToast';

const {
  isOnline,
  servingFromCache,
  lastCachedAt,
  swUpdateAvailable,
  canInstall,
  isStandalone,
  promptInstall,
  applySwUpdate,
} = useNetworkStatus();

const { cargarSalas } = useSalas();
const toast = useToast();

const apiHealth = ref('unknown'); // 'ok' | 'degraded' | 'offline' | 'unknown'
let healthTimer = null;
let unsubscribeSocket = null;

const verificarSalud = async () => {
  if (!isOnline.value) {
    apiHealth.value = 'offline';
    return;
  }
  try {
    const res = await healthService.verificar();
    apiHealth.value = res.data?.estado === 'ok' ? 'ok' : 'degraded';
  } catch (err) {
    apiHealth.value = err?.status === 503 && err?.data?.estado === 'degradado' ? 'degraded' : 'offline';
  }
};

const onInstalar = async () => {
  const accepted = await promptInstall();
  if (accepted) {
    toast.success('Aplicación instalada', 'ReservaFlow ya está disponible como PWA.');
  }
};

const handleOnline = () => {
  verificarSalud();
  conectarTiempoReal();
  cargarSalas();
  toast.info('Conexión restablecida', 'Sincronizando datos con la API.');
};

const handleOffline = () => {
  apiHealth.value = 'offline';
  desconectarTiempoReal();
};

onMounted(() => {
  verificarSalud();
  cargarSalas();
  conectarTiempoReal();

  // Sincroniza el catálogo compartido de salas ante cambios en tiempo real.
  unsubscribeSocket = suscribirEventos((ev) => {
    if (ev.evento.startsWith('sala:')) {
      cargarSalas();
    }
  });

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  healthTimer = setInterval(verificarSalud, 30_000);
});

onUnmounted(() => {
  if (healthTimer) clearInterval(healthTimer);
  unsubscribeSocket?.();
  window.removeEventListener('online', handleOnline);
  window.removeEventListener('offline', handleOffline);
  desconectarTiempoReal();
});
</script>

<template>
  <div class="app-shell">
    <AppHeader
      :is-online="isOnline"
      :api-health="apiHealth"
      :can-install="Boolean(canInstall)"
      :is-standalone="isStandalone"
      @install="onInstalar"
      @refresh-health="verificarSalud"
    />

    <OfflineBanner
      :is-online="isOnline"
      :serving-from-cache="servingFromCache"
      :last-cached-at="lastCachedAt"
      :sw-update-available="swUpdateAvailable"
      @apply-update="applySwUpdate"
    />

    <main class="main-content">
      <div class="container">
        <RouterView />
      </div>
    </main>

    <ToastContainer />
  </div>
</template>
