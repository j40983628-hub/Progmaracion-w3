<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import AsyncStateView from '@/components/common/AsyncStateView.vue';
import BaseModal from '@/components/common/BaseModal.vue';
import ConfirmDialog from '@/components/common/ConfirmDialog.vue';
import ReservaForm from '@/components/reservas/ReservaForm.vue';
import { reservasService } from '@/services/reservasService';
import { suscribirEventos } from '@/services/realtimeService';
import { useAsyncOperation } from '@/composables/useAsyncOperation';
import { useSalas } from '@/composables/useSalas';
import { useNetworkStatus } from '@/composables/useNetworkStatus';
import { useToast } from '@/composables/useToast';
import { formatDateTime, formatDuration, formatApiError } from '@/utils/formatters';

const props = defineProps({
  id: {
    type: [String, Number],
    required: true,
  },
});

const router = useRouter();
const { salas, cargarSalas } = useSalas();
const { isOnline } = useNetworkStatus();
const toast = useToast();

const detailOp = useAsyncOperation({
  isEmpty: (data) => !data,
});

const modalOpen = ref(false);
const submitting = ref(false);
const formError = ref(null);
const actionBusy = ref(false);
const confirmOpen = ref(false);
const confirmMode = ref('cancel');

const cargarDetalle = () =>
  detailOp.execute((signal) => reservasService.obtener(props.id, signal));

watch(
  () => props.id,
  () => {
    if (salas.value.length === 0) cargarSalas();
    cargarDetalle();
  },
  { immediate: true },
);

let unsubscribe = null;

onMounted(() => {
  unsubscribe = suscribirEventos((ev) => {
    if (!ev.evento.startsWith('reserva')) return;
    const targetId = Number(props.id);
    const eventId = Number(ev.datos?.id);
    if (eventId === targetId && !submitting.value && !actionBusy.value && !modalOpen.value) {
      cargarDetalle();
    }
  });
});

onUnmounted(() => {
  detailOp.cancel();
  unsubscribe?.();
});

const handleUpdate = async (payload) => {
  submitting.value = true;
  formError.value = null;
  try {
    await reservasService.reemplazar(props.id, payload);
    modalOpen.value = false;
    toast.success('Reserva actualizada', 'Los cambios han sido guardados.');
    await cargarDetalle();
  } catch (err) {
    formError.value = err;
  } finally {
    submitting.value = false;
  }
};

const handleReloadConflict = async () => {
  await cargarDetalle();
  formError.value = null;
  toast.info('Datos recargados', 'Se obtuvo la versión más reciente desde el servidor.');
};

const openConfirm = (mode) => {
  confirmMode.value = mode;
  confirmOpen.value = true;
};

const executeAction = async () => {
  const reserva = detailOp.data.value;
  if (!reserva) return;
  actionBusy.value = true;
  try {
    if (confirmMode.value === 'cancel') {
      await reservasService.modificar(reserva.id, {
        estado: 'cancelada',
        version: reserva.version,
      });
      toast.success('Reserva cancelada', 'El horario fue liberado.');
      confirmOpen.value = false;
      await cargarDetalle();
    } else {
      await reservasService.eliminar(reserva.id);
      toast.success('Reserva eliminada', `Reserva #${reserva.id} eliminada.`);
      confirmOpen.value = false;
      router.push('/reservas');
    }
  } catch (err) {
    const parsed = formatApiError(err);
    toast.error(parsed.title, parsed.detailsList[0] || '');
    confirmOpen.value = false;
    await cargarDetalle();
  } finally {
    actionBusy.value = false;
  }
};
</script>

