import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import './style.css';
import { registerServiceWorker } from './pwa/registerSw';
import { initNetworkAndPwaListeners, markSwUpdateAvailable } from './composables/useNetworkStatus';

const swController = registerServiceWorker({
  onUpdateAvailable: () => {
    markSwUpdateAvailable();
  },
});

initNetworkAndPwaListeners(swController);

createApp(App).use(router).mount('#app');
