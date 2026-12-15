FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev && npm cache clean --force
COPY . .
ENV DATA_DIR=/app/data PORT=8080
VOLUME ["/app/data"]
EXPOSE 8080
USER node
CMD ["node", "server.js"]
