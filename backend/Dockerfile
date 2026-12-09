FROM node:20-alpine AS base
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY knexfile.js ./
COPY src ./src
COPY scripts ./scripts

RUN addgroup -S pawconnect && adduser -S pawconnect -G pawconnect
USER pawconnect

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.SERVER_PORT || 8080) + '/api/v1/health/live').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["sh", "-c", "npx knex migrate:latest --knexfile knexfile.js && node src/server.js"]
