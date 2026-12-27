FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Better Auth refuses to load without a secret; this one never reaches the final image's environment.
RUN BETTER_AUTH_SECRET=build-time-placeholder-not-used-at-runtime npm run build

FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 UPLOAD_DIR=/data/uploads
RUN mkdir -p /data/uploads && chown node:node /data/uploads
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# The id of "node": Kubernetes can only check runAsNonRoot on a number.
USER 1000
VOLUME /data/uploads
EXPOSE 3000
CMD ["node", "server.js"]
