FROM node:20-alpine
WORKDIR /app
COPY package.json server.js index.html styles.css ./
COPY *.js ./
ENV PORT=3000 NODE_ENV=production
EXPOSE 3000
USER node
CMD ["node", "server.js"]
