FROM node:20-alpine AS deps
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-alpine AS build
# Do NOT build in /app: Next.js 14 mis-detects client/server module layers when
# the project root is literally /app, which breaks prerendering
# ("useLanguage must be used inside <LanguageProvider>").
WORKDIR /build
COPY --from=deps /build/node_modules ./node_modules
COPY . .
# Only used by next.config.mjs rewrites (nginx sends /api straight to the
# API in production); baked in at build time.
ARG BACKEND_URL=http://api:8000
ARG NEXT_PUBLIC_API_BASE=/api
ENV BACKEND_URL=$BACKEND_URL NEXT_PUBLIC_API_BASE=$NEXT_PUBLIC_API_BASE \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:20-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /build/.next/standalone ./
COPY --from=build --chown=app:app /build/.next/static ./.next/static
COPY --from=build --chown=app:app /build/public ./public
USER app
EXPOSE 3000
CMD ["node", "server.js"]
