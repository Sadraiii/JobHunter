# Production image: web app + background worker in one process.
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM deps AS build
COPY . .
RUN npx next build

FROM base AS run
ENV NODE_ENV=production PORT=3000 STORAGE_DIR=/data/storage
COPY --from=build /app ./
RUN mkdir -p /data/storage && chown -R node:node /data /app
USER node
EXPOSE 3000
# Apply database migrations, register sources, then start.
CMD ["sh", "-c", "npx prisma migrate deploy && npx tsx prisma/seed.ts && npx next start"]