<template>
  <section>
    <div class="page-header">
      <div>
        <RouterLink to="/reservas" class="back-link">← Volver a Reservas</RouterLink>
        <h1 class="page-title">Detalle de reserva #{{ id }}</h1>
      </div>
      <div v-if="detailOp.data.value" class="actions-row">
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="!isOnline"
          @click="modalOpen = true; formError = null"
        >
          Editar
        </button>
        <button
          v-if="detailOp.data.value.estado === 'confirmada'"
          type="button"
          class="btn btn-secondary"
          :disabled="!isOnline || actionBusy"
          @click="openConfirm('cancel')"
        >
          Cancelar horario
        </button>
        <button
          type="button"
          class="btn btn-outline-danger"
          :disabled="!isOnline || actionBusy"
          @click="openConfirm('delete')"
        >
          Eliminar
        </button>
      </div>
    </div>

    <AsyncStateView
      :status="detailOp.status.value"
      :error="detailOp.error.value"
      loading-text="Cargando detalle de la reserva..."
      empty-title="Reserva no encontrada"
      empty-description="El registro solicitado no existe."
      @retry="cargarDetalle"
    >
      <div v-if="detailOp.data.value" class="card detail-card">
        <div class="detail-top">
          <div>
            <span class="badge" :class="`badge-${detailOp.data.value.estado}`">
              {{ detailOp.data.value.estado }}
            </span>
            <h2 class="detail-room">
              {{ detailOp.data.value.salaNombre || `Sala #${detailOp.data.value.salaId}` }}
            </h2>
          </div>
          <span class="version-pill">Bloqueo optimista: v{{ detailOp.data.value.version }}</span>
        </div>

        <dl class="detail-grid">
          <div>
            <dt>Responsable</dt>
            <dd>{{ detailOp.data.value.responsable }}</dd>
          </div>
          <div>
            <dt>Asistentes</dt>
            <dd>{{ detailOp.data.value.asistentes }} personas</dd>
          </div>
          <div>
            <dt>Inicio</dt>
            <dd>{{ formatDateTime(detailOp.data.value.inicio) }}</dd>
          </div>
          <div>
            <dt>Fin</dt>
            <dd>
              {{ formatDateTime(detailOp.data.value.fin) }}
              <span v-if="formatDuration(detailOp.data.value.inicio, detailOp.data.value.fin)">
                ({{ formatDuration(detailOp.data.value.inicio, detailOp.data.value.fin) }})
              </span>
            </dd>
          </div>
          <div class="detail-full">
            <dt>Motivo</dt>
            <dd>{{ detailOp.data.value.motivo || 'Sin motivo especificado' }}</dd>
          </div>
          <div>
            <dt>Creado</dt>
            <dd>{{ formatDateTime(detailOp.data.value.creadoEn) }}</dd>
          </div>
          <div>
            <dt>Última actualización</dt>
            <dd>{{ formatDateTime(detailOp.data.value.actualizadoEn) }}</dd>
          </div>
        </dl>
      </div>
    </AsyncStateView>

    <BaseModal
      :open="modalOpen"
      :title="`Editar reserva #${id}`"
      @close="modalOpen = false"
    >
      <ReservaForm
        :salas="salas"
        :initial-value="detailOp.data.value"
        :submitting="submitting"
        :server-error="formError"
        :is-online="isOnline"
        @submit="handleUpdate"
        @cancel="modalOpen = false"
        @reload-conflict="handleReloadConflict"
      />
    </BaseModal>

    <ConfirmDialog
      :open="confirmOpen"
      :title="confirmMode === 'cancel' ? 'Cancelar reserva' : 'Eliminar reserva'"
      :message="
        confirmMode === 'cancel'
          ? '¿Confirmas la cancelación de esta reserva para liberar el horario?'
          : '¿Eliminar definitivamente esta reserva? No podrá recuperarse.'
      "
      :confirm-text="confirmMode === 'cancel' ? 'Cancelar reserva' : 'Eliminar'"
      :danger="confirmMode === 'delete'"
      :busy="actionBusy"
      @confirm="executeAction"
      @cancel="confirmOpen = false"
    />
  </section>
</template>

<style scoped>
.back-link {
  display: inline-block;
  margin-bottom: 0.4rem;
  font-size: 0.875rem;
  font-weight: 600;
}

.detail-card {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.detail-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border);
}

.detail-room {
  margin: 0.45rem 0 0;
  font-size: 1.3rem;
}

.version-pill {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.8rem;
  padding: 0.3rem 0.65rem;
  border-radius: 999px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  color: var(--ink-muted);
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  margin: 0;
}

.detail-grid dt {
  font-size: 0.78rem;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--ink-light);
}

.detail-grid dd {
  margin: 0.2rem 0 0;
  font-size: 0.95rem;
  font-weight: 500;
}

.detail-full {
  grid-column: 1 / -1;
}

@media (max-width: 640px) {
  .detail-grid {
    grid-template-columns: 1fr;
  }
}
</style>
