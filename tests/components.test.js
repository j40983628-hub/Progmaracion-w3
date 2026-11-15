import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import AsyncStateView from '@/components/common/AsyncStateView.vue';
import ReservaList from '@/components/reservas/ReservaList.vue';
import ReservaForm from '@/components/reservas/ReservaForm.vue';
import { ApiError } from '@/services/httpClient';

describe('Componentes Vue 3', () => {
  it('AsyncStateView renderiza estados loading, empty, error (con reintento) y success', async () => {
    const wrapper = mount(AsyncStateView, {
      props: { status: 'loading', loadingText: 'Cargando pruebas...' },
      slots: { default: '<div class="contenido-ok">Listo</div>' },
    });
    expect(wrapper.text()).toContain('Cargando pruebas...');
    expect(wrapper.find('.contenido-ok').exists()).toBe(false);

    await wrapper.setProps({ status: 'empty', emptyTitle: 'Sin datos' });
    expect(wrapper.text()).toContain('Sin datos');

    await wrapper.setProps({
      status: 'error',
      error: new ApiError({ status: 503, code: 'OFFLINE_SIN_CACHE', message: 'Sin conexión' }),
    });
    expect(wrapper.text()).toContain('OFFLINE_SIN_CACHE');
    await wrapper.find('button').trigger('click');
    expect(wrapper.emitted('retry')).toHaveLength(1);

    await wrapper.setProps({ status: 'success' });
    expect(wrapper.find('.contenido-ok').exists()).toBe(true);
  });

  it('ReservaList emite eventos y deshabilita mutaciones en modo offline', async () => {
    const reservas = [
      {
        id: 7,
        salaId: 1,
        salaNombre: 'Sala Andes',
        responsable: 'Ana Pérez',
        motivo: 'Sprint',
        inicio: '2026-11-15T09:00:00',
        fin: '2026-11-15T10:00:00',
        asistentes: 5,
        estado: 'confirmada',
        version: 2,
      },
    ];

    const wrapper = mount(ReservaList, {
      props: { reservas, isOnline: true, busyIds: [] },
    });

    const buttons = wrapper.findAll('button');
    const cancelBtn = buttons.find((b) => b.text().includes('Cancelar'));
    expect(cancelBtn.attributes('disabled')).toBeUndefined();
    await cancelBtn.trigger('click');
    expect(wrapper.emitted('cancel')[0]).toEqual([reservas[0]]);

    await wrapper.setProps({ isOnline: false });
    expect(cancelBtn.attributes('disabled')).toBeDefined();
  });

  it('ReservaForm emite payload válido y muestra conflictos del servidor', async () => {
    const salas = [{ id: 1, nombre: 'Sala Andes', capacidad: 10 }];
    const wrapper = mount(ReservaForm, {
      props: { salas, isOnline: true, submitting: false },
    });

    await wrapper.find('#res-responsable').setValue('Carlos Méndez');
    await wrapper.find('#res-motivo').setValue('Revisión');
    await wrapper.find('#res-asistentes').setValue(4);
    await wrapper.find('#res-inicio').setValue('2026-11-15T09:00');
    await wrapper.find('#res-fin').setValue('2026-11-15T10:30');
    await wrapper.find('form').trigger('submit');

    const submitted = wrapper.emitted('submit');
    expect(submitted).toHaveLength(1);
    expect(submitted[0][0]).toMatchObject({
      salaId: 1,
      responsable: 'Carlos Méndez',
      motivo: 'Revisión',
      asistentes: 4,
    });

    await wrapper.setProps({
      serverError: new ApiError({
        status: 409,
        code: 'RESERVA_SOLAPADA',
        message: 'La sala ya está reservada en ese horario',
        details: { conflictos: [{ id: 9, responsable: 'Luis', inicio: '2026-11-15T09:00:00', fin: '2026-11-15T10:00:00' }] },
      }),
    });
    expect(wrapper.text()).toContain('Conflicto de horario');
    expect(wrapper.text()).toContain('Luis');
  });
});
