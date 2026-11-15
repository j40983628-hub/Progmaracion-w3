import { ref, readonly } from 'vue';

const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true);
const servingFromCache = ref(false);
const lastCachedAt = ref(null);
const swUpdateAvailable = ref(false);
const isStandalone = ref(false);
const installPromptEvent = ref(null);

let swHandle = null;
let listenersInitialized = false;

export const initNetworkAndPwaListeners = (serviceWorkerController) => {
  swHandle = serviceWorkerController;
  if (typeof window === 'undefined' || listenersInitialized) return;
  listenersInitialized = true;

  isOnline.value = navigator.onLine;
  isStandalone.value =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  window.addEventListener('online', () => {
    isOnline.value = true;
    servingFromCache.value = false;
  });

  window.addEventListener('offline', () => {
    isOnline.value = false;
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPromptEvent.value = event;
  });

  window.addEventListener('appinstalled', () => {
    installPromptEvent.value = null;
    isStandalone.value = true;
  });
};

export const markSwUpdateAvailable = () => {
  swUpdateAvailable.value = true;
};

export const markCacheResponseInfo = ({ fromCache, cachedAt }) => {
  if (fromCache) {
    servingFromCache.value = true;
    lastCachedAt.value = cachedAt || new Date().toISOString();
  } else if (isOnline.value) {
    servingFromCache.value = false;
    lastCachedAt.value = null;
  }
};

export const useNetworkStatus = () => {
  const promptInstall = async () => {
    if (!installPromptEvent.value) return false;
    installPromptEvent.value.prompt();
    const { outcome } = await installPromptEvent.value.userChoice;
    if (outcome === 'accepted') {
      installPromptEvent.value = null;
      return true;
    }
    return false;
  };

  const applySwUpdate = () => {
    swHandle?.applyUpdate?.();
  };

  return {
    isOnline: readonly(isOnline),
    servingFromCache: readonly(servingFromCache),
    lastCachedAt: readonly(lastCachedAt),
    swUpdateAvailable: readonly(swUpdateAvailable),
    canInstall: readonly(installPromptEvent),
    isStandalone: readonly(isStandalone),
    promptInstall,
    applySwUpdate,
  };
};
