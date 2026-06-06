FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev || npm install --omit=dev; else npm install --omit=dev; fi \
  && npm install -g serve
COPY . .
EXPOSE 8080
CMD ["sh", "-lc", "if npm pkg get scripts.start | grep -qv undefined; then npm start; elif [ -d dist ]; then serve -s dist -l 8080; elif [ -d build ]; then serve -s build -l 8080; else serve -s . -l 8080; fi"]
