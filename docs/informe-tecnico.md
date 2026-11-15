# Informe Técnico: Aplicación SPA/PWA ReservaFlow (Vue 3 + API PW2)

**Proyecto:** ReservaFlow · Gestión de Salas y Reservas | **Stack:** Vue 3 (Composition API), Vite, Vue Router 4, Fetch API, Service Worker nativo, API REST PW2 (Express 5 + MariaDB/Memoria + Socket.IO).

---

## 1. Arquitectura de Componentes y Gestión de Estado

La aplicación sigue una arquitectura desacoplada por capas (**Vistas → Componentes de Dominio/UI → Composables → Servicios → HTTP/SW**), garantizando flujo unidireccional de datos (*props down, events up*) y evitando estado global innecesario.

```mermaid
flowchart TB
  subgraph Shell["App.vue (Shell PWA & Layout)"]
    Header["AppHeader\n(props: isOnline, apiHealth, canInstall)\n(emits: install, refresh-health)"]
    Banner["OfflineBanner\n(props: isOnline, servingFromCache, swUpdateAvailable)\n(emits: apply-update)"]
    Toasts["ToastContainer"]
    Router["RouterView (SPA)"]
  end

  subgraph Views["Vistas de Ruta (Estado Local de Página)"]
    Dash["DashboardView (/)"]
    ResView["ReservasView (/reservas)"]
    ResDet["ReservaDetailView (/reservas/:id)"]
    SalasView["SalasView (/salas)"]
  end

  subgraph Shared["Estado Compartido Mínimo (Composables)"]
    UseSalas["useSalas()\nCatálogo global de salas"]
    UseNet["useNetworkStatus()\nRed, caché SW e instalabilidad"]
    UseToast["useToast()\nCola de alertas"]
  end

  subgraph Components["Componentes Presentacionales y Formularios"]
    Async["AsyncStateView\n(loading | empty | error | success)"]
    RFilters["ReservaFilters\n(props: salas, filters / emit: update:filters)"]
    RList["ReservaList\n(:key=reserva.id / emits: view, edit, cancel, delete)"]
    RForm["ReservaForm\n(validación cliente + version / emit: submit, reload-conflict)"]
    Csv["CsvImportPanel\n(exportar/importar CSV)"]
    SList["SalaList (:key=sala.id)"]
    SForm["SalaForm"]
  end

  subgraph Services["Capa de Servicios y Transporte"]
    Http["httpClient.js\n(request, response.ok, ApiError, createLatestRequest)"]
    ResSvc["reservasService.js"]
    SalSvc["salasService.js"]
    RtSvc["realtimeService.js (Socket.IO)"]
    SW["Service Worker (sw.js)\nApp Shell + Caché Segura"]
  end

  Router --> Dash & ResView & ResDet & SalasView
  ResView --> Async & RFilters & RList & RForm & Csv
  SalasView --> Async & SList & SForm
  Dash & ResView & ResDet & SalasView -.-> UseSalas & UseNet & UseToast
  ResView & ResDet --> ResSvc
  SalasView & UseSalas --> SalSvc
  ResSvc & SalSvc --> Http --> SW
  Dash & ResView -.-> RtSvc
```

### Justificación del estado compartido vs. estado local
- **Estado compartido (únicamente cuando es indispensable):**
  1. `useSalas`: el catálogo de salas se consume de forma simultánea en 4 puntos (KPIs de `DashboardView`, selector de `ReservaFilters`, selector y capacidad de `ReservaForm` y CRUD en `SalasView`). Centralizarlo evita peticiones redundantes y lo mantiene sincronizado ante eventos Socket.IO.
  2. `useNetworkStatus`: coordina conectividad (`online`/`offline`), metadatos de caché del Service Worker (`X-From-Cache`), evento `beforeinstallprompt` y actualización de SW en toda la interfaz.
  3. `useToast`: cola global de notificaciones transitorias tras mutaciones.
- **Estado estrictamente local:** los listados paginados de reservas, filtros activos (`salaId`, `estado`, `desde`, `hasta`, `pagina`), borradores de formularios, modales de confirmación, bloqueos por fila (`busyIds`) y el detalle `/reservas/:id` viven encapsulados dentro de cada vista/componente para evitar acoplamiento y fugas de estado entre navegaciones.
- **Estados de UI y claves estables:** `AsyncStateView.vue` estandariza los 4 estados (`loading` con esqueletos, `empty` con acción sugerida, `error` con código HTTP/negocio y botón *Reintentar*, y `success`). Toda iteración `v-for` utiliza identificadores de dominio inmutables (`:key="reserva.id"`, `:key="sala.id"`), nunca índices de arreglo.

