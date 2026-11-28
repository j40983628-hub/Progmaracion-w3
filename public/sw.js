const RAW_CACHE_VERSION = '__BUILD_CACHE_VERSION__';
const CACHE_VERSION = RAW_CACHE_VERSION.startsWith('__') ? 'dev' : RAW_CACHE_VERSION;

const APP_SHELL_CACHE = `app-shell-${CACHE_VERSION}`;
const API_READ_CACHE = 'api-read-v1';
const API_MAX_ENTRIES = 30;

const PRECACHE_URLS = (() => {
  try {
    const raw = '__BUILD_PRECACHE_URLS__';
    if (!raw.startsWith('__')) {
      return JSON.parse(raw);
    }
  } catch {
    // fallback en desarrollo
  }
  return ['/', '/index.html', '/manifest.webmanifest', '/icons/icon.svg'];
})();

const jsonErrorResponse = (status, code, message) =>
  new Response(
    JSON.stringify({
      error: {
        status,
        code,
        message,
        timestamp: new Date().toISOString(),
      },
    }),
    {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      },
    },
  );

const esRutaApiCacheable = (pathname) => {
  if (pathname === '/health') return false;
  if (pathname.startsWith('/api/reservas/exportar')) return false;
  if (pathname.startsWith('/api/reservas/importar')) return false;
  return pathname.startsWith('/api/salas') || pathname.startsWith('/api/reservas');
};

const clonarConCabeceras = async (response, extraHeaders) => {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(extraHeaders)) {
    headers.set(k, v);
  }
  const cuerpo = await response.clone().arrayBuffer();
  return new Response(cuerpo, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

const recortarCacheApi = async (cache) => {
  const keys = await cache.keys();
  if (keys.length <= API_MAX_ENTRIES) return;
  const excedente = keys.length - API_MAX_ENTRIES;
  for (let i = 0; i < excedente; i += 1) {
    await cache.delete(keys[i]);
  }
};

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(APP_SHELL_CACHE).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null),
        ),
      );
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('app-shell-') && k !== APP_SHELL_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (event.data?.type === 'PURGE_API_CACHE') {
    event.waitUntil(caches.delete(API_READ_CACHE));
  }
});

const manejarMutacionApi = async (request) => {
  try {
    const response = await fetch(request);
    if (response.ok) {
      // Invalida la caché de lectura para evitar servir datos obsoletos tras cambios.
      await caches.delete(API_READ_CACHE);
    }
    return response;
  } catch {
    return jsonErrorResponse(
      503,
      'OFFLINE_MUTACION_BLOQUEADA',
      'Sin conexión: las operaciones de creación, edición o eliminación están bloqueadas para proteger la integridad de los datos.',
    );
  }
};

const manejarLecturaApi = async (request) => {
  const cache = await caches.open(API_READ_CACHE);
  try {
    const networkRes = await fetch(request);
    if (networkRes.ok) {
      const cacheable = await clonarConCabeceras(networkRes, {
        'X-Cached-At': new Date().toISOString(),
      });
      await cache.put(request, cacheable);
      await recortarCacheApi(cache);
    }
    return networkRes;
  } catch {
    const cached = await cache.match(request);
    if (cached) {
      return clonarConCabeceras(cached, {
        'X-From-Cache': 'true',
      });
    }
    return jsonErrorResponse(
      503,
      'OFFLINE_SIN_CACHE',
      'Sin conexión a internet y sin copia en caché para esta consulta.',
    );
  }
};

const manejarNavegacion = async (request) => {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(APP_SHELL_CACHE);
    const fallback = (await cache.match('/index.html')) || (await cache.match('/'));
    if (fallback) return fallback;
    return new Response(
      '<!doctype html><html lang="es"><meta charset="utf-8"><title>Sin conexión</title><body style="font-family:sans-serif;padding:2rem"><h1>Sin conexión</h1><p>No fue posible cargar la aplicación.</p></body></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
};

const manejarActivoEstatico = async (request) => {
  const cache = await caches.open(APP_SHELL_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const networkRes = await fetch(request);
    if (networkRes.ok && request.url.startsWith(self.location.origin)) {
      await cache.put(request, networkRes.clone());
    }
    return networkRes;
  } catch {
    return new Response('', { status: 504, statusText: 'Gateway Timeout' });
  }
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Solo interceptar HTTP(S); nunca WebSocket/Socket.IO.
  if (!url.protocol.startsWith('http')) return;
  if (url.pathname.startsWith('/socket.io')) return;

  // Seguridad: nunca cachear ni interceptar peticiones con credenciales Authorization explícitas.
  if (request.headers.has('Authorization')) return;

  // Chequeo de salud y métricas: siempre directo a red para reflejar el estado real del servidor.
  if (url.pathname === '/health' || url.pathname === '/metrics') return;

  // Rutas /api/* (soporta mismo origen o API desplegada en dominio externo Render/Railway via VITE_API_BASE_URL)
  if (url.pathname.startsWith('/api/')) {
    if (request.method !== 'GET') {
      event.respondWith(manejarMutacionApi(request));
      return;
    }
    if (esRutaApiCacheable(url.pathname)) {
      event.respondWith(manejarLecturaApi(request));
      return;
    }
    // Descargas CSV u otros endpoints no cacheables: directo a red.
    return;
  }

  // Navegación y activos estáticos: únicamente del mismo origen del Frontend.
  if (url.origin !== self.location.origin) return;

  // Navegaciones SPA (History API fallback offline).
  if (request.mode === 'navigate') {
    event.respondWith(manejarNavegacion(request));
    return;
  }

  // Activos estáticos (JS, CSS, iconos, manifest).
  if (request.method === 'GET') {
    event.respondWith(manejarActivoEstatico(request));
  }
});
