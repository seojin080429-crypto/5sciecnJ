# 저장소 루트에서 빌드해요 (supabase/migrations 를 같이 넣으려고). Railway 변수 RAILWAY_DOCKERFILE_PATH=railway/api/Dockerfile
FROM node:22-slim
WORKDIR /app
COPY railway/api/package.json railway/api/package-lock.json railway/api/
RUN cd railway/api && npm ci --omit=dev
COPY railway/api/*.mjs railway/api/*.sql railway/api/
COPY supabase/migrations supabase/migrations
WORKDIR /app/railway/api
CMD ["node", "server.mjs"]
