# ReservaFlow · Aplicación SPA/PWA en Vue 3 + API REST/Socket.IO + MariaDB (PW3 / PW4)

Solución web completa compuesta por **Front-end SPA/PWA** (**Vue 3**, **Vite**, **Vue Router 4**, **Service Worker**), **Back-end API REST + Tiempo Real** (**Node.js**, **Express 5**, **Socket.IO**) y **Base de Datos Relacional** (**MariaDB 10.6+** con soporte de modo memoria para pruebas y desarrollo), preparada para **despliegue integral en producción (PW4)**.

## URLs Desplegadas en Producción (Entregables PW4)

- **Front-end SPA/PWA (Netlify HTTPS):** https://programacionw4.netlify.app
- **Back-end API REST + Socket.IO (Render HTTPS):** https://reservaflow-api-atc0.onrender.com
- **Health Check (`/health`):** https://reservaflow-api-atc0.onrender.com/health
- **Métricas de Rendimiento (`/metrics`):** https://reservaflow-api-atc0.onrender.com/metrics
- **Endpoints de Datos:** https://reservaflow-api-atc0.onrender.com/api/salas · https://reservaflow-api-atc0.onrender.com/api/reservas
- **Repositorio GitHub:** https://github.com/j40983628-hub/Progmaracion-w3

---

## 1. Requisitos e Instalación

- **Node.js** ≥ 18 (probado en Node v20 y v23)
- **MariaDB** ≥ 10.6 (en producción: Aiven / Railway / Clever Cloud; en desarrollo local también incluye modo en memoria con datos semilla sin requerir MariaDB).

```bash
# 1. Instalar dependencias del Frontend (raíz)
npm install

# 2. Instalar dependencias del Backend (server/)
npm --prefix server install
```

---

## 2. Flujo Reproducible de Pruebas, Build, Verificación y Rendimiento (PW4)

```bash
# 1. Ejecutar las 17 pruebas automatizadas (4 suites: validadores, httpClient, componentes Vue y producción)
npm test

# 2. Construir el artefacto de producción PWA en dist/ (con división de chunks e inyección SHA-256 en dist/sw.js)
npm run build

# 3. Ejecutar smoke tests de despliegue (verifica /health, /metrics, HSTS, CORS lista blanca, X-Request-Id y ausencia de secretos)
npm run verify:deploy

# 4. Ejecutar benchmark de rendimiento y concurrencia (latencia p50/p95/p99, throughput req/s, colisión 20x POST y lote CSV)
npm run perf:test

# 5. Generar respaldo lógico SQL y verificar su integridad criptográfica SHA-256
npm run db:backup
npm run db:verify-backup
```

---

## 3. Ejecución Local

### Opción A: Arranque integrado en un solo comando (API en memoria + Frontend Vue 3)
```bash
npm run dev:full
```
- **Frontend SPA/PWA**: `http://localhost:5173`
- **API REST / Socket.IO**: `http://localhost:3000` (`GET /health`, `GET /metrics`, `/api/salas`, `/api/reservas`)

### Opción B: Vista previa del Build de Producción PWA (Modo Offline y Service Worker real)
```bash
npm run api        # Terminal 1: API en http://localhost:3000
npm run build      # Compila dist/ con chunks vendor-vue, vendor-realtime e inyecta activos en dist/sw.js
npm run preview    # Terminal 2: sirve la PWA compilada en http://localhost:4173
```

---

## 4. Guía de Despliegue en Producción (Internet)

### Paso 1: Aprovisionar la Base de Datos MariaDB (Aiven / Railway / Clever Cloud)
1. Cree una instancia MariaDB en su proveedor cloud y copie la cadena de conexión TLS (`DATABASE_URL`).
2. Ejecute el esquema inicial y el script de **mínimo privilegio** (reemplazando las contraseñas por valores seguros de su gestor de secretos):
   - Esquema y tablas: [`server/db/schema.sql`](server/db/schema.sql)
   - Usuario de aplicación (`reservas_app` con solo `SELECT, INSERT, UPDATE, DELETE` y máx. 20 conexiones) y usuario de respaldos (`reservas_backup`): [`server/db/provision-least-privilege.sql`](server/db/provision-least-privilege.sql)

### Paso 2: Desplegar el Back-end API en Render o Railway
El repositorio incluye [`render.yaml`](render.yaml) y [`Dockerfile`](Dockerfile) listos para producción:
- **Directorio raíz del servicio**: `server` (o raíz usando `Dockerfile`)
- **Comando de build**: `npm ci --omit=dev`
- **Comando de inicio**: `node index.js`
- **Health Check Path**: `/health`
- **Variables de entorno en Render/Railway** (ver plantilla sin secretos en [`server/.env.example`](server/.env.example)):
  - `NODE_ENV=production`
  - `STORAGE_MODE=mariadb`
  - `TRUST_PROXY=true`
  - `LOG_FORMAT=json`
  - `DATABASE_URL=mariadb://reservas_app:<PASSWORD>@<HOST>:<PORT>/reservas_db?ssl=true`
  - `DB_SSL=true`
  - `CORS_ORIGIN=https://<tu-proyecto>.vercel.app,https://<tu-proyecto>.netlify.app`

### Paso 3: Desplegar el Front-end SPA/PWA en Vercel o Netlify
El repositorio incluye [`vercel.json`](vercel.json) y [`netlify.toml`](netlify.toml) con *rewrites* SPA y cabeceras de seguridad/caché:
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Variable de entorno en Vercel/Netlify** (ver [`.env.example`](.env.example)):
  - `VITE_API_BASE_URL=https://<tu-api>.onrender.com`

---

## 5. Estrategia de Reversión (Rollback) y Respaldos

1. **Rollback de Front-end (Vercel / Netlify):** desde el panel de *Deployments*, seleccione el despliegue estable anterior y pulse **Instant Rollback** (o despliegue el artefacto `reservaflow-pwa-dist-<sha>` guardado por GitHub Actions en [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml)).
2. **Rollback de Back-end (Render / Railway):** si `/health` reporta `503` tras un cambio, Render/Railway mantiene activa la versión anterior; para revertir manualmente un cambio lógico, pulse **Rollback to this deploy** en el historial del servicio.
3. **Respaldo y Restauración de Base de Datos:**
   - Generar respaldo antes de desplegar: `npm run db:backup` (crea `backups/backup-YYYY-MM-DDTHH-mm-ss.sql` y su archivo `.sha256`).
   - Verificar integridad antes de restaurar: `npm run db:verify-backup`.

---

## 6. Documentación e Informes Técnicos (Máx. 2 páginas)

- **Informe Técnico PW4 (Despliegue en Producción, Seguridad, Rendimiento y Plan de Mejora)**:
  - Markdown: [`docs/informe-tecnico-pw4.md`](docs/informe-tecnico-pw4.md)
  - HTML imprimible a PDF (2 páginas A4): [`docs/informe-tecnico-pw4.html`](docs/informe-tecnico-pw4.html)
- **Informe Técnico PW3 (Arquitectura SPA/PWA Vue 3)**:
  - Markdown: [`docs/informe-tecnico.md`](docs/informe-tecnico.md)
  - HTML imprimible a PDF: [`docs/informe-tecnico.html`](docs/informe-tecnico.html)
