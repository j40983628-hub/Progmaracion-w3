# ReservaFlow · Aplicación SPA/PWA en Vue 3 (PW3)

Aplicación de una sola página (**SPA**) y Aplicación Web Progresiva (**PWA**) construida con **Vue 3**, **Vite** y **Vue Router 4**, diseñada para consumir la **API de Reservas de Salas** desarrollada en la unidad anterior ([`PW2`](https://github.com/j40983628-hub/PW2.git)).

---

## 1. Requisitos e instalación

- **Node.js** ≥ 18 (probado con Node v23)
- **API PW2**: puede ejecutarse conectada al repositorio original de `PW2` (MariaDB en `http://localhost:3000`) o mediante el entorno compatible incluido en `server/` (modo memoria con datos semilla o modo MariaDB).

```bash
# Instalar dependencias del frontend Vue 3
npm install

# Instalar dependencias de la API incluida en server/ (opcional si ya corres PW2 externo)
npm --prefix server install
```

---

## 2. Ejecución (Demostración funcional)

### Opción A: Arranque integrado en un solo comando (API PW2 en memoria + Frontend Vue 3)
Ideal para demostraciones rápidas sin necesidad de levantar MariaDB:
```bash
npm run dev:full
```
- **Frontend SPA/PWA**: `http://localhost:5173`
- **API PW2 (modo memoria con datos semilla)**: `http://localhost:3000`

### Opción B: Conectar con el repositorio PW2 externo (MariaDB)
1. Inicie su servidor `PW2` en `http://localhost:3000` (`npm start` dentro del proyecto `PW2`, o `npm run api:mariadb` si configura `.env`).
2. Inicie el frontend:
   ```bash
   npm run dev
   ```
   El proxy configurado en `vite.config.js` redirige `/api`, `/health` y `/socket.io` hacia `VITE_API_PROXY_TARGET` (por defecto `http://localhost:3000`).

### Opción C: Probar instalación PWA y modo offline real (build de producción)
Los Service Workers y el precaching completo de activos con hash de producción se verifican sobre el build compilado:
```bash
npm run api        # Terminal 1: API PW2 en http://localhost:3000
npm run build      # Compila dist/ e inyecta el manifiesto exacto en dist/sw.js
npm run preview    # Terminal 2: sirve la PWA en http://localhost:4173
```

---

## 3. Pruebas automatizadas

```bash
npm test
```
Cubre:
- Validación explícita de `response.ok`, manejo de `204 No Content`, carga `FormData` y traducción de errores uniformes PW2 (`ApiError`).
- Prevención de condiciones de carrera mediante `AbortController` (`createLatestRequest()`).
- Reglas de validación en cliente equivalentes al dominio de `PW2`.
- Estados de interfaz (`loading`, `empty`, `error`, `success`), props/eventos de componentes y bloqueo de mutaciones offline.

---

## 4. Arquitectura y características clave

- **Rutas SPA (`vue-router`)**:
  - `/` (`DashboardView`): KPIs de salas/reservas, agenda próxima, estado `/health` y feed Socket.IO en vivo.
  - `/reservas` (`ReservasView`): filtros en servidor (`salaId`, `estado`, `desde`, `hasta`, `limite`), paginación, CRUD completo, manejo de **bloqueo optimista (`version` / `409 CONFLICTO_VERSION`)**, detección de solapamientos (`409 RESERVA_SOLAPADA`) y exportación/importación **CSV**.
  - `/reservas/:id` (`ReservaDetailView`): detalle profundo por ID con edición/cancelación/eliminación directa.
  - `/salas` (`SalasView`): catálogo CRUD de salas con manejo de `409 SALA_DUPLICADA` y `409 RECURSO_REFERENCIADO`.
- **Estado compartido mínimo (`src/composables/`)**:
  - Se comparte únicamente el catálogo de `salas` (`useSalas`), el estado de red/PWA (`useNetworkStatus`) y las notificaciones (`useToast`). Los listados paginados, filtros, borradores de formularios y estados de detalle permanecen locales.
- **Servicio HTTP centralizado (`src/services/httpClient.js`)**:
  - Ningún componente realiza llamadas `fetch` directas.
  - Validación obligatoria de `response.ok`, cancelación de peticiones obsoletas con `AbortController` y control de concurrencia por botón/fila (`busyIds`).
- **PWA segura (`public/manifest.webmanifest`, `public/sw.js`)**:
  - Precarga del *App Shell* y fallback SPA offline para rutas de navegación.
  - Caché `Network-First` limitada exclusivamente a consultas `GET` seguras (`/api/salas`, `/api/reservas`), con invalidación automática al mutar datos.
  - **Bloqueo explícito de mutaciones offline** (`POST`, `PUT`, `PATCH`, `DELETE`, importación/exportación CSV) tanto en UI como en el Service Worker (`503 OFFLINE_MUTACION_BLOQUEADA`) para evitar corrupción de estado o conflictos de versión.
  - Exclusión de caché para `/health`, `/socket.io/*` y cabeceras `Authorization`.

---

## 5. Documentación técnica

- Informe técnico (Markdown): [`docs/informe-tecnico.md`](docs/informe-tecnico.md)
- Informe técnico imprimible (máx. 2 páginas): [`docs/informe-tecnico.html`](docs/informe-tecnico.html)
