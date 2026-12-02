# App Liderman — imagen única: API + SOC web + app celular (PWA)
FROM node:22-slim AS web
WORKDIR /app/soc-dashboard
COPY soc-dashboard/package*.json ./
RUN npm ci
COPY soc-dashboard/ ./
RUN npx vite build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 STATIC_DIR=/app/soc-dashboard/dist
COPY server/package*.json server/
RUN cd server && npm ci --omit=dev
COPY server/ server/
# The server seeds demo data from the frontend's seed file.
COPY soc-dashboard/src/store/seed.ts soc-dashboard/src/store/seed.ts
COPY --from=web /app/soc-dashboard/dist soc-dashboard/dist
EXPOSE 8080
USER node
WORKDIR /app/server
CMD ["npx", "tsx", "src/index.ts"]
