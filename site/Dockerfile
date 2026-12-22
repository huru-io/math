FROM nginx/nginx-unprivileged:1.30.7-alpine@sha256:0c53a1f2890c3526bfd201440f0fd3970e5b78f80630f58284aad0d34b5ec7bd
COPY default.conf /etc/nginx/conf.d/default.conf
COPY index.html scene.*.js /usr/share/nginx/html/
USER 101
EXPOSE 8080
