# 저장소 루트에서 빌드해요 (루트의 index.html 을 같이 넣으려고). Railway 변수 RAILWAY_DOCKERFILE_PATH=report-server/Dockerfile
FROM node:22-slim
WORKDIR /app
COPY index.html index.html
COPY report-server/server.mjs report-server/server.mjs
WORKDIR /app/report-server
ENV PORT=8080
CMD ["node", "server.mjs"]
