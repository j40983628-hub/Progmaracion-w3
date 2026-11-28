'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');

const { crearSalaService } = require('./services/salaService');
const { crearReservaService } = require('./services/reservaService');
const { crearRutasSalas } = require('./http/rutasSalas');
const { crearRutasReservas } = require('./http/rutasReservas');
const { rutaNoEncontrada, manejadorErrores } = require('./http/errores');

const MAX_LATENCY_SAMPLES = 500;

const calcularPercentil = (ordenados, p) => {
  if (ordenados.length === 0) return 0;
  const idx = Math.min(ordenados.length - 1, Math.max(0, Math.ceil((p / 100) * ordenados.length) - 1));
  return Number(ordenados[idx].toFixed(2));
};

const crearRecolectorMetricas = () => {
  const iniciadoEn = Date.now();
  let totalRequests = 0;
  let totalErrors = 0;
  const porEstado = { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 };
  const porRuta = {};
  const muestrasMs = [];

  const registrar = ({ method, routeKey, status, durationMs }) => {
    totalRequests += 1;
    if (status >= 500) totalErrors += 1;
    const familia = `${Math.floor(status / 100)}xx`;
    if (porEstado[familia] !== undefined) porEstado[familia] += 1;

    const clave = `${method} ${routeKey}`;
    porRuta[clave] = (porRuta[clave] || 0) + 1;

    muestrasMs.push(durationMs);
    if (muestrasMs.length > MAX_LATENCY_SAMPLES) {
      muestrasMs.shift();
    }
  };

  const resumen = () => {
    const ordenados = [...muestrasMs].sort((a, b) => a - b);
    const suma = ordenados.reduce((acc, v) => acc + v, 0);
    const promedioMs = ordenados.length > 0 ? Number((suma / ordenados.length).toFixed(2)) : 0;
    const maxMs = ordenados.length > 0 ? Number(ordenados[ordenados.length - 1].toFixed(2)) : 0;
    const mem = process.memoryUsage();
    const uptimeSeg = Math.max(1, (Date.now() - iniciadoEn) / 1000);

    return {
      uptimeSegundos: Math.round(uptimeSeg),
      trafico: {
        totalPeticiones: totalRequests,
        errores5xx: totalErrors,
        tasaExitoPorcentaje:
          totalRequests > 0 ? Number((((totalRequests - totalErrors) / totalRequests) * 100).toFixed(2)) : 100,
        reqPorSegundoPromedio: Number((totalRequests / uptimeSeg).toFixed(2)),
        porFamiliaHttp: { ...porEstado },
        porEndpoint: { ...porRuta },
      },
      latenciaHttpMs: {
        muestras: ordenados.length,
        promedioMs,
        p50Ms: calcularPercentil(ordenados, 50),
        p95Ms: calcularPercentil(ordenados, 95),
        p99Ms: calcularPercentil(ordenados, 99),
        maxMs,
      },
      proceso: {
        rssMb: Number((mem.rss / (1024 * 1024)).toFixed(2)),
        heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(2)),
        nodeVersion: process.version,
      },
      timestamp: new Date().toISOString(),
    };
  };

  return { registrar, resumen };
};

/**
 * Solo se aceptan orígenes listados exactamente en CORS_ORIGIN. No se aceptan
 * comodines de dominio (*.netlify.app, *.vercel.app...): cualquiera puede publicar
 * un sitio en esos dominios. localhost solo se permite fuera de producción.
 */
const esOrigenConfiable = (origin, permitidos, { permitirLocalhost = false } = {}) => {
  if (!origin) return true;
  const limpio = origin.replace(/\/+$/, '');
  if (permitidos.includes('*') || permitidos.includes(limpio)) return true;
  if (!permitirLocalhost) return false;
  try {
    const { hostname } = new URL(limpio);
    return hostname === 'localhost' || hostname === '127.0.0.1';
  } catch {
    return false;
  }
};

