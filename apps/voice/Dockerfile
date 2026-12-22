# Prepwon voice worker: plays the owner on practice calls. Build from the repo root:
#   docker build -f apps/voice/Dockerfile .
# It connects out to LiveKit and the API server, so no port is published.
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
COPY . .
RUN npm ci --omit=dev -w @prepwon/voice
ENV NODE_ENV=production
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD node -e "fetch('http://localhost:8081/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/voice/src/worker.ts", "start"]
