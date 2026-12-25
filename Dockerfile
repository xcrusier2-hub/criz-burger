# QUEEN BURGER production image: Node.js order server + website + SQLite on a persistent disk.
# Build:  docker build -t queen-burger .
# Run:    docker run -d -p 4173:4173 -v queen-data:/data \
#           -e ADMIN_PASSWORD='<strong password>' -e WHATSAPP_NUMBER=251976101058 queen-burger
# On a platform, set the same environment variables and mount a persistent disk at /data.

FROM node:24-alpine

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4173 \
    DATA_DIR=/data \
    TRUST_PROXY=1

WORKDIR /app

# No npm packages are needed; the server uses Node built-ins only.
COPY package.json package-lock.json ./
COPY server ./server
COPY public ./public

# Private runtime data (SQLite database and uploaded promo videos) lives here.
RUN mkdir -p /data && chown -R node:node /data /app
USER node
VOLUME ["/data"]

EXPOSE 4173

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4173) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/server.mjs"]
