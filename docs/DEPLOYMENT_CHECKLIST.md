# DiDE Deployment Checklist

## Local verification
- [x] Docker image builds
- [x] Express starts inside Docker
- [x] PostgreSQL/PostGIS event data is accessible
- [x] ReView photos are visible using a local volume
- [x] OSRM routing works through a shared Docker network

## Production requirements
- [ ] Separate production PostgreSQL/PostGIS database
- [ ] Persistent photo storage
- [ ] Reachable OSRM car, bike and foot services
- [ ] Secure environment variables
- [ ] ReView upload and authorization security review
- [ ] Production database migrations
- [ ] HTTPS deployment
- [ ] Public health check
- [ ] End-to-end SafeRoute and ReView tests

## Deployment status

Local Docker integration: verified.

Public Render/AWS deployment: not yet completed.

HTTPS: not yet verified.
