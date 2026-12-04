# Contexte de build : la racine du dépôt (workspaces npm).
FROM node:22-alpine
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json tsconfig.json ./
COPY apps/catalogue/package.json apps/catalogue/package.json
COPY packages/contracts packages/contracts
RUN npm ci --workspace @reservio/catalogue --include-workspace-root=false

COPY apps/catalogue apps/catalogue
RUN npm run build --workspace @reservio/catalogue

ENV NODE_ENV=production
EXPOSE 3002
USER node
CMD ["npm", "run", "start", "--workspace", "@reservio/catalogue"]
