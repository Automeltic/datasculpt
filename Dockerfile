FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json* pnpm-lock.yaml* ./
RUN npm install --omit=dev

COPY . .
RUN npm run build

ENV DATASCULPT_API_HOST=0.0.0.0
ENV DATASCULPT_API_PORT=4310
EXPOSE 4310

CMD ["node", "dist/main.js", "serve"]