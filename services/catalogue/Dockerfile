# Node 24 runs the TypeScript files directly: no build step.
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /service
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
USER node
CMD ["node", "src/serveur.ts"]
