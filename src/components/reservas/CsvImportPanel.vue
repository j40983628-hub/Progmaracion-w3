<script setup>
import { ref, computed } from 'vue';
import { formatApiError } from '@/utils/formatters';

const props = defineProps({
  exportUrl: {
    type: String,
    required: true,
  },
  isOnline: {
    type: Boolean,
    default: true,
  },
  submitting: {
    type: Boolean,
    default: false,
  },
  result: {
    type: Object,
    default: null,
  },
  error: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(['import-file']);

const selectedFile = ref(null);
const localError = ref('');

const parsedError = computed(() => (props.error ? formatApiError(props.error) : null));

const onFileChange = (event) => {
  localError.value = '';
  const file = event.target.files?.[0] || null;
  if (file && !file.name.toLowerCase().endsWith('.csv')) {
    localError.value = 'Seleccione un archivo con extensión .csv.';
    selectedFile.value = null;
    return;
  }
  selectedFile.value = file;
};

const onSubmit = () => {
  if (!selectedFile.value) {
    localError.value = 'Adjunte primero un archivo .csv para importar.';
    return;
  }
  emit('import-file', selectedFile.value);
};
</script>

<template>
  <section class="card csv-panel">
    <div class="csv-header">
      <div>
        <h3 class="csv-title">Exportación e importación CSV</h3>
        <p class="csv-desc">
          Descargue las reservas filtradas o importe lotes desde un archivo CSV (máx. 1 MB).
        </p>
      </div>

      <a
        v-if="isOnline"
        :href="exportUrl"
        download="reservas.csv"
        class="btn btn-secondary"
      >
        Exportar CSV filtrado
      </a>
      <button v-else type="button" class="btn btn-secondary" disabled title="Requiere conexión">
        Exportar CSV (offline)
      </button>
    </div>

    <form class="csv-form" @submit.prevent="onSubmit">
      <div class="field csv-file-field">
        <label class="field-label" for="archivo-csv">Importar archivo CSV</label>
        <input
          id="archivo-csv"
          type="file"
          accept=".csv,text/csv"
          class="input"
          :disabled="!isOnline || submitting"
          @change="onFileChange"
        />
        <span class="field-hint">Columnas esperadas: salaId, responsable, motivo, inicio, fin, asistentes</span>
        <span v-if="localError" class="field-error">{{ localError }}</span>
      </div>

      <button type="submit" class="btn btn-primary" :disabled="!isOnline || submitting">
        {{ submitting ? 'Importando...' : 'Importar CSV' }}
      </button>
    </form>

    <div v-if="parsedError" class="alert-box alert-error csv-feedback" role="alert">
      <strong>{{ parsedError.title }}</strong>
    </div>

    <div v-if="result" class="alert-box alert-info csv-feedback" role="status">
      <strong>
        Importación completada: {{ result.creadas }} creadas, {{ result.fallidas }} con error (de {{ result.total }} filas).
      </strong>
      <ul v-if="result.errores?.length" class="csv-errors">
        <li v-for="err in result.errores" :key="`${err.fila}-${err.code}`">
          Fila {{ err.fila }} ({{ err.code }}): {{ err.message }}
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.csv-panel {
  margin-top: 1.25rem;
}

.csv-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.csv-title {
  margin: 0;
  font-size: 1rem;
}

.csv-desc {
  margin: 0.2rem 0 0;
  color: var(--ink-muted);
  font-size: 0.85rem;
}

.csv-form {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: flex-end;
}

.csv-file-field {
  flex: 1 1 280px;
}

.csv-feedback {
  margin-top: 0.9rem;
}

.csv-errors {
  margin: 0.4rem 0 0;
  padding-left: 1.2rem;
  font-size: 0.82rem;
}
</style>
