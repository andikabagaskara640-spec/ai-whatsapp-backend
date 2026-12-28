FROM node:20-slim

# Install ffmpeg untuk convert audio MP3 → OGG/Opus (diperlukan untuk voice note WhatsApp)
RUN apt-get update && apt-get install -y \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies dulu (layer cache lebih efisien)
COPY package.json package-lock.json* ./
RUN npm install --production

# Copy source code
COPY . .

# Jangan copy file sensitif dan session WhatsApp
# (sudah dihandle di .dockerignore)

EXPOSE 3000

CMD ["node", "src/index.js"]
