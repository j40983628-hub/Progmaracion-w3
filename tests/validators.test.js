import { describe, it, expect } from 'vitest';
import { validarSalaCliente, validarReservaCliente } from '@/utils/validators';

describe('validators', () => {
  it('valida una sala correcta y normaliza campos', () => {
    const res = validarSalaCliente({
      nombre: '  Sala Norte ',
      capacidad: '20',
      ubicacion: '   ',
    });
    expect(res.ok).toBe(true);
    expect(res.datos).toEqual({
      nombre: 'Sala Norte',
      capacidad: 20,
      ubicacion: null,
    });
  });

  it('rechaza sala con nombre corto o capacidad inválida', () => {
    const res = validarSalaCliente({ nombre: 'A', capacidad: 0, ubicacion: '' });
    expect(res.ok).toBe(false);
    expect(res.errores.nombre).toBeTruthy();
    expect(res.errores.capacidad).toBeTruthy();
  });

  it('rechaza reserva cuyo fin sea anterior o igual al inicio, o mayor a 12h', () => {
    const rangoInverso = validarReservaCliente({
      salaId: 1,
      responsable: 'Ana Pérez',
      inicio: '2026-11-15T10:00',
      fin: '2026-11-15T09:00',
      asistentes: 3,
    });
    expect(rangoInverso.ok).toBe(false);
    expect(rangoInverso.errores.fin).toMatch(/posterior/i);

    const muyLarga = validarReservaCliente({
      salaId: 1,
      responsable: 'Ana Pérez',
      inicio: '2026-11-15T08:00',
      fin: '2026-11-15T21:00',
      asistentes: 3,
    });
    expect(muyLarga.ok).toBe(false);
    expect(muyLarga.errores.fin).toMatch(/12 horas/i);
  });

  it('rechaza asistentes por encima de la capacidad de la sala seleccionada', () => {
    const res = validarReservaCliente(
      {
        salaId: 1,
        responsable: 'Ana Pérez',
        inicio: '2026-11-15T09:00',
        fin: '2026-11-15T10:00',
        asistentes: 15,
      },
      { salaSeleccionada: { id: 1, nombre: 'Sala Andes', capacidad: 10 } },
    );
    expect(res.ok).toBe(false);
    expect(res.errores.asistentes).toContain('10 personas');
  });

  it('rechaza fechas inexistentes en el calendario o con formato no canónico', () => {
    const fechaImposible = validarReservaCliente({
      salaId: 1,
      responsable: 'Ana Pérez',
      inicio: '2026-02-30T09:00',
      fin: '2026-02-30T10:00',
      asistentes: 3,
    });
    expect(fechaImposible.ok).toBe(false);
    expect(fechaImposible.errores.inicio).toMatch(/inválido/i);
    expect(fechaImposible.errores.fin).toMatch(/inválido/i);
  });
});
