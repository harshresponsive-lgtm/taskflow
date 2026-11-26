FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: Serve
FROM nginx:alpine

# Copy built files from the builder stage to Nginx web root
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy our custom Nginx config (to handle routing & /api proxying)
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]