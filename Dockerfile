FROM node:24-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV HOST=0.0.0.0
ENV PORT=3001
ENV DATA_DIR=/data

EXPOSE 3001

CMD ["npm", "run", "start"]
