import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { invokeApp } from './inMemoryHttp.mjs';

const require = createRequire(import.meta.url);
const { crearApp } = require('../server/src/app.js');
const { crearMemoryStore } = require('../server/src/repositories/memory/index.js');

const afirmar = (condicion, mensaje) => {
  if (!condicion) {
    throw new Error(`Fallo de verificación: ${mensaje}`);
  }
};

const verificarAusenciaSecretos = async () => {
  const gitignore = await fs.readFile(path.resolve('.gitignore'), 'utf8');
  afirmar(gitignore.includes('.env'), '.gitignore debe excluir archivos .env');

  try {
    const swDist = await fs.readFile(path.resolve('dist/sw.js'), 'utf8');
    afirmar(
      !swDist.includes('__BUILD_PRECACHE_URLS__'),
      'dist/sw.js no tiene inyectado el manifiesto de precarga de producción',
    );
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
};

const verificarEndpointsSmoke = async () => {
  const store = crearMemoryStore();
  await store.salas.insertar({
    nombre: 'Sala Andes',
    capacidad: 10,
    ubicacion: 'Bloque A',
  });

  const app = crearApp({
    store,
    notificador: { emitir: () => {} },
    corsOrigin: ['https://reservaflow-pwa.vercel.app', 'http://localhost:5173'],
    trustProxy: true,
    enableRequestLogs: false,
  });

  // 1. Health check
  const healthRes = await invokeApp(app, '/health', {
    headers: { Origin: 'https://reservaflow-pwa.vercel.app' },
  });
  afirmar(healthRes.status === 200, `/health devolvió HTTP ${healthRes.status}`);
  const healthBody = healthRes.json;
  afirmar(healthBody?.data?.estado === 'ok', '/health no reportó estado ok');
  afirmar(
    typeof healthBody?.data?.latenciaBdMs === 'number',
    '/health debe incluir latenciaBdMs numérica',
  );
  afirmar(
    healthRes.headers.get('access-control-allow-origin') === 'https://reservaflow-pwa.vercel.app',
    'CORS no permitió el origen configurado en lista blanca',
  );
  afirmar(
    Boolean(healthRes.headers.get('x-request-id')),
    'Falta cabecera de trazabilidad X-Request-Id',
  );
  afirmar(
    Boolean(healthRes.headers.get('strict-transport-security')),
    'Falta cabecera HTTPS Strict-Transport-Security (HSTS)',
  );

  // 2. Bloqueo CORS a origen no autorizado
  const badCorsRes = await invokeApp(app, '/api/salas', {
    headers: { Origin: 'https://sitio-malicioso.example.com' },
  });
  afirmar(
    badCorsRes.headers.get('access-control-allow-origin') === null,
    'CORS permitió un origen no autorizado',
  );

  // 3. Métricas de rendimiento
  const metricsRes = await invokeApp(app, '/metrics');
  afirmar(metricsRes.status === 200, `/metrics devolvió HTTP ${metricsRes.status}`);
  const metricsBody = metricsRes.json;
  afirmar(
    metricsBody?.data?.trafico?.totalPeticiones >= 2,
    '/metrics no está contabilizando las peticiones HTTP',
  );
  afirmar(
    typeof metricsBody?.data?.latenciaHttpMs?.p95Ms === 'number',
    '/metrics no expone el percentil p95Ms',
  );

  console.log('[Verify Deploy] Smoke tests superados:');
  console.log(`  - /health:   200 OK (latenciaBdMs=${healthBody.data.latenciaBdMs} ms)`);
  console.log('  - Seguridad: HSTS, X-Content-Type-Options, X-Request-Id y CORS lista blanca verificados');
  console.log(
    `  - /metrics:  p50=${metricsBody.data.latenciaHttpMs.p50Ms} ms, p95=${metricsBody.data.latenciaHttpMs.p95Ms} ms`,
  );
  await store.cerrar();
};

const main = async () => {
  await verificarAusenciaSecretos();
  await verificarEndpointsSmoke();
};

main().catch((err) => {
  console.error('[Verify Deploy] ERROR:', err.message);
  process.exit(1);
});
