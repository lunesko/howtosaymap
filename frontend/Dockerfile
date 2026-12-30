FROM node:22-alpine AS map
WORKDIR /deps
RUN npm install --ignore-scripts --no-audit --no-fund leaflet@1.9.4
FROM nginx:stable-alpine
COPY . /usr/share/nginx/html/
RUN rm -f /usr/share/nginx/html/Dockerfile
COPY --from=map /deps/node_modules/leaflet/dist/ /usr/share/nginx/html/leaflet/
COPY --from=map /deps/node_modules/leaflet/LICENSE /usr/share/nginx/html/leaflet/LICENSE
