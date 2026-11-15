export const registerServiceWorker = ({ onUpdateAvailable, onControllerChange } = {}) => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return { update: async () => {}, applyUpdate: () => {}, purgeApiCache: () => {} };
  }

  let waitingWorker = null;
  let refreshing = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    onControllerChange?.();
    window.location.reload();
  });

  const registrar = async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });

      if (registration.waiting) {
        waitingWorker = registration.waiting;
        onUpdateAvailable?.(waitingWorker);
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorker = installing;
            onUpdateAvailable?.(waitingWorker);
          }
        });
      });

      return registration;
    } catch (error) {
      console.warn('[PWA] No se pudo registrar el Service Worker:', error.message);
      return null;
    }
  };

  const registrationPromise =
    document.readyState === 'complete'
      ? registrar()
      : new Promise((resolve) => {
          window.addEventListener('load', () => resolve(registrar()), { once: true });
        });

  return {
    async update() {
      const reg = await registrationPromise;
      await reg?.update();
    },
    applyUpdate() {
      if (waitingWorker) {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      }
    },
    purgeApiCache() {
      navigator.serviceWorker.controller?.postMessage({ type: 'PURGE_API_CACHE' });
    },
  };
};
