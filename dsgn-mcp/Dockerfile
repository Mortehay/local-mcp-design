FROM node:24-alpine AS dev
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src

FROM dev AS build
RUN npm run build

FROM build AS test
COPY test ./test
COPY example ./example
CMD ["sh", "-c", "npm run typecheck && npm test"]

FROM node:24-alpine AS packages
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM node:24-alpine
ENV NODE_ENV=production
COPY --from=packages /app/node_modules /app/node_modules
COPY --from=build /app/dist /app/dist
COPY package.json /app/
USER node
WORKDIR /workspace
CMD ["node", "/app/dist/server.js"]
