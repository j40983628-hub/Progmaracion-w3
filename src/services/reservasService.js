import { request, buildApiUrl } from './httpClient';

export const reservasService = {
  listar(filtros = {}, signal) {
    return request('/api/reservas', {
      query: filtros,
      signal,
    });
  },

  obtener(id, signal) {
    return request(`/api/reservas/${id}`, { signal });
  },

  crear(payload) {
    return request('/api/reservas', {
      method: 'POST',
      body: payload,
    });
  },

  reemplazar(id, payload) {
    return request(`/api/reservas/${id}`, {
      method: 'PUT',
      body: payload,
    });
  },

  modificar(id, payload) {
    return request(`/api/reservas/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  eliminar(id) {
    return request(`/api/reservas/${id}`, {
      method: 'DELETE',
    });
  },

  urlExportarCsv(filtros = {}) {
    const { salaId, estado, desde, hasta } = filtros;
    return buildApiUrl('/api/reservas/exportar', { salaId, estado, desde, hasta });
  },

  importarCsv(archivo) {
    const formData = new FormData();
    formData.append('archivo', archivo);
    return request('/api/reservas/importar', {
      method: 'POST',
      body: formData,
      timeoutMs: 20000,
    });
  },
};
