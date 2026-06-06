FROM node:20-alpine
WORKDIR /opt/mini-cpanel/backend
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
EXPOSE 3000
CMD ["node", "src/server.js"]
