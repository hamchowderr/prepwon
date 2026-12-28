# Prepwon server: the Mastra build of apps/server. Build from the repo root:
#   docker build -f apps/server/Dockerfile .
FROM node:22-slim AS build
WORKDIR /repo
COPY . .
RUN npm ci
ENV MASTRA_TELEMETRY_DISABLED=1
# The build's own install ignores parts of our lockfile, so it is skipped and the
# server runs on the locked packages, laid out as they are in this repo.
RUN MASTRA_BUILD_SKIP_INSTALL=1 npm run build -w @prepwon/server
RUN npm ci --omit=dev -w @prepwon/server && mkdir -p apps/server/node_modules
# Fails the build when the server needs a package its package.json does not list.
RUN cd apps/server/.mastra/output && node --input-type=module -e "import fs from 'node:fs'; for (const d of Object.keys(JSON.parse(fs.readFileSync('package.json')).dependencies)) import.meta.resolve(d)"

FROM node:22-slim
WORKDIR /app/apps/server/.mastra/output
ENV NODE_ENV=production \
    MASTRA_TELEMETRY_DISABLED=1 \
    PORT=4111 \
    HOST=0.0.0.0 \
    PREPWON_CONTROL_DB_URL=file:/data/control.db \
    PREPWON_DATA_DIR=/data/orgs \
    PREPWON_MASTRA_DB_URL=file:/data/mastra.db
COPY --from=build /repo/node_modules /app/node_modules
COPY --from=build /repo/apps/server/node_modules /app/apps/server/node_modules
COPY --from=build /repo/apps/server/.mastra/output ./
COPY apps/server/start.sh /start.sh
VOLUME /data
EXPOSE 4111
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:'+(process.env.PORT||4111)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Gives /data to the user `node`, then runs the server as that user.
ENTRYPOINT ["sh", "/start.sh"]
CMD ["node", "index.mjs"]
