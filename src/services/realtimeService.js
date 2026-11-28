import { io } from 'socket.io-client';
import { ref, readonly } from 'vue';

const EVENTOS_DOMINIO = [
  'sala:creada',
  'sala:actualizada',
  'sala:eliminada',
  'reserva:creada',
  'reserva:actualizada',
  'reserva:cancelada',
  'reserva:eliminada',
  'reservas:importadas',
];

const conectado = ref(false);
const eventosRecientes = ref([]);
let socket = null;
let listeners = new Set();

export const conectarTiempoReal = () => {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  if (socket) {
    if (!socket.connected) socket.connect();
    return;
  }

  const rawBaseUrl = (import.meta.env?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const baseUrl = rawBaseUrl.includes('reservaflow-api-ato0.onrender.com')
    ? 'https://reservaflow-api-atc0.onrender.com'
    : rawBaseUrl;
  socket = io(baseUrl || undefined, {
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 5,
    reconnectionDelay: 2000,
    autoConnect: true,
  });

  socket.on('connect', () => {
    conectado.value = true;
  });

  socket.on('disconnect', () => {
    conectado.value = false;
  });

  socket.on('connect_error', () => {
    conectado.value = false;
  });

  for (const nombre of EVENTOS_DOMINIO) {
    socket.on(nombre, (sobre) => {
      const registro = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        evento: sobre?.evento || nombre,
        datos: sobre?.datos ?? {},
        timestamp: sobre?.timestamp || new Date().toISOString(),
      };
      eventosRecientes.value = [registro, ...eventosRecientes.value].slice(0, 15);
      for (const cb of listeners) {
        cb(registro);
      }
    });
  }
};

export const desconectarTiempoReal = () => {
  if (socket) {
    socket.disconnect();
    conectado.value = false;
  }
};

export const suscribirEventos = (callback) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};

export const limpiarEventosTiempoReal = () => {
  eventosRecientes.value = [];
};

export const useRealtimeState = () => ({
  conectado: readonly(conectado),
  eventosRecientes: readonly(eventosRecientes),
  limpiar: limpiarEventosTiempoReal,
});
