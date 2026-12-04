# API GATEWAY. Contexte de build : le dossier microservice/ (voir docker-compose.yml).
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY shared ./shared
COPY gateway ./gateway
USER node
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8000/health/live > /dev/null || exit 1
CMD ["node", "gateway/src/server.ts"]
