# Prepwon web app (site, sign-in and /app). Build from the repository root:
#   docker build -f apps/web/Dockerfile -t prepwon-web .
# Run with a volume for the databases:
#   docker run -p 3000:3000 -v prepwon-data:/data \
#     -e BETTER_AUTH_SECRET=... -e PUBLIC_URL=https://app.example.com -e TOSEND_API_KEY=... -e MAIL_FROM=... prepwon-web

FROM node:22-slim AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY packages/auth/package.json packages/auth/
COPY packages/crm/package.json packages/crm/
COPY packages/db/package.json packages/db/
COPY packages/models/package.json packages/models/
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY tsconfig.base.json turbo.json ./
COPY packages packages
COPY apps/web apps/web
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @prepwon/web

FROM node:22-slim AS run
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    PREPWON_CONTROL_DB_URL=file:/data/control.db \
    PREPWON_DATA_DIR=/data/orgs
WORKDIR /app
# next build's standalone output keeps the monorepo layout: the server is apps/web/server.js.
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
RUN mkdir -p /data/orgs && chown -R node:node /data
VOLUME /data
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
