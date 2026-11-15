<script setup>
import { formatDateTime } from '@/utils/formatters';

defineProps({
  isOnline: {
    type: Boolean,
    required: true,
  },
  servingFromCache: {
    type: Boolean,
    default: false,
  },
  lastCachedAt: {
    type: String,
    default: null,
  },
  swUpdateAvailable: {
    type: Boolean,
    default: false,
  },
});

defineEmits(['apply-update']);
</script>

<template>
  <div v-if="!isOnline || servingFromCache || swUpdateAvailable" class="banner-stack">
    <div v-if="!isOnline || servingFromCache" class="banner banner-offline" role="status">
      <div class="container banner-inner">
        <div>
          <strong>Modo sin conexión (solo lectura):</strong>
          <span v-if="!isOnline">
            Se muestran los últimos datos guardados en caché local. Las operaciones de creación, edición y eliminación están bloqueadas por seguridad.
          </span>
          <span v-else>
            Respuesta servida desde caché del Service Worker.
          </span>
          <span v-if="lastCachedAt" class="banner-meta">
            (Copia guardada: {{ formatDateTime(lastCachedAt) }})
          </span>
        </div>
      </div>
    </div>

    <div v-if="swUpdateAvailable" class="banner banner-update" role="status">
      <div class="container banner-inner">
        <span>Hay una nueva versión de la aplicación lista para activarse.</span>
        <button type="button" class="btn btn-sm btn-primary" @click="$emit('apply-update')">
          Actualizar ahora
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.banner-stack {
  display: flex;
  flex-direction: column;
}

.banner {
  padding: 0.6rem 0;
  font-size: 0.85rem;
  border-bottom: 1px solid;
}

.banner-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.banner-offline {
  background: var(--warning-soft);
  border-color: #fcd34d;
  color: #78350f;
}

.banner-update {
  background: var(--info-soft);
  border-color: #7dd3fc;
  color: #0c4a6e;
}

.banner-meta {
  margin-left: 0.35rem;
  font-size: 0.78rem;
  opacity: 0.85;
}
</style>
