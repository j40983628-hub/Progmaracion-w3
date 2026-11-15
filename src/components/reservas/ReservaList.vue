<script setup>
import { formatDateTime, formatDuration } from '@/utils/formatters';

const props = defineProps({
  reservas: {
    type: Array,
    required: true,
  },
  busyIds: {
    type: Array,
    default: () => [],
  },
  isOnline: {
    type: Boolean,
    default: true,
  },
});

defineEmits(['view', 'edit', 'cancel', 'delete']);

const isBusy = (id) => props.busyIds.includes(id);
</script>

<template>
  <div class="card table-wrap">
    <table class="data-table">
      <thead>
        <tr>
          <th>ID</th>
          <th>Sala</th>
          <th>Responsable y Motivo</th>
          <th>Horario</th>
          <th>Asist.</th>
          <th>Estado</th>
          <th>Versión</th>
          <th>Acciones</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="reserva in reservas" :key="reserva.id">
          <td>
            <button type="button" class="id-link" @click="$emit('view', reserva)">
              #{{ reserva.id }}
            </button>
          </td>
          <td>
            <strong>{{ reserva.salaNombre || `Sala #${reserva.salaId}` }}</strong>
          </td>
          <td>
            <div class="resp-name">{{ reserva.responsable }}</div>
            <small class="motivo-text">{{ reserva.motivo || 'Sin motivo registrado' }}</small>
          </td>
          <td>
            <div class="time-line">
              <span>▶ {{ formatDateTime(reserva.inicio) }}</span>
            </div>
            <div class="time-line time-end">
              <span>■ {{ formatDateTime(reserva.fin) }}</span>
              <span v-if="formatDuration(reserva.inicio, reserva.fin)" class="duration-pill">
                ({{ formatDuration(reserva.inicio, reserva.fin) }})
              </span>
            </div>
          </td>
          <td>{{ reserva.asistentes }}</td>
          <td>
            <span class="badge" :class="`badge-${reserva.estado}`">
              {{ reserva.estado }}
            </span>
          </td>
          <td>
            <span class="version-tag">v{{ reserva.version }}</span>
          </td>
          <td>
            <div class="actions-row">
              <button type="button" class="btn btn-sm btn-secondary" @click="$emit('view', reserva)">
                Ver
              </button>
              <button
                type="button"
                class="btn btn-sm btn-secondary"
                :disabled="!isOnline || isBusy(reserva.id)"
                :title="!isOnline ? 'Edición bloqueada sin conexión' : 'Editar reserva'"
                @click="$emit('edit', reserva)"
              >
                Editar
              </button>
              <button
                v-if="reserva.estado === 'confirmada'"
                type="button"
                class="btn btn-sm btn-secondary"
                :disabled="!isOnline || isBusy(reserva.id)"
                :title="!isOnline ? 'Cancelación bloqueada sin conexión' : 'Liberar horario'"
                @click="$emit('cancel', reserva)"
              >
                {{ isBusy(reserva.id) ? '...' : 'Cancelar' }}
              </button>
              <button
                type="button"
                class="btn btn-sm btn-outline-danger"
                :disabled="!isOnline || isBusy(reserva.id)"
                :title="!isOnline ? 'Eliminación bloqueada sin conexión' : 'Eliminar reserva'"
                @click="$emit('delete', reserva)"
              >
                Eliminar
              </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.id-link {
  background: none;
  border: none;
  padding: 0;
  font-weight: 700;
  color: var(--brand);
  cursor: pointer;
}

.id-link:hover {
  text-decoration: underline;
}

.resp-name {
  font-weight: 600;
}

.motivo-text {
  color: var(--ink-light);
  display: block;
  max-width: 240px;
}

.time-line {
  font-size: 0.82rem;
  white-space: nowrap;
  color: #065f46;
}

.time-end {
  color: #991b1b;
}

.duration-pill {
  color: var(--ink-light);
  margin-left: 0.25rem;
}

.version-tag {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.78rem;
  padding: 0.15rem 0.45rem;
  border-radius: 6px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  color: var(--ink-muted);
}
</style>
