FROM nginx:1.27-alpine
WORKDIR /usr/share/nginx/html
COPY . /tmp/site
RUN rm -rf ./* \
  && if [ -f /tmp/site/dist/index.html ]; then cp -a /tmp/site/dist/. .; \
     elif [ -f /tmp/site/build/index.html ]; then cp -a /tmp/site/build/. .; \
     elif [ -f /tmp/site/index.html ]; then cp -a /tmp/site/. .; \
     else echo '<h1>Static site deployed but no index.html found</h1>' > index.html; fi
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
