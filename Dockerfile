FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip git ca-certificates curl build-essential \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json .npmrc ./
# @whiskeysockets/baileys (peer jimp@^1) bentrok dengan jimp@0.22 pada optionalDependencies -> npm install biasa gagal ERESOLVE.
# Coba normal dulu; bila gagal ulangi dengan --legacy-peer-deps.
RUN npm install --no-audit --no-fund || npm install --no-audit --no-fund --legacy-peer-deps
COPY . .
VOLUME ["/app/session", "/app/data", "/app/pengguna", "/app/models", "/app/logs"]
CMD ["node", "index.js"]
