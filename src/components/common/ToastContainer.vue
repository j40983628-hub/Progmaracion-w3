<script setup>
import { useToast } from '@/composables/useToast';

const { toasts, dismiss } = useToast();
</script>

<template>
  <aside class="toast-stack" aria-live="polite" aria-label="Notificaciones">
    <div v-for="toast in toasts" :key="toast.id" class="toast-item" :class="`toast-${toast.variant}`">
      <div class="toast-content">
        <strong class="toast-title">{{ toast.title }}</strong>
        <p v-if="toast.description" class="toast-desc">{{ toast.description }}</p>
      </div>
      <button type="button" class="toast-close" aria-label="Cerrar notificación" @click="dismiss(toast.id)">
        ✕
      </button>
    </div>
  </aside>
</template>

<style scoped>
.toast-stack {
  position: fixed;
  right: 1rem;
  bottom: 1rem;
  z-index: 80;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  width: min(360px, calc(100vw - 2rem));
}

.toast-item {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.8rem 0.95rem;
  border-radius: var(--radius-sm);
  border: 1px solid;
  box-shadow: var(--shadow-md);
  background: var(--surface);
}

.toast-success {
  border-color: #6ee7b7;
  background: #ecfdf5;
  color: #064e3b;
}

.toast-error {
  border-color: #fca5a5;
  background: #fef2f2;
  color: #7f1d1d;
}

.toast-warning {
  border-color: #fcd34d;
  background: #fffbeb;
  color: #78350f;
}

.toast-info {
  border-color: #7dd3fc;
  background: #f0f9ff;
  color: #0c4a6e;
}

.toast-title {
  display: block;
  font-size: 0.875rem;
}

.toast-desc {
  margin: 0.2rem 0 0;
  font-size: 0.8rem;
  opacity: 0.9;
}

.toast-close {
  background: transparent;
  border: none;
  color: inherit;
  cursor: pointer;
  padding: 0.1rem 0.25rem;
  font-size: 0.85rem;
}
</style>
