# DiDE — Field-to-Standards Web-GIS Extension (GMT 458 Final Project)

<div align="center">

[![Live HTTPS Demo](https://img.shields.io/badge/Live%20HTTPS-Render.com-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://dide-web-gis-2210674066.onrender.com/)
[![Swagger OpenAPI](https://img.shields.io/badge/OpenAPI%203.0-Swagger%20UI-85EA2D?style=for-the-badge&logo=swagger&logoColor=black)](https://dide-web-gis-2210674066.onrender.com/api/docs)
[![OGC API Features](https://img.shields.io/badge/OGC%20API-Features%20v1.0-007ACC?style=for-the-badge)](https://dide-web-gis-2210674066.onrender.com/api/ogc)
[![CI/CD Pipeline](https://github.com/erkocaer2/GMT458-Final-Project-DiDE/actions/workflows/ci-cd.yml/badge.svg?branch=2210674066-ogc-mvt-pwa)](https://github.com/erkocaer2/GMT458-Final-Project-DiDE/actions)
[![Docker GHCR](https://img.shields.io/badge/Docker-GHCR%20Image-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://github.com/erkocaer2/GMT458-Final-Project-DiDE/pkgs/container/gmt458-final-project-dide)

**Student ID:** `2210674066` &bull; **Branch:** `2210674066-ogc-mvt-pwa` &bull; **Course:** GMT 458 – Web GIS (Hacettepe University)

**Extending Digital Detectives of Environment (DiDE) with a "Field-to-Standards GIS" Architecture: Native OGC API – Features (Part 1: Core), PostGIS Mapbox Vector Tiles (`ST_AsMVT`) with Live Visual Benchmark, Offline-First PWA Field Sync, and Geofence Watch Zones (`ST_DWithin` + GeoRSS).**

</div>

---

## Table of Contents

1. [Live Deployment & Quick Links](#1-live-deployment--quick-links)
2. [Contribution & Academic Justification (Task 2 — 30%)](#2-contribution--academic-justification-task-2--30)
3. [System Architecture & Modular Implementation](#3-system-architecture--modular-implementation)
4. [Performance Investigation with Apache JMeter (Task 3 — 10%)](#4-performance-investigation-with-apache-jmeter-task-3--10)
5. [Docker Packaging & One-Command Peer Testing (Task 4 — 15%)](#5-docker-packaging--one-command-peer-testing-task-4--15)
6. [Cloud Deployment on Render with SSL/HTTPS (Task 5 — 15%)](#6-cloud-deployment-on-render-with-sslhttps-task-5--15)
7. [Continuous Integration & Continuous Deployment with GitHub Actions (Task 6 — 15%)](#7-continuous-integration--continuous-deployment-with-github-actions-task-6--15)
8. [AI Usage Report — Max. 1 Page (Task 7 — 10%)](#8-ai-usage-report--max-1-page-task-7--10)
9. [Project Impact & Pull Request Summary (Task 8 — 20%)](#9-project-impact--pull-request-summary-task-8--20)
10. [Repository Directory Structure (Task 1)](#10-repository-directory-structure-task-1)
11. [References (Scopus-Indexed)](#11-references-scopus-indexed)

---

## 1. Live Deployment & Quick Links

| Resource | Live HTTPS URL |
|---|---|
| **Live DiDE Web-GIS (HTTPS / SSL)** | https://dide-web-gis-2210674066.onrender.com/ |
| **OGC API – Features Landing Page (QGIS URL)** | https://dide-web-gis-2210674066.onrender.com/api/ogc |
| **OGC Conformance Declaration** | https://dide-web-gis-2210674066.onrender.com/api/ogc/conformance |
| **OGC Collections (PostGIS Spatial Extents)** | https://dide-web-gis-2210674066.onrender.com/api/ogc/collections |
| **OGC GeoJSON Items (`bbox` / `datetime` / pagination)** | https://dide-web-gis-2210674066.onrender.com/api/ogc/collections/events/items?limit=50 |
| **PostGIS Vector Tile (MVT) — Beytepe Campus** | https://dide-web-gis-2210674066.onrender.com/api/tiles/events/12/2420/1552.mvt |
| **TileJSON 3.0.0 Manifest** | https://dide-web-gis-2210674066.onrender.com/api/tiles/events/tilejson.json |
| **Geofence Watch Zones API (`ST_DWithin`)** | https://dide-web-gis-2210674066.onrender.com/api/geofences |
| **Geofence GeoRSS / Atom Feed (Beytepe Zone)** | https://dide-web-gis-2210674066.onrender.com/api/geofences/1/georss.xml |
| **Interactive OpenAPI 3.0 / Swagger UI** | https://dide-web-gis-2210674066.onrender.com/api/docs |
| **Live MVT Cache Telemetry** | https://dide-web-gis-2210674066.onrender.com/api/tiles/cache/stats |
| **Published Docker Image (GHCR)** | `ghcr.io/erkocaer2/gmt458-final-project-dide:latest` |

> **Demo Credentials (seeded automatically for Beytepe Campus):**
> Username: `demo_expert` &bull; Password: `Demo1234!`
> *(Note: Render Free Tier instances spin down after 15 minutes of inactivity; the first cold request may take ~20–30 seconds to wake up.)*

![DiDE Live HTTPS Deployment](images/ss/live_https_map.png)

---

## 2. Contribution & Academic Justification (Task 2 — 30%)

### Problem Diagnosis in Existing DiDE Codebase
After inspecting the upstream DiDE repository (`index.js` — 8,724 lines, `public/app.js` — 17,958 lines, and `GEOSERVER_WFS_setup.sh` — 1,200 lines) and reviewing all 23 open pull requests to avoid duplicating existing work, three critical Web-GIS gaps were identified:

1. **Heavy Legacy Interoperability Overhead (No Modern OGC API):** Sharing DiDE's participatory data with desktop GIS clients (e.g., QGIS, ArcGIS) currently requires running a 1,200-line Ubuntu script (`GEOSERVER_WFS_setup.sh`) to install Java 17, GeoServer, a separate Flask/Gunicorn authentication proxy, and Nginx rules solely for legacy XML/GML WFS. There is no lightweight, RESTful **OGC API – Features** interface or OpenAPI documentation.
2. **Unbounded Full-Dataset GeoJSON Delivery:** The existing `GET /api/events_all` and `GET /api/geo/:table` endpoints serialize all active features as full JSON/GeoJSON payloads on every request (and `/api/events_all` executes an `UPDATE deactivateExpiredEvents()` write sweep on every read). There is no native **PostGIS Mapbox Vector Tile (`ST_AsMVT`)** pipeline for scalable, viewport-tiled binary delivery.
3. **Zero Offline Resilience for Field Data Collection:** Participatory environmental reporting frequently takes place in campus forests, rural watersheds, and areas with intermittent mobile connectivity. Currently, losing internet during submission discards the expert's field observation and photo.

### What Was Added ("Field-to-Standards GIS" Package)
To bridge **field collection resilience** with **standards-compliant geospatial distribution**, two tightly integrated, non-invasive modules were built:

1. **Standards-Based Geospatial API & Native PostGIS Vector Tiles (`routes/ogc.js`, `routes/tiles.js`, `services/openapiSpec.js`, `public/js/ogc-mvt-panel.js`):**
   - **OGC API – Features (Part 1: Core, OGC 17-069r4):** Implements `/api/ogc`, `/api/ogc/conformance`, `/api/ogc/api` (OpenAPI 3.0.3), `/api/ogc/collections`, `/api/ogc/collections/:id/items` (supporting WGS84 `bbox`, RFC 3339 `datetime` intervals, `event_type`, `limit`/`offset` pagination with RFC 8288 `self`/`next`/`prev` links, `ETag`/`304`, and PII-redacted public projections), and `/api/ogc/collections/:id/items/:featureId`. **QGIS** connects directly via `Layer → Add Layer → Add Vector Layer / OGC API Features` using `https://dide-web-gis-2210674066.onrender.com/api/ogc` with zero GeoServer installation.
   - **Native PostGIS Mapbox Vector Tiles (`ST_AsMVT` / `ST_AsMVTGeom` / `ST_TileEnvelope`):** Serves compact binary protobuf tiles (`application/vnd.mapbox-vector-tile`) at `/api/tiles/events/{z}/{x}/{y}.mvt` and `/api/tiles/layer/{table}/{z}/{x}/{y}.mvt`, backed by `event_geom_gix` GIST spatial indexing, an LRU in-memory tile cache with gzip compression, `ETag`/`304`, empty-tile `204 No Content` responses, automatic cache invalidation on writes, TileJSON 3.0.0 manifest, and live telemetry (`/api/tiles/cache/stats`).
   - **Interactive Frontend Explorer, Live Visual Benchmark & Swagger UI (`/api/docs`):** Adds a peer-friendly **⚡ Hızlı Harita / QGIS** modal with 1-click fly-to-Beytepe PostGIS MVT overlay toggling (`Leaflet.VectorGrid`), a **live side-by-side Legacy GeoJSON vs. PostGIS MVT speed & payload bar chart** (**81% smaller payload**: `11.96 KB` → `2.25 KB`), copyable QGIS URLs, live tile-cache telemetry, and Swagger UI access.

2. **Offline-First Progressive Web App (PWA) Field Sync (`public/manifest.json`, `public/sw.js`, `public/js/offline-pwa.js`, `routes/offlineSync.js`):**
   - **Installable PWA & Multi-Strategy Service Worker:** Caches the application shell (stale-while-revalidate), visited OSM & PostGIS MVT map tiles (cache-first with bounded LRU trimming), and read-only GIS configuration/event endpoints (network-first with offline fallback).
   - **IndexedDB Offline Observation Queue & Idempotent Batch Sync:** Transparently intercepts `/api/submit_olay` (and photo uploads) when offline or when **Simulate Offline Field Mode** is enabled, stores observations in IndexedDB with a client-generated `client_uuid`, renders amber dashed "Pending Offline Sync" markers on Leaflet, and auto-syncs via `POST /api/offline/sync` when connectivity returns. A partial unique index (`event_client_uuid_uniq`) guarantees **idempotency** so flaky mobile retries never create duplicate PostGIS records.

3. **Spatial Geofence Watch Zones & GeoRSS Alert Engine (`routes/geofence.js`, `public/js/geofence-panel.js`):**
   - **Interactive Map Watch Zones (`🛡️ Bölge İzle`):** Users pick any center point on the map with a configurable metric radius (`50 m – 10,000 m`), draw persistent circular watch zones (`public.geofence_zones` + GIST index), and immediately inspect all matching observations sorted by exact PostGIS metric distance (`ST_DWithin` / `ST_Distance` on WGS84 geography).
   - **Real-Time Alerts & Standard GeoRSS Feeds:** Submitting or syncing (including from the Offline PWA queue) a new observation inside any active watch zone triggers an instant on-screen Geofence Alert banner; each zone also publishes standard **GeoJSON** (`/api/geofences/:id/events`) and **GeoRSS / Atom XML** (`/api/geofences/:id/georss.xml`) feeds.

### Academic Justification (Scopus-Indexed Literature)
Our architectural choices are grounded in three peer-reviewed, Scopus-indexed articles from the *ISPRS International Journal of Geo-Information* (MDPI):

- **Transition from Legacy WFS to Modern RESTful OGC API – Features:** Huang et al. (2022) conducted a comprehensive bibliometric analysis of OGC specifications (1994–2020) and highlighted the paradigm shift from heavyweight XML/SOAP-style services (WMS/WFS) toward lightweight, web-native **OGC API** standards built on REST, JSON/GeoJSON, and OpenAPI to dramatically improve geospatial interoperability and developer adoption [1]. Embedding OGC API – Features directly into DiDE removes the operational barrier of maintaining a separate GeoServer instance.
- **Vector Tiles Performance Advantage over Untiled Payloads:** Nétek et al. (2020) empirically evaluated vector tile delivery metrics under concurrent load and demonstrated that tiled vector protocols substantially reduce redundant server-side processing, minimize payload transfer overhead, and enable client-side styling and interaction at scale [2]. Generating binary MVT tiles natively inside PostGIS via `ST_AsMVT` combined with LRU caching directly addresses DiDE's scalability bottleneck.
- **Collaborative Web Mapping & Offline-Capable PWA Field Collection:** Iadanza et al. (2021) demonstrated through *IdroGEO*—a national collaborative hazard-mapping platform in Italy—that combining RESTful open-data APIs with **Progressive Web App (PWA)** capabilities empowers both experts and citizens to access and contribute environmental field reports seamlessly across mobile devices without native app-store friction [3]. Extending DiDE with Service Workers, IndexedDB queuing, and idempotent UUID sync makes participatory environmental monitoring resilient in low-connectivity field environments.

| Live Speed & Payload Benchmark (81% Smaller MVT Payload) | Spatial Geofence Watch Zones (`PostGIS ST_DWithin` + GeoRSS) |
|---|---|
| ![Live MVT vs GeoJSON Benchmark](images/ss/mvt_live_benchmark.png) | ![Geofence Watch Zones](images/ss/geofence_watch_zones.png) |

| Offline-First PWA Field Queue Modal | Interactive OpenAPI 3.0 / Swagger UI (`/api/docs`) |
|---|---|
| ![Offline PWA Modal](images/ss/pwa_offline_modal.png) | ![Interactive OpenAPI 3.0 / Swagger UI](images/ss/swagger_api_docs.png) |

---

## 3. System Architecture & Modular Implementation

To maximize maintainability and keep our Pull Request cleanly mergeable into upstream `master`, all new logic was placed in dedicated, independently testable modules with only minimal wiring in existing files (`+52/-1` lines in `index.js`, `+6/-0` in `public/index.html`, `+1/-0` in `public/app.js`):

```mermaid
flowchart LR
    subgraph Field["Field & Web Clients (HTTPS / PWA)"]
        Browser["DiDE Leaflet Web App<br/>+ Service Worker (sw.js)<br/>+ IndexedDB Offline Queue"]
        QGIS["Desktop GIS Clients<br/>(QGIS / ArcGIS / OWSLib)"]
    end

    subgraph Server["DiDE Node.js / Express Server (Docker on Render HTTPS)"]
        OGC["routes/ogc.js<br/>OGC API - Features v1.0<br/>+ ETag / TTL Cache"]
        MVT["routes/tiles.js<br/>PostGIS ST_AsMVT + LRU Cache<br/>+ GZIP + TileJSON 3.0"]
        SYNC["routes/offlineSync.js<br/>Idempotent client_uuid<br/>Batch Sync"]
        DOCS["services/openapiSpec.js<br/>OpenAPI 3.0.3 & Swagger UI"]
    end

    subgraph DB["PostgreSQL + PostGIS"]
        PG["public.event & event_type<br/>GIST (geom) + Composite Index<br/>Unique Partial Index (client_uuid)"]
    end

    Browser -- "Online/Offline Sync (UUID)" --> SYNC
    Browser -- "VectorGrid MVT Tiles" --> MVT
    QGIS -- "OGC API Features (GeoJSON)" --> OGC
    QGIS -- "OpenAPI 3.0 Spec" --> DOCS
    OGC --> PG
    MVT -- "ST_TileEnvelope & ST_AsMVT" --> PG
    SYNC --> PG
```

---

## 4. Performance Investigation with Apache JMeter (Task 3 — 10%)

### Test Setup & Methodology
Load testing was executed with **Apache JMeter 5.6.3** using the reproducible test plan [`performance/dide_load_test.jmx`](performance/dide_load_test.jmx) directly against our live HTTPS cloud deployment (`https://dide-web-gis-2210674066.onrender.com:443`):

- **Virtual Users (Threads):** `25` concurrent GIS users
- **Ramp-Up Period:** `10` seconds
- **Loops per Thread:** `10` iterations × `5` GIS samplers = **`1,250` total HTTPS requests**
- **Compression:** `Accept-Encoding: gzip, deflate`
- **Test Date:** 1 January 2027 (results archived in [`performance/results.jtl`](performance/results.jtl) and [`performance/statistics.json`](performance/statistics.json))

```bash
jmeter -n -t performance/dide_load_test.jmx \
  -JPROTO=https -JHOST=dide-web-gis-2210674066.onrender.com -JPORT=443 \
  -JUSERS=25 -JRAMP=10 -JLOOPS=10 \
  -l performance/results.jtl -e -o performance/jmeter_html_report
```

### Benchmark Results: Legacy Full Feed vs. OGC API BBOX vs. PostGIS MVT

| Endpoint / Sampler | Samples | Error % | Avg (ms) | Median (ms) | 90th Pct (ms) | **95th Pct (ms)** | Throughput (req/s) | APDEX (T=500ms) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **1. Legacy Full Events Feed (`/api/events_all`)** | 250 | 0.00% | 293.70 | 217.50 | 400.70 | **783.55** | 12.12 | 0.958 |
| **2. OGC API Features BBOX (`/api/ogc/collections/events/items`)** | 250 | 0.00% | 260.69 | 206.00 | 299.00 | **384.45** | 12.85 | 0.982 |
| **3. PostGIS Vector Tile MVT (`/api/tiles/events/12/2420/1552.mvt`)** | 250 | 0.00% | 276.25 | 206.00 | 296.00 | **376.40** | 13.36 | 0.972 |
| **4. OGC Landing & Conformance (`/api/ogc`)** | 250 | 0.00% | 234.96 | 204.50 | 286.00 | **322.10** | 14.53 | 0.990 |
| **5. TileJSON 3.0 Manifest (`/api/tiles/events/tilejson.json`)** | 250 | 0.00% | 245.25 | 208.00 | 340.90 | **376.90** | 14.53 | 0.990 |
| **TOTAL (All Concurrent Requests)** | **1,250** | **0.00%** | **262.17** | **208.00** | **321.00** | **389.90** | **58.25** | **0.978** |

### Key Performance Findings
1. **Zero Errors Under Load:** All **1,250/1,250** concurrent HTTPS requests succeeded (`0.00%` error rate, **APDEX = 0.978**, **58.25 req/s** aggregate throughput) on a single free-tier cloud container.
2. **52.0% Reduction in 95th-Percentile Tail Latency:** Compared to the legacy `/api/events_all` endpoint (P95 = `783.55 ms`, P90 = `400.70 ms`), **PostGIS Vector Tiles (`ST_AsMVT` + LRU cache)** cut P95 latency by **52.0%** (`376.40 ms`) and P90 latency by **26.1%** (`296.00 ms`), while increasing throughput by **+10.3%**.
3. **50.9% P95 Speedup on OGC API BBOX Queries:** Spatial bounding-box filtering (`e.geom && ST_MakeEnvelope(...)`) + TTL/ETag caching reduced P95 latency from `783.55 ms` to `384.45 ms` and lifted APDEX from `0.958` to `0.982`.
4. **Why Legacy `/api/events_all` Degrades Under Concurrency:** Every `GET /api/events_all` triggers a synchronous `UPDATE` (`deactivateExpiredEvents()`) against PostgreSQL before reading all rows. In contrast, our PostGIS MVT and OGC endpoints leverage `GIST` indexing (`event_geom_gix`) and LRU/TTL caching — verified by live telemetry showing `244` cache hits out of `250` JMeter MVT requests (**97.6% hot-tile hit rate**).

![JMeter HTML Dashboard — APDEX, Requests Summary & Statistics](images/ss/jmeter_dashboard_summary.png)

![JMeter Response Time Percentiles Across All 5 Endpoints](images/ss/jmeter_response_percentiles.png)

---

## 5. Docker Packaging & One-Command Peer Testing (Task 4 — 15%)

To ensure peer reviewers and instructors can spin up the complete DiDE + PostGIS stack in one command without installing PostgreSQL, pgAdmin, or Node.js locally, we created:
- [`Dockerfile`](Dockerfile) — Lean `node:22-slim` production image with built-in `/health` Docker `HEALTHCHECK` and automatic database bootstrap (`scripts/bootstrap-db.js`).
- [`docker-compose.app.yml`](docker-compose.app.yml) — Full stack combining `postgis/postgis:15-3.4` + `dide-app`, automatically initializing schema (`1_database_tables.sql`) and 20 Beytepe Campus demo events (`5_demo_seed.sql`).
- [`.dockerignore`](.dockerignore) & [`.env.example`](.env.example) — Clean image build context and documented configuration template.

### Option A — Run Pre-Built Image + PostGIS via Docker Compose (Recommended)
```bash
git clone -b 2210674066-ogc-mvt-pwa https://github.com/erkocaer2/GMT458-Final-Project-DiDE.git
cd GMT458-Final-Project-DiDE
cp .env.example .env   # set your own PGPASSWORD, JWT_SECRET, and EMAIL_ENCRYPTION_KEY
docker compose -f docker-compose.app.yml up --build
```
Then open **http://localhost:3000**, Swagger UI at **http://localhost:3000/api/docs**, or connect QGIS to **http://localhost:3000/api/ogc**.

### Option B — Pull Pre-Built Image Directly from GitHub Container Registry (GHCR)
```bash
docker pull ghcr.io/erkocaer2/gmt458-final-project-dide:latest
```
*(Note: The existing upstream `docker-compose.yml` for OSRM routing was intentionally left untouched to guarantee zero breaking changes for upstream maintainers.)*

---

## 6. Cloud Deployment on Render with SSL/HTTPS (Task 5 — 15%)

The project is deployed via Infrastructure-as-Code ([`render.yaml`](render.yaml)) on **Render.com** using the Docker runtime paired with a managed PostgreSQL + PostGIS database (`dide-postgis-db`):

- **Public HTTPS URL:** https://dide-web-gis-2210674066.onrender.com/
- **SSL/TLS Certificate:** Automatically provisioned and renewed by Render/Cloudflare over TLS 1.3 (`HTTP/3 h3=":443"`), enabling browser **Geolocation API (GPS)** and **Service Worker (PWA)** registration — both of which require a secure HTTPS origin.
- **Automated Schema & Seed Provisioning:** `scripts/bootstrap-db.js` runs idempotently on container startup (`CREATE EXTENSION IF NOT EXISTS postgis`, core tables, and Beytepe Campus demo dataset) and passes Render's `/health` probe.
- **Continuous Deployment:** Auto-Deploy on commit is enabled on branch `2210674066-ogc-mvt-pwa`, plus a Render Deploy Hook is integrated into our GitHub Actions CD stage.

---

## 7. Continuous Integration & Continuous Deployment with GitHub Actions (Task 6 — 15%)

The full CI/CD pipeline is defined in [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml) and executes automatically on every `push` and `pull_request`:

1. **`unit-and-postgis-integration` (CI — Test & Live PostGIS Smoke):**
   - Spins up a live **`postgis/postgis:15-3.4`** service container in GitHub Actions.
   - Runs `node --check` syntax verification across all backend & frontend JS modules.
   - Executes our automated unit & HTTP integration suite (`npm test` → [`tests/ogc-mvt-pwa.test.js`](tests/ogc-mvt-pwa.test.js)) testing OGC bbox/datetime/pagination validators, GeoJSON `[lon, lat]` coordinate ordering, ETag `304`, MVT cache `MISS → HIT`, idempotent `client_uuid` offline sync deduplication, role guards, and PWA manifest/SW integrity.
   - Boots the real DiDE Express server against the live PostGIS service and verifies real `ST_AsMVT` binary protobuf tile generation (`HTTP 200`, `X-Tile-Cache: MISS` → `HIT`) and OGC API responses.
2. **`docker-build-and-publish` (CD — Container Registry):**
   - Builds the production Docker image via Docker Buildx with GitHub Actions layer caching and pushes `latest` and `sha-*` tags to **GHCR** (`ghcr.io/erkocaer2/gmt458-final-project-dide`).
3. **`deploy-render` (CD — Cloud Release):**
   - Triggers the Render HTTPS deployment webhook once tests and Docker packaging succeed.

![GitHub Actions CI/CD — All 3 Jobs Passing](images/ss/github_actions_cicd.png)

---

## 8. AI Usage Report — Max. 1 Page (Task 7 — 10%)

### How I Utilized AI & What I Learned
During this project, I used an agentic AI coding assistant (Antigravity / Gemini) as an engineering collaborator rather than a blind code generator. I first directed the AI to inspect the upstream DiDE repository (`8,724`-line `index.js`, `17,958`-line `public/app.js`, and all 23 open pull requests) so I could identify genuine architectural gaps not duplicated by peers. After choosing the **"Field-to-Standards GIS"** scope (OGC API – Features + PostGIS `ST_AsMVT` + Offline-First PWA), I kept every new feature isolated in small modular files (`routes/`, `services/`, `public/js/`, `tests/`) so I could read, trace, and verify every SQL query and route myself.

**Key takeaways from using AI with guardrails:**
- Reviewing existing code before generating new code prevented duplicating features already built into DiDE (such as its built-in `gzipStatic` helper and `event_geom_gix` index).
- Writing automated unit and live PostGIS integration tests (`node:test` + GitHub Actions `postgis:15-3.4` service container) was essential to prove AI-assisted SQL and HTTP handlers actually work end-to-end instead of relying on plausible-looking code.
- Separating business logic from the 8.7k-line monolith makes PR review, debugging, and long-term maintenance dramatically easier.

### Real Errors Encountered & How We Fixed Them
1. **PostGIS `ST_Extent` `GROUP BY box2d` Risk & `ST_Transform` GIST Index Utilization:** Our initial draft of `routes/ogc.js` grouped by a `box2d` subquery from `ST_Extent(e.geom)`, and `routes/tiles.js` filtered tiles via `ST_Transform(e.geom, 3857) && bounds.geom`, which bypasses the existing EPSG:4326 GIST index (`event_geom_gix`) when functional 3857 indexes cannot be created. **Fix:** Refactored `getEventsExtent()` into a single flat aggregate query, and rewrote the MVT filter to transform the tile envelope once (`ST_Transform(ST_TileEnvelope($1,$2,$3), 4326)`) so `e.geom && bounds.geom_4326` always hits the EPSG:4326 GIST index.
2. **GitHub Actions Workflow Validation Failure (`Unrecognized named-value: 'secrets'`):** On run `#1` (`fcf2bf6`), `.github/workflows/ci-cd.yml` failed immediately because GitHub Actions forbids referencing `secrets.RENDER_DEPLOY_HOOK_URL` inside a job-level `if:` condition. **Fix:** Moved the secret check into the step's `env:` block and guarded execution with `[ -z "$RENDER_DEPLOY_HOOK_URL" ]` (`dbc2003`), after which all 3 CI/CD jobs passed green in `1m 46s`.
3. **Apache JMeter PowerShell Argument Splitting & Tile Coordinate Mismatch:** Running `jmeter.bat` under Windows PowerShell 5.1 split `-JHOST=dide-web-gis-2210674066.onrender.com` at the dot (`.onrender.com`), causing `Unknown arg`. Additionally, an initial hand-estimated tile `12/2420/1551` missed Beytepe Campus by one row. **Fix:** Computed exact Web Mercator XYZ indices mathematically (`z=12 → x=2420, y=1552` for `39.87009, 32.73185`) and invoked `ApacheJMeter.jar` directly with quoted `-J` flags, achieving `1,250/1,250` HTTP 200 samples (`0.00%` error).
4. **GitGuardian Secret Scanning Alert on Pull Request (`Generic Password`):** After opening PR #25, upstream GitGuardian flagged a hardcoded fallback password literal (`PGPASSWORD: ${PGPASSWORD:-...}`) inside `docker-compose.app.yml` (and Docker Buildx warned about `ENV` secrets in `Dockerfile`). **Fix:** Removed all hardcoded secret/password literals from `docker-compose.app.yml`, `Dockerfile`, `render.yaml` (`generateValue: true`), and `.env.example`, required runtime injection via `.env`, and rewrote the PR branch history cleanly so GitGuardian Security Checks pass `1/1`.

### Representative AI Prompts Used
1. *"Selam bulunduğun dosyadaki pdf ödev pdf i öncelikle bana ödevde ne istediğini anlat sonra seninle bu dosya içinde ödevi yapmaya başlayacağız"*
2. *"chrome da githubta repo olarakta açık pull requestlerden girip yapılanlara bi bakabilir misin olmayan bişey yapalım ve henüz forklamadım onu da yapabilirsin"*
3. *"peki bu 3 ünüde yapmak istesek nasıl olur"*
4. *"Pull request sonucu git guardian hatası aldık bunun sebebini bana bulabilir misin? Sonrasında sorunu gidermeye başlayacağım"*

---

## 9. Project Impact & Pull Request Summary (Task 8 — 20%)

- **Branch:** `2210674066-ogc-mvt-pwa` (prefixed with student ID `2210674066` as required)
- **Target Upstream Repository:** `banbar/GMT458-Final-Project-DiDE` (`main`)
- **Non-Breaking Integration:** Existing DiDE authentication, 2FA, supervisor panel, OSRM routing (`docker-compose.yml`), QField sync, and aggregation grid features remain **100% intact** (`index.js` modified by only +52/-1 lines).
- **Direct Ecosystem Value:** Turns DiDE into an **OGC-standard geospatial server** directly consumable in QGIS without GeoServer, cuts high-concurrency map tail latency in half via **PostGIS `ST_AsMVT`**, and enables **offline-resilient field data collection** via PWA + IndexedDB + idempotent UUID sync.

---

## 10. Repository Directory Structure (Task 1)

```text
GMT458-Final-Project-DiDE/
├── .github/workflows/ci-cd.yml       # GitHub Actions CI/CD (Tests + Live PostGIS + GHCR + Render CD)
├── routes/
│   ├── ogc.js                        # Native OGC API - Features (Part 1: Core) router
│   ├── tiles.js                      # Native PostGIS ST_AsMVT Vector Tile server + LRU cache
│   ├── offlineSync.js                # Idempotent UUID batch sync endpoint (/api/offline/sync)
│   └── geofence.js                   # PostGIS ST_DWithin Geofence watch zones & GeoRSS Atom feed
├── services/
│   └── openapiSpec.js                # OpenAPI 3.0.3 JSON generator & Swagger UI (/api/docs)
├── scripts/
│   └── bootstrap-db.js               # Idempotent PostGIS schema & demo data initializer
├── public/
│   ├── manifest.json                 # Installable PWA Web App Manifest
│   ├── sw.js                         # Offline-First Service Worker (Shell + Tiles + API cache)
│   └── js/
│       ├── offline-pwa.js            # IndexedDB field queue, offline interception & auto-sync UI
│       ├── ogc-mvt-panel.js          # Peer-friendly MVT live benchmark, fly-to-campus & QGIS panel
│       └── geofence-panel.js         # Interactive Geofence circle picker, alerts & GeoRSS UI
├── tests/
│   └── ogc-mvt-pwa.test.js           # Automated unit & HTTP integration tests (node:test)
├── performance/
│   ├── dide_load_test.jmx            # Reproducible Apache JMeter 5.6.3 benchmark plan
│   ├── results.jtl                   # Raw JMeter execution log (1,250 HTTPS samples)
│   └── statistics.json               # Aggregated JMeter endpoint metrics
├── images/ss/                        # All required report screenshots
│   ├── live_https_map.png
│   ├── geofence_watch_zones.png
│   ├── mvt_live_benchmark.png
│   ├── pwa_offline_modal.png
│   ├── swagger_api_docs.png
│   ├── jmeter_dashboard_summary.png
│   ├── jmeter_response_percentiles.png
│   └── github_actions_cicd.png
├── docs/initial_setup/
│   └── 5_demo_seed.sql               # Beytepe Campus demo dataset (20 observations)
├── Dockerfile                        # Production container image with /health check
├── docker-compose.app.yml            # One-command DiDE + PostGIS peer-review stack
├── render.yaml                       # Render.com HTTPS Blueprint (Docker + PostgreSQL)
├── .env.example                      # Environment variable configuration template
└── README.md                         # Final Project Report
```

---

## 11. References (Scopus-Indexed)

1. **Huang, M., Fan, X., Jian, H., Zhang, H., Guo, L., & Di, L. (2022).** Bibliometric Analysis of OGC Specifications between 1994 and 2020 Based on Web of Science (WoS). *ISPRS International Journal of Geo-Information*, 11(4), 251. https://doi.org/10.3390/ijgi11040251
2. **Nétek, R., Masopust, J., Pavlíček, F., & Pechanec, V. (2020).** Performance Testing on Vector vs. Raster Map Tiles—Comparative Study on Load Metrics. *ISPRS International Journal of Geo-Information*, 9(2), 101. https://doi.org/10.3390/ijgi9020101
3. **Iadanza, C., Trigila, A., Starace, P., Dragoni, A., Biondo, T., & Roccisano, M. (2021).** IdroGEO: A Collaborative Web Mapping Application Based on REST API Services and Open Data on Landslides and Floods in Italy. *ISPRS International Journal of Geo-Information*, 10(2), 89. https://doi.org/10.3390/ijgi10020089
