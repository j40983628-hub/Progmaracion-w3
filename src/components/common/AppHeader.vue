<script setup>
defineProps({
  isOnline: {
    type: Boolean,
    required: true,
  },
  apiHealth: {
    type: String,
    default: 'unknown', // 'ok' | 'degraded' | 'offline' | 'unknown'
  },
  canInstall: {
    type: Boolean,
    default: false,
  },
  isStandalone: {
    type: Boolean,
    default: false,
  },
});

defineEmits(['install', 'refresh-health']);
</script>

<template>
  <header class="top-header">
    <div class="container header-inner">
      <div class="brand-group">
        <RouterLink to="/" class="brand-link">
          <span class="brand-logo" aria-hidden="true">RF</span>
          <span>
            <strong class="brand-name">ReservaFlow</strong>
            <small class="brand-tag">Gestión de Salas · PW2 API</small>
          </span>
        </RouterLink>
      </div>

      <nav class="main-nav" aria-label="Navegación principal">
        <RouterLink to="/" class="nav-link" exact-active-class="nav-active">Panel</RouterLink>
        <RouterLink to="/reservas" class="nav-link" active-class="nav-active">Reservas</RouterLink>
        <RouterLink to="/salas" class="nav-link" active-class="nav-active">Salas</RouterLink>
      </nav>

      <div class="header-status">
        <button
          type="button"
          class="status-pill"
          :class="isOnline ? 'pill-online' : 'pill-offline'"
          :title="apiHealth === 'ok' ? 'API y BD operativas' : 'Verificar estado de la API'"
          @click="$emit('refresh-health')"
        >
          <span class="dot" />
          <span v-if="!isOnline">Sin red</span>
          <span v-else-if="apiHealth === 'ok'">API en línea</span>
          <span v-else-if="apiHealth === 'degraded'">API degradada</span>
          <span v-else-if="apiHealth === 'offline'">API sin respuesta</span>
          <span v-else>Verificando API</span>
        </button>

        <button
          v-if="canInstall && !isStandalone"
          type="button"
          class="btn btn-sm btn-primary"
          @click="$emit('install')"
        >
          Instalar App
        </button>
        <span v-else-if="isStandalone" class="badge badge-neutral">Modo PWA</span>
      </div>
    </div>
  </header>
</template>

<style scoped>
.top-header {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 30;
}

.header-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.25rem;
  min-height: 64px;
  padding-top: 0.5rem;
  padding-bottom: 0.5rem;
}

.brand-link {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  color: var(--ink);
  text-decoration: none;
}

.brand-logo {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: linear-gradient(135deg, #0f766e, #0f172a);
  color: #ffffff;
  font-weight: 800;
  font-size: 0.9rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.brand-name {
  display: block;
  font-size: 1rem;
  line-height: 1.15;
}

.brand-tag {
  display: block;
  font-size: 0.72rem;
  color: var(--ink-light);
}

.main-nav {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.nav-link {
  padding: 0.42rem 0.85rem;
  border-radius: var(--radius-sm);
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--ink-muted);
  transition: background-color 0.15s, color 0.15s;
}

.nav-link:hover {
  background: var(--surface-subtle);
  color: var(--ink);
  text-decoration: none;
}

.nav-active {
  background: var(--brand-soft);
  color: var(--brand-ink);
}

.header-status {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface-subtle);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}

.pill-online {
  color: #065f46;
  background: #ecfdf5;
  border-color: #a7f3d0;
}

.pill-offline {
  color: #92400e;
  background: var(--warning-soft);
  border-color: #fcd34d;
}
</style>
