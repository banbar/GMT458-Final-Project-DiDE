# Public HTTPS demo

URL: **https://elif-blindspot-demo.onrender.com/blindspot.html**

The student completed the first deployment on 31 December 2026. Render reported
`Deploy succeeded | Live` for commit `ac0a134e88828e110eb4697ae79c973140670705`.
The service used the existing `Dockerfile.blindspot`, the student-ID branch and the
explicitly selected Free compute plan ($0/month). No private `.env` was uploaded.

## What is public, and what is local?

| Installation | Account and data | Persistence |
| --- | --- | --- |
| Public Render HTTPS demo | No real DiDE accounts; labelled synthetic examples and temporary test input | In-memory only; resets on process restart/redeploy |
| Student's local Docker live mode | Normal DiDE registration, e-mail verification and authentication; PostGIS | Existing named Docker database volume |

The public service is a demonstration of the extension, **not** a full persistent authenticated
cloud deployment of the upstream DiDE system. The local database and accounts were not copied
to Render. The synthetic records do not prove actual field conditions or real survey coverage.
Do not put personal or sensitive information in the demo form.

## Deployment configuration

- Source repository: `elifertugrul777/GMT458-Final-Project-DiDE`.
- Branch: `2220674019-blindspot`.
- Runtime: Docker; Dockerfile path: `Dockerfile.blindspot`; repository root context.
- Default command: `node blindspot/demo-server.js`; it listens on `0.0.0.0` and the configured `PORT`.
- No SMTP, database credentials or private environment variables are required for this demo.

## Evidence

External read-only requests returned HTTP 200 for `/health`, `/api/blindspot/config`, coverage
for litter/30 days, and history. Health/config explicitly identify demo mode; coverage has
64 GeoJSON features. The browser check loaded 64 grid paths and map tiles with the DEMO notice.
The student also supplied a screenshot of the public browser page.

![Actual public demo render](../images/ss/blindspot-hosted-demo.jpg)

This image is a separate unmodified capture of the real public page, clipped to the demo notice
and workspace. It excludes browser profile/bookmark information and the introductory author panel.
It is not a reconstructed or edited terminal/map image. See [machine-readable checks](DEPLOYMENT_CHECK.json).

These are availability and initial-render checks. No new hosted load test, observation write,
container-restart persistence check or public account-verification test was performed.
The JMeter results under `/performance` remain **local live-mode** measurements.

## CI and deployment status

GitHub Actions contains automated tests, audit, syntax checks and Docker build on push/PR.
The latest observed runs were queued, waiting for a runner; no new successful result is claimed.
Render's first deployment succeeded independently. The report does not equate that with CI success.

After the documentation update is pushed, check Render's event/commit history to determine whether
an automatic redeploy actually occurred. Merely linking a repository, or having a first manual deploy,
does not demonstrate a CI-gated CD pipeline. No deploy hook or private deployment key is in the repo.

## Free-hosting limits

Render Free services can sleep after inactivity and take time to wake. In-memory demo writes are
not durable. Do not present this as an always-on production system or migrate real accounts into it.
Keep the selected plan Free; adding a database/disk or upgrading is outside the approved zero budget.

Official references checked during setup:

- Free-service limits: https://render.com/docs/free
- Docker deployment: https://render.com/docs/docker
- Automatic versus manual deployment: https://render.com/docs/deploys

This update does not change app code, authentication, `.env`, the local database or the running service.
