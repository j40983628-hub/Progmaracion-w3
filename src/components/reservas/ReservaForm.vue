<script setup>
import { reactive, ref, watch, computed } from 'vue';
import { defaultReservationRange, toDatetimeLocal, formatApiError } from '@/utils/formatters';
import { validarReservaCliente } from '@/utils/validators';

const props = defineProps({
  salas: {
    type: Array,
    required: true,
  },
  initialValue: {
    type: Object,
    default: null,
  },
  submitting: {
    type: Boolean,
    default: false,
  },
  serverError: {
    type: Object,
    default: null,
  },
  isOnline: {
    type: Boolean,
    default: true,
  },
});

const emit = defineEmits(['submit', 'cancel', 'reload-conflict']);

const form = reactive({
  salaId: '',
  responsable: '',
  motivo: '',
  inicio: '',
  fin: '',
  asistentes: 2,
  estado: 'confirmada',
  version: 1,
});

const fieldErrors = ref({});

const esEdicion = computed(() => Boolean(props.initialValue?.id));

const salaSeleccionada = computed(() =>
  props.salas.find((s) => Number(s.id) === Number(form.salaId)) || null,
);

const parsedServerError = computed(() =>
  props.serverError ? formatApiError(props.serverError) : null,
);

const isVersionConflict = computed(
  () => props.serverError?.code === 'CONFLICTO_VERSION' && esEdicion.value,
);

watch(
  () => props.initialValue,
  (val) => {
    fieldErrors.value = {};
    if (val) {
      form.salaId = String(val.salaId);
      form.responsable = val.responsable || '';
      form.motivo = val.motivo || '';
      form.inicio = toDatetimeLocal(val.inicio);
      form.fin = toDatetimeLocal(val.fin);
      form.asistentes = val.asistentes ?? 1;
      form.estado = val.estado || 'confirmada';
      form.version = val.version ?? 1;
    } else {
      const { inicio, fin } = defaultReservationRange();
      form.salaId = props.salas[0] ? String(props.salas[0].id) : '';
      form.responsable = '';
      form.motivo = '';
      form.inicio = inicio;
      form.fin = fin;
      form.asistentes = 2;
      form.estado = 'confirmada';
      form.version = 1;
    }
  },
  { immediate: true },
);

const onSubmit = () => {
  const validacion = validarReservaCliente(form, {
    salaSeleccionada: salaSeleccionada.value,
    esEdicion: esEdicion.value,
  });
  fieldErrors.value = validacion.errores;
  if (!validacion.ok) return;
  emit('submit', validacion.datos);
};
</script>

<template>
  <form class="form-grid" novalidate @submit.prevent="onSubmit">
    <div v-if="parsedServerError" class="alert-box alert-error" role="alert">
      <strong>{{ parsedServerError.title }}</strong>
      <ul v-if="parsedServerError.detailsList.length" class="err-list">
        <li v-for="item in parsedServerError.detailsList" :key="item">{{ item }}</li>
      </ul>
      <div v-if="isVersionConflict" class="conflict-reload">
        <button
          type="button"
          class="btn btn-sm btn-secondary"
          @click="$emit('reload-conflict', initialValue.id)"
        >
          Recargar versión actual
        </button>
      </div>
    </div>

    <div class="form-grid-2">
      <div class="field">
        <label class="field-label" for="res-sala">Sala *</label>
        <select
          id="res-sala"
          v-model="form.salaId"
          class="select"
          :class="{ 'input-invalid': fieldErrors.salaId }"
          required
        >
          <option value="">Seleccione una sala...</option>
          <option v-for="sala in salas" :key="sala.id" :value="String(sala.id)">
            {{ sala.nombre }} (Cap. {{ sala.capacidad }})
          </option>
        </select>
        <span v-if="fieldErrors.salaId" class="field-error">{{ fieldErrors.salaId }}</span>
      </div>

      <div class="field">
        <label class="field-label" for="res-asistentes">Asistentes *</label>
        <input
          id="res-asistentes"
          v-model.number="form.asistentes"
          type="number"
          class="input"
          :class="{ 'input-invalid': fieldErrors.asistentes }"
          min="1"
          max="1000"
          required
        />
        <span v-if="salaSeleccionada" class="field-hint">
          Capacidad máxima de la sala: {{ salaSeleccionada.capacidad }} personas
        </span>
        <span v-if="fieldErrors.asistentes" class="field-error">{{ fieldErrors.asistentes }}</span>
      </div>
    </div>

    <div class="field">
      <label class="field-label" for="res-responsable">Responsable *</label>
      <input
        id="res-responsable"
        v-model="form.responsable"
        type="text"
        class="input"
        :class="{ 'input-invalid': fieldErrors.responsable }"
        placeholder="Nombre completo del responsable"
        maxlength="100"
        required
      />
      <span v-if="fieldErrors.responsable" class="field-error">{{ fieldErrors.responsable }}</span>
    </div>

    <div class="field">
      <label class="field-label" for="res-motivo">Motivo / Descripción</label>
      <input
        id="res-motivo"
        v-model="form.motivo"
        type="text"
        class="input"
        :class="{ 'input-invalid': fieldErrors.motivo }"
        placeholder="Ej. Planificación de sprint o capacitación"
        maxlength="255"
      />
      <span v-if="fieldErrors.motivo" class="field-error">{{ fieldErrors.motivo }}</span>
    </div>

    <div class="form-grid-2">
      <div class="field">
        <label class="field-label" for="res-inicio">Inicio *</label>
        <input
          id="res-inicio"
          v-model="form.inicio"
          type="datetime-local"
          class="input"
          :class="{ 'input-invalid': fieldErrors.inicio }"
          required
        />
        <span v-if="fieldErrors.inicio" class="field-error">{{ fieldErrors.inicio }}</span>
      </div>

      <div class="field">
        <label class="field-label" for="res-fin">Fin *</label>
        <input
          id="res-fin"
          v-model="form.fin"
          type="datetime-local"
          class="input"
          :class="{ 'input-invalid': fieldErrors.fin }"
          required
        />
        <span v-if="fieldErrors.fin" class="field-error">{{ fieldErrors.fin }}</span>
      </div>
    </div>

    <div v-if="esEdicion" class="form-grid-2">
      <div class="field">
        <label class="field-label" for="res-estado">Estado</label>
        <select id="res-estado" v-model="form.estado" class="select">
          <option value="confirmada">Confirmada</option>
          <option value="cancelada">Cancelada</option>
        </select>
      </div>
      <div class="field">
        <span class="field-label">Control de concurrencia</span>
        <span class="field-hint">Versión bloqueada optimista: v{{ form.version }}</span>
      </div>
    </div>

    <div class="form-footer">
      <button type="button" class="btn btn-secondary" :disabled="submitting" @click="$emit('cancel')">
        Cancelar
      </button>
      <button type="submit" class="btn btn-primary" :disabled="submitting || !isOnline">
        {{ submitting ? 'Guardando...' : esEdicion ? 'Guardar cambios' : 'Crear reserva' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.err-list {
  margin: 0.4rem 0 0;
  padding-left: 1.2rem;
}

.conflict-reload {
  margin-top: 0.6rem;
}

.form-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 0.5rem;
}
</style>
