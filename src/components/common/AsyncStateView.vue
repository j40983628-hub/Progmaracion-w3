<script setup>
import { computed } from 'vue';
import { formatApiError } from '@/utils/formatters';

const props = defineProps({
  status: {
    type: String,
    required: true, // 'idle' | 'loading' | 'success' | 'empty' | 'error'
  },
  error: {
    type: Object,
    default: null,
  },
  loadingText: {
    type: String,
    default: 'Cargando información...',
  },
  emptyTitle: {
    type: String,
    default: 'No hay registros disponibles',
  },
  emptyDescription: {
    type: String,
    default: 'Ajuste los filtros o cree un nuevo elemento.',
  },
  skeletonRows: {
    type: Number,
    default: 4,
  },
});

defineEmits(['retry']);

const parsedError = computed(() => formatApiError(props.error));
</script>

<template>
  <div v-if="status === 'loading' || status === 'idle'" class="state-box" aria-busy="true">
    <p class="state-loading-label">{{ loadingText }}</p>
    <div class="skeleton-stack">
      <div v-for="n in skeletonRows" :key="n" class="skeleton-row">
        <div class="skeleton-line" style="width: 30%" />
        <div class="skeleton-line" style="width: 65%" />
      </div>
    </div>
  </div>

  <div v-else-if="status === 'error'" class="state-box state-error" role="alert">
    <div class="state-badge">
      {{ error?.code || 'ERROR' }}
      <span v-if="error?.status"> · HTTP {{ error.status }}</span>
    </div>
    <h3 class="state-title">{{ parsedError.title }}</h3>
    <ul v-if="parsedError.detailsList.length" class="state-details">
      <li v-for="item in parsedError.detailsList" :key="item">{{ item }}</li>
    </ul>
    <div class="state-actions">
      <button type="button" class="btn btn-primary" @click="$emit('retry')">Reintentar</button>
    </div>
  </div>

  <div v-else-if="status === 'empty'" class="state-box state-empty">
    <h3 class="state-title">{{ emptyTitle }}</h3>
    <p class="state-desc">{{ emptyDescription }}</p>
    <div v-if="$slots.emptyAction" class="state-actions">
      <slot name="emptyAction" />
    </div>
  </div>

  <div v-else>
    <slot />
  </div>
</template>

<style scoped>
.state-box {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 2rem 1.5rem;
}

.state-loading-label {
  margin: 0 0 1rem;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--ink-muted);
}

.skeleton-stack {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.skeleton-row {
  display: flex;
  gap: 1rem;
}

.state-empty,
.state-error {
  text-align: center;
}

.state-error {
  border-color: #fca5a5;
  background: #fef2f2;
}

.state-badge {
  display: inline-block;
  margin-bottom: 0.5rem;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  background: #fee2e2;
  color: #991b1b;
  font-size: 0.75rem;
  font-weight: 700;
}

.state-title {
  margin: 0 0 0.4rem;
  font-size: 1.05rem;
  color: var(--ink);
}

.state-desc {
  margin: 0;
  color: var(--ink-muted);
  font-size: 0.9rem;
}

.state-details {
  margin: 0.5rem auto 0;
  padding-left: 1.2rem;
  max-width: 520px;
  text-align: left;
  font-size: 0.85rem;
  color: #7f1d1d;
}

.state-actions {
  margin-top: 1.15rem;
  display: flex;
  justify-content: center;
  gap: 0.5rem;
}
</style>
