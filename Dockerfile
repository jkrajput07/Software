FROM node:22-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ENV OPSVAULT_HTTPS=true
RUN npm run build

FROM node:22-slim AS runner

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-pip ca-certificates \
  && pip3 install --no-cache-dir --break-system-packages "psycopg[binary]" \
  && apt-get clean \
  && rm -rf /var/lib/apt/lists/*

ENV NEXT_TELEMETRY_DISABLED=1
ENV VAULT_PYTHON=/usr/bin/python3
ENV OPSVAULT_HTTPS=true
ENV PORT=3100

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm install --no-save tsx typescript
ENV NODE_ENV=production

COPY --from=builder --chown=node:node /app/.next-prod ./.next-prod
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/next.config.ts ./next.config.ts
COPY --from=builder --chown=node:node /app/src/db ./src/db

USER node
EXPOSE 3100

CMD ["sh", "-c", "./node_modules/.bin/tsx src/db/migrate.ts && ./node_modules/.bin/next start -H 0.0.0.0 -p ${PORT:-3100}"]
