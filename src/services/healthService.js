import { request } from './httpClient';

export const healthService = {
  verificar(signal) {
    return request('/health', { signal, timeoutMs: 4000 });
  },
};
