import { request } from './httpClient';

export const salasService = {
  listar(signal) {
    return request('/api/salas', { signal });
  },

  obtener(id, signal) {
    return request(`/api/salas/${id}`, { signal });
  },

  crear(payload) {
    return request('/api/salas', {
      method: 'POST',
      body: payload,
    });
  },

  reemplazar(id, payload) {
    return request(`/api/salas/${id}`, {
      method: 'PUT',
      body: payload,
    });
  },

  eliminar(id) {
    return request(`/api/salas/${id}`, {
      method: 'DELETE',
    });
  },
};
