/**
 * Servicio HTTP centralizado para toda la aplicación.
 * - Valida response.ok explícitamente.
 * - Traduce el formato uniforme de errores de la API PW2 a ApiError.
 * - Soporta AbortController + timeout y utilidades contra condiciones de carrera.
 */

const resolveApiBaseUrl = (raw) => {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (cleaned.includes('reservaflow-api-ato0.onrender.com')) {
    return 'https://reservaflow-api-atc0.onrender.com';
  }
  return cleaned;
};

const BASE_URL = resolveApiBaseUrl(import.meta.env?.VITE_API_BASE_URL);

export class ApiError extends Error {
  constructor({
    status = 0,
    code = 'ERROR_DESCONOCIDO',
    message = 'Error al comunicarse con el servidor',
    details = null,
    isAborted = false,
    isTimeout = false,
    isNetworkError = false,
  }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.isAborted = isAborted;
    this.isTimeout = isTimeout;
    this.isNetworkError = isNetworkError;
    this.isOffline =
      code === 'OFFLINE_SIN_CACHE' ||
      code === 'OFFLINE_MUTACION_BLOQUEADA' ||
      (isNetworkError && typeof navigator !== 'undefined' && navigator.onLine === false);
  }
}

export const buildQueryString = (query = {}) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const str = params.toString();
  return str ? `?${str}` : '';
};

const combineSignals = (externalSignal, timeoutMs) => {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort(new DOMException('Request timeout', 'TimeoutError'));
        }, timeoutMs)
      : null;

  const cleanup = () => {
    if (timer) clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  };

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup,
  };
};

const parseResponseBody = async (response) => {
  if (response.status === 204 || response.status === 205) return null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  const text = await response.text().catch(() => '');
  return text || null;
};

export const request = async (
  path,
  { method = 'GET', query, body, headers = {}, signal, timeoutMs = 10000 } = {},
) => {
  const url = `${BASE_URL}${path}${buildQueryString(query)}`;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  let serializedBody;
  if (body !== undefined && body !== null) {
    if (isFormData) {
      serializedBody = body;
    } else {
      requestHeaders['Content-Type'] = 'application/json';
      serializedBody = JSON.stringify(body);
    }
  }

  const { signal: mergedSignal, didTimeout, cleanup } = combineSignals(signal, timeoutMs);

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: serializedBody,
      signal: mergedSignal,
    });
  } catch (err) {
    cleanup();
    if (didTimeout()) {
      throw new ApiError({
        status: 408,
        code: 'TIMEOUT',
        message: 'La petición excedió el tiempo de espera permitido.',
        isTimeout: true,
      });
    }
    if (err?.name === 'AbortError' || signal?.aborted) {
      throw new ApiError({
        status: 0,
        code: 'ABORTADO',
        message: 'La petición fue cancelada por una solicitud más reciente.',
        isAborted: true,
      });
    }
    throw new ApiError({
      status: 0,
      code:
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'OFFLINE_SIN_CACHE'
          : 'RED_NO_DISPONIBLE',
      message:
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'Sin conexión a internet.'
          : 'No se pudo conectar con la API. Verifique que el servidor esté en ejecución.',
      isNetworkError: true,
    });
  }

  cleanup();

  const payload = await parseResponseBody(response);

  // Validación explícita de response.ok requerida para todo acceso HTTP.
  if (!response.ok) {
    const apiErr = payload && typeof payload === 'object' ? payload.error : null;
    throw new ApiError({
      status: apiErr?.status ?? response.status,
      code: apiErr?.code || `HTTP_${response.status}`,
      message: apiErr?.message || `Error HTTP ${response.status} (${response.statusText || 'Fallo en la solicitud'})`,
      details: apiErr?.details ?? null,
    });
  }

  const fromCache = response.headers.get('X-From-Cache') === 'true';
  const cachedAt = response.headers.get('X-Cached-At') || null;

  if (payload && typeof payload === 'object' && 'data' in payload) {
    return {
      data: payload.data,
      meta: payload.meta ?? null,
      fromCache,
      cachedAt,
    };
  }

  return {
    data: payload,
    meta: null,
    fromCache,
    cachedAt,
  };
};

export const buildApiUrl = (path, query) => `${BASE_URL}${path}${buildQueryString(query)}`;

/**
 * Gestor "latest-only": cancela la petición anterior en curso mediante AbortController
 * y asigna un identificador secuencial para evitar condiciones de carrera si varias
 * peticiones se disparan rápido (filtros, búsquedas, cambios de página o navegación).
 */
export const createLatestRequest = () => {
  let activeController = null;
  let seq = 0;

  const abort = () => {
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
  };

  const run = async (executor) => {
    abort();
    const controller = new AbortController();
    activeController = controller;
    const mySeq = ++seq;

    try {
      const result = await executor(controller.signal);
      if (mySeq !== seq) {
        return { stale: true, result: null };
      }
      if (activeController === controller) {
        activeController = null;
      }
      return { stale: false, result };
    } catch (error) {
      if (activeController === controller) {
        activeController = null;
      }
      if (error?.isAborted || mySeq !== seq) {
        return { stale: true, result: null };
      }
      throw error;
    }
  };

  return { run, abort };
};
