import { createRequire } from 'node:module';
import { invokeApp } from './inMemoryHttp.mjs';

const require = createRequire(import.meta.url);
const { crearApp } = require('../server/src/app.js');
const { crearMemoryStore } = require('../server/src/repositories/memory/index.js');

const percentil = (ordenados, p) => {
  if (ordenados.length === 0) return 0;
  const idx = Math.min(ordenados.length - 1, Math.max(0, Math.ceil((p / 100) * ordenados.length) - 1));
  return Number(ordenados[idx].toFixed(2));
};

const estadisticasLatencia = (tiemposMs) => {
  const ord = [...tiemposMs].sort((a, b) => a - b);
  const suma = ord.reduce((a, b) => a + b, 0);
  return {
    muestras: ord.length,
    minMs: Number((ord[0] || 0).toFixed(2)),
    promedioMs: Number((suma / (ord.length || 1)).toFixed(2)),
    p50Ms: percentil(ord, 50),
    p95Ms: percentil(ord, 95),
    p99Ms: percentil(ord, 99),
    maxMs: Number((ord[ord.length - 1] || 0).toFixed(2)),
  };
};

const ejecutarBenchmark = async () => {
  const store = crearMemoryStore();
  const sala1 = await store.salas.insertar({
    nombre: 'Sala Andes',
    capacidad: 20,
    ubicacion: 'Bloque A - Piso 1',
  });
  const sala2 = await store.salas.insertar({
    nombre: 'Auditorio Central',
    capacidad: 120,
    ubicacion: 'Bloque B',
  });

  for (let i = 0; i < 30; i += 1) {
    const dia = String((i % 25) + 1).padStart(2, '0');
    await store.reservas.insertar({
      salaId: i % 2 === 0 ? sala1.id : sala2.id,
      responsable: `Usuario Semilla ${i + 1}`,
      motivo: 'Sesión de prueba de carga',
      inicio: `2026-10-${dia}T08:00:00`,
      fin: `2026-10-${dia}T09:30:00`,
      asistentes: 5,
      estado: 'confirmada',
    });
  }

  const app = crearApp({
    store,
    notificador: { emitir: () => {} },
    enableRequestLogs: false,
  });

  // =========================================================================
  // PRUEBA 1: Lectura concurrente (200 peticiones en lotes de 25 concurrentes)
  // Métrica 1: Latencia (p50, p95, p99 en ms) | Métrica 2: Throughput (req/s)
  // =========================================================================
  const TOTAL_LECTURAS = 200;
  const CONCURRENCIA = 25;
  const tiemposLectura = [];
  let erroresLectura = 0;

  const tInicioLectura = process.hrtime.bigint();
  for (let offset = 0; offset < TOTAL_LECTURAS; offset += CONCURRENCIA) {
    const lote = Array.from({ length: CONCURRENCIA }, async (_, idx) => {
      const n = offset + idx;
      const urlPath =
        n % 3 === 0 ? '/api/salas' : '/api/reservas?pagina=1&limite=10';
      const t0 = process.hrtime.bigint();
      const res = await invokeApp(app, urlPath);
      const dt = Number(process.hrtime.bigint() - t0) / 1e6;
      tiemposLectura.push(dt);
      if (!res.ok) erroresLectura += 1;
    });
    await Promise.all(lote);
  }
  const duracionTotalLecturaSeg = Number(process.hrtime.bigint() - tInicioLectura) / 1e9;
  const statsLectura = estadisticasLatencia(tiemposLectura);
  const rpsLectura = Number((TOTAL_LECTURAS / duracionTotalLecturaSeg).toFixed(1));

  // =========================================================================
  // PRUEBA 2: Estrés de concurrencia sobre un mismo horario (20 clientes simultáneos)
  // Verifica serialización transaccional (exactamente 1 éxito 201 y 19 conflictos 409)
  // =========================================================================
  const CLIENTES_COLISION = 20;
  const tiemposColision = [];
  const resultadosColision = await Promise.all(
    Array.from({ length: CLIENTES_COLISION }, async (_, idx) => {
      const t0 = process.hrtime.bigint();
      const res = await invokeApp(app, '/api/reservas', {
        method: 'POST',
        body: {
          salaId: sala1.id,
          responsable: `Concurrente ${idx + 1}`,
          motivo: 'Prueba de condición de carrera',
          inicio: '2026-12-15T10:00:00',
          fin: '2026-12-15T11:30:00',
          asistentes: 4,
        },
      });
      tiemposColision.push(Number(process.hrtime.bigint() - t0) / 1e6);
      return res.status;
    }),
  );

  const creadas201 = resultadosColision.filter((s) => s === 201).length;
  const conflictos409 = resultadosColision.filter((s) => s === 409).length;
  const statsColision = estadisticasLatencia(tiemposColision);

  if (creadas201 !== 1 || conflictos409 !== CLIENTES_COLISION - 1) {
    throw new Error(
      `Fallo de aislamiento concurrente: esperados 1x201 y 19x409, obtenidos ${creadas201}x201 y ${conflictos409}x409`,
    );
  }

  // =========================================================================
  // PRUEBA 3: Importación masiva CSV O(N) (100 filas válidas)
  // =========================================================================
  const filasCsv = ['salaId,responsable,motivo,inicio,fin,asistentes'];
  for (let i = 0; i < 100; i += 1) {
    const mes = String((i % 9) + 1).padStart(2, '0');
    const dia = String((i % 27) + 1).padStart(2, '0');
    const hora = String(8 + (i % 8)).padStart(2, '0');
    filasCsv.push(
      `${sala2.id},Importado ${i + 1},Lote CSV,2027-${mes}-${dia}T${hora}:00:00,2027-${mes}-${dia}T${hora}:45:00,10`,
    );
  }
  const formData = new FormData();
  formData.append(
    'archivo',
    new Blob([filasCsv.join('\n')], { type: 'text/csv' }),
    'benchmark.csv',
  );

  const t0Csv = process.hrtime.bigint();
  const resCsv = await invokeApp(app, '/api/reservas/importar', {
    method: 'POST',
    body: formData,
  });
  const bodyCsv = resCsv.json;
  const duracionCsvMs = Number((Number(process.hrtime.bigint() - t0Csv) / 1e6).toFixed(2));

  const metricsRes = await invokeApp(app, '/metrics');
  const metricsData = metricsRes.json.data;

  console.log('======================================================================');
  console.log('  REPORTE DE PRUEBAS DE RENDIMIENTO Y CONCURRENCIA (PW4)');
  console.log('======================================================================');
  console.log(
    `1. Lectura Concurrente (${TOTAL_LECTURAS} reqs, concurrencia=${CONCURRENCIA}):`,
  );
  console.log(`   - Throughput:   ${rpsLectura} req/s | Errores: ${erroresLectura}`);
  console.log(
    `   - Latencia:     promedio=${statsLectura.promedioMs} ms | p50=${statsLectura.p50Ms} ms | p95=${statsLectura.p95Ms} ms | p99=${statsLectura.p99Ms} ms`,
  );
  console.log(
    `2. Colisión Transaccional (${CLIENTES_COLISION} POST simultáneos al mismo horario):`,
  );
  console.log(
    `   - Resultado:    ${creadas201} creada (201) | ${conflictos409} rechazadas por solapamiento (409) -> 0 race conditions`,
  );
  console.log(
    `   - Latencia:     promedio=${statsColision.promedioMs} ms | p95=${statsColision.p95Ms} ms`,
  );
  console.log(`3. Importación Masiva CSV (100 filas, bucle O(N)):`);
  console.log(
    `   - Resultado:    ${bodyCsv?.data?.creadas} creadas en ${duracionCsvMs} ms (${Number(((100 / duracionCsvMs) * 1000).toFixed(0))} filas/s)`,
  );
  console.log(`4. Uso de Memoria del Proceso (/metrics):`);
  console.log(
    `   - Heap Usado:   ${metricsData.proceso.heapUsedMb} MB | RSS: ${metricsData.proceso.rssMb} MB`,
  );
  console.log('======================================================================');

  await store.cerrar();

  if (erroresLectura > 0 || statsLectura.p95Ms > 250) {
    throw new Error('Las métricas de lectura excedieron los umbrales de calidad definidos.');
  }
};

ejecutarBenchmark().catch((err) => {
  console.error('[Benchmark] ERROR:', err.message);
  process.exit(1);
});
