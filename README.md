# EcoDiDeloji: Gamified Multi-Ecosystem Conservation & Spatial Discovery Extension for DiDe

<div align="center">

[![GMT 458](https://img.shields.io/badge/GMT%20458-Web%20GIS%20Final%20Project-1B4332?style=for-the-badge)](https://github.com/banbar/GMT458-Final-Project-DiDE)
[![Live HTTPS Demo](https://img.shields.io/badge/Live%20HTTPS%20Demo-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://dide-greenscale.onrender.com)
[![Student ID](https://img.shields.io/badge/Branch-2220674014--dide--greenscale-40916C?style=for-the-badge)](#8-pull-request--project-impact-20)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](#4-docker-packaging-15)
[![JMeter GiST](https://img.shields.io/badge/ST__DWithin%20GiST--44.5%25%20Latency-40916C?style=for-the-badge)](#3-performance-investigation-with-apache-jmeter-10)
[![CI/CD](https://img.shields.io/badge/GitHub%20Actions-CI%2FCD-2088FF?style=for-the-badge&logo=github-actions&logoColor=white)](#6-github-actions-cicd-integration-15)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg?style=for-the-badge)](LICENSE)

**Extending [Digital Detectives of Environment (DiDe)](https://github.com/banbar/GMT458-Final-Project-DiDE) with a 4-stage progressive map avatar system (min. 5 badges per unlock), everyday ecosystem & positive observation reporting, an inverse-density 1×/2×/3× hexagonal discovery grid, PostGIS GiST spatial indexing, Docker packaging, HTTPS deployment, and CI/CD.**

</div>

---

## Table of Contents
1. [Repository Organization & Cleanup](#1-repository-organization--cleanup-compulsory)
2. [Contribution & Scientific Justification (Scopus References)](#2-contribution--scientific-justification-30)
3. [Performance Investigation with Apache JMeter](#3-performance-investigation-with-apache-jmeter-10)
4. [Docker Packaging](#4-docker-packaging-15)
5. [Cloud Deployment & HTTPS/SSL](#5-cloud-deployment--httpsssl-10--5)
6. [GitHub Actions CI/CD Integration](#6-github-actions-cicd-integration-15)
7. [AI Usage Report](#7-ai-usage-report-5--5)
8. [Pull Request & Project Impact](#8-pull-request--project-impact-20)

---

## 1. Repository Organization & Cleanup (Compulsory)

- Forked `banbar/GMT458-Final-Project-DiDE` into `ozgeozdmr/GMT458-Final-Project-DiDE`.
- Resolved the legacy Git merge conflict (`<<<<<<< HEAD` / `>>>>>>>`) in the original `README.md`.
- Organized all extensions cleanly into dedicated folders:

```text
GMT458-Final-Project-DiDE/
├── src/
│   └── greenscale.js                     # v2 Eco-Gamification, 1x-3x Hex Grid, ST_DWithin Explore & GiST setup
├── public/
│   ├── greenscale-theme.css              # 3 Green Tones + Warm Cream + Red Polka-Dot visual identity
│   └── greenscale-ui.js                  # 4-Stage SVG Map Avatars, 5 Everyday Badges, Positive Bonus & Hex Grid UI
├── docs/
│   ├── AI_Usage_Report.md                # Max. 1-page AI Usage Report (written by student)
│   └── initial_setup/
│       ├── 1_database_tables.sql         # Original DiDe schema
│       ├── 2_greenscale_indexes.sql      # PostGIS GiST spatial indexes (geometry + geography)
│       └── 3_seed_demo_data.sql          # 1,500 Ankara/Beytepe multi-ecosystem & positive demo records
├── performance/
│   ├── dide_load_test.jmx                # Apache JMeter load test plan
│   ├── before_baseline.jtl               # Raw JMeter results (No GiST Index)
│   ├── after_optimized.jtl               # Raw JMeter results (PostGIS GiST Active)
│   ├── benchmark_summary.json            # Aggregated JMeter metrics
│   └── generate_charts.py                # Reproducible chart generator
├── images/ss/
│   ├── jmeter_latency_comparison.png     # Before vs. After Avg & P95 latency chart
│   └── jmeter_throughput_comparison.png  # Before vs. After throughput chart
├── tests/
│   └── greenscale.test.js                # 4 automated unit tests (node --test)
├── .github/workflows/ci-cd.yml           # GitHub Actions CI/CD workflow
├── Dockerfile                            # Production Node.js 22 Alpine container image
├── docker-compose.app.yml                # One-command full stack (App + PostGIS 16)
└── render.yaml                           # One-click Render Blueprint with automatic HTTPS/SSL
```

---

## 2. Contribution & Scientific Justification (30%)

### 2.1. Vision & Design Contributions
To make **DiDe** genuinely engaging for long-term, multi-ecosystem conservation—while solving both **participant drop-off** and **spatial clustering (spatial bias)**—we designed and built four cohesive extensions:

1. **4-Stage Progressive Map Avatars with 5-Badge Unlock Gate (`GET /api/eco/profile`):**
   - Characters evolve in visual detail and perks across 4 ecological stages: **1. Dünyaya Geliş** *(0–4 badges)* → **2. Doğaya İlk Adım** *(5+ badges)* → **3. Doğanın Parçası Olma** *(10+ badges)* → **4. Doğayı Oluşturma** *(15+ badges)*.
   - **Strict Gate Rule:** At least **5 badges** must be completed before unlocking the next character stage. Unlocked avatars can be selected and displayed directly on the Leaflet map.
   - **Future Partnership Vision (*Benden*-style Eco-Discounts):** Higher character stages and positive scores are designed to unlock eco-friendly partner discounts (aligning naturally with DiDe's existing `companies` table).
2. **5 Everyday Ecosystem Badges + Positive Observations ("İyi İzler"):**
   - Rather than abstract jargon, each of the 5 badges provides concrete street-level examples (e.g., *💧 Su & Akıntı İzi:* overflowing manhole, pooled water on uneven pavement, building runoff, polluted lake; *🌿 Yeşil & Canlı Alan*; *♻️ Sokak & Toprak Temizliği*; *💨 Temiz Hava & Koku*; *☀️ Gölge & Serin Kent*).
   - **Positive Observations Bonus:** Citizens do not only report problems—they can also map positive nature/civic traces (*cat houses, bird nests, well-kept public spaces, and clean walking paths of min. 500–1,000 m*). Every **5 positive observations** awards **+50 bonus points** to the overall Ecological Balance Score.
3. **Inverse-Density Hexagonal Discovery Grid (`1× / 2× / 3×`) & Avatar Exploration Circle (`GET /api/eco/grid`, `GET /api/eco/explore`):**
   - **Anti-Clustering Spatial Multiplier:** Dense red zones (already heavily mapped) grant **1×**, medium yellow zones grant **2×**, and sparse light-green zones grant **3× bonus points**—actively guiding citizens into under-monitored ecosystems to drive spatial expansion.
   - **Avatar Exploration Circle & 100 m Duplicate Warning:** Clicking anywhere on the map moves the selected avatar there, draws a **500 m exploration circle**, queries PostGIS via `ST_DWithin` to report the live `1×/2×/3×` multiplier, and warns if an active observation already exists within **100 m** to prevent duplicate VGI records.
4. **Custom Eco Visual Identity (`public/greenscale-theme.css`) & PostGIS GiST Indexing (`2_greenscale_indexes.sql`):**
   - Styled with **3 green tones** (`#1B4332`, `#40916C`, `#95D5B2`), **warm cream** (`#FAF6EE`), and a subtle **red polka-dot** texture.
   - Added missing **PostGIS `GiST` spatial indexes** (`idx_event_geom_gist` and `idx_event_geog_gist`) on `public.event(geom)` to accelerate `ST_DWithin` and `ST_MakeEnvelope` spatial queries.

### 2.2. Scientific Justification (Scopus-Indexed References)
1. **See, L., Mooney, P., Foody, G., Bastin, L., Comber, A., Estima, J., Fritz, S., Kerle, N., Jiang, B., Laakso, M., Liu, H.-Y., Milčinski, G., Nikšič, M., Painho, M., Pődör, A., Olteanu-Raimond, A.-M., & Rutzinger, M. (2016).** Crowdsourcing, Citizen Science or Volunteered Geographic Information? The Current State of Crowdsourced Geographic Information. *ISPRS International Journal of Geo-Information*, 5(5), 55. https://doi.org/10.3390/ijgi5050055  
   *Justification:* Shows that gamification elements (badges, progressive levels/avatars, and point multipliers) are key drivers for sustaining long-term citizen participation in environmental VGI platforms.
2. **Basiri, A., Haklay, M., Foody, G., & Mooney, P. (2019).** Crowdsourced geospatial data quality: Challenges and future directions. *International Journal of Geographical Information Science*, 33(8), 1588–1593. https://doi.org/10.1080/13658816.2019.1593422  
   *Justification:* Identifies **spatial clustering / sampling bias** and duplicate entries as primary VGI quality challenges—directly motivating our **1×/2×/3× inverse-density multiplier grid** and **100 m proximity duplicate warning**.
3. **Breunig, M., Bradley, P. E., Jahn, M., Kuper, P., Mazroob, N., Rösch, N., Al-Doori, M., Stefanakis, E., & Jadidi, M. (2020).** Geospatial Data Management Research: Progress and Future Directions. *ISPRS International Journal of Geo-Information*, 9(2), 95. https://doi.org/10.3390/ijgi9020095  
   *Justification:* Demonstrates the necessity of PostGIS `GiST` spatial indexing for low-latency spatial queries (`ST_DWithin`, bounding-box filtering) under concurrent Web-GIS workloads.

---

## 3. Performance Investigation with Apache JMeter (10%)

We benchmarked our PostGIS spatial endpoints using **Apache JMeter** (`performance/dide_load_test.jmx`) against **1,500 geo-located records** with **30 concurrent users × 15 loops = 1,800 requests per phase (3,600 total requests, 0.00% errors)**:

- **Before (Baseline):** PostGIS `GiST` spatial indexes dropped (`public.event` full table scan).
- **After (Optimized):** PostGIS `GiST` spatial indexes (`idx_event_geom_gist` & `idx_event_geog_gist`) active.

| Endpoint | Before Avg (ms) | After Avg (ms) | Latency Change | Before P95 (ms) | After P95 (ms) | Error % |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `GET /api/eco/explore` *(`ST_DWithin` + 100 m Dup)* | 6.33 | **3.51** | **-44.5% (1.8× faster)** | 14.0 | **8.0** | 0.00% |
| `GET /api/eco/grid` *(1×–3× Hexagonal Grid)* | 5.54 | **4.44** | **-19.9%** *(Max 52→14 ms)* | 12.0 | **9.0** | 0.00% |
| `GET /api/eco/profile` *(Avatars & 5 Badges)* | 5.94 | **4.71** | **-20.7%** | 13.0 | **11.0** | 0.00% |
| `GET /api/health` | 3.78 | **2.92** | **-22.8%** | 10.0 | **7.0** | 0.00% |
| **OVERALL (1,800 Requests / Phase)** | **5.40 ms** | **3.90 ms** | **-27.8%** | **13.0 ms** | **9.0 ms** | **0.00%** |

![JMeter Latency Comparison](images/ss/jmeter_latency_comparison.png)

![JMeter Throughput Comparison](images/ss/jmeter_throughput_comparison.png)

---

## 4. Docker Packaging (15%)

Anyone (peers or instructor) can launch the full **DiDe-Eco v2 + PostGIS 16** stack with a single command:

```bash
cp .env.example .env   # Fill in your own PGPASSWORD, JWT_SECRET, EMAIL_ENCRYPTION_KEY
docker compose -f docker-compose.app.yml up -d --build

# Optional: load 1,500 Ankara/Beytepe multi-ecosystem & positive demo observations
docker cp docs/initial_setup/3_seed_demo_data.sql dide-postgis:/tmp/seed_v2.sql
docker exec -e PGCLIENTENCODING=UTF8 dide-postgis psql -U postgres -d dide_db -f /tmp/seed_v2.sql
```

Then open **http://localhost:3000** to test the **🍯 Bal Peteği (1×/2×/3×)**, **🎭 4-Stage Avatars**, **🏅 5 Everyday Badges**, and **Avatar Exploration Circle**.

---

## 5. Cloud Deployment & HTTPS/SSL (10% + 5%)

- **Live HTTPS Application URL:** **https://dide-greenscale.onrender.com** *(Managed TLS/SSL certificate enabled automatically by Render so browser GPS geolocation works securely in the field).*
- **Healthcheck Endpoint:** https://dide-greenscale.onrender.com/api/health

To reproduce this deployment, **[render.yaml](render.yaml)** configures a one-click **Render Blueprint** (Docker web service + PostgreSQL database + automatic Let's Encrypt **HTTPS/SSL** certificate):
1. Go to [Render](https://render.com) → **New +** → **Blueprint**.
2. Connect `ozgeozdmr/GMT458-Final-Project-DiDE` (`2220674014-dide-greenscale`).
3. Render automatically builds `Dockerfile`, monitors `/api/health`, and serves the app over `https://`.

---

## 6. GitHub Actions CI/CD Integration (15%)

Configured in **[.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml)**:
1. **`test-and-validate`:** Runs `npm ci`, syntax validation (`node --check index.js src/greenscale.js`), and all **4 automated unit tests** (`npm test` → `tests/greenscale.test.js`).
2. **`docker-build`:** Verifies that the production `Dockerfile` builds cleanly with Docker Buildx.
3. **`deploy-render`:** Triggers automatic deployment on push when `RENDER_DEPLOY_HOOK_URL` secret is configured.

---

## 7. AI Usage Report (5% + 5%)

👉 **[docs/AI_Usage_Report.md](docs/AI_Usage_Report.md)** *(Max. 1-page reflection report written by the student, including real errors encountered and prompts used).*

---

## 8. Pull Request & Project Impact (20%)

Developed cleanly on branch **`2220674014-dide-greenscale`** (branched directly from `main`) and submitted as a Pull Request to `banbar/GMT458-Final-Project-DiDE`.

---

## License

Distributed under the [GNU General Public License v3.0](LICENSE).
