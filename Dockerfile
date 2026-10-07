FROM oven/bun:1-slim
WORKDIR /app
COPY package.json server.ts ./
COPY data ./data
COPY public ./public
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
USER bun
CMD ["bun", "server.ts"]
