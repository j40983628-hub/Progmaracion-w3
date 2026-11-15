<script setup>
defineProps({
  meta: {
    type: Object,
    required: true, // { pagina, limite, total, totalPaginas }
  },
  disabled: {
    type: Boolean,
    default: false,
  },
});

defineEmits(['change-page']);
</script>

<template>
  <nav v-if="meta && meta.total > 0" class="pagination-bar" aria-label="Paginación de resultados">
    <span class="pagination-info">
      Mostrando página <strong>{{ meta.pagina }}</strong> de
      <strong>{{ Math.max(meta.totalPaginas, 1) }}</strong> ·
      {{ meta.total }} {{ meta.total === 1 ? 'registro' : 'registros' }}
    </span>

    <div class="pagination-controls">
      <button
        type="button"
        class="btn btn-sm btn-secondary"
        :disabled="disabled || meta.pagina <= 1"
        @click="$emit('change-page', meta.pagina - 1)"
      >
        ← Anterior
      </button>
      <button
        type="button"
        class="btn btn-sm btn-secondary"
        :disabled="disabled || meta.pagina >= meta.totalPaginas"
        @click="$emit('change-page', meta.pagina + 1)"
      >
        Siguiente →
      </button>
    </div>
  </nav>
</template>

<style scoped>
.pagination-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: 1rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border);
}

.pagination-info {
  font-size: 0.85rem;
  color: var(--ink-muted);
}

.pagination-controls {
  display: flex;
  gap: 0.45rem;
}
</style>
