# --- Stage 1: Builder ---
FROM node:24-alpine AS builder
WORKDIR /app
RUN apk add --no-cache openssl

COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci

COPY . .
RUN npx prisma@6 generate
RUN npm run build

# --- Stage 2: Production Runner ---
FROM node:24-alpine AS runner

WORKDIR /app
RUN apk add --no-cache openssl

ENV NODE_ENV=production

COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci --omit=dev --ignore-scripts

# ก๊อปปี้ทั้ง .prisma และ @prisma จาก Stage 1 มาให้ครบ
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/dist ./dist

USER node
EXPOSE 5000

CMD ["npm", "run", "start:prod"]
