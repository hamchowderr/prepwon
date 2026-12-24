# Prepwon server: the Mastra build of apps/server. Build from the repo root:
#   docker build -f apps/server/Dockerfile .
FROM node:22-slim AS build
WORKDIR /repo
COPY . .
RUN npm ci
ENV MASTRA_TELEMETRY_DISABLED=1
RUN npm run build -w @prepwon/server

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production \
    MASTRA_TELEMETRY_DISABLED=1 \
    PORT=4111 \
    HOST=0.0.0.0 \
    PREPWON_CONTROL_DB_URL=file:/data/control.db \
    PREPWON_DATA_DIR=/data/orgs \
    PREPWON_MASTRA_DB_URL=file:/data/mastra.db
# The build output carries its own node_modules, installed for this platform.
COPY --from=build /repo/apps/server/.mastra/output ./
COPY apps/server/start.sh /start.sh
VOLUME /data
EXPOSE 4111
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:'+(process.env.PORT||4111)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Gives /data to the user `node`, then runs the server as that user.
ENTRYPOINT ["sh", "/start.sh"]
CMD ["node", "index.mjs"]
