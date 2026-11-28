import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { invokeApp } from '../scripts/inMemoryHttp.mjs';

const require = createRequire(import.meta.url);
const { parsearDatabaseUrl, parsearCorsOrigin } = require('../server/src/config.js');
const { crearApp } = require('../server/src/app.js');
const { crearMemoryStore } = require('../server/src/repositories/memory/index.js');

describe('Configuración de producción, seguridad y observabilidad (PW4)', () => {
  it('parsea DATABASE_URL con credenciales codificadas y parámetro SSL sin exponer secretos', () => {
    const parsed = parsearDatabaseUrl(
      'mariadb://reservas_app:Cl%40veSegura2026@db.aivencloud.com:25060/reservas_prod?ssl=true',
    );
    expect(parsed).toEqual({
      host: 'db.aivencloud.com',
      port: 25060,
      user: 'reservas_app',
      password: 'Cl@veSegura2026',
      database: 'reservas_prod',
      ssl: true,
    });
    expect(parsearDatabaseUrl('')).toBeNull();
    expect(parsearDatabaseUrl('url-invalida')).toBeNull();
  });

  it('parsea CORS_ORIGIN multi-origen separado por comas y normaliza barras finales', () => {
    expect(
      parsearCorsOrigin('https://reservaflow.vercel.app/, https://reservaflow.netlify.app '),
    ).toEqual(['https://reservaflow.vercel.app', 'https://reservaflow.netlify.app']);
    expect(parsearCorsOrigin('*')).toBe('*');
  });

  it('expone /health con latenciaBdMs, /metrics con percentiles y cabeceras HSTS/CORS/X-Request-Id', async () => {
    const store = crearMemoryStore();
    const app = crearApp({
      store,
      notificador: { emitir: () => {} },
      corsOrigin: ['https://reservaflow.vercel.app'],
      trustProxy: true,
      forceHttps: false,
      enableRequestLogs: false,
    });

    const healthRes = await invokeApp(app, '/health', {
      headers: { Origin: 'https://reservaflow.vercel.app' },
    });
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('access-control-allow-origin')).toBe(
      'https://reservaflow.vercel.app',
    );
    expect(healthRes.headers.get('strict-transport-security')).toContain('max-age=31536000');
    expect(healthRes.headers.get('x-request-id')).toBeTruthy();

    expect(healthRes.json.data).toMatchObject({
      estado: 'ok',
      baseDeDatos: 'ok',
    });
    expect(typeof healthRes.json.data.latenciaBdMs).toBe('number');

    const metricsRes = await invokeApp(app, '/metrics');
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.json.data.trafico.totalPeticiones).toBeGreaterThanOrEqual(1);
    expect(typeof metricsRes.json.data.latenciaHttpMs.p95Ms).toBe('number');
  });
});
