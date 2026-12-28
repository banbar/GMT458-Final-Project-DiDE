# AI Usage Report — GMT458 Final Project (DiDe Web GIS Extension)

- **Student:** Doruk Öcal (`2220674036`)
- **Course:** GMT458 — Web GIS, Hacettepe University
- **Repository / Branch:** `dorukocal13/GMT458-Final-Project-DiDE` (`2220674036-feature-extension`)
- **Live Deployment:** `https://dide-web-gis.onrender.com`
- **Date:** December 2026

## 1. AI Tools Used

- **Gemini (conversational AI assistant):** Used for troubleshooting, architecture guidance, configuration reviews, CI/CD workflow drafting, shell command generation, and documentation structuring.

## 2. How AI Was Used Across Project Tasks

| Area | AI Assistance | Human Action & Verification |
| :--- | :--- | :--- |
| **Feature Extension (Open-Meteo + Cache)** | Reviewed `services/environmentalEnrichment.js`, suggested increasing per-request timeout from `4000 ms` to `8000 ms`, adding a `User-Agent` header, and logging per-API failures with `[env-context]`. | Tested locally and on Render (`MISS` / `HIT` responses verified via PowerShell and popup UI screenshots). |
| **Containerization & Cloud Deployment** | Checked `index.js` for `DATABASE_URL`, SSL, `CORS_ORIGIN`, `trust proxy`, and `OSRM_AUTOSTART` handling; prepared Render environment variable checklist and `psql` schema-loading commands. | Created Render PostgreSQL 16 + PostGIS 3.6 database and Web Service, loaded `1_database_tables.sql`, configured secrets manually, and verified HTTPS (`200 OK`) in browser. |
| **Security Hardening & 2FA** | Identified committed-risk files (`docker-init/02_supervisors.sql`, `.env`, `jmeter.log`), drafted sanitized `.example` templates, and wrote a Node/PostgreSQL script to create a fresh supervisor account with TOTP. | Kept real credentials out of Git, rotated secrets in Render, and enrolled Microsoft Authenticator 2FA on the live supervisor account. |
| **CI/CD Pipeline** | Drafted `.github/workflows/ci-cd.yml` (Node 20 syntax/hygiene checks, smoke test, Docker Buildx push, Render deploy hook, and live health check). | Configured GitHub repository secrets, disabled Render auto-deploy to avoid double deploys, pushed commit `e65baf7`, and verified run `#1` passed (`1m 46s`). |
| **Documentation & Reporting** | Helped structure this report and organize real metrics from `performance/html_report/statistics.json` for `README.md`. | Ran JMeter benchmarks, captured all verification screenshots, and reviewed every technical claim against logs and test outputs. |

## 3. Key Debugging Issues Resolved Together

1. **PowerShell URL escaping in `psql`:** `"$dbUrl?sslmode=require"` was parsed as an invalid variable name, producing `invalid connection option ""`. Fixed by passing `-e "PGSSLMODE=require"` to the container instead of mutating the URL string.
2. **PostgreSQL password-policy trigger on supervisor insert:** Inserting a pre-computed bcrypt hash failed with a database trigger error. Resolved by wrapping the insert in a transaction with `SELECT set_config('app.password_plain', $1, true)` and hashing with `crypt($2, gen_salt('bf', 10))`.
3. **Missing local Node modules:** Running the supervisor script directly on Windows failed with `Cannot find module 'pg'`. Resolved by executing it via `docker run --rm -i --entrypoint node dorukocal13/dide-web:latest -`.
4. **Partial Open-Meteo responses on Render:** Live requests returned `air_quality` values while `weather` and `elevation_m` were `null`. Adding explicit error logging revealed `HTTP 429` rate limits from `api.open-meteo.com` against Render's shared Frankfurt IP (whereas direct local requests returned `200 OK` in `285 ms` and `71 ms`). The behavior was kept graceful via `Promise.allSettled` and documented as a cloud deployment finding.

## 4. Reflection & Academic Integrity Statement

AI acted as a technical collaborator rather than a black-box code generator. Every command, SQL script, environment variable, and workflow file was executed and verified in the local terminal, Docker, GitHub Actions, or Render before moving forward. No live credentials, tokens, or personal secrets were shared with the AI assistant or committed to the public repository. Final design choices—including keeping `Promise.allSettled` graceful degradation instead of introducing an unrequested fallback API, enrolling Microsoft Authenticator 2FA, and structuring repository documentation—were made and validated by the author.
