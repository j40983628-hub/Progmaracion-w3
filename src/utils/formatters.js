import { ApiError } from '@/services/httpClient';

export const formatDateTime = (iso) => {
  if (!iso) return '—';
  const [datePart, timePart] = String(iso).split('T');
  if (!timePart) return String(iso);
  const [year, month, day] = datePart.split('-');
  return `${day}/${month}/${year} ${timePart.slice(0, 5)}`;
};

export const formatTimeOnly = (iso) => {
  if (!iso) return '';
  const [, timePart] = String(iso).split('T');
  return timePart ? timePart.slice(0, 5) : '';
};

export const toDatetimeLocal = (iso) => (iso ? String(iso).slice(0, 16) : '');

export const defaultReservationRange = () => {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);

  const end = new Date(start.getTime());
  end.setHours(end.getHours() + 1);

  const localIso = (d) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

  return {
    inicio: localIso(start),
    fin: localIso(end),
  };
};

export const formatDuration = (inicio, fin) => {
  if (!inicio || !fin) return '';
  const startMs = Date.parse(inicio);
  const endMs = Date.parse(fin);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return '';
  const totalMin = Math.round((endMs - startMs) / 60_000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
};

/**
 * Convierte errores de la API PW2 en mensajes claros para el usuario.
 * Devuelve { title, detailsList }.
 */
export const formatApiError = (error) => {
  if (!(error instanceof ApiError)) {
    return {
      title: error?.message || 'Error inesperado en la aplicación',
      detailsList: [],
    };
  }

  const { code, message, details } = error;

  if (code === 'RESERVA_SOLAPADA' && details?.conflictos?.length) {
    return {
      title: 'Conflicto de horario: la sala ya está ocupada en ese rango.',
      detailsList: details.conflictos.map(
        (c) =>
          `Reserva #${c.id} por ${c.responsable} (${formatDateTime(c.inicio)} → ${formatTimeOnly(c.fin)})`,
      ),
    };
  }

  if (code === 'CAPACIDAD_EXCEDIDA' && details) {
    return {
      title: `Capacidad excedida: la sala admite máximo ${details.capacidad} personas (solicitadas: ${details.asistentes}).`,
      detailsList: [],
    };
  }

  if (code === 'CONFLICTO_VERSION') {
    return {
      title: 'Conflicto de edición (bloqueo optimista): otro usuario modificó esta reserva.',
      detailsList: details
        ? [`Versión enviada: v${details.versionEnviada} · Versión actual: v${details.versionActual}`]
        : ['Recargue los datos actuales antes de volver a guardar.'],
    };
  }

  if (code === 'RECURSO_REFERENCIADO') {
    return {
      title: 'No es posible eliminar la sala porque tiene reservas asociadas.',
      detailsList: ['Elimine o reasigne primero sus reservas.'],
    };
  }

  if (code === 'SALA_DUPLICADA') {
    return {
      title: 'Ya existe una sala registrada con ese nombre.',
      detailsList: [],
    };
  }

  if (code === 'VALIDACION' && Array.isArray(details)) {
    return {
      title: message || 'Revise los campos del formulario:',
      detailsList: details.map((d) => `${d.campo}: ${d.mensaje}`),
    };
  }

  return {
    title: message || 'No se pudo completar la operación.',
    detailsList: [],
  };
};
