FROM node:22-slim

ENV DEBIAN_FRONTEND=noninteractive \
    NODE_OPTIONS="--max-old-space-size=320" \
    PORT=3000

ARG BGUTIL_VERSION=2.0.2

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      ffmpeg \
      fontconfig \
      fonts-beng \
      fonts-noto-color-emoji \
      fonts-noto-core \
      git \
      python3 \
      python3-pip \
    && fc-cache -fv \
    && rm -rf /var/lib/apt/lists/*

# Install latest yt-dlp with default extras and matching bgutil plugin version
RUN python3 -m pip install --no-cache-dir --break-system-packages -U "yt-dlp[default]" \
    && python3 -m pip install --no-cache-dir --break-system-packages "bgutil-ytdlp-pot-provider==${BGUTIL_VERSION}"

# Build matching bgutil PO token provider at /opt/bgutil/build/main.js
# Note: --include=dev ensures TypeScript (tsc) is installed before compiling
RUN git clone --depth 1 --single-branch --branch "${BGUTIL_VERSION}" \
      https://github.com/Brainicism/bgutil-ytdlp-pot-provider.git /tmp/bgutil-repo \
    && mv /tmp/bgutil-repo/server /opt/bgutil \
    && rm -rf /tmp/bgutil-repo \
    && cd /opt/bgutil \
    && npm ci --include=dev --no-audit --no-fund \
    && ./node_modules/.bin/tsc \
    && npm prune --omit=dev \
    && npm cache clean --force \
    && test -f /opt/bgutil/build/main.js

ENV NODE_ENV=production

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund \
    && npm cache clean --force

COPY . .

# Keep a copy of data/cookie.js outside /app/data so mounting a Render
# persistent disk at /app/data never hides data/cookie.js
RUN mkdir -p /opt/app-defaults /app/data \
    && cp -f /app/data/cookie.js /opt/app-defaults/cookie.js

EXPOSE 3000

CMD ["sh", "-c", "mkdir -p /app/data && cp -f /opt/app-defaults/cookie.js /app/data/cookie.js && exec node server.js"]
