# Learning Hub LMS — production image.
# Zero runtime dependencies: nothing is installed with npm, so devDependencies
# (Playwright, ADR-0001) can never reach this image.
# Pinned for reproducible rebuilds (verified on Docker Hub 2026-11-30). Bump deliberately,
# e.g. via Dependabot (package-ecosystem: docker).
FROM node:22.23.5-alpine3.24

ENV NODE_ENV=production \
    PORT=3000 \
    LMS_DB=/app/data/data.db

WORKDIR /app

# Application code stays root-owned (read-only for the runtime user).
COPY package.json ./
COPY server/ ./server/
COPY public/ ./public/
COPY scripts/ ./scripts/

# State directories are created and chowned in the image so that named volumes
# mounted on them inherit node:node ownership on first use.
RUN mkdir -p /app/data /app/uploads \
 && chown node:node /app/data /app/uploads \
 && chmod 0755 /app/scripts/*.sh

VOLUME ["/app/data", "/app/uploads"]

USER node
EXPOSE 3000

# Uses Node's built-in fetch rather than busybox wget. Honours $PORT.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

CMD ["node", "--disable-warning=ExperimentalWarning", "server/server.js"]
