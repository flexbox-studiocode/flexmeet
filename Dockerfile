# syntax=docker/dockerfile:1

# FlexMeet production image.
#
# Deliberate trade-off: the runtime image keeps node_modules so the same image
# can run migrations (`npm run db:migrate`) and seeding (`npm run db:seed`) as a
# one-off task. Slightly larger image, much simpler operations.
# ponytail: switch to a standalone runner + separate migrator stage if image
# size ever becomes the bottleneck.

ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci

FROM node:${NODE_VERSION}-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* values are inlined into the client + middleware bundles at build
# time. Declared as ARGs so Coolify can pass them via --build-arg (values are
# public by definition; server secrets are injected only at runtime).
ARG NEXT_PUBLIC_USE_MOCK_API=false
ARG NEXT_PUBLIC_API_BASE_URL=/api
ARG NEXT_PUBLIC_DEFAULT_TIMEZONE=Asia/Jakarta
ENV NEXT_PUBLIC_USE_MOCK_API=${NEXT_PUBLIC_USE_MOCK_API} \
    NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL} \
    NEXT_PUBLIC_DEFAULT_TIMEZONE=${NEXT_PUBLIC_DEFAULT_TIMEZONE}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Build does not need a live database: getDb() is lazy and auth resolves a
# placeholder secret at compile time. Real values are injected at runtime.
RUN npm run build

FROM node:${NODE_VERSION}-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup -S nodejs -g 1001 && adduser -S nextjs -u 1001

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/package-lock.json ./package-lock.json
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/src/lib/db ./src/lib/db
COPY --from=builder /app/drizzle.config.ts ./drizzle.config.ts
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/tsconfig.json ./tsconfig.json

# Private evidence storage. Mount a volume here in production.
RUN mkdir -p /app/.data/evidence && chown -R nextjs:nodejs /app/.data

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1 || exit 1

CMD ["npm", "run", "start"]
