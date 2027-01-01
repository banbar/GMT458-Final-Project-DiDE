# DiDE — Spatial Heatmap & Analytics Dashboard Extension

**Course:** GMT 458 – Web GIS (Hacettepe University, Department of Geomatics Engineering)  
**Student ID:** `2220674003`  
**Branch:** `2220674003-heatmap-analytics`  
**Upstream Repository:** [banbar/GMT458-Final-Project-DiDE](https://github.com/banbar/GMT458-Final-Project-DiDE)  
**Docker Image (GHCR):** `ghcr.io/oguziliye/gmt458-final-project-dide:latest`  
**Live HTTPS Deployment:** [https://gmt458-final-project-dide-aiko.onrender.com/](https://gmt458-final-project-dide-aiko.onrender.com/)  
**GitHub Actions CI/CD:** [Workflow Runs](https://github.com/OguzIliye/GMT458-Final-Project-DiDE/actions)

---

## Table of Contents

1. [Contribution & Academic Justification (Scopus References)](#1-contribution--academic-justification)
2. [Implemented Features & Screenshots](#2-implemented-features--screenshots)
3. [Performance Investigation with Apache JMeter](#3-performance-investigation-with-apache-jmeter)
4. [Docker Packaging & Quick Start](#4-docker-packaging--quick-start)
5. [Cloud Deployment & SSL / HTTPS](#5-cloud-deployment--ssl--https)
6. [GitHub Actions CI/CD Pipeline](#6-github-actions-cicd-pipeline)
7. [AI Usage Report (Max. 1 Page)](#7-ai-usage-report)
8. [Repository Structure & Pull Request Summary](#8-repository-structure--pull-request-summary)

---

## 1. Contribution & Academic Justification

### Problem Statement & Motivation

**Digital Detectives of Environment (DiDE)** is an open-source participatory Web GIS platform built on Node.js, Express, PostgreSQL/PostGIS, and Leaflet.js that allows citizens, experts, and supervisors to collect and manage location-based environmental reports. While DiDE excels at point-based field data collection, multimedia attachment, role-based access control, and WFS/QField integration, decision-makers and citizens inspecting dense crowdsourced point clouds face three practical challenges:

1. **Visual Clutter & Hotspot Ambiguity:** Raw point markers and basic marker clusters make it difficult to perceive continuous spatial density gradients or distinguish high-agreement priority zones from isolated reports.
2. **Lack of Interactive Spatiotemporal Analytics:** Supervisors and citizens had no unified dashboard to inspect temporal reporting trends, category proportions, media coverage, or top spatial hotspots without exporting data into desktop GIS software.
3. **Database Query Scalability Under Concurrent Load:** Aggregating and filtering spatial records dynamically on every request without spatial indexing (`GiST`) and short-lived caching creates unnecessary PostGIS CPU load under concurrent Web GIS traffic.

### Proposed Extension

To address these gaps without disrupting DiDE's existing architecture, this contribution introduces a modular **Spatial Heatmap & Analytics Dashboard** backed by PostGIS spatial operations and caching:

- **Interactive Kernel Density Heatmap (`Leaflet.heat`):** Real-time density overlay on the main Leaflet map with interactive controls for kernel **radius**, **blur**, **weighting mode** (uniform event count vs. community agreement count `1 + num_agrees`), **marker visibility toggle**, and a **chronological Timeline Playback slider**.
- **Spatial Analytics Dashboard (`Chart.js` + PostGIS):** Filterable modal dashboard (by event type and date range) featuring 4 KPI cards, a daily temporal trend chart, a category distribution chart, **PostGIS `ST_SnapToGrid` spatial hotspot clusters** (clicking any hotspot smoothly flies the map to that cluster and activates the heatmap), and one-click **RFC 4180 CSV export** (UTF-8 BOM).
- **PostGIS Spatial Indexing & In-Memory TTL Caching:** Adds a `GiST` spatial index (`event_geom_gix`), a composite temporal index (`event_active_created_idx`), bounding-box (`ST_MakeEnvelope`) filtering, a `/api/health` readiness endpoint, and configurable TTL response caching (`ANALYTICS_CACHE_TTL_MS`).
- **Full Localization & Theme Support:** Native Turkish (`TR`) and English (`EN`) translations and Light/Dark mode styling.

### Academic Justification (Scopus-Indexed References)

1. **Goodchild, M. F. (2007).** *Citizens as sensors: the world of volunteered geography.* **GeoJournal**, 69(4), 211–221. https://doi.org/10.1007/s10708-007-9111-y  
   > Establishes the theoretical foundation of Volunteered Geographic Information (VGI) and participatory environmental sensing, highlighting the need for effective synthesis and validation tools so citizen-contributed spatial observations become actionable geographic knowledge.

2. **Zhang, G. (2022).** *Detecting and Visualizing Observation Hot-Spots in Massive Volunteer-Contributed Geographic Data across Spatial Scales Using GPU-Accelerated Kernel Density Estimation.* **ISPRS International Journal of Geo-Information**, 11(1), 55. https://doi.org/10.3390/ijgi11010055  
   > Demonstrates that Kernel Density Estimation (KDE) heatmaps are an effective visual-analytics method for uncovering spatial hot-spots in volunteer-contributed geographic datasets across scales, motivating our interactive radius/blur/agreement-weighted heatmap layer.

3. **Zafeiropoulos, V., et al. (2025).** *GIS-Based Dashboards as Advanced Geospatial Applications for Climate Change Education and Teaching the Future.* **ISPRS International Journal of Geo-Information**, 14(2), 89. https://doi.org/10.3390/ijgi14020089  
   > Highlights how interactive web-based GIS dashboards combining KPIs, temporal charts, and linked map views significantly improve environmental decision-making, public comprehension, and engagement compared to static map layers alone.

---

## 2. Implemented Features & Screenshots

### 2.1 Main Map Integration
Two new theme-aware controls (**Isı Haritası / Heatmap** and **Analitik / Analytics**) are integrated directly into DiDE's top navigation bar while preserving all existing citizen, expert, and supervisor workflows.

![Main Map View](images/ss/01_main_map.png)

### 2.2 Interactive Kernel Density Heatmap & Timeline Playback
Activating the Heatmap automatically focuses on the data extent (Hacettepe Beytepe Campus case study) and displays a floating control panel with live **Radius**, **Blur**, **Weight Mode** (Event Count vs. Agreement Weighted), **Timeline Playback** (`Play/Pause` + date scrubbing), and **Hide Markers** controls.

![Heatmap Active on Beytepe Campus](images/ss/02_heatmap_active.png)

### 2.3 Spatial Analytics Dashboard & PostGIS Hotspots
The Analytics Dashboard dynamically queries `/api/analytics/summary`, displaying KPI cards, a daily temporal trend line chart, a category doughnut chart, one-click **CSV export**, and the top 8 **PostGIS `ST_SnapToGrid` spatial hotspots** that fly the map directly to the cluster when clicked.

![Spatial Analytics Dashboard](images/ss/03_analytics_dashboard.png)

### 2.4 Mobile Responsiveness (HTTPS Field Ready)
Both the interactive Heatmap controls and the Spatial Analytics Dashboard adapt cleanly to mobile screens (`390×844`), with HTTPS enabling native mobile GPS geolocation and camera capture.

| Mobile Heatmap View | Mobile Analytics Dashboard |
| :---: | :---: |
| ![Mobile Heatmap](images/ss/07_mobile_heatmap.png) | ![Mobile Dashboard](images/ss/08_mobile_dashboard.png) |

---

## 3. Performance Investigation with Apache JMeter

To evaluate the scalability and responsiveness of DiDE's new and existing Web GIS endpoints, we created a reproducible **Apache JMeter 5.5** load test plan ([performance/dide_load_test.jmx](performance/dide_load_test.jmx)) and runner script ([performance/run_jmeter.ps1](performance/run_jmeter.ps1)).

### Test Configuration
- **Tool:** Apache JMeter 5.5 (non-GUI CLI mode with HTML Dashboard generation)
- **Workload:** **50 concurrent virtual users**, 10s ramp-up, **10 loops** across 5 endpoints = **2,500 HTTP requests per scenario** (5,000 total requests)
- **Endpoints Tested:**
  1. `GET /api/health`
  2. `GET /api/events_all`
  3. `GET /api/analytics/heatmap?weight=agrees&bbox=32.70,39.84,32.78,39.90`
  4. `GET /api/analytics/summary`
  5. `GET /api/analytics/export.csv`
- **Comparison Scenarios:**
  - **Uncached (`ANALYTICS_CACHE_TTL_MS=0`):** Every request executes live PostGIS queries.
  - **Cached (`ANALYTICS_CACHE_TTL_MS=15000`):** PostGIS `GiST` index + 15-second in-memory TTL cache for analytics read endpoints.

### Quantitative Results (2,500 Requests per Scenario, 0.00% Error Rate)

| Endpoint | Samples | Uncached Mean (ms) | Cached Mean (ms) | Improvement | Uncached P95 (ms) | Cached P95 (ms) | Uncached P99 (ms) | Cached P99 (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `GET /api/analytics/summary` | 500 | 5.36 | **2.56** | **-52.2%** | 9.0 | **4.0** | 33.87 | **6.00 (-82.3%)** |
| `GET /api/analytics/heatmap` (BBOX) | 500 | 4.52 | **2.76** | **-38.9%** | 8.0 | **4.0** | 13.99 | **7.00 (-50.0%)** |
| `GET /api/analytics/export.csv` | 500 | 5.06 | **4.32** | -14.6% | 10.0 | **7.0** | 13.00 | **10.00** |
| `GET /api/events_all` | 500 | 8.62 | **7.63** | -11.5% | 16.0 | **12.0** | 23.99 | **16.99** |
| `GET /api/health` | 500 | 3.88 | **3.29** | -15.2% | 9.0 | **7.0** | 16.97 | **9.99** |
| **TOTAL** | **2,500** | **5.49** | **4.11** | **-25.1%** | **11.0** | **9.0** | **18.00** | **13.00** |

- **Throughput:** `253.96 req/s` (Cached) vs. `251.84 req/s` (Uncached)
- **APDEX Score:** **1.000** across all 5 endpoints (0% error rate)

### JMeter HTML Dashboard Screenshots

**Cached Scenario (`ANALYTICS_CACHE_TTL_MS=15000`):**
![JMeter Cached Report](images/ss/04_jmeter_report_cached.png)

**Uncached Scenario (`ANALYTICS_CACHE_TTL_MS=0`):**
![JMeter Uncached Report](images/ss/05_jmeter_report_uncached.png)

---

## 4. Docker Packaging & Quick Start

The application is packaged as a lightweight, non-root **Node.js 22 Alpine** Docker image ([Dockerfile](Dockerfile)) with a built-in `HEALTHCHECK` against `/api/health`. For instant testing by peers and the instructor, [docker-compose.app.yml](docker-compose.app.yml) spins up both **PostGIS 16** (auto-initialized with schema + 60 Hacettepe Beytepe demo events) and the **DiDE Web App** in one command:

```bash
# 1. Clone this branch
git clone -b 2220674003-heatmap-analytics https://github.com/OguzIliye/GMT458-Final-Project-DiDE.git
cd GMT458-Final-Project-DiDE

# 2. Create .env from template and set PGPASSWORD, JWT_SECRET, EMAIL_ENCRYPTION_KEY
cp .env.example .env

# 3. Start PostGIS + DiDE Web App (auto-seeds 60 Hacettepe demo events)
docker compose -f docker-compose.app.yml up --build
```

Then open **http://localhost:3000** and click **Isı Haritası (Heatmap)** or **Analitik (Analytics)** in the top bar.

Alternatively, pull the pre-built image directly from GitHub Container Registry:
```bash
docker pull ghcr.io/oguziliye/gmt458-final-project-dide:latest
```

---

## 5. Cloud Deployment & SSL / HTTPS

The Dockerized DiDE application is deployed live on **Render** (Frankfurt EU Central region) connected to a managed **Neon PostgreSQL / PostGIS** database (`DATABASE_URL` with SSL):

- **Live HTTPS Application:** [https://gmt458-final-project-dide-aiko.onrender.com/](https://gmt458-final-project-dide-aiko.onrender.com/)
- **Live Health Check Endpoint:** [https://gmt458-final-project-dide-aiko.onrender.com/api/health](https://gmt458-final-project-dide-aiko.onrender.com/api/health)
- **Live Analytics Summary API:** [https://gmt458-final-project-dide-aiko.onrender.com/api/analytics/summary](https://gmt458-final-project-dide-aiko.onrender.com/api/analytics/summary)
- **SSL / HTTPS:** Enforced automatically via TLS certificates managed by Render so browser Geolocation API (`navigator.geolocation`), camera/video capture, and secure JWT cookies operate cleanly over `https://`.
- **Blueprint:** [render.yaml](render.yaml) (compatible with Render, AWS App Runner / ECS / EC2, or Railway).

![Live HTTPS Deployment on Render](images/ss/06_live_https_deployment.png)

---

## 6. GitHub Actions CI/CD Pipeline

Continuous Integration and Continuous Deployment are automated in [.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml) on every push and pull request:

```mermaid
flowchart LR
    A["Push / PR to GitHub"] --> B["Job 1: Test\nnode --check + npm test (6 tests)"]
    B --> C["Job 2: Docker Build & Push\nBuildx -> GHCR (latest + sha)"]
    C --> D["Job 3: Continuous Deployment\nTrigger Cloud Deploy Hook"]
```

1. **Test Job:** Installs dependencies (`npm ci`), checks JS syntax (`index.js`, `routes/analytics.js`, `public/analytics.js`), and runs `npm test` (`tests/analytics.test.js` — 6 unit & mocked-DB route tests).
2. **Docker Build & Push Job:** Builds the production Docker image with Buildx layer caching and publishes it to `ghcr.io/oguziliye/gmt458-final-project-dide`.
3. **Deploy Job:** Triggers the remote cloud deploy webhook (`RENDER_DEPLOY_HOOK_URL` secret) on pushes, keeping the hosted HTTPS instance automatically up to date.

---

## 7. AI Usage Report

### How AI Was Utilized & What I Learned
AI coding assistance was used as a structured pair-programming tool throughout this assignment: first to analyze the 8,700-line `index.js` and 17,900-line `public/app.js` of the existing DiDE codebase without introducing regressions, then to design a cleanly modularized architecture (`routes/analytics.js`, `public/analytics.js`, `tests/analytics.test.js`) rather than editing monolith logic blindly. Through this process, I learned how to inspect startup environment validations in an unfamiliar Express/PostGIS codebase, how PostGIS `GiST` indexes and `ST_SnapToGrid` / `ST_MakeEnvelope` operate under concurrent JMeter load, how to containerize a Node.js + PostGIS stack with health checks, and how to automate testing and image publishing via GitHub Actions.

### Errors Encountered & How They Were Fixed
1. **Container Startup Crash (`EVENT_TYPE_VALIDITY_UNITS` missing):** On the first `docker compose up`, `dide-web` exited immediately because `index.js` enforces strict startup validation for `EVENT_TYPE_VALIDITY_UNITS`. *Fix:* Inspected container logs (`docker logs dide-web`), traced the validation check in `index.js`, and added `EVENT_TYPE_VALIDITY_UNITS=days;months;seconds` to `docker-compose.app.yml`, `.env.example`, and `render.yaml`.
2. **JMeter 0-Request Run in PowerShell:** The initial JMeter command passed `-JHOST=$TargetHost` unquoted in Windows PowerShell, causing PowerShell to pass literal `$TargetHost` to Docker and JMeter to record 0 samples. *Fix:* Wrapped JMeter `-J` flags in double quotes (`"-JHOST=$TargetHost"`) in `performance/run_jmeter.ps1`, after which all 2,500 requests executed with 0% errors.
3. **Heatmap Control Panel Clipped & Map Zoomed Out:** Visual inspection of the first screenshot revealed `#hm-control-panel` was hidden by `#map-wrap` layout stacking and the map opened at country zoom (`z=6`). *Fix:* Mounted `#hm-control-panel` as a fixed overlay (`z-index: 9000`) on `document.body` and added automatic `map.fitBounds()` on heatmap activation so Beytepe Campus hotspots render immediately.

### Representative AI Prompts Used
- *"Examine `26_27_final_project_guidelines.pdf` and list all assignment requirements; inspect the DiDE GitHub repo and propose realistic geospatial extensions."*
- *"Design a modular Heatmap + Spatial Analytics Dashboard (`routes/analytics.js`, `public/analytics.js`) with PostGIS `ST_SnapToGrid` hotspots, BBOX filtering, TTL caching, and unit tests without breaking existing DiDE routes."*
- *"Create a production `Dockerfile`, a one-command `docker-compose.app.yml` with PostGIS + Hacettepe demo seed data, a GitHub Actions CI/CD workflow, and an Apache JMeter load test comparing cached vs. uncached performance."*

---

## 8. Repository Structure & Pull Request Summary

```text
GMT458-Final-Project-DiDE/
├── routes/
│   └── analytics.js                  # New: Heatmap, Summary, CSV Export & Health API + TTL Cache
├── public/
│   ├── analytics.js                  # New: Leaflet.heat, Timeline Playback & Chart.js Dashboard
│   └── analytics.css                 # New: Light/Dark theme styles for Heatmap & Dashboard
├── tests/
│   └── analytics.test.js             # New: Unit & Express route tests (node:test)
├── performance/
│   ├── dide_load_test.jmx            # New: Apache JMeter 5.5 load test plan
│   ├── run_jmeter.ps1                # New: Dockerized JMeter runner script
│   ├── report_cached/                # Generated JMeter HTML report (cached)
│   └── report_uncached/              # Generated JMeter HTML report (uncached)
├── images/ss/                        # Report screenshots (UI + JMeter)
├── docs/initial_setup/
│   ├── 1_database_tables.sql         # Updated: Added PostGIS GiST & temporal indexes
│   └── 5_demo_seed_hacettepe.sql     # New: Idempotent Hacettepe Beytepe demo dataset (60 events)
├── .github/workflows/ci-cd.yml       # New: GitHub Actions CI/CD (Test -> GHCR -> Deploy)
├── Dockerfile                        # New: Production Node 22 Alpine container
├── docker-compose.app.yml            # New: One-command PostGIS + DiDE testing stack
├── render.yaml                       # New: Cloud deployment blueprint with managed HTTPS
└── .env.example                      # New: Complete environment variable template
```

All changes are developed on branch **`2220674003-heatmap-analytics`** and submitted as a clean Pull Request to `banbar/GMT458-Final-Project-DiDE`.
