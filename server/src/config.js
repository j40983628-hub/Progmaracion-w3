'use strict';

require('dotenv').config();

const numero = (valor, porDefecto) =>
  valor !== undefined && valor !== '' && Number.isFinite(Number(valor)) ? Number(valor) : porDefecto;

const booleano = (valor, porDefecto = false) => {
  if (valor === undefined || valor === '') return porDefecto;
  return ['1', 'true', 'yes', 'on', 'required'].includes(String(valor).trim().toLowerCase());
};

/**
 * Parsea una cadena de conexión DATABASE_URL (mysql:// o mariadb://)
 * sin exponer credenciales en logs ni errores.
 */
const parsearDatabaseUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const limpio = rawUrl.trim();
  if (limpio.toLowerCase() === 'memory' || limpio.toLowerCase() === 'memoria') return null;
  try {
    const url = new URL(limpio);
    if (!['mysql:', 'mariadb:'].includes(url.protocol)) return null;
    const sslParam = url.searchParams.get('ssl') || url.searchParams.get('ssl-mode') || url.searchParams.get('sslmode');
    return {
      host: url.hostname || 'localhost',
      port: numero(url.port, 3306),
      user: decodeURIComponent(url.username || ''),
      password: decodeURIComponent(url.password || ''),
      database: url.pathname.replace(/^\/+/, '') || 'reservas_db',
      ssl: sslParam ? booleano(sslParam, true) : undefined,
    };
  } catch {
    return null;
  }
};

/**
 * Permite definir CORS_ORIGIN como '*' o como lista separada por comas:
 * ej. "https://reservaflow.vercel.app,https://reservaflow.netlify.app"
 */
const parsearCorsOrigin = (rawOrigin) => {
  if (!rawOrigin || rawOrigin.trim() === '*') return '*';
  const lista = rawOrigin
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return lista.length === 0 ? '*' : lista;
};

const desdeUrl = parsearDatabaseUrl(process.env.DATABASE_URL);
const usarSsl =
  process.env.DB_SSL !== undefined
    ? booleano(process.env.DB_SSL, false)
    : Boolean(desdeUrl?.ssl);

const esProduccion = process.env.NODE_ENV === 'production';

// DB_SSL_CA admite el certificado PEM de la CA del proveedor (los "\n" escapados
// se convierten en saltos reales, útil en paneles que no aceptan multilínea).
const caPem = (process.env.DB_SSL_CA || '').replace(/\\n/g, '\n').trim();

const sslConfig = usarSsl
  ? {
      // En producción se verifica el certificado por defecto (evita MITM).
      rejectUnauthorized: booleano(process.env.DB_SSL_REJECT_UNAUTHORIZED, esProduccion),
      ...(caPem ? { ca: caPem } : {}),
    }
  : false;

const config = Object.freeze({
  entorno: process.env.NODE_ENV || 'development',
  puerto: numero(process.env.PORT, 3000),
  host: process.env.HOST || '0.0.0.0',
  storageMode: (process.env.STORAGE_MODE || (process.env.DATABASE_URL ? 'mariadb' : 'memory')).toLowerCase(),
  permitirFallbackMemoria: booleano(process.env.ALLOW_MEMORY_FALLBACK, !esProduccion),
  corsOrigin: parsearCorsOrigin(process.env.CORS_ORIGIN),
  trustProxy: booleano(process.env.TRUST_PROXY, process.env.NODE_ENV === 'production'),
  forceHttps: booleano(process.env.FORCE_HTTPS, false),
  logFormat: process.env.LOG_FORMAT || (process.env.NODE_ENV === 'production' ? 'json' : 'dev'),
  db: Object.freeze({
    host: desdeUrl?.host || process.env.DB_HOST || 'localhost',
    port: desdeUrl?.port || numero(process.env.DB_PORT, 3306),
    user:
      desdeUrl?.user ||
      (process.env.DB_USER !== undefined ? process.env.DB_USER : 'reservas_app'),
    password:
      desdeUrl?.password ||
      (process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : ''),
    database: desdeUrl?.database || process.env.DB_NAME || 'reservas_db',
    connectionLimit: numero(process.env.DB_POOL, 10),
    connectTimeout: numero(process.env.DB_CONNECT_TIMEOUT_MS, 5000),
    ssl: sslConfig,
  }),
  parsearDatabaseUrl,
  parsearCorsOrigin,
});

module.exports = config;
