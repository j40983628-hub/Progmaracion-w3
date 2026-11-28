<script setup>
import { reactive, ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AsyncStateView from '@/components/common/AsyncStateView.vue';
import BaseModal from '@/components/common/BaseModal.vue';
import ConfirmDialog from '@/components/common/ConfirmDialog.vue';
import PaginationBar from '@/components/common/PaginationBar.vue';
import ReservaFilters from '@/components/reservas/ReservaFilters.vue';
import ReservaList from '@/components/reservas/ReservaList.vue';
import ReservaForm from '@/components/reservas/ReservaForm.vue';
import CsvImportPanel from '@/components/reservas/CsvImportPanel.vue';
import { reservasService } from '@/services/reservasService';
import { suscribirEventos } from '@/services/realtimeService';
import { useAsyncOperation } from '@/composables/useAsyncOperation';
import { useSalas } from '@/composables/useSalas';
import { useNetworkStatus } from '@/composables/useNetworkStatus';
import { useToast } from '@/composables/useToast';
import { formatApiError } from '@/utils/formatters';

const route = useRoute();
const router = useRouter();
const { salas, cargarSalas } = useSalas();
const { isOnline } = useNetworkStatus();
const toast = useToast();

const VALID_LIMITS = [5, 10, 20, 50];

const parseQueryFilters = (query = {}) => ({
  salaId: typeof query.salaId === 'string' ? query.salaId : '',
  estado: typeof query.estado === 'string' ? query.estado : '',
  desde: typeof query.desde === 'string' ? query.desde : '',
  hasta: typeof query.hasta === 'string' ? query.hasta : '',
  pagina: Number.isInteger(Number(query.pagina)) && Number(query.pagina) > 0 ? Number(query.pagina) : 1,
  limite: VALID_LIMITS.includes(Number(query.limite)) ? Number(query.limite) : 10,
});

const filters = reactive(parseQueryFilters(route.query));

const syncFiltersToUrl = () => {
  const nextQuery = {};
  if (filters.salaId) nextQuery.salaId = String(filters.salaId);
  if (filters.estado) nextQuery.estado = String(filters.estado);
  if (filters.desde) nextQuery.desde = String(filters.desde);
  if (filters.hasta) nextQuery.hasta = String(filters.hasta);
  if (filters.pagina > 1) nextQuery.pagina = String(filters.pagina);
  if (filters.limite !== 10) nextQuery.limite = String(filters.limite);
  router.replace({ query: nextQuery }).catch(() => {});
};

const reservasOp = useAsyncOperation({
  isEmpty: (data) => !Array.isArray(data) || data.length === 0,
});

const modalOpen = ref(false);
const editingReserva = ref(null);
const submitting = ref(false);
const formError = ref(null);
const busyIds = ref([]);

const confirmDialog = reactive({
  open: false,
  mode: null, // 'cancel' | 'delete'
  reserva: null,
  busy: false,
});

const csvSubmitting = ref(false);
const csvResult = ref(null);
const csvError = ref(null);

const exportUrl = computed(() => reservasService.urlExportarCsv(filters));

const setBusy = (id, active) => {
  if (active) {
    if (!busyIds.value.includes(id)) busyIds.value = [...busyIds.value, id];
  } else {
    busyIds.value = busyIds.value.filter((x) => x !== id);
  }
};

const cargarReservas = async () => {
  await reservasOp.execute((signal) =>
    reservasService.listar(
      {
        salaId: filters.salaId || undefined,
        estado: filters.estado || undefined,
        desde: filters.desde || undefined,
        hasta: filters.hasta || undefined,
        pagina: filters.pagina,
        limite: filters.limite,
      },
      signal,
    ),
  );
};

const onUpdateFilters = (next) => {
  Object.assign(filters, next);
  syncFiltersToUrl();
  cargarReservas();
};

const onResetFilters = () => {
  filters.salaId = '';
  filters.estado = '';
  filters.desde = '';
  filters.hasta = '';
  filters.pagina = 1;
  filters.limite = 10;
  syncFiltersToUrl();
  cargarReservas();
};

const onChangePage = (page) => {
  filters.pagina = page;
  syncFiltersToUrl();
  cargarReservas();
};

const openCreateModal = () => {
  editingReserva.value = null;
  formError.value = null;
  modalOpen.value = true;
};

const openEditModal = (reserva) => {
  editingReserva.value = { ...reserva };
  formError.value = null;
  modalOpen.value = true;
};

const handleFormSubmit = async (payload) => {
  submitting.value = true;
  formError.value = null;
  try {
    if (editingReserva.value?.id) {
      await reservasService.reemplazar(editingReserva.value.id, payload);
      toast.success('Reserva actualizada', `Reserva #${editingReserva.value.id} guardada correctamente.`);
    } else {
      const res = await reservasService.crear(payload);
      toast.success('Reserva creada', `Reserva #${res.data.id} registrada para ${res.data.responsable}.`);
    }
    modalOpen.value = false;
    await cargarReservas();
  } catch (err) {
    formError.value = err;
  } finally {
    submitting.value = false;
  }
};

const handleReloadConflict = async (id) => {
  submitting.value = true;
  formError.value = null;
  try {
    const res = await reservasService.obtener(id);
    editingReserva.value = res.data;
    toast.info('Versión actualizada', `Se cargó la versión v${res.data.version} desde el servidor.`);
    await cargarReservas();
  } catch (err) {
    formError.value = err;
  } finally {
    submitting.value = false;
  }
};

const requestCancel = (reserva) => {
  confirmDialog.mode = 'cancel';
  confirmDialog.reserva = reserva;
  confirmDialog.open = true;
};

const requestDelete = (reserva) => {
  confirmDialog.mode = 'delete';
  confirmDialog.reserva = reserva;
  confirmDialog.open = true;
};

const closeConfirm = () => {
  confirmDialog.open = false;
  confirmDialog.reserva = null;
  confirmDialog.mode = null;
};

const executeConfirm = async () => {
  const target = confirmDialog.reserva;
  if (!target) return;
  confirmDialog.busy = true;
  setBusy(target.id, true);

  try {
    if (confirmDialog.mode === 'cancel') {
      await reservasService.modificar(target.id, {
        estado: 'cancelada',
        version: target.version,
      });
      toast.success('Reserva cancelada', `El horario de la reserva #${target.id} quedó liberado.`);
    } else {
      await reservasService.eliminar(target.id);
      toast.success('Reserva eliminada', `Reserva #${target.id} eliminada definitivamente.`);
    }
    closeConfirm();
    await cargarReservas();
  } catch (err) {
    const parsed = formatApiError(err);
    toast.error(parsed.title, parsed.detailsList[0] || '');
    if (err?.code === 'CONFLICTO_VERSION') {
      await cargarReservas();
    }
  } finally {
    confirmDialog.busy = false;
    setBusy(target.id, false);
  }
};

const handleImportCsv = async (file) => {
  csvSubmitting.value = true;
  csvError.value = null;
  csvResult.value = null;
  try {
    const res = await reservasService.importarCsv(file);
    csvResult.value = res.data;
    if (res.data.creadas > 0) {
      toast.success('CSV procesado', `${res.data.creadas} reservas importadas.`);
      await cargarReservas();
    }
  } catch (err) {
    csvError.value = err;
  } finally {
    csvSubmitting.value = false;
  }
};

watch(
  () => route.query,
  (nextQuery) => {
    const parsed = parseQueryFilters(nextQuery);
    const changed = Object.keys(parsed).some((k) => filters[k] !== parsed[k]);
    if (changed) {
      Object.assign(filters, parsed);
      cargarReservas();
    }
  },
);

let unsubscribe = null;

onMounted(() => {
  if (salas.value.length === 0) cargarSalas();
  cargarReservas();
  unsubscribe = suscribirEventos((ev) => {
    if (ev.evento.startsWith('reserva')) {
      cargarReservas();
    }
  });
});

onUnmounted(() => {
  reservasOp.cancel();
  unsubscribe?.();
});
</script>

<template>
  <section>
    <div class="page-header">
      <div>
        <h1 class="page-title">Gestión de reservas</h1>
        <p class="page-subtitle">
          Consulta filtrada, paginación, bloqueo optimista por versión y carga masiva CSV.
        </p>
      </div>
      <div class="actions-row">
        <button type="button" class="btn btn-secondary" @click="cargarReservas">Actualizar</button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="!isOnline || salas.length === 0"
          :title="!isOnline ? 'Creación deshabilitada sin conexión' : ''"
          @click="openCreateModal"
        >
          + Nueva reserva
        </button>
      </div>
    </div>

    <ReservaFilters
      :salas="salas"
      :filters="filters"
      :disabled="false"
      @update:filters="onUpdateFilters"
      @reset="onResetFilters"
    />

    <AsyncStateView
      :status="reservasOp.status.value"
      :error="reservasOp.error.value"
      loading-text="Consultando reservas en la API..."
      empty-title="No se encontraron reservas"
      empty-description="No existen reservas para los filtros aplicados."
      @retry="cargarReservas"
    >
      <ReservaList
        :reservas="reservasOp.data.value || []"
        :busy-ids="busyIds"
        :is-online="isOnline"
        @view="(r) => router.push(`/reservas/${r.id}`)"
        @edit="openEditModal"
        @cancel="requestCancel"
        @delete="requestDelete"
      />

      <PaginationBar
        v-if="reservasOp.meta.value"
        :meta="reservasOp.meta.value"
        :disabled="reservasOp.status.value === 'loading'"
        @change-page="onChangePage"
      />

      <template #emptyAction>
        <button type="button" class="btn btn-secondary" @click="onResetFilters">
          Restablecer filtros
        </button>
        <button v-if="isOnline && salas.length" type="button" class="btn btn-primary" @click="openCreateModal">
          Crear reserva
        </button>
      </template>
    </AsyncStateView>

    <CsvImportPanel
      :export-url="exportUrl"
      :is-online="isOnline"
      :submitting="csvSubmitting"
      :result="csvResult"
      :error="csvError"
      @import-file="handleImportCsv"
    />

    <BaseModal
      :open="modalOpen"
      :title="editingReserva ? `Editar reserva #${editingReserva.id} (v${editingReserva.version})` : 'Nueva reserva'"
      @close="modalOpen = false"
    >
      <ReservaForm
        :salas="salas"
        :initial-value="editingReserva"
        :submitting="submitting"
        :server-error="formError"
        :is-online="isOnline"
        @submit="handleFormSubmit"
        @cancel="modalOpen = false"
        @reload-conflict="handleReloadConflict"
      />
    </BaseModal>

    <ConfirmDialog
      :open="confirmDialog.open"
      :title="confirmDialog.mode === 'cancel' ? 'Cancelar reserva' : 'Eliminar reserva'"
      :message="
        confirmDialog.mode === 'cancel'
          ? `¿Deseas cancelar la reserva #${confirmDialog.reserva?.id} de ${confirmDialog.reserva?.responsable}? El horario quedará libre.`
          : `¿Eliminar definitivamente la reserva #${confirmDialog.reserva?.id}? Esta acción no se puede deshacer.`
      "
      :confirm-text="confirmDialog.mode === 'cancel' ? 'Sí, cancelar horario' : 'Eliminar definitivamente'"
      :danger="confirmDialog.mode === 'delete'"
      :busy="confirmDialog.busy"
      @confirm="executeConfirm"
      @cancel="closeConfirm"
    />
  </section>
</template>
