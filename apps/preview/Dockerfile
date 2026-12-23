# The preview: the real web app and API server on made-up data. Build from the repository root:
#   docker build -f apps/preview/Dockerfile -t prepwon-preview .
#   docker run -p 3000:3000 -e PUBLIC_URL=https://preview.example.com -e PREVIEW_KEY=... prepwon-preview
# It needs no volume, no keys and no outside service: every start begins with fresh example data.

FROM node:22-slim AS build
WORKDIR /repo
COPY . .
RUN npm ci --no-audit --no-fund
ENV NEXT_TELEMETRY_DISABLED=1 PREPWON_FAKE_VOICE=1
RUN npm run build -w @prepwon/web && npm run build:preview -w @prepwon/preview

FROM node:22-slim
# The example data lives in memory (/dev/shm): it is thrown away on each start, and
# filling it makes about 1,500 synced writes, which take over a minute on a server disk.
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    TMPDIR=/dev/shm \
    PREVIEW_WEB_DIR=/app/apps/web
WORKDIR /app
# The web app's standalone output carries the node_modules both need (libSQL).
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /repo/apps/web/public ./apps/web/public
COPY --from=build /repo/apps/preview/dist ./apps/preview
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=40s CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/preview/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/preview/main.mjs"]
