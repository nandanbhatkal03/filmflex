# FilmFlex API. Build from the repository root: docker build -f backend/Dockerfile backend
FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Production dependencies only (pino-pretty, eslint and the test tools stay out).
RUN npm ci --omit=dev && npm cache clean --force

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json server.js index.js seedData.js ./
COPY src ./src
COPY scripts ./scripts
USER node
EXPOSE 5000
# Liveness: the process answers. Readiness (database) is /api/health/ready.
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health/live').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.js"]
