import { ref, readonly } from 'vue';
import { salasService } from '@/services/salasService';
import { createLatestRequest } from '@/services/httpClient';
import { markCacheResponseInfo } from './useNetworkStatus';

/**
 * Estado compartido mínimo indispensable: catálogo de salas.
 * Se comparte únicamente porque múltiples vistas y componentes (Dashboard,
 * filtros de Reservas, formulario de Reservas y CRUD de Salas) dependen del mismo
 * catálogo sincronizado.
 */
const salas = ref([]);
const status = ref('idle'); // 'idle' | 'loading' | 'success' | 'empty' | 'error'
const error = ref(null);
const fromCache = ref(false);
const cachedAt = ref(null);

const latestSalasRequest = createLatestRequest();

export const useSalas = () => {
  const cargarSalas = async () => {
    status.value = 'loading';
    error.value = null;

    try {
      const { stale, result } = await latestSalasRequest.run((signal) =>
        salasService.listar(signal),
      );
      if (stale) return;

      salas.value = result.data || [];
      fromCache.value = result.fromCache;
      cachedAt.value = result.cachedAt;
      markCacheResponseInfo(result);
      status.value = salas.value.length === 0 ? 'empty' : 'success';
    } catch (err) {
      error.value = err;
      status.value = 'error';
    }
  };

  const crearSala = async (payload) => {
    const res = await salasService.crear(payload);
    await cargarSalas();
    return res.data;
  };

  const actualizarSala = async (id, payload) => {
    const res = await salasService.reemplazar(id, payload);
    await cargarSalas();
    return res.data;
  };

  const eliminarSala = async (id) => {
    await salasService.eliminar(id);
    await cargarSalas();
  };

  return {
    salas: readonly(salas),
    status: readonly(status),
    error: readonly(error),
    fromCache: readonly(fromCache),
    cachedAt: readonly(cachedAt),
    cargarSalas,
    crearSala,
    actualizarSala,
    eliminarSala,
  };
};
