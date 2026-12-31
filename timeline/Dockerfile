FROM node:22-alpine
WORKDIR /opt/dide
COPY public/timeline/ public/timeline/
COPY timeline/start.mjs timeline/server.mjs timeline/accounts.mjs timeline/
USER node
ENV PORT=8080 HOST=0.0.0.0
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1))"
CMD ["node","timeline/start.mjs"]
