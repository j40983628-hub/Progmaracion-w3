<script setup>
const props = defineProps({
  salas: {
    type: Array,
    required: true,
  },
  filters: {
    type: Object,
    required: true, // { salaId, estado, desde, hasta, limite }
  },
  disabled: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['update:filters', 'reset']);

const updateField = (key, value) => {
  emit('update:filters', {
    ...props.filters,
    [key]: value,
    pagina: 1,
  });
};
</script>

<template>
  <form class="card filters-card" @submit.prevent>
    <div class="filters-grid">
      <div class="field">
        <label class="field-label" for="filtro-sala">Sala</label>
        <select
          id="filtro-sala"
          class="select"
          :value="filters.salaId"
          :disabled="disabled"
          @change="updateField('salaId', $event.target.value)"
        >
          <option value="">Todas las salas</option>
          <option v-for="sala in salas" :key="sala.id" :value="String(sala.id)">
            {{ sala.nombre }} (Cap. {{ sala.capacidad }})
          </option>
        </select>
      </div>

      <div class="field">
        <label class="field-label" for="filtro-estado">Estado</label>
        <select
          id="filtro-estado"
          class="select"
          :value="filters.estado"
          :disabled="disabled"
          @change="updateField('estado', $event.target.value)"
        >
          <option value="">Todos</option>
          <option value="confirmada">Confirmada</option>
          <option value="cancelada">Cancelada</option>
        </select>
      </div>

      <div class="field">
        <label class="field-label" for="filtro-desde">Desde</label>
        <input
          id="filtro-desde"
          type="datetime-local"
          class="input"
          :value="filters.desde"
          :disabled="disabled"
          @change="updateField('desde', $event.target.value)"
        />
      </div>

      <div class="field">
        <label class="field-label" for="filtro-hasta">Hasta</label>
        <input
          id="filtro-hasta"
          type="datetime-local"
          class="input"
          :value="filters.hasta"
          :disabled="disabled"
          @change="updateField('hasta', $event.target.value)"
        />
      </div>

      <div class="field">
        <label class="field-label" for="filtro-limite">Por página</label>
        <select
          id="filtro-limite"
          class="select"
          :value="String(filters.limite)"
          :disabled="disabled"
          @change="updateField('limite', Number($event.target.value))"
        >
          <option value="5">5</option>
          <option value="10">10</option>
          <option value="20">20</option>
          <option value="50">50</option>
        </select>
      </div>

      <div class="filters-reset">
        <button type="button" class="btn btn-secondary" :disabled="disabled" @click="$emit('reset')">
          Limpiar filtros
        </button>
      </div>
    </div>
  </form>
</template>

<style scoped>
.filters-card {
  margin-bottom: 1rem;
}

.filters-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 0.85rem;
  align-items: end;
}

.filters-reset {
  display: flex;
  align-items: flex-end;
}
</style>
