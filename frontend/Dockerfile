FROM node:22-alpine AS build
WORKDIR /app
RUN npm install --ignore-scripts --no-audit --no-fund esbuild@0.28.0 react@19.2.6 react-dom@19.2.6 lucide-react@1.31.0
COPY src src
RUN ./node_modules/.bin/esbuild src/main.tsx --bundle --jsx=automatic --minify --outfile=atlas.js
COPY fonts fonts
RUN for f in fonts/*.b64; do base64 -d "$f" > "${f%.b64}" && rm "$f" || exit 1; done

FROM nginx:stable-alpine
WORKDIR /usr/share/nginx/html
COPY . .
RUN rm -rf Dockerfile src fonts assets/js/map.js assets/js/app.js assets/js/atlas.js assets/js/recorder.js assets/js/api.js
COPY --from=build /app/fonts ./fonts
COPY --from=build /app/atlas.js ./atlas.js
