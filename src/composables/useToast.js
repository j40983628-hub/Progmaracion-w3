import { ref, readonly } from 'vue';

const toasts = ref([]);
let nextId = 1;

export const useToast = () => {
  const dismiss = (id) => {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  };

  const push = ({ title, description = '', variant = 'success', duration = 4500 }) => {
    const id = nextId++;
    toasts.value = [...toasts.value, { id, title, description, variant }];
    if (duration > 0) {
      setTimeout(() => dismiss(id), duration);
    }
    return id;
  };

  return {
    toasts: readonly(toasts),
    push,
    dismiss,
    success: (title, description = '') => push({ title, description, variant: 'success' }),
    error: (title, description = '') => push({ title, description, variant: 'error', duration: 6500 }),
    warning: (title, description = '') => push({ title, description, variant: 'warning', duration: 5500 }),
    info: (title, description = '') => push({ title, description, variant: 'info' }),
  };
};
