FROM oven/bun:1.3.14-slim

WORKDIR /app

COPY backend/package.json backend/bun.lock ./backend/
RUN cd backend && bun install --frozen-lockfile --production

COPY shared ./shared
COPY backend/tsconfig.json ./backend/tsconfig.json
COPY backend/src ./backend/src

RUN mkdir -p /app/data && chown -R bun:bun /app

WORKDIR /app/backend

ENV NODE_ENV=production
ENV PORT=3000
ENV DATABASE_PATH=/app/data/fastnextjs.sqlite

USER bun

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:3000/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["bun", "src/server.ts"]
