'use strict';

const mariadb = require('mariadb');
const { crearSalaRepository } = require('./salaRepository');
const { crearReservaRepository } = require('./reservaRepository');

const crearPool = (config) => {
  const { ssl, ...resto } = config;
  return mariadb.createPool({
    ...resto,
    ...(ssl ? { ssl } : {}),
    dateStrings: true, // DATETIME como texto: evita conversiones de zona horaria
    insertIdAsNumber: true,
    bigIntAsNumber: true,
    decimalAsNumber: true,
  });
};

const crearRepositorios = (db) => Object.freeze({ salas: crearSalaRepository(db), reservas: crearReservaRepository(db) });

/**
 * "Store" = repositorios + unidad de trabajo transaccional.
 * `transaccion(fn)` entrega a `fn` repositorios ligados a una única conexión.
 */
const crearMariaDbStore = (pool) => {
  /**
   * Crea las tablas solo si faltan. Consultar information_schema necesita solo
   * SELECT, así que el usuario de mínimo privilegio (sin CREATE) puede arrancar
   * cuando el esquema ya fue aplicado con db/schema.sql. Los datos semilla se
   * insertan únicamente al crear la tabla, para no resucitar salas borradas.
   */
  const asegurarEsquema = async () => {
    const filas = await pool.query(
      `SELECT TABLE_NAME AS nombre FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('salas', 'reservas')`,
    );
    const existentes = new Set(filas.map((f) => String(f.nombre).toLowerCase()));
    if (existentes.has('salas') && existentes.has('reservas')) return;

    const crearSalas = !existentes.has('salas');
    if (crearSalas) {
      await pool.query(`
      CREATE TABLE IF NOT EXISTS salas (
        id             INT UNSIGNED      NOT NULL AUTO_INCREMENT,
        nombre         VARCHAR(100)      NOT NULL,
        capacidad      SMALLINT UNSIGNED NOT NULL,
        ubicacion      VARCHAR(150)      NULL,
        creado_en      DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        CONSTRAINT uq_salas_nombre UNIQUE (nombre),
        CONSTRAINT ck_salas_capacidad CHECK (capacidad BETWEEN 1 AND 1000)
      ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
    `);
    }
    await pool.query(`
      CREATE TABLE IF NOT EXISTS reservas (
        id             INT UNSIGNED      NOT NULL AUTO_INCREMENT,
        sala_id        INT UNSIGNED      NOT NULL,
        responsable    VARCHAR(100)      NOT NULL,
        motivo         VARCHAR(255)      NULL,
        inicio         DATETIME          NOT NULL,
        fin            DATETIME          NOT NULL,
        asistentes     SMALLINT UNSIGNED NOT NULL DEFAULT 1,
        estado         ENUM('confirmada', 'cancelada') NOT NULL DEFAULT 'confirmada',
        version        INT UNSIGNED      NOT NULL DEFAULT 1,
        creado_en      DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        CONSTRAINT fk_reservas_sala FOREIGN KEY (sala_id) REFERENCES salas (id)
          ON DELETE RESTRICT ON UPDATE CASCADE,
        CONSTRAINT ck_reservas_rango CHECK (fin > inicio),
        INDEX idx_reservas_sala_horario (sala_id, estado, inicio, fin),
        INDEX idx_reservas_inicio (inicio)
      ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
    `);
    if (crearSalas) {
      await pool.query(`
        INSERT IGNORE INTO salas (nombre, capacidad, ubicacion) VALUES
          ('Sala Andes', 10, 'Bloque A - Piso 1'),
          ('Sala Pacífico', 25, 'Bloque A - Piso 2'),
          ('Auditorio', 120, 'Bloque B - Planta baja')
      `);
    }
  };

  const transaccion = async (fn) => {
    const conexion = await pool.getConnection();
    try {
      await conexion.beginTransaction();
      const resultado = await fn(crearRepositorios(conexion));
      await conexion.commit();
      return resultado;
    } catch (error) {
      await conexion.rollback().catch(() => {});
      throw error;
    } finally {
      conexion.release();
    }
  };

  return Object.freeze({
    ...crearRepositorios(pool),
    transaccion,
    asegurarEsquema,
    ping: async () => {
      await pool.query('SELECT 1');
    },
    cerrar: () => pool.end(),
  });
};

module.exports = { crearPool, crearMariaDbStore };

