const MAX_DURATION_MS = 12 * 60 * 60 * 1000;
const FECHA_HORA_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

const parsearFechaHoraCanonica = (texto) => {
  if (typeof texto !== 'string') return null;
  const m = FECHA_HORA_RE.exec(texto.trim());
  if (!m) return null;
  const [anioStr, mesStr, diaStr, horaStr, minStr, segStr = '00'] = m.slice(1);
  const [anio, mes, dia, hora, minuto, segundo] = [
    +anioStr,
    +mesStr,
    +diaStr,
    +horaStr,
    +minStr,
    +segStr,
  ];
  const ms = Date.UTC(anio, mes - 1, dia, hora, minuto, segundo);
  const d = new Date(ms);
  if (
    d.getUTCFullYear() !== anio ||
    d.getUTCMonth() !== mes - 1 ||
    d.getUTCDate() !== dia ||
    d.getUTCHours() !== hora ||
    d.getUTCMinutes() !== minuto ||
    d.getUTCSeconds() !== segundo
  ) {
    return null;
  }
  return ms;
};

export const validarSalaCliente = ({ nombre, capacidad, ubicacion }) => {
  const errores = {};
  const nombreLimpio = typeof nombre === 'string' ? nombre.trim() : '';

  if (nombreLimpio.length < 2 || nombreLimpio.length > 100) {
    errores.nombre = 'El nombre debe tener entre 2 y 100 caracteres.';
  }

  const capNum = Number(capacidad);
  if (!Number.isInteger(capNum) || capNum < 1 || capNum > 1000) {
    errores.capacidad = 'La capacidad debe ser un entero entre 1 y 1000.';
  }

  const ubicacionLimpia = typeof ubicacion === 'string' ? ubicacion.trim() : '';
  if (ubicacionLimpia.length > 150) {
    errores.ubicacion = 'La ubicación no puede superar los 150 caracteres.';
  }

  return {
    ok: Object.keys(errores).length === 0,
    errores,
    datos: {
      nombre: nombreLimpio,
      capacidad: capNum,
      ubicacion: ubicacionLimpia || null,
    },
  };
};

export const validarReservaCliente = (
  { salaId, responsable, motivo, inicio, fin, asistentes, estado, version },
  { salaSeleccionada = null, esEdicion = false } = {},
) => {
  const errores = {};

  const salaNum = Number(salaId);
  if (!Number.isInteger(salaNum) || salaNum < 1) {
    errores.salaId = 'Seleccione una sala válida.';
  }

  const respLimpio = typeof responsable === 'string' ? responsable.trim() : '';
  if (respLimpio.length < 3 || respLimpio.length > 100) {
    errores.responsable = 'El responsable debe tener entre 3 y 100 caracteres.';
  }

  const motivoLimpio = typeof motivo === 'string' ? motivo.trim() : '';
  if (motivoLimpio.length > 255) {
    errores.motivo = 'El motivo no puede superar los 255 caracteres.';
  }

  if (!inicio) {
    errores.inicio = 'Indique la fecha y hora de inicio.';
  }
  if (!fin) {
    errores.fin = 'Indique la fecha y hora de fin.';
  }

  if (inicio && fin) {
    const inicioMs = parsearFechaHoraCanonica(inicio);
    const finMs = parsearFechaHoraCanonica(fin);
    if (inicioMs === null) {
      errores.inicio = 'Formato de fecha y hora inválido (YYYY-MM-DDTHH:mm).';
    }
    if (finMs === null) {
      errores.fin = 'Formato de fecha y hora inválido (YYYY-MM-DDTHH:mm).';
    } else if (inicioMs !== null && finMs <= inicioMs) {
      errores.fin = 'La fecha de fin debe ser posterior al inicio.';
    } else if (inicioMs !== null && finMs - inicioMs > MAX_DURATION_MS) {
      errores.fin = 'La reserva no puede durar más de 12 horas.';
    }
  }

  const asistNum = Number(asistentes);
  if (!Number.isInteger(asistNum) || asistNum < 1 || asistNum > 1000) {
    errores.asistentes = 'Debe ser un entero entre 1 y 1000.';
  } else if (salaSeleccionada && asistNum > salaSeleccionada.capacidad) {
    errores.asistentes = `Supera la capacidad de "${salaSeleccionada.nombre}" (${salaSeleccionada.capacidad} personas).`;
  }

  const payload = {
    salaId: salaNum,
    responsable: respLimpio,
    motivo: motivoLimpio || null,
    inicio,
    fin,
    asistentes: asistNum,
  };

  if (esEdicion) {
    payload.estado = estado || 'confirmada';
    payload.version = Number(version);
  }

  return {
    ok: Object.keys(errores).length === 0,
    errores,
    datos: payload,
  };
};