---

## 2. Estrategia de Consumo de API y Prevención de Condiciones de Carrera

Todo tráfico HTTP pasa exclusivamente por `src/services/httpClient.js` y sus adaptadores (`salasService.js`, `reservasService.js`, `healthService.js`). Ningún componente invoca `fetch` directamente.

1. **Validación estricta de `response.ok` y errores tipados:**
   - Tras `await fetch(...)`, se evalúa explícitamente `if (!response.ok)`.
   - Los errores JSON uniformes de PW2 (`{ error: { status, code, message, details } }`) se transforman en instancias de `ApiError`, permitiendo que `formatApiError()` traduzca códigos de negocio como `VALIDACION` (400), `RESERVA_SOLAPADA` (409 con conflictos horarios), `CONFLICTO_VERSION` (409 por bloqueo optimista), `SALA_DUPLICADA` (409), `RECURSO_REFERENCIADO` (409) y `CAPACIDAD_EXCEDIDA` (422).
   - Se manejan adecuadamente respuestas `204 No Content` (DELETE) y cargas `FormData` (`POST /api/reservas/importar`) omitiendo `Content-Type` manual para respetar el *boundary* multiparte.
2. **Prevención de condiciones de carrera (`createLatestRequest` + `AbortController`):**
   - Al cambiar rápidamente filtros, paginación o navegar entre `/reservas/1` y `/reservas/2`, `createLatestRequest()` ejecuta `controller.abort()` sobre la solicitud previa en vuelo antes de emitir la nueva y asigna un contador secuencial monotónico (`seq`). Si una respuesta tardía logra resolverse justo al abortarse, el guardián `mySeq !== seq` la descarta como *stale*, impidiendo que datos antiguos sobrescriban el estado actual.
   - En mutaciones (`POST`, `PUT`, `PATCH`, `DELETE`), se aplican bloqueos locales (`submitting`, `busyIds`) para impedir envíos duplicados por doble clic y preservar la consistencia de `version` en el bloqueo optimista de PW2; ante `409 CONFLICTO_VERSION`, el formulario ofrece recargar la versión vigente desde el servidor.
   - En `onUnmounted()`, las vistas abortan peticiones pendientes y cancelan suscripciones de Socket.IO.

---

## 3. Estrategia PWA: Manifest, Service Worker y Experiencia Offline Segura

La configuración PWA comprende `public/manifest.webmanifest` (iconos PNG `192x192`, `512x512`, `maskable`, `display: "standalone"`, `start_url: "/"`, accesos directos) y `public/sw.js`, cuyo manifiesto de precarga (`__BUILD_PRECACHE_URLS__` y hash de versión) se inyecta automáticamente al compilar (`vite.config.js`).

| Recurso / Ruta | Estrategia de Caché | Comportamiento Offline y Reglas de Seguridad |
|---|---|---|
| **App Shell** (`index.html`, JS/CSS con hash, iconos, manifest) | **Precarga en `install` + `Cache-First`** (`app-shell-v-*`) | Arranque instantáneo offline; limpieza automática de versiones obsoletas en `activate`. |
| **Navegación SPA** (`mode === 'navigate'`) | **`Network-First` con fallback a `/index.html`** | Permite recargar `/reservas`, `/reservas/:id` o `/salas` sin conexión usando el shell en caché. |
| **Consultas seguras** (`GET /api/salas`, `GET /api/reservas`) | **`Network-First` (`api-read-v1`, máx. 30 entradas)** | Si la red falla, devuelve la última copia cacheada añadiendo `X-From-Cache: true` y `X-Cached-At` para alertar al usuario (*modo solo lectura*). Si no existe copia, responde `503 OFFLINE_SIN_CACHE`. |
| **Mutaciones** (`POST`, `PUT`, `PATCH`, `DELETE`) | **`Network-Only` + Invalidación de caché** | Si la operación online tiene éxito (`ok`), purga `api-read-v1` para evitar datos obsoletos. **Offline se bloquean tanto en UI como en el SW** (`503 OFFLINE_MUTACION_BLOQUEADA`) sin simular éxitos falsos que romperían el bloqueo optimista (`version`) o causarían solapamientos de sala. |
| **Rutas sensibles / tiempo real** (`/health`, `/socket.io`, `/exportar`, cabeceras `Authorization`) | **Excluidas de caché (`Network-Only` / bypass)** | `/health` nunca miente usando caché; las descargas CSV y peticiones autenticadas no persisten en `CacheStorage`. |
