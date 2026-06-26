# ---------- Build stage ----------
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY tsconfig.json ./
COPY config ./config
COPY modules ./modules
COPY seed ./seed
COPY shared ./shared
COPY app.ts server.ts ./
RUN npm run build

# ---------- Runtime stage ----------
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm install --omit=dev
COPY --from=build /app/dist ./dist
# keep seed available so we can run it with ts-node if needed in dev images
EXPOSE 4000
CMD ["node", "dist/server.js"]
