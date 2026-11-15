<script setup>
import { ref, reactive, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import AsyncStateView from '@/components/common/AsyncStateView.vue';
import BaseModal from '@/components/common/BaseModal.vue';
import ConfirmDialog from '@/components/common/ConfirmDialog.vue';
import SalaList from '@/components/salas/SalaList.vue';
import SalaForm from '@/components/salas/SalaForm.vue';
import { useSalas } from '@/composables/useSalas';
import { useNetworkStatus } from '@/composables/useNetworkStatus';
import { useToast } from '@/composables/useToast';
import { formatApiError } from '@/utils/formatters';

const router = useRouter();
const { salas, status, error, cargarSalas, crearSala, actualizarSala, eliminarSala } = useSalas();
const { isOnline } = useNetworkStatus();
const toast = useToast();

const modalOpen = ref(false);
const editingSala = ref(null);
const submitting = ref(false);
const formError = ref(null);
const busyId = ref(null);

const confirmDelete = reactive({
  open: false,
  sala: null,
  busy: false,
});

const openCreate = () => {
  editingSala.value = null;
  formError.value = null;
  modalOpen.value = true;
};

const openEdit = (sala) => {
  editingSala.value = { ...sala };
  formError.value = null;
  modalOpen.value = true;
};

const handleSubmit = async (payload) => {
  submitting.value = true;
  formError.value = null;
  try {
    if (editingSala.value?.id) {
      await actualizarSala(editingSala.value.id, payload);
      toast.success('Sala actualizada', `Sala "${payload.nombre}" guardada.`);
    } else {
      await crearSala(payload);
      toast.success('Sala creada', `Sala "${payload.nombre}" registrada.`);
    }
    modalOpen.value = false;
  } catch (err) {
    formError.value = err;
  } finally {
    submitting.value = false;
  }
};

const requestDelete = (sala) => {
  confirmDelete.sala = sala;
  confirmDelete.open = true;
};

const executeDelete = async () => {
  const target = confirmDelete.sala;
  if (!target) return;
  confirmDelete.busy = true;
  busyId.value = target.id;
  try {
    await eliminarSala(target.id);
    toast.success('Sala eliminada', `La sala "${target.nombre}" fue eliminada.`);
    confirmDelete.open = false;
  } catch (err) {
    const parsed = formatApiError(err);
    toast.error(parsed.title, parsed.detailsList[0] || '');
    confirmDelete.open = false;
  } finally {
    confirmDelete.busy = false;
    busyId.value = null;
  }
};

const verReservasDeSala = (sala) => {
  router.push({ path: '/reservas', query: { salaId: String(sala.id) } });
};

onMounted(() => {
  if (status.value === 'idle') cargarSalas();
});
</script>

<template>
  <section>
    <div class="page-header">
      <div>
        <h1 class="page-title">Catálogo de salas</h1>
        <p class="page-subtitle">
          Administración de salas disponibles y capacidades máximas para reservas.
        </p>
      </div>
      <div class="actions-row">
        <button type="button" class="btn btn-secondary" @click="cargarSalas">Actualizar</button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="!isOnline"
          :title="!isOnline ? 'Creación bloqueada sin conexión' : ''"
          @click="openCreate"
        >
          + Nueva sala
        </button>
      </div>
    </div>

    <AsyncStateView
      :status="status"
      :error="error"
      loading-text="Cargando catálogo de salas..."
      empty-title="No hay salas registradas"
      empty-description="Registre la primera sala para comenzar a gestionar reservas."
      @retry="cargarSalas"
    >
      <SalaList
        :salas="salas"
        :busy-id="busyId"
        :is-online="isOnline"
        @edit="openEdit"
        @delete="requestDelete"
        @view-reservas="verReservasDeSala"
      />

      <template #emptyAction>
        <button v-if="isOnline" type="button" class="btn btn-primary" @click="openCreate">
          Crear primera sala
        </button>
      </template>
    </AsyncStateView>

    <BaseModal
      :open="modalOpen"
      :title="editingSala ? `Editar sala #${editingSala.id}` : 'Nueva sala'"
      @close="modalOpen = false"
    >
      <SalaForm
        :initial-value="editingSala"
        :submitting="submitting"
        :server-error="formError"
        :is-online="isOnline"
        @submit="handleSubmit"
        @cancel="modalOpen = false"
      />
    </BaseModal>

    <ConfirmDialog
      :open="confirmDelete.open"
      title="Eliminar sala"
      :message="`¿Deseas eliminar la sala '${confirmDelete.sala?.nombre}'? Si tiene reservas asociadas, la API rechazará la operación (409).`"
      confirm-text="Eliminar sala"
      danger
      :busy="confirmDelete.busy"
      @confirm="executeDelete"
      @cancel="confirmDelete.open = false"
    />
  </section>
</template>
