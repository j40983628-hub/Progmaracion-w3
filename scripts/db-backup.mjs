import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const config = require('../server/src/config.js');
const { crearMemoryStore } = require('../server/src/repositories/memory/index.js');

const BACKUP_DIR = path.resolve('backups');

const escaparSql = (val) => {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return String(val);
  return `'${String(val).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
};

const generarSqlDump = ({ salas, reservas, origen }) => {
  const fechaIso = new Date().toISOString();
  const lineas = [
    '-- =============================================================================',
    `-- Respaldo lógico de ReservaFlow (${origen})`,
    `-- Generado en: ${fechaIso}`,
    '-- =============================================================================',
    'SET FOREIGN_KEY_CHECKS = 0;',
    'START TRANSACTION;',
    '',
    '-- Tabla: salas',
  ];

  for (const s of salas) {
    lineas.push(
      `INSERT INTO salas (id, nombre, capacidad, ubicacion, creado_en, actualizado_en) VALUES (${escaparSql(s.id)}, ${escaparSql(s.nombre)}, ${escaparSql(s.capacidad)}, ${escaparSql(s.ubicacion)}, ${escaparSql(s.creadoEn?.replace('T', ' '))}, ${escaparSql(s.actualizadoEn?.replace('T', ' '))}) ON DUPLICATE KEY UPDATE nombre=VALUES(nombre), capacidad=VALUES(capacidad), ubicacion=VALUES(ubicacion);`,
    );
  }

  lineas.push('', '-- Tabla: reservas');
  for (const r of reservas) {
    lineas.push(
      `INSERT INTO reservas (id, sala_id, responsable, motivo, inicio, fin, asistentes, estado, version, creado_en, actualizado_en) VALUES (${escaparSql(r.id)}, ${escaparSql(r.salaId)}, ${escaparSql(r.responsable)}, ${escaparSql(r.motivo)}, ${escaparSql(r.inicio?.replace('T', ' '))}, ${escaparSql(r.fin?.replace('T', ' '))}, ${escaparSql(r.asistentes)}, ${escaparSql(r.estado)}, ${escaparSql(r.version)}, ${escaparSql(r.creadoEn?.replace('T', ' '))}, ${escaparSql(r.actualizadoEn?.replace('T', ' '))}) ON DUPLICATE KEY UPDATE sala_id=VALUES(sala_id), responsable=VALUES(responsable), motivo=VALUES(motivo), inicio=VALUES(inicio), fin=VALUES(fin), asistentes=VALUES(asistentes), estado=VALUES(estado), version=VALUES(version);`,
    );
  }

  lineas.push('', 'COMMIT;', 'SET FOREIGN_KEY_CHECKS = 1;', '');
  return lineas.join('\n');
};

const obtenerDatosParaRespaldo = async () => {
  if (config.storageMode === 'mariadb') {
    const { crearPool, crearMariaDbStore } = require('../server/src/repositories/mariadb/index.js');
    const store = crearMariaDbStore(crearPool(config.db));
    try {
      await store.ping();
      const salas = await store.salas.listar();
      const reservas = await store.reservas.listarTodas({});
      return { salas, reservas, origen: `mariadb://${config.db.host}:${config.db.port}/${config.db.database}` };
    } finally {
      await store.cerrar();
    }
  }

  // Modo memoria (permite verificar el flujo de backup sin exponer BD externa)
  const store = crearMemoryStore();
  const s1 = await store.salas.insertar({ nombre: 'Sala Andes', capacidad: 10, ubicacion: 'Bloque A - Piso 1' });
  const s2 = await store.salas.insertar({ nombre: 'Sala Pacífico', capacidad: 25, ubicacion: 'Bloque A - Piso 2' });
  await store.reservas.insertar({
    salaId: s1.id,
    responsable: 'Ana Pérez',
    motivo: 'Planificación sprint',
    inicio: '2026-11-28T09:00:00',
    fin: '2026-11-28T11:00:00',
    asistentes: 6,
    estado: 'confirmada',
  });
  return {
    salas: [s1, s2],
    reservas: await store.reservas.listarTodas({}),
    origen: 'memory-store (verificación local)',
  };
};

const ejecutar = async () => {
  const modoAccion = process.argv[2] || 'backup';
  await fs.mkdir(BACKUP_DIR, { recursive: true });

  if (modoAccion === 'verify') {
    const archivos = (await fs.readdir(BACKUP_DIR)).filter((f) => f.endsWith('.sql')).sort();
    if (archivos.length === 0) {
      console.error('[Backup] No existen respaldos en backups/ para verificar.');
      process.exit(1);
    }
    const ultimo = archivos[archivos.length - 1];
    const rutaSql = path.join(BACKUP_DIR, ultimo);
    const contenido = await fs.readFile(rutaSql, 'utf8');
    const hashActual = crypto.createHash('sha256').update(contenido).digest('hex');
    const hashEsperado = (await fs.readFile(`${rutaSql}.sha256`, 'utf8')).trim().split(/\s+/)[0];

    if (hashActual !== hashEsperado) {
      console.error(`[Backup] ERROR: Checksum SHA-256 inválido para ${ultimo}`);
      process.exit(1);
    }
    console.log(`[Backup] Integridad verificada OK: ${ultimo} (SHA-256: ${hashActual.slice(0, 16)}...)`);
    return;
  }

  const datos = await obtenerDatosParaRespaldo();
  const sql = generarSqlDump(datos);
  const sello = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const nombreArchivo = `backup-${sello}.sql`;
  const rutaArchivo = path.join(BACKUP_DIR, nombreArchivo);
  const hash = crypto.createHash('sha256').update(sql).digest('hex');

  await fs.writeFile(rutaArchivo, sql, 'utf8');
  await fs.writeFile(`${rutaArchivo}.sha256`, `${hash}  ${nombreArchivo}\n`, 'utf8');

  console.log(`[Backup] Respaldo completado sin exponer credenciales:`);
  console.log(`  - Origen:   ${datos.origen}`);
  console.log(`  - Salas:    ${datos.salas.length} | Reservas: ${datos.reservas.length}`);
  console.log(`  - Archivo:  backups/${nombreArchivo}`);
  console.log(`  - SHA-256:  ${hash}`);
};

ejecutar().catch((err) => {
  console.error('[Backup] Error:', err.message);
  process.exit(1);
});
