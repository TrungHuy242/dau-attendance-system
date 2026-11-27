FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
ENV PORT=3000
EXPOSE 3000
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
