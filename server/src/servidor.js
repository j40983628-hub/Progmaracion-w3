'use strict';

const http = require('node:http');
const { Server } = require('socket.io');
const { crearApp, construirOpcionesCors } = require('./app');
const { crearNotificador, configurarSocket } = require('./realtime/notificador');

/** Ensambla servidor HTTP + Socket.IO + Express sobre un store dado. */
const crearServidor = ({
  store,
  logger = console,
  corsOrigin = '*',
  permitirLocalhost = process.env.NODE_ENV !== 'production',
  modoAlmacenamiento,
  trustProxy = false,
  forceHttps = false,
  logFormat = 'dev',
}) => {
  const io = new Server({ cors: construirOpcionesCors(corsOrigin, { permitirLocalhost }) });
  configurarSocket(io, logger);
  const app = crearApp({
    store,
    notificador: crearNotificador(io),
    logger,
    corsOrigin,
    permitirLocalhost,
    modoAlmacenamiento,
    trustProxy,
    forceHttps,
    logFormat,
  });
  const servidor = http.createServer(app);
  io.attach(servidor);
  return { servidor, io, app };
};

module.exports = { crearServidor };

