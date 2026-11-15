import { describe, it, expect, vi, afterEach } from 'vitest';
import { request, ApiError, createLatestRequest, buildQueryString } from '@/services/httpClient';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('httpClient', () => {
  it('construye query string ignorando parámetros vacíos', () => {
    expect(buildQueryString({ salaId: 1, estado: '', desde: null, pagina: 2 })).toBe('?salaId=1&pagina=2');
    expect(buildQueryString({})).toBe('');
  });

  it('valida response.ok y extrae data + meta + cabeceras de caché SW', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [{ id: 1, nombre: 'Sala Andes' }],
          meta: { pagina: 1, total: 1 },
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-From-Cache': 'true',
            'X-Cached-At': '2026-11-15T10:00:00.000Z',
          },
        },
      ),
    );

    const res = await request('/api/salas');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.data).toEqual([{ id: 1, nombre: 'Sala Andes' }]);
    expect(res.meta).toEqual({ pagina: 1, total: 1 });
    expect(res.fromCache).toBe(true);
    expect(res.cachedAt).toBe('2026-11-15T10:00:00.000Z');
  });

  it('lanza ApiError tipado cuando response.ok es false usando formato uniforme PW2', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            status: 409,
            code: 'RESERVA_SOLAPADA',
            message: 'La sala ya está reservada en ese horario',
            details: { conflictos: [{ id: 5, responsable: 'Ana' }] },
          },
        }),
        {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    await expect(request('/api/reservas', { method: 'POST', body: {} })).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'RESERVA_SOLAPADA',
      details: { conflictos: [{ id: 5, responsable: 'Ana' }] },
    });
  });

  it('maneja 204 No Content sin fallar al parsear JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    const res = await request('/api/reservas/1', { method: 'DELETE' });
    expect(res.data).toBeNull();
  });

  it('no fuerza Content-Type application/json cuando el cuerpo es FormData', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: { creadas: 1 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const formData = new FormData();
    formData.append('archivo', new Blob(['a,b'], { type: 'text/csv' }), 'test.csv');
    await request('/api/reservas/importar', { method: 'POST', body: formData });

    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers['Content-Type']).toBeUndefined();
  });

  it('evita condiciones de carrera cancelando la petición previa con AbortController', async () => {
    const latest = createLatestRequest();
    const signals = [];

    const p1 = latest.run(
      (signal) =>
        new Promise((resolve, reject) => {
          signals.push(signal);
          signal.addEventListener('abort', () => {
            reject(new ApiError({ code: 'ABORTADO', message: 'abort', isAborted: true }));
          });
          setTimeout(() => resolve('primera'), 50);
        }),
    );

    const p2 = latest.run(async (signal) => {
      signals.push(signal);
      return 'segunda';
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
    expect(r1).toEqual({ stale: true, result: null });
    expect(r2).toEqual({ stale: false, result: 'segunda' });
  });
});
