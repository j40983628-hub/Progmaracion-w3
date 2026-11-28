# Informe Técnico (PW4): Despliegue Integral en Producción · ReservaFlow

**Proyecto:** ReservaFlow (SPA/PWA Vue 3 + API REST/Socket.IO Express 5 + MariaDB) | **Actividad:** Despliegue integral en producción, seguridad, observabilidad, rendimiento y reversión.

### Entregables y URLs Funcionales en Producción
- **Front-end SPA/PWA (Netlify CDN + HTTPS):** https://programacionw4.netlify.app
- **Back-end API REST + Socket.IO (Render PaaS + HTTPS):** https://reservaflow-api-atc0.onrender.com
- **Health Check en vivo (`/health`):** https://reservaflow-api-atc0.onrender.com/health
- **Métricas de rendimiento en vivo (`/metrics`):** https://reservaflow-api-atc0.onrender.com/metrics
- **Endpoints REST principales:** https://reservaflow-api-atc0.onrender.com/api/salas · https://reservaflow-api-atc0.onrender.com/api/reservas
- **Repositorio GitHub (con CI/CD y configuración sin secretos):** https://github.com/j40983628-hub/Progmaracion-w3

---

## 1. Arquitectura de Despliegue en Nube y Configuración sin Secretos

La solución se publica en una arquitectura distribuida de tres capas desacopladas bajo **HTTPS (TLS 1.3)** de extremo a extremo:
1. **Front-end (Vercel / Netlify CDN):** sirve el build estático de producción (`dist/`) generado por Vite, con políticas `Cache-Control: immutable` para activos con hash (`/assets/*`), `must-revalidate` para `/sw.js`, cabeceras de seguridad (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`) y *rewrites* SPA hacia `/index.html` ([vercel.json](../vercel.json), [netlify.toml](../netlify.toml)).
2. **Back-end (Render / Railway PaaS / Contenedor Docker):** ejecuta la API Node.js/Express 5 y Socket.IO ([render.yaml](../render.yaml), [Dockerfile](../Dockerfile)) escuchando en el puerto dinámico inyectado por la plataforma (`process.env.PORT` sobre `0.0.0.0`), con `app.set('trust proxy', 1)`, cabeceras HSTS (`max-age=31536000; includeSubDomains`) mediante Helmet y lista blanca estricta de orígenes en **CORS**.
3. **Base de Datos (Aiven / Railway / Clever Cloud MariaDB ≥ 10.6):** instancia gestionada con conexión cifrada (`DB_SSL=true`), pool de conexiones acotado y acceso restringido mediante usuario de mínimo privilegio.

```mermaid
flowchart LR
  subgraph Client["Cliente Web / PWA (HTTPS)"]
    Browser["Navegador / App Instalada\n(Vue 3 + Service Worker)"]
  end

  subgraph Edge["Capa Front-end (Vercel / Netlify)"]
    CDN["CDN Global + TLS\ndist/ (vendor-vue, vendor-realtime, app)\nvercel.json / netlify.toml"]
  end

  subgraph PaaS["Capa Back-end (Render / Railway)"]
    API["Node.js 20 + Express 5 + Socket.IO\nPORT dinámico · TRUST_PROXY=true\nCORS Whitelist · Helmet HSTS\n/health · /metrics · X-Request-Id"]
  end

  subgraph DB["Capa Datos (MariaDB Cloud)"]
    MariaDB[("MariaDB 10.6 (TLS/SSL)\nUsuario: reservas_app (DML)\nUsuario: reservas_backup (RO)")]
  end

  Browser -- "1. Carga App Shell (HTTPS)" --> CDN
  Browser -- "2. Fetch /api/* & WSS Socket.IO\n(VITE_API_BASE_URL)" --> API
  API -- "3. Pool TCP/TLS (DATABASE_URL)\nFOR UPDATE + version" --> MariaDB
```

### Gestión de variables de entorno y evidencia de ausencia de secretos
El repositorio incluye únicamente plantillas sanitizadas ([.env.example](../.env.example) y [server/.env.example](../server/.env.example)), mientras que [.gitignore](../.gitignore) bloquea `.env`, `.env.*`, `backups/` y `*.sql.gz`. El módulo [server/src/config.js](../server/src/config.js) parsea `DATABASE_URL` o variables `DB_*` en memoria sin imprimir credenciales en consola ni en trazas de error.

| Capa | Variable | Propósito en Producción | Valor de Ejemplo (Sin Secretos) |
|---|---|---|---|
| **Front-end** | `VITE_API_BASE_URL` | URL base pública de la API y Socket.IO en producción | `https://reservaflow-api-atc0.onrender.com` |
| **Back-end** | `PORT` / `HOST` | Puerto dinámico asignado por el PaaS e interfaz de red | `<Inyectado por Render/Railway>` / `0.0.0.0` |
| **Back-end** | `CORS_ORIGIN` | Lista blanca de dominios autorizados separados por coma | `https://programacionw4.netlify.app` |
| **Back-end** | `DATABASE_URL` | Cadena de conexión cifrada inyectada desde el gestor de secretos | `mariadb://reservas_app:***@host:3306/reservas_db?ssl=true` |
| **Back-end** | `TRUST_PROXY` / `LOG_FORMAT` | Reconocimiento de proxy TLS inverso y logs estructurados JSON | `true` / `json` |

---

## 2. Aprovisionamiento de Base de Datos: Mínimo Privilegio y Respaldos

- **Principio de mínimo privilegio ([server/db/provision-least-privilege.sql](../server/db/provision-least-privilege.sql)):** la aplicación no se conecta como `root`. Se aprovisiona la cuenta `reservas_app` restringida exclusivamente a operaciones DML (`GRANT SELECT, INSERT, UPDATE, DELETE ON reservas_db.*`) con límite de recursos (`WITH MAX_USER_CONNECTIONS 20`). Carece de permisos `DROP`, `ALTER`, `TRUNCATE`, `FILE`, `SUPER` o `GRANT OPTION`, mitigando cualquier intento de destrucción de esquema.
- **Estrategia de respaldo y restauración ([scripts/db-backup.mjs](../scripts/db-backup.mjs)):** se separa una cuenta de solo lectura (`reservas_backup` con `SELECT, LOCK TABLES`) y se automatiza la exportación transaccional mediante `npm run db:backup`, que genera un volcado SQL idempotente (`ON DUPLICATE KEY UPDATE`) acompañado de su firma criptográfica `.sha256`. Antes de cualquier restauración o migración se verifica la integridad del archivo con `npm run db:verify-backup`.

---

## 3. Flujo Reproducible CI/CD, Observabilidad y Estrategia de Reversión (Rollback)

El pipeline automatizado en [.github/workflows/ci-cd.yml](../.github/workflows/ci-cd.yml) ejecuta 5 etapas reproducibles en cada *push* o *Pull Request*:
1. **Instalación determinista:** `npm ci && npm --prefix server ci`.
2. **Pruebas automatizadas (`npm test`):** 17 pruebas unitarias, de componentes y de configuración de producción con Vitest (4 suites).
3. **Construcción de producción (`npm run build`):** empaquetado con Vite, división de *chunks* e inyección del hash SHA-256 de activos en `dist/sw.js`.
4. **Verificación de despliegue (`npm run verify:deploy`):** [scripts/verify-deploy.mjs](../scripts/verify-deploy.mjs) audita ausencia de secretos, inyección del Service Worker, respuesta de `/health`, cabeceras HSTS/`X-Request-Id` y bloqueo CORS a orígenes no autorizados.
5. **Publicación de artefacto y estrategia de reversión (Rollback):**
   - **Front-end (Vercel/Netlify):** reversión instantánea (*Instant Rollback*) al despliegue previo o promoción del artefacto `reservaflow-pwa-dist-<sha>` almacenado por GitHub Actions (RTO < 1 min).
   - **Back-end (Render/Railway):** *Rollback* al commit/imagen Docker estable anterior desde el panel del PaaS si `/health` devuelve `503` tras el despliegue.
   - **Base de datos:** restauración transaccional del último respaldo verificado (`backups/backup-*.sql`) tras validar su hash con `npm run db:verify-backup`.

### Observabilidad: HTTPS, Health Check, Logs Estructurados y Métricas
- **Health Check (`GET /health`):** ejecuta `SELECT 1` sobre el pool (`store.ping()`), mide la latencia exacta de la base de datos (`latenciaBdMs`), reporta `uptimeSegundos` y devuelve `200 OK` (`estado: "ok"`) o `503 Service Unavailable` (`estado: "degradado"`).
- **Logs estructurados y trazabilidad:** cada petición recibe un identificador único `X-Request-Id` (UUID v4) y emite en salida estándar un registro JSON con `level`, `requestId`, `method`, `path`, `status`, `durationMs` y `timestamp`.
- **Endpoint de telemetría (`GET /metrics`):** expone en tiempo real el total de peticiones, tasa de éxito (%), distribución por familia HTTP (`2xx`, `4xx`, `5xx`), percentiles de latencia (`p50Ms`, `p95Ms`, `p99Ms`) y consumo de memoria (`heapUsedMb`, `rssMb`).

---

## 4. Pruebas de Rendimiento, Hallazgos Corregidos y Plan de Mejora

Se ejecutó el benchmark automatizado [scripts/perf-benchmark.mjs](../scripts/perf-benchmark.mjs) (`npm run perf:test`) evaluando tres escenarios críticos:

| Escenario de Prueba | Carga Aplicada | Throughput / Resultado | Latencia Promedio | Percentil p50 | Percentil p95 | Percentil p99 | Errores 5xx |
|---|---|---|---|---|---|---|---|
| **1. Lectura y Paginación Concurrente** | 200 reqs (`GET /api/reservas`, `/api/salas`), 25 clientes simultáneos | **1193.8 req/s** | 11.90 ms | 8.56 ms | **36.69 ms** | 37.59 ms | **0 (0%)** |
| **2. Colisión Transaccional Horaria** | 20 `POST /api/reservas` simultáneos al mismo horario y sala | **1 creada (201) / 19 rechazadas (409)** (0 *race conditions*) | 19.30 ms | 18.05 ms | **18.22 ms** | 18.90 ms | **0 (0%)** |
| **3. Importación Masiva CSV** | Lote multiparte de 100 filas válidas (`POST /api/reservas/importar`) | **4143 filas/s** (100 creadas en 24.14 ms) | 24.14 ms (lote) | — | — | — | **0 (0%)** |

### Hallazgos identificados y corregidos
1. **Hallazgo 1 (Caché PWA cross-origin en despliegues separados Front/Back):** `public/sw.js` descartaba cualquier petición con `url.origin !== self.location.origin`, lo que desactivaba la caché offline de lectura y el bloqueo `503` cuando `VITE_API_BASE_URL` apuntaba a un dominio externo en Render/Railway. **Corrección:** se actualizó [public/sw.js](../public/sw.js#L177-L209) para interceptar rutas `/api/*` tanto en mismo origen como en el origen externo configurado, manteniendo los activos estáticos restringidos al origen del Front-end.
2. **Hallazgo 2 (Tamaño excesivo del paquete JS inicial del Front-end):** el build inicial empaquetaba `vue`, `vue-router` y `socket.io-client` en un único archivo `index.js` de **161.38 kB**. **Corrección:** se configuró `manualChunks` en [vite.config.js](../vite.config.js#L72-L86) separando `vendor-vue` (`99.68 kB`) y `vendor-realtime` (`41.72 kB`), reduciendo el *chunk* de entrada `index.js` a **19.91 kB (8.18 kB gzip)** — una **reducción del 87.7%** que mejora el *First Contentful Paint* y aprovecha la caché inmutable del CDN.
3. **Hallazgo 3 (Complejidad $O(N^2)$ en importación CSV):** `importarCsv` en [server/src/services/reservaService.js](../server/src/services/reservaService.js#L134-L137) utilizaba `Array.reduce` copiando el arreglo acumulado en cada fila (`[...(await acumulado), nuevo]`). **Corrección:** se reemplazó por un bucle secuencial $O(N)$ con `resultados.push(...)`, alcanzando **4143 filas/s** con solo **18.52 MB** de memoria Heap.

### Plan de mejora continua
- **Escalado horizontal de tiempo real:** incorporar `@socket.io/redis-adapter` para sincronizar eventos WebSocket cuando el backend escale a múltiples réplicas en Render/Railway.
- **Protección perimetral activa:** añadir *Rate Limiting* distribuido por IP en endpoints de escritura y carga CSV (`express-rate-limit`) para prevenir abusos en producción.
- **Respaldos externos cifrados:** programar un *Cron Job* en GitHub Actions que ejecute `npm run db:backup`, cifre el archivo `.sql` con GPG y lo almacene en un bucket S3 / Cloudflare R2 con retención de 30 días.
