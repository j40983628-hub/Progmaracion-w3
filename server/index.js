'use strict';

const config = require('./src/config');
const { crearServidor } = require('./src/servidor');
const { crearMemoryStore } = require('./src/repositories/memory');

const formatearFechaLocal = (fecha) => {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${fecha.getFullYear()}-${pad(fecha.getMonth() + 1)}-${pad(fecha.getDate())}` +
    `T${pad(fecha.getHours())}:${pad(fecha.getMinutes())}:00`
  );
};

const sumarHoras = (base, horas) => {
  const d = new Date(base.getTime());
  d.setHours(d.getHours() + horas, 0, 0, 0);
  return formatearFechaLocal(d);
};

/**
 * Carga en el store en memoria las mismas salas semilla de db/schema.sql
 * junto con reservas iniciales para demostración inmediata sin MariaDB.
 */
const sembrarMemoria = async (store) => {
  const andes = await store.salas.insertar({
    nombre: 'Sala Andes',
    capacidad: 10,
    ubicacion: 'Bloque A - Piso 1',
  });
  const pacifico = await store.salas.insertar({
    nombre: 'Sala Pacífico',
    capacidad: 25,
    ubicacion: 'Bloque A - Piso 2',
  });
  const auditorio = await store.salas.insertar({
    nombre: 'Auditorio',
    capacidad: 120,
    ubicacion: 'Bloque B - Planta baja',
  });

  const hoy = new Date();
  const manana = new Date(hoy.getTime() + 86_400_000);
  const pasado = new Date(hoy.getTime() + 2 * 86_400_000);

  const hoyBase = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 9, 0, 0);
  const mananaBase = new Date(manana.getFullYear(), manana.getMonth(), manana.getDate(), 10, 0, 0);
  const pasadoBase = new Date(pasado.getFullYear(), pasado.getMonth(), pasado.getDate(), 14, 0, 0);

  await store.reservas.insertar({
    salaId: andes.id,
    responsable: 'Ana Pérez',
    motivo: 'Planificación sprint semanal',
    inicio: sumarHoras(hoyBase, 0),
    fin: sumarHoras(hoyBase, 2),
    asistentes: 6,
    estado: 'confirmada',
  });

  await store.reservas.insertar({
    salaId: pacifico.id,
    responsable: 'Carlos Méndez',
    motivo: 'Revisión de arquitectura SPA/PWA',
    inicio: sumarHoras(mananaBase, 0),
    fin: sumarHoras(mananaBase, 2),
    asistentes: 14,
    estado: 'confirmada',
  });

  await store.reservas.insertar({
    salaId: auditorio.id,
    responsable: 'Dra. Lucía Torres',
    motivo: 'Seminario de Ingeniería Web',
    inicio: sumarHoras(pasadoBase, 0),
    fin: sumarHoras(pasadoBase, 3),
    asistentes: 85,
    estado: 'confirmada',
  });

  await store.reservas.insertar({
    salaId: andes.id,
    responsable: 'Mateo Rojas',
    motivo: 'Sesión cancelada por reprogramación',
    inicio: sumarHoras(mananaBase, 4),
    fin: sumarHoras(mananaBase, 5),
    asistentes: 4,
    estado: 'cancelada',
  });
};

const iniciar = async () => {
  const rawDbUrl = (process.env.DATABASE_URL || '').trim().toLowerCase();
  let modo = rawDbUrl === 'memory' || rawDbUrl === 'memoria' ? 'memory' : config.storageMode;
  let store;

  if (modo === 'mariadb') {
    try {
      const { crearPool, crearMariaDbStore } = require('./src/repositories/mariadb');
      store = crearMariaDbStore(crearPool(config.db));
      await store.ping();
      await store.asegurarEsquema();
    } catch (err) {
      // En producción NO se cae a memoria en silencio: se perderían los datos en
      // cada reinicio mientras /health reporta "ok". Solo se permite si se pide
      // explícitamente con ALLOW_MEMORY_FALLBACK=true.
      if (!config.permitirFallbackMemoria) {
        throw new Error(
          `No se pudo conectar/preparar MariaDB (${err.code || err.message}). ` +
            'Revise DATABASE_URL/DB_* o defina ALLOW_MEMORY_FALLBACK=true para usar memoria.',
        );
      }
      console.warn(
        `[PW2/PW4 API] No se pudo conectar a MariaDB (${err.code || err.message}); activando modo memoria (ALLOW_MEMORY_FALLBACK=true). Los datos NO son persistentes.`,
      );
      modo = 'memory';
      store = crearMemoryStore();
      await sembrarMemoria(store);
    }
  } else {
    store = crearMemoryStore();
    await sembrarMemoria(store);
  }

  const { servidor, io } = crearServidor({
    store,
    modoAlmacenamiento: modo,
    permitirLocalhost: config.entorno !== 'production',
    corsOrigin: config.corsOrigin,
    trustProxy: config.trustProxy,
    forceHttps: config.forceHttps,
    logFormat: config.logFormat,
  });

  servidor.listen(config.puerto, config.host, () => {
    console.log(
      `[PW2/PW4 API] Escuchando en http://${config.host}:${config.puerto} (modo: ${modo}, entorno: ${config.entorno})`,
    );
  });

  const apagar = async (senal) => {
    console.log(`\n[PW2 API] ${senal} recibido, cerrando...`);
    io.close();
    servidor.close(async () => {
      await store.cerrar();
      process.exit(0);
    });
  };

  process.on('SIGINT', apagar);
  process.on('SIGTERM', apagar);
};

iniciar().catch((error) => {
  console.error('[PW2 API] Error al iniciar:', error.message);
  process.exit(1);
});
