# Build stage
FROM node:22-trixie-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --include=dev

COPY . .

RUN npm run lint && npm test && npm run build

RUN mkdir -p /tmp/trispa-runtime


# Minimal production runtime
FROM gcr.io/distroless/nodejs22-debian13:nonroot AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder --chown=1000:1000 /app/node_modules ./node_modules
COPY --from=builder --chown=1000:1000 /app/dist ./dist
COPY --from=builder --chown=1000:1000 /app/package.json ./
COPY --from=builder --chown=1000:1000 /app/server.ts ./
COPY --from=builder --chown=1000:1000 /app/tsconfig.json ./
COPY --from=builder --chown=1000:1000 /tmp/trispa-runtime /app/.runtime/

USER 1000:1000

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["--import", "tsx", "server.ts"]