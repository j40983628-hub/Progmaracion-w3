<script setup>
import { computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import AsyncStateView from '@/components/common/AsyncStateView.vue';
import { reservasService } from '@/services/reservasService';
import { suscribirEventos, useRealtimeState } from '@/services/realtimeService';
import { useAsyncOperation } from '@/composables/useAsyncOperation';
import { useSalas } from '@/composables/useSalas';
import { useNetworkStatus } from '@/composables/useNetworkStatus';
import { formatDateTime, formatTimeOnly } from '@/utils/formatters';

const router = useRouter();
const { salas, status: salasStatus, cargarSalas } = useSalas();
const { isOnline } = useNetworkStatus();
const { conectado: socketConectado, eventosRecientes, limpiar: limpiarEventos } = useRealtimeState();

const recientesOp = useAsyncOperation({
  isEmpty: (data) => !Array.isArray(data) || data.length === 0,
});

const cargarRecientes = () =>
  recientesOp.execute((signal) => reservasService.listar({ pagina: 1, limite: 8 }, signal));

const totalCapacidad = computed(() =>
  salas.value.reduce((acc, s) => acc + (Number(s.capacidad) || 0), 0),
);

const confirmadasEnVista = computed(() =>
  (recientesOp.data.value || []).filter((r) => r.estado === 'confirmada').length,
);

let unsubscribe = null;

onMounted(() => {
  cargarRecientes();
  unsubscribe = suscribirEventos((ev) => {
    if (ev.evento.startsWith('reserva')) {
      cargarRecientes();
    }
  });
});

onUnmounted(() => {
  recientesOp.cancel();
  unsubscribe?.();
});
</script>

<template>
  <section>
    <div class="page-header">
      <div>
        <h1 class="page-title">Panel general de reservas</h1>
        <p class="page-subtitle">
          Resumen operativo de salas, agenda próxima y actividad en tiempo real.
        </p>
      </div>
      <div class="actions-row">
        <RouterLink to="/reservas" class="btn btn-primary">Gestionar reservas</RouterLink>
        <RouterLink to="/salas" class="btn btn-secondary">Ver salas</RouterLink>
      </div>
    </div>

    <div class="kpi-grid">
      <article class="card kpi-card">
        <span class="kpi-label">Salas registradas</span>
        <strong class="kpi-value">{{ salasStatus === 'loading' ? '...' : salas.length }}</strong>
        <span class="kpi-foot">Catálogo compartido sincronizado</span>
      </article>

      <article class="card kpi-card">
        <span class="kpi-label">Capacidad total</span>
        <strong class="kpi-value">{{ totalCapacidad }}</strong>
        <span class="kpi-foot">Plazas disponibles entre salas</span>
      </article>

      <article class="card kpi-card">
        <span class="kpi-label">Confirmadas recientes</span>
        <strong class="kpi-value">{{ confirmadasEnVista }}</strong>
        <span class="kpi-foot">De {{ recientesOp.meta.value?.total ?? 0 }} totales en API</span>
      </article>

      <article class="card kpi-card">
        <span class="kpi-label">Canal en tiempo real</span>
        <strong class="kpi-value">{{ socketConectado ? 'Activo' : isOnline ? 'Conectando' : 'Offline' }}</strong>
        <span class="kpi-foot">Socket.IO (degradación segura offline)</span>
      </article>
    </div>

    <div class="dashboard-cols">
      <div class="dashboard-main">
        <div class="section-bar">
          <h2 class="section-title">Próximas reservas</h2>
          <button type="button" class="btn btn-sm btn-secondary" @click="cargarRecientes">
            Actualizar
          </button>
        </div>

        <AsyncStateView
          :status="recientesOp.status.value"
          :error="recientesOp.error.value"
          loading-text="Consultando próximas reservas..."
          empty-title="Sin reservas registradas"
          empty-description="Crea la primera reserva desde el módulo de Reservas."
          @retry="cargarRecientes"
        >
          <div class="card agenda-list">
            <article
              v-for="item in recientesOp.data.value"
              :key="item.id"
              class="agenda-item"
              @click="router.push(`/reservas/${item.id}`)"
            >
              <div>
                <div class="agenda-top">
                  <strong>{{ item.salaNombre || `Sala #${item.salaId}` }}</strong>
                  <span class="badge" :class="`badge-${item.estado}`">{{ item.estado }}</span>
                </div>
                <div class="agenda-meta">
                  {{ item.responsable }} · {{ item.motivo || 'Sin motivo' }}
                </div>
              </div>
              <div class="agenda-time">
                <div>{{ formatDateTime(item.inicio) }}</div>
                <small>hasta {{ formatTimeOnly(item.fin) }} · {{ item.asistentes }} pers.</small>
              </div>
            </article>
          </div>
          <template #emptyAction>
            <RouterLink to="/reservas" class="btn btn-primary">Ir a Reservas</RouterLink>
          </template>
        </AsyncStateView>
      </div>

      <aside class="dashboard-side">
        <div class="section-bar">
          <h2 class="section-title">Eventos en vivo</h2>
          <button
            v-if="eventosRecientes.length"
            type="button"
            class="btn btn-sm btn-ghost"
            @click="limpiarEventos"
          >
            Limpiar
          </button>
        </div>

        <div class="card events-card">
          <p v-if="!isOnline" class="events-empty">
            Modo sin conexión: el canal de eventos en vivo se reanudará automáticamente al volver en línea.
          </p>
          <p v-else-if="eventosRecientes.length === 0" class="events-empty">
            En espera de eventos (<code>sala:*</code>, <code>reserva:*</code>) desde la API.
          </p>
          <ul v-else class="events-list">
            <li v-for="ev in eventosRecientes" :key="ev.id" class="event-row">
              <div class="event-head">
                <span class="event-name">{{ ev.evento }}</span>
                <small>{{ ev.timestamp.slice(11, 19) }}</small>
              </div>
              <div class="event-detail">
                <span v-if="ev.datos?.responsable">
                  Reserva #{{ ev.datos.id }} · {{ ev.datos.responsable }}
                </span>
                <span v-else-if="ev.datos?.nombre">Sala: {{ ev.datos.nombre }}</span>
                <span v-else-if="ev.datos?.creadas !== undefined">
                  {{ ev.datos.creadas }} reservas importadas
                </span>
                <span v-else>Registro #{{ ev.datos?.id ?? '—' }}</span>
              </div>
            </li>
          </ul>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.kpi-card {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.kpi-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.kpi-value {
  font-size: 1.75rem;
  font-weight: 800;
  color: var(--ink);
  line-height: 1.2;
}

.kpi-foot {
  font-size: 0.76rem;
  color: var(--ink-light);
}

.dashboard-cols {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
  gap: 1.25rem;
  align-items: start;
}

.section-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.section-title {
  margin: 0;
  font-size: 1.1rem;
}

.agenda-list {
  padding: 0;
  overflow: hidden;
}

.agenda-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 0.9rem 1.1rem;
  border-bottom: 1px solid var(--border);
  cursor: pointer;
  transition: background-color 0.15s;
}

.agenda-item:last-child {
  border-bottom: none;
}

.agenda-item:hover {
  background: var(--surface-subtle);
}

.agenda-top {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.agenda-meta {
  font-size: 0.85rem;
  color: var(--ink-muted);
  margin-top: 0.15rem;
}

.agenda-time {
  text-align: right;
  font-size: 0.85rem;
  font-weight: 600;
  white-space: nowrap;
}

.agenda-time small {
  font-weight: 400;
  color: var(--ink-light);
}

.events-card {
  min-height: 180px;
}

.events-empty {
  margin: 0;
  color: var(--ink-muted);
  font-size: 0.875rem;
}

.events-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.event-row {
  padding: 0.6rem 0.75rem;
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
  border: 1px solid var(--border);
}

.event-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.event-name {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--brand-ink);
}

.event-detail {
  margin-top: 0.2rem;
  font-size: 0.82rem;
  color: var(--ink-muted);
}

@media (max-width: 880px) {
  .dashboard-cols {
    grid-template-columns: 1fr;
  }
}
</style>
