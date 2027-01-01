# GMT 458 – Web GIS Final Assignment: Security Hardening & DevSecOps Extension for DiDE

> **Student ID:** `2210674022`  
> **Branch:** `2210674022-security-hardening`  
> **Upstream Repository:** [banbar/GMT458-Final-Project-DiDE](https://github.com/banbar/GMT458-Final-Project-DiDE)  
> **Forked Repository:** [mervanozg/GMT458-Final-Project-DiDE](https://github.com/mervanozg/GMT458-Final-Project-DiDE)  
> **Docker Image (GHCR):** `ghcr.io/mervanozg/gmt458-final-project-dide:latest`

---

## Table of Contents

1. [Repository Organization (Task 1)](#1-repository-organization-task-1)
2. [Contribution & Academic Justification (Task 2 – 30%)](#2-contribution--academic-justification-task-2--30)
3. [Performance Evaluation with JMeter & Benchmark (Task 3 – 10%)](#3-performance-evaluation-with-jmeter--benchmark-task-3--10)
4. [Docker Packaging (Task 4 – 15%)](#4-docker-packaging-task-4--15)
5. [Cloud Deployment & SSL Note (Task 5 – 15%)](#5-cloud-deployment--ssl-note-task-5--15)
6. [GitHub Actions CI/CD Integration (Task 6 – 15%)](#6-github-actions-cicd-integration-task-6--15)
7. [AI Usage Report & Prompts (Task 7 – 10%)](#7-ai-usage-report--prompts-task-7--10)
8. [Impact & Pull Request (Task 8 – 20%)](#8-impact--pull-request-task-8--20)
9. [References (Scopus-Indexed)](#9-references-scopus-indexed)

---

## 1. Repository Organization (Task 1)

This fork extends the **Digital Detectives of Environment (DiDE)** participatory Web-GIS platform with a structured directory layout:

```text
GMT458-Final-Project-DiDE/
├── .github/workflows/ci-cd.yml      # GitHub Actions CI/CD (Tests, Audit, JMeter, Docker GHCR, Deploy Hook)
├── security/hardening.js            # Modular security controls (Helmet, Rate Limiter, Magic-Byte/Sharp, RBAC/IDOR)
├── tests/security.test.js           # Automated security regression test suite (13 test cases)
├── performance/
│   ├── dide-load-test.jmx           # Apache JMeter 5.6.3 test plan
│   ├── jmeter-target-server.js      # Hardened HTTP target for CI JMeter runs
│   ├── run-benchmark.js             # Repeatable Before vs After benchmark & chart generator
│   └── benchmark-results.json       # Raw measured latency & throughput data
├── images/ss/
│   └── performance-comparison.png   # Before vs After latency/throughput chart (add CI/JMeter screenshots here)
├── Dockerfile                       # Hardened production container (node:22-slim, non-root, HEALTHCHECK)
├── docker-compose.app.yml           # One-command DiDE + PostGIS stack for peer/instructor testing
├── .dockerignore                    # Minimal build context
├── .env.example                     # Safe environment variable template
└── index.js                         # Hardened Express + PostGIS backend
```

---

## 2. Contribution & Academic Justification (Task 2 – 30%)

### Why Security Hardening?

Participatory Web-GIS applications like DiDE combine **multi-role user data (citizen, expert, supervisor)**, **user-uploaded media (photos/videos)**, **geospatial database queries (PostGIS)**, and **public/restricted map layers**. Recent empirical studies in Scopus-indexed venues demonstrate that rapid, AI-assisted web development frequently introduces critical security vulnerabilities—especially **Broken Access Control (IDOR)**, **Unrestricted File Uploads**, **SQL/Injection flaws**, and **missing HTTP security headers** (Pearce et al., 2022; Perry et al., 2023). Furthermore, systematic reviews of Web-GIS platforms emphasize that spatial data infrastructures require dedicated server-side security controls to protect user privacy and data integrity (Sustainability, 2024; IEEE TIFS, 2025).

### Vulnerability Audit & Implemented Fixes

A full static and behavioral audit of `index.js` (8,700+ lines) uncovered **7 concrete security vulnerabilities**, all of which were remediated without breaking existing DiDE functionality:

| # | Severity | OWASP Category | Original Vulnerability in `index.js` | Implemented Remediation (`security/hardening.js` & `index.js`) |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **CRITICAL** | A01: Broken Access Control (IDOR) | `POST /api/export/geojson` only checked `requireAuth`. Any authenticated expert or company user could export **all other experts' and supervisors' events** (including restricted event types) by passing arbitrary `eventIds`. | Added `getExportScopeForUser()`: supervisors/admins retain full export access, whereas experts (`role === 'user'`) are strictly filtered in SQL with `AND o.created_by_id = $ownerId`, returning `403 Forbidden` for unauthorized IDs. |
| **2** | **CRITICAL** | A01: Broken Access Control (IDOR) | `DELETE /api/event/:id` lacked ownership checks for non-solver users and other roles, allowing any logged-in user to deactivate another expert's or supervisor's event. | Added `canDeleteEvent()` server-side authorization: experts can only delete their own events, solvers remain restricted to time-dependent events, supervisors/admins retain full control, and other roles receive `403 Forbidden`. |
| **3** | **CRITICAL** | A03/A04: Unrestricted File Upload & Stored XSS | `multer` trusted client `Content-Type: image/*` and `chooseExt()` did not whitelist photo extensions (`evil.html` with `image/png` MIME was saved as `.html` and served as `text/html`). `saveDataUrlToUploads()` accepted `.svg` without size limits, and `GET /uploads/:file` served `.svg`/`.html` inline (**Stored XSS**). Uploaded photos also retained EXIF/GPS metadata and polyglot payloads. | Implemented `detectImageFormat()` (magic-byte verification for JPEG, PNG, WebP, GIF only; SVG/HTML/scripts rejected), 10 MB photo cap, `multer.memoryStorage()` + **`sharp` re-encoding** (strips EXIF/GPS metadata and destroys polyglot payloads), cryptographic filenames, strict `path.resolve` prefix check, and `applySafeUploadHeaders()` (`X-Content-Type-Options: nosniff` + `Content-Disposition: attachment` + `sandbox` CSP for any legacy `.svg`/`.html` files). |
| **4** | **HIGH** | A05: Security Misconfiguration | No `helmet` middleware; `X-Powered-By: Express` exposed server stack; missing `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, and `HSTS`. | Disabled `x-powered-by` and configured `helmet` with a Web-GIS-compatible **Content Security Policy** (allowing Leaflet, Bootstrap CDN, and OpenStreetMap/Carto/Esri map tiles while enforcing `object-src 'none'` and `frame-ancestors 'self'`). |
| **5** | **HIGH** | A07: Brute-Force & DoS | No rate limiting on `/api/auth/login`, `/api/auth/register`, `/api/auth/forgot/*`, `/api/upload/*`, or `/api/*`; global JSON body limit was `30mb`. | Integrated `express-rate-limit` (`authLimiter`: 25 req/15 min, `uploadLimiter`: 60 req/15 min, `apiLimiter`: 1000 req/15 min) and reduced global JSON body limit to `15mb`. |
| **6** | **HIGH** | A03/A05: SQL, Geo & Error Hardening | `PATCH /api/event/:id` interpolated `ST_MakePoint(${lng},${lat})` without WGS84 bounds validation; `/api/geo/:table` ran queries even when `!hit` in `geometry_columns` and exposed restricted rows; several `500` responses leaked `e.message`; `JWT_SECRET` was not validated at startup; empty `CORS_ORIGIN` crashed on `.split(',')`. | Parameterized `ST_MakePoint($idx, $idx)` with `isValidCoordinate()` (`[-90,90]`, `[-180,180]`), enforced strict `geometry_columns` allowlist (`404` on `!hit`) and `public_ = TRUE` filtering for non-supervisors, added `validateJwtSecret()`, safe CORS validator, and a centralized Express error handler that never leaks stack traces or DB details. |
| **7** | **MEDIUM** | A01: Restricted Data Exposure | `GET /api/qfield/events` returned all active events (including restricted types) to anonymous visitors when `SHOW_EVENTS_ON_LOGIN=true`. | Enforced `AND COALESCE(l."public_", false) = true` for anonymous requests. |

### Automated Security Regression Verification (`npm test`)

Every security fix was verified with automated attack-simulation tests in [tests/security.test.js](tests/security.test.js) (executed both locally and on every push in GitHub Actions):

| Test Suite | Attack / Verification Scenario | Expected Behavior | Result |
| :--- | :--- | :--- | :---: |
| **A. File Upload** | Upload fake `.png` containing `<script>alert("xss")</script>` | Rejected via magic-byte check (`400`) | **PASS** |
| **A. File Upload** | Upload `.svg` with `onload="alert(1)"` XSS payload | Rejected (`400`) | **PASS** |
| **A. File Upload** | Upload image larger than 10 MB (`MAX_PHOTO_BYTES`) | Rejected (`413`) | **PASS** |
| **A. File Upload** | Upload valid PNG with appended polyglot `<script>` payload | Re-encoded via `sharp`; script & EXIF completely stripped | **PASS** |
| **A. File Upload** | Request legacy `.svg`/`.html` from `/uploads/` | Forced `attachment` + `nosniff` + `sandbox` CSP | **PASS** |
| **B. SQL & Config** | Submit invalid / SQLi coordinates (`91`, `-181`, `DROP TABLE`) | Rejected by `isValidCoordinate()` | **PASS** |
| **B. SQL & Config** | Startup with empty or weak `JWT_SECRET` (<16 chars) | Rejected by `validateJwtSecret()` | **PASS** |
| **B. SQL & Config** | Request from unauthorized Origin or empty `CORS_ORIGIN` | Blocked (`403`) without server crash | **PASS** |
| **C. Headers & DoS** | Inspect HTTP response headers on `/health` | `CSP` (`object-src 'none'`), `nosniff`, `SAMEORIGIN`, no `X-Powered-By` | **PASS** |
| **C. Headers & DoS** | Repeated `POST /api/auth/login` beyond threshold | Throttled with HTTP `429 Too Many Requests` | **PASS** |
| **D. RBAC / IDOR** | Expert B tries to `DELETE` Expert A's event | Blocked (`403 Forbidden`) | **PASS** |
| **D. RBAC / IDOR** | Solver tries to close non-time-dependent event | Blocked (`403`); time-dependent & supervisor allowed | **PASS** |
| **D. RBAC / IDOR** | Expert requests `POST /api/export/geojson` | Scoped strictly to `ownerOnly: true` (`created_by_id`); supervisor full access | **PASS** |

**Total Verification Result:** `13/13 passing, 0 failing, 0 warnings` (verified locally and in GitHub Actions `DiDE Security CI/CD`).

---

## 3. Performance Evaluation with JMeter & Benchmark (Task 3 – 10%)

To evaluate whether adding security layers (Helmet CSP headers, rate limiting, magic-byte inspection, and `sharp` image re-encoding) degrades Web-GIS responsiveness, we created:
1. An **Apache JMeter 5.6.3 Test Plan** ([performance/dide-load-test.jmx](performance/dide-load-test.jmx)) configured for **50 concurrent threads × 5 loops** across `/`, `/health`, `/api/config`, `/api/public/event_types`, and `/api/events_all`. This plan runs automatically in GitHub Actions (`jmeter-load-test` job) and publishes the full **JMeter HTML Dashboard** as a workflow artifact.
2. A repeatable **Before (Baseline) vs. After (Security-Hardened)** benchmark ([performance/run-benchmark.js](performance/run-benchmark.js)) measuring average latency, P95, P99, throughput, and error rate under identical concurrency (50 concurrent users for read endpoints, 20 concurrent users for photo uploads).

### Measured Before vs. After Results

| Endpoint | Samples | Before Avg (ms) | After Avg (ms) | Overhead | Before RPS | After RPS | Error % |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `GET /health` | 250 | 25.76 | 21.37 | -4.39 ms | 1840.8 | 2270.1 | 0.00% |
| `GET /api/config` | 250 | 15.86 | 21.90 | +6.04 ms | 3095.2 | 2232.9 | 0.00% |
| `GET /api/public/event_types` | 250 | 15.62 | 21.23 | +5.61 ms | 3122.1 | 2321.3 | 0.00% |
| `GET /api/events_all` | 250 | 19.40 | 20.06 | +0.66 ms | 2508.9 | 2454.3 | 0.00% |
| `POST /api/upload/photo` | 100 | 18.23 | 26.49 | +8.26 ms | 1071.7 | 736.6 | 0.00% |

### Performance Comparison Chart

![Before vs After Security Hardening Performance Comparison](images/ss/performance-comparison.png)

**Analysis:**
- For spatial read endpoints (`GET /api/events_all`), Helmet + Rate Limiting adds only **+0.66 ms (~3.4%)** average latency with **0% errors**, keeping throughput above **2,450 req/s**.
- For image uploads (`POST /api/upload/photo`), magic-byte validation + `sharp` re-encoding adds **+8.26 ms** per upload while completely eliminating Stored XSS, polyglot uploads, and EXIF/GPS privacy leaks.

### Running JMeter Locally

```bash
jmeter -n -t performance/dide-load-test.jmx \
  -Jprotocol=http -Jhost=127.0.0.1 -Jport=3000 \
  -Jthreads=50 -Jrampup=10 -Jloops=5 \
  -l performance/results.jtl -e -o performance/jmeter-report
```

---

## 4. Docker Packaging (Task 4 – 15%)

DiDE is packaged as a hardened, production-ready Docker image built automatically via GitHub Actions and published to **GitHub Container Registry (GHCR)**:

- **Base Image:** `node:22-slim` with production-only dependencies (`npm ci --omit=dev`).
- **Least Privilege:** Runs as the non-root `node` user (`USER node`).
- **Health Check:** Built-in `HEALTHCHECK` probing `/health` every 30s.

### Pull & Run (For Peers & Instructor)

```bash
# Option 1: Pull pre-built image from GHCR
docker pull ghcr.io/mervanozg/gmt458-final-project-dide:latest

# Option 2: Run full DiDE + PostGIS stack with one command
cp .env.example .env
docker compose -f docker-compose.app.yml up --build
```

---

## 5. Cloud Deployment & SSL Note (Task 5 – 15%)

Due to an existing active project (**Rezit**) already hosted on my personal **Render** free-tier account—which utilizes the available free-tier PostgreSQL/quota allocation—this repository was **not deployed to a separate live Render instance** in order to avoid disrupting the existing service or exceeding free-tier limits.

However, the application is **100% cloud- and HTTPS-ready**:
- `app.set('trust proxy', 1)`, `COOKIE_SECURE` (production HTTPS), and Helmet `HSTS` (`maxAge: 15552000`) are pre-configured for TLS/SSL reverse proxies (Render, AWS ALB/Nginx + Let's Encrypt).
- `.github/workflows/ci-cd.yml` includes a `deploy` job wired to `secrets.RENDER_DEPLOY_HOOK_URL`, so linking any Render/AWS service immediately activates full Continuous Deployment over HTTPS.

---

## 6. GitHub Actions CI/CD Integration (Task 6 – 15%)

The CI/CD pipeline ([.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml)) runs automatically on every `push` and `pull_request`:

1. **`security-and-tests`**: Installs Node.js 22, validates syntax (`node --check`), runs all **13 automated security regression tests** (`npm test`), and runs `npm audit --omit=dev`.
2. **`jmeter-load-test`**: Downloads **Apache JMeter 5.6.3**, starts the hardened DiDE target server, executes `performance/dide-load-test.jmx` (50 concurrent users), and uploads the **JMeter HTML Dashboard** as a downloadable artifact.
3. **`docker-build-and-publish`**: Builds the `Dockerfile` via Buildx and pushes `ghcr.io/mervanozg/gmt458-final-project-dide:latest` to GitHub Container Registry.
4. **`deploy`**: Triggers the hosted service webhook (`RENDER_DEPLOY_HOOK_URL`) once all tests, load checks, and Docker builds succeed.

![GitHub Actions CI/CD Successful Runs](images/ss/github-actions-ci-cd.png)

---

## 7. AI Usage Report & Prompts (Task 7 – 10%)

*(Max. 1-page summary written by student `2210674022`)*

### How I Utilized AI & What I Learned
I used an AI coding assistant (Antigravity / Gemini) as a structured pair-programming and security-auditing partner rather than a black-box code generator. First, I defined my own security roadmap around four areas—insecure file uploads, SQL/database hardening, Helmet HTTP headers, and role/ownership authorization—and asked the AI to audit the 8,700-line `index.js` codebase against those categories. Reviewing the audit line by line taught me how subtle real-world Web-GIS bugs are: for instance, `PATCH /api/event/:id` had ownership checks while `DELETE /api/event/:id` and `POST /api/export/geojson` did not (classic IDOR), and allowing `.svg` or unvalidated extensions in `/uploads/` creates Stored XSS even when `bcrypt` and `JWT` are already implemented. I also learned how `sharp` re-encoding neutralizes polyglot images and strips EXIF/GPS metadata with minimal (~8 ms) latency overhead, and how to run Apache JMeter and Docker builds directly inside GitHub Actions.

### Errors Encountered & How They Were Fixed
1. **Deprecated `express-rate-limit` default import warning:** Running `npm test` emitted `[WRN_ERL_DEPRECATED_DEFAULT_EXPORT]`. I inspected the warning and updated `security/hardening.js` to use the named export `const { rateLimit } = require('express-rate-limit')`, achieving a clean 0-warning test run.
2. **Path traversal prefix edge case:** The original `/uploads/` and `/raster/` handlers checked `abs.startsWith(UPLOAD_DIR)`, which can be bypassed by sibling directories sharing the same prefix (e.g., `uploads_private`). I replaced this with `path.resolve(...)` and enforced a trailing `path.sep`.
3. **Sync vs. Async data URL uploads:** `saveDataUrlToUploads()` is called synchronously inside `normalizeIncomingToUrlArray()`, whereas `sharp` is asynchronous. To avoid breaking existing callers while closing the vulnerability, I applied synchronous magic-byte + size + extension whitelisting in `saveDataUrlToUploads()` and full asynchronous `sharp` re-encoding in `POST /api/upload/photo`.
4. **Local Docker / JMeter unavailability:** Since Docker Desktop and Java/JMeter were not installed on my local Windows machine, I configured GitHub Actions to run both **Apache JMeter 5.6.3** and **Docker Buildx (GHCR publish)** in CI, complemented by a repeatable local Node.js benchmark (`performance/run-benchmark.js`).

### Key AI Prompts Used
- *"Bu dosyadaki PDF dönem sonu ödevim. Benim aklımdaki fikir kodu inceleyip güvenlik iyileştirmeleri yapmak: (A) Güvensiz dosya yükleme — içerikten doğrulama, format/boyut sınırı, güvenli kütüphane ile yeniden kodlama; (B) SQL injection ve veritabanı güvenliği; (C) HTTP güvenlik başlıkları — Helmet; (D) Yetkilendirme ve veri erişimi — rol ve kayıt sahipliği kontrolleri. Yönergeyi dikkate alarak değerlendirelim."*
- *"Fork'ladığım repo `https://github.com/mervanozg/GMT458-Final-Project-DiDE`, öğrenci numaram `2210674022`. Kodu inceleyip gerçek güvenlik açıklarını tespit edelim ve düzeltmeleri + testleri uygulayalım."*
- *"Render'da mevcut Rezit projem olduğu için ücretsiz kullanım hakkım/DB kotası nedeniyle deploy etmeden devam edelim; rapora da bunu ekleyip Docker, GitHub Actions CI/CD, JMeter performans testi ve Scopus referanslarıyla ödevi tamamlayalım."*

---

## 8. Impact & Pull Request (Task 8 – 20%)

All changes are developed cleanly on branch **`2210674022-security-hardening`** and submitted as a Pull Request to `banbar/GMT458-Final-Project-DiDE` (`master`/`main`), providing:
- Drop-in modular security hardening (`security/hardening.js`) with zero breaking changes to existing DiDE UI/API flows,
- Automated security regression test suite (`npm test` – 13/13 pass),
- Production Docker packaging + GitHub Actions CI/CD + JMeter load testing.

---

## 9. References (Scopus-Indexed)

1. **Pearce, H., Ahmad, B., Tan, B., Dolan-Gavitt, B., & Karri, R. (2022).** Asleep at the Keyboard? Assessing the Security of GitHub Copilot's Code Contributions. *2022 IEEE Symposium on Security and Privacy (SP)*, 754–768. IEEE Computer Society. https://doi.org/10.1109/SP46214.2022.9833571
2. **Perry, N., Srivastava, M., Kumar, D., & Boneh, D. (2023).** Do Users Write More Insecure Code with AI Assistants? *Proceedings of the 2023 ACM SIGSAC Conference on Computer and Communications Security (CCS)*, 2785–2799. ACM. https://doi.org/10.1145/3576915.3623157
3. **Comprehensive Analysis of the Use of Web-GIS for Natural Hazard Management: A Systematic Review (2024).** *Sustainability*, 16(10), 4238. MDPI. https://doi.org/10.3390/su16104238
4. **Understanding the Security Risks of Websites Using Cloud Storage for Direct User File Uploads (2025).** *IEEE Transactions on Information Forensics and Security*, 20. IEEE. https://doi.org/10.1109/TIFS.2025.3544082
