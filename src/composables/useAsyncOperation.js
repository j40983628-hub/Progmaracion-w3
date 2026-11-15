import { ref, readonly } from 'vue';
import { createLatestRequest } from '@/services/httpClient';
import { markCacheResponseInfo } from './useNetworkStatus';

/**
 * Composable genérico para administrar estados de carga, éxito, vacío y error
 * evitando condiciones de carrera mediante AbortController.
 */
export const useAsyncOperation = ({ isEmpty = (data) => Array.isArray(data) && data.length === 0 } = {}) => {
  const status = ref('idle'); // 'idle' | 'loading' | 'success' | 'empty' | 'error'
  const data = ref(null);
  const meta = ref(null);
  const error = ref(null);
  const fromCache = ref(false);
  const cachedAt = ref(null);

  const latest = createLatestRequest();

  const execute = async (fetcher) => {
    status.value = 'loading';
    error.value = null;

    try {
      const { stale, result } = await latest.run(fetcher);
      if (stale) return { stale: true };

      data.value = result.data;
      meta.value = result.meta ?? null;
      fromCache.value = Boolean(result.fromCache);
      cachedAt.value = result.cachedAt || null;
      markCacheResponseInfo({ fromCache: fromCache.value, cachedAt: cachedAt.value });

      status.value = isEmpty(result.data) ? 'empty' : 'success';
      return { stale: false, result };
    } catch (err) {
      error.value = err;
      status.value = 'error';
      return { stale: false, error: err };
    }
  };

  const cancel = () => {
    latest.abort();
  };

  return {
    status: readonly(status),
    data: readonly(data),
    meta: readonly(meta),
    error: readonly(error),
    fromCache: readonly(fromCache),
    cachedAt: readonly(cachedAt),
    execute,
    cancel,
  };
};
