<script setup>
defineProps({
  salas: {
    type: Array,
    required: true,
  },
  busyId: {
    type: Number,
    default: null,
  },
  isOnline: {
    type: Boolean,
    default: true,
  },
});

defineEmits(['edit', 'delete', 'view-reservas']);
</script>

<template>
  <div class="salas-grid">
    <article v-for="sala in salas" :key="sala.id" class="card sala-card">
      <div class="sala-card-top">
        <div>
          <span class="sala-id">Sala #{{ sala.id }}</span>
          <h3 class="sala-name">{{ sala.nombre }}</h3>
        </div>
        <span class="badge badge-neutral">{{ sala.capacidad }} personas</span>
      </div>

      <p class="sala-location">
        {{ sala.ubicacion || 'Ubicación no especificada' }}
      </p>

      <div class="sala-actions">
        <button type="button" class="btn btn-sm btn-secondary" @click="$emit('view-reservas', sala)">
          Ver reservas
        </button>
        <button
          type="button"
          class="btn btn-sm btn-secondary"
          :disabled="!isOnline || busyId === sala.id"
          :title="!isOnline ? 'Disponible solo con conexión' : 'Editar sala'"
          @click="$emit('edit', sala)"
        >
          Editar
        </button>
        <button
          type="button"
          class="btn btn-sm btn-outline-danger"
          :disabled="!isOnline || busyId === sala.id"
          :title="!isOnline ? 'Disponible solo con conexión' : 'Eliminar sala'"
          @click="$emit('delete', sala)"
        >
          {{ busyId === sala.id ? 'Eliminando...' : 'Eliminar' }}
        </button>
      </div>
    </article>
  </div>
</template>

<style scoped>
.salas-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 1rem;
}

.sala-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.85rem;
}

.sala-card-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
}

.sala-id {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--ink-light);
}

.sala-name {
  margin: 0.15rem 0 0;
  font-size: 1.1rem;
  font-weight: 700;
}

.sala-location {
  margin: 0;
  color: var(--ink-muted);
  font-size: 0.875rem;
}

.sala-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  padding-top: 0.65rem;
  border-top: 1px solid var(--border);
}
</style>
