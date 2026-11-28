# Dockerfile de producción para la API (Render / Railway / Fly.io)
FROM node:20-alpine

WORKDIR /app

# Instalar únicamente dependencias de producción
COPY server/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copiar código fuente del servidor
COPY server/ ./

# Ejecutar con usuario sin privilegios (seguridad en contenedor)
USER node

ENV NODE_ENV=production
ENV HOST=0.0.0.0
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=4s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT:-3000}/health || exit 1

CMD ["node", "index.js"]
