# Local Docker demo

Use Docker Compose v2 with --wait support, Bash and OpenSSL. Run from the repository root.

```sh
bash docker/demo.sh up
bash docker/demo.sh ps
```

The build runs nine unit tests. Once the database and HTTP service are healthy, the launcher checks the API handler against PostGIS counts and a reference polygon. Visit [DiDE](http://127.0.0.1:3100).

Run the following in a private terminal. Keep the output out of screenshots and reports.

```sh
bash docker/demo.sh login
```

Use demo_admin and the displayed password. Add DEMO_BASE32 as a manual time-based key in an authenticator under a new label, then enter its six-digit code. Open the supervisor analytics view and select all states. The first launch creates 100 synthetic Ankara points, 25 per category, with 80 active and 20 inactive. This independent dataset has different counts from the 105-point JMeter experiment.

The original OSRM Compose file, local .env and host PostgreSQL instance are unused. Only the web port is published on loopback. Routing and outgoing email are disabled. Map tiles need internet access. This setup is for local testing only.

```sh
bash docker/demo.sh stop
bash docker/demo.sh up
```

The same project reuses its database and uploads volumes. Keep docker/.env.demo private and retain it with these volumes. The login command displays initial credentials only. The seed never resets an existing account. Use bash docker/demo.sh logs for diagnostics and bash docker/demo.sh down to remove containers while retaining volumes.
