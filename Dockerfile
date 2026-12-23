# One image with the API and the web app together, for hosting on a single address.
# docker-compose.yml does not use this; it runs them as separate containers.
FROM node:22-slim AS web
WORKDIR /web
COPY client/package*.json ./
RUN npm ci
COPY client/ .
RUN npm run build

FROM node:22-slim
ENV NODE_ENV=production WEB_DIR=/app/public
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/src ./src
COPY --from=web /web/dist ./public
USER node
EXPOSE 4000
CMD ["node", "src/supervisor.js"]
