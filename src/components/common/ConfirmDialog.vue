<script setup>
import BaseModal from './BaseModal.vue';

defineProps({
  open: {
    type: Boolean,
    required: true,
  },
  title: {
    type: String,
    default: 'Confirmar acción',
  },
  message: {
    type: String,
    required: true,
  },
  confirmText: {
    type: String,
    default: 'Confirmar',
  },
  cancelText: {
    type: String,
    default: 'Cancelar',
  },
  danger: {
    type: Boolean,
    default: false,
  },
  busy: {
    type: Boolean,
    default: false,
  },
});

defineEmits(['confirm', 'cancel']);
</script>

<template>
  <BaseModal :open="open" :title="title" max-width="440px" @close="$emit('cancel')">
    <p class="confirm-msg">{{ message }}</p>
    <div class="confirm-actions">
      <button type="button" class="btn btn-secondary" :disabled="busy" @click="$emit('cancel')">
        {{ cancelText }}
      </button>
      <button
        type="button"
        class="btn"
        :class="danger ? 'btn-danger' : 'btn-primary'"
        :disabled="busy"
        @click="$emit('confirm')"
      >
        {{ busy ? 'Procesando...' : confirmText }}
      </button>
    </div>
  </BaseModal>
</template>

<style scoped>
.confirm-msg {
  margin: 0 0 1.25rem;
  color: var(--ink-muted);
  font-size: 0.95rem;
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
}
</style>