const construirOpcionesCors = (corsOrigin, { permitirLocalhost = process.env.NODE_ENV !== 'production' } = {}) => {
  if (!corsOrigin || corsOrigin === '*') {
    return { origin: '*' };
  }
  const permitidos = Array.isArray(corsOrigin) ? corsOrigin : [corsOrigin];
  return {
    origin(origin, callback) {
      if (esOrigenConfiable(origin, permitidos, { permitirLocalhost })) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  };
};

/**
 * Fábrica de la aplicación Express. Recibe sus dependencias (inyección), por lo
 * que las pruebas pueden usar un store en memoria y un notificador falso.
 */
const crearApp = ({
  store,
  notificador,
  logger = console,
  corsOrigin = '*',
  permitirLocalhost = process.env.NODE_ENV !== 'production',
  modoAlmacenamiento,
  trustProxy = false,
  forceHttps = false,
  logFormat = 'dev',
  enableRequestLogs = process.env.NODE_ENV !== 'test',
}) => {
  const salas = crearSalaService({ store, notificador });
  const reservas = crearReservaService({ store, notificador });
  const metricas = crearRecolectorMetricas();

  const app = express();
  app.disable('x-powered-by');

  if (trustProxy) {
    app.set('trust proxy', 1);
  }

  // Redirección HTTPS opcional detrás de proxy inverso en producción
  if (forceHttps) {
    app.use((req, res, next) => {
      const proto = req.headers['x-forwarded-proto'] || req.protocol;
      if (proto && proto !== 'https' && req.hostname !== 'localhost' && req.hostname !== '127.0.0.1') {
        return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
      }
      return next();
    });
  }

  app.use(
    helmet({
      contentSecurityPolicy: false,
      strictTransportSecurity: {
        maxAge: 31536000,
        includeSubDomains: true,
      },
    }),
  );
  app.use(cors(construirOpcionesCors(corsOrigin, { permitirLocalhost })));
  app.use(express.json({ limit: '100kb' }));

  // Trazabilidad (X-Request-Id), métricas de latencia y logs estructurados
  app.use((req, res, next) => {
    const inicioNs = process.hrtime.bigint();
    const requestId = req.headers['x-request-id'] || crypto.randomUUID();
    res.setHeader('X-Request-Id', requestId);

    res.on('finish', () => {
      const duracionMs = Number(process.hrtime.bigint() - inicioNs) / 1e6;
      // Usa la plantilla de ruta (p. ej. /api/reservas/:id), nunca la URL cruda:
      // así el número de claves está acotado aunque lleguen rutas aleatorias.
      const routeKey = req.route
        ? `${req.baseUrl}${req.route.path}`.replace(/\/+$/, '') || '/'
        : res.statusCode === 404
          ? '(ruta no encontrada)'
          : req.baseUrl || '(sin ruta)';

      metricas.registrar({
        method: req.method,
        routeKey,
        status: res.statusCode,
        durationMs: duracionMs,
      });

      if (enableRequestLogs && logger?.info) {
        if (logFormat === 'json') {
          logger.info(
            JSON.stringify({
              level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
              requestId,
              method: req.method,
              path: req.originalUrl,
              status: res.statusCode,
              durationMs: Number(duracionMs.toFixed(2)),
              timestamp: new Date().toISOString(),
            }),
          );
        } else if (process.env.LOG_REQUESTS === 'true') {
          logger.info(
            `[HTTP] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${duracionMs.toFixed(2)} ms) [${requestId}]`,
          );
        }
      }
    });

    next();
  });

  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/', (req, res) => {
    res.json({
      data: {
        servicio: 'API de Reservas de Salas (PW2/PW4)',
        estado: 'activo',
        endpoints: ['/health', '/metrics', '/api/salas', '/api/reservas'],
        frontendDev: 'http://localhost:5173',
        frontendPwa: 'http://localhost:4173',
      },
    });
  });

  app.get('/health', async (req, res) => {
    const t0 = process.hrtime.bigint();
    try {
      await store.ping();
      const latenciaBdMs = Number((Number(process.hrtime.bigint() - t0) / 1e6).toFixed(2));
      res.set('Cache-Control', 'no-store');
      res.json({
        data: {
          estado: 'ok',
          baseDeDatos: 'ok',
          ...(modoAlmacenamiento ? { almacenamiento: modoAlmacenamiento } : {}),
          latenciaBdMs,
          uptimeSegundos: Math.round(process.uptime()),
          timestamp: new Date().toISOString(),
        },
      });
    } catch {
      res.set('Cache-Control', 'no-store');
      res.status(503).json({
        data: {
          estado: 'degradado',
          baseDeDatos: 'sin conexión',
          uptimeSegundos: Math.round(process.uptime()),
          timestamp: new Date().toISOString(),
        },
      });
    }
  });

  app.get('/metrics', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ data: metricas.resumen() });
  });

  app.use('/api/salas', crearRutasSalas(salas));
  app.use('/api/reservas', crearRutasReservas(reservas));

  app.use(rutaNoEncontrada);
  app.use(manejadorErrores(logger));
  return app;
};

module.exports = { crearApp, construirOpcionesCors };
