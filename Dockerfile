# --- Construction ---------------------------------------------------------
FROM node:22-bookworm-slim AS builder
WORKDIR /app
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Variables factices : uniquement pour que la compilation passe, jamais utilisées en production
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build" AUTH_SECRET="build-time-secret-not-used"
RUN npx prisma generate && npm run build

# --- Exécution ------------------------------------------------------------
FROM node:22-bookworm-slim AS runner
WORKDIR /app
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=3000 NEXT_TELEMETRY_DISABLED=1
COPY --from=builder /app ./
RUN chmod +x scripts/docker-entrypoint.sh scripts/backup-db.sh 2>/dev/null || true
EXPOSE 3000
ENTRYPOINT ["scripts/docker-entrypoint.sh"]
CMD ["npx", "next", "start", "-p", "3000"]
