# API Fastify cho nền tảng chạy container (Northflank). Render không dùng file này.
# Build context là thư mục gốc repo:
#   docker build -f apps/api/Dockerfile -t aih-api .
FROM node:22.22.0-slim

WORKDIR /app

RUN npm install --global pnpm@10.28.0

# Cài dependency trước khi copy mã nguồn để tận dụng cache khi lockfile không đổi.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
RUN pnpm install --frozen-lockfile --prod --filter "@aih/api..."

COPY packages packages
COPY apps/api apps/api

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

USER node
WORKDIR /app/apps/api

# Chạy thẳng tsx (không qua pnpm) để tiến trình nhận được SIGTERM khi nền tảng dừng container.
CMD ["node_modules/.bin/tsx", "src/server.ts"]
