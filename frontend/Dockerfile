###################
# BUILD
###################
FROM node:24-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

###################
# PRODUCTION
###################
FROM nginx:alpine

COPY --from=build /app/dist /usr/share/nginx/html

# SPA routing, and `/api/` to the API (the front end's `VITE_API_BASE_URL` default).
# The service worker, its registration, the manifest and index.html are never cached, so a new
# version rolls out on the next visit; hashed assets are cached for good.
RUN echo 'server { \
    listen 80; \
    server_name _; \
    root /usr/share/nginx/html; \
    index index.html; \
    location / { \
        try_files $uri $uri/ /index.html; \
    } \
    location = /index.html { \
        add_header Cache-Control "no-cache"; \
    } \
    location ~ ^/(sw\.js|registerSW\.js)$ { \
        add_header Cache-Control "no-cache"; \
    } \
    location = /manifest.webmanifest { \
        default_type application/manifest+json; \
        add_header Cache-Control "no-cache"; \
    } \
    location /assets/ { \
        add_header Cache-Control "public, max-age=31536000, immutable"; \
    } \
    location /api/ { \
        proxy_pass http://api:3000/; \
        proxy_set_header Host $host; \
        proxy_set_header X-Real-IP $remote_addr; \
    } \
}' > /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
