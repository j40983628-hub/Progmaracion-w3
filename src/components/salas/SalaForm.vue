<script setup>
import { reactive, ref, watch, computed } from 'vue';
import { validarSalaCliente } from '@/utils/validators';
import { formatApiError } from '@/utils/formatters';

const props = defineProps({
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

const emit = defineEmits(['submit', 'cancel']);

const form = reactive({
  nombre: '',
  capacidad: 10,
  ubicacion: '',
});

const fieldErrors = ref({});

watch(
  () => props.initialValue,
  (val) => {
    fieldErrors.value = {};
    if (val) {
      form.nombre = val.nombre || '';
      form.capacidad = val.capacidad ?? 10;
      form.ubicacion = val.ubicacion || '';
    } else {
      form.nombre = '';
      form.capacidad = 10;
      form.ubicacion = '';
    }
  },
  { immediate: true },
);

const parsedServerError = computed(() =>
  props.serverError ? formatApiError(props.serverError) : null,
);

const onSubmit = () => {
  const validacion = validarSalaCliente(form);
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
    </div>

    <div class="field">
      <label class="field-label" for="sala-nombre">Nombre de la sala *</label>
      <input
        id="sala-nombre"
        v-model="form.nombre"
        type="text"
        class="input"
        :class="{ 'input-invalid': fieldErrors.nombre }"
        placeholder="Ej. Sala Innovación"
        maxlength="100"
        required
      />
      <span v-if="fieldErrors.nombre" class="field-error">{{ fieldErrors.nombre }}</span>
    </div>

    <div class="field">
      <label class="field-label" for="sala-capacidad">Capacidad (personas) *</label>
      <input
        id="sala-capacidad"
        v-model.number="form.capacidad"
        type="number"
        class="input"
        :class="{ 'input-invalid': fieldErrors.capacidad }"
        min="1"
        max="1000"
        required
      />
      <span v-if="fieldErrors.capacidad" class="field-error">{{ fieldErrors.capacidad }}</span>
    </div>

    <div class="field">
      <label class="field-label" for="sala-ubicacion">Ubicación</label>
      <input
        id="sala-ubicacion"
        v-model="form.ubicacion"
        type="text"
        class="input"
        :class="{ 'input-invalid': fieldErrors.ubicacion }"
        placeholder="Ej. Bloque B - Piso 2"
        maxlength="150"
      />
      <span v-if="fieldErrors.ubicacion" class="field-error">{{ fieldErrors.ubicacion }}</span>
    </div>

    <div class="form-footer">
      <button type="button" class="btn btn-secondary" :disabled="submitting" @click="$emit('cancel')">
        Cancelar
      </button>
      <button type="submit" class="btn btn-primary" :disabled="submitting || !isOnline">
        {{ submitting ? 'Guardando...' : initialValue ? 'Actualizar sala' : 'Crear sala' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.err-list {
  margin: 0.4rem 0 0;
  padding-left: 1.2rem;
}

.form-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 0.4rem;
}
</style>
