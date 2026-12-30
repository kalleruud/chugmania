FROM oven/bun:1.5.0-slim AS builder
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
ARG VITE_VERSION
ENV VITE_VERSION=$VITE_VERSION
RUN bun run build

FROM oven/bun:1.5.0-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY --from=builder /app/dist ./dist
COPY drizzle ./drizzle
RUN mkdir -p data && chown nobody:nogroup data

USER nobody:nogroup
ARG VITE_VERSION
ENV VITE_VERSION=$VITE_VERSION
VOLUME ["/app/data"]
EXPOSE 6996

CMD ["bun", "run", "start"]
