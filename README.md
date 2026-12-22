# GMT 458 Final Assignment: Hotspot Detection for DiDE

**Student:** Barış Ersoy, 2220674045 · **Branch:** `2220674045-hotspot`

> This page is the final report. The original DiDE documentation follows [below](#dide).

| Task | Where |
|---|---|
| Contribution and reasoning | [Section 1](#1-contribution) |
| JMeter load test | [Section 3](#3-performance) |
| Docker | [Section 4](#4-run-it-with-docker) |
| Hosting and HTTPS | [Section 5](#5-deployment-and-https) |
| GitHub Actions | [Section 6](#6-cicd) |
| AI usage | [Section 7](#7-ai-usage) |
| Pull request | [Section 8](#8-pull-request) |

## 1. Contribution

This project adds a **Hotspots** tab to the supervisor panel. It finds places where events are densely packed, draws them as polygons, ranks them by number of events, and shows which event type dominates each one. The supervisor chooses the search distance, the minimum number of events, the event type and the dates. The result can be downloaded as GeoJSON.

![The Hotspots tab on the live site with four hotspots around Beytepe](images/ss/live-hotspots.jpg)

### Why DiDE needs it

Supervisors manage the overall quality of data collection, so they need to know where reports concentrate. The existing thematic map counts events per grid cell. It needs an aggregation layer, and a cell border can split one problem area into several cells. Marker clusters change with the zoom level, so they are not a stable analysis result either.

Two studies support the choice of method:

- Chu and Chen (2018) applied hotspot analysis to 2,245 geotagged photographs uploaded by the public. DBSCAN detected hotspot clusters effectively, and the results were generally consistent with hazard maps. DiDE events are the same kind of data: points contributed by people.
- Schubert et al. (2017) examine DBSCAN's running time and conclude that it performs competitively when it has effective indexes and reasonable parameter values. This is why the distance and minimum count are limited and visible to the user, and why Section 3 measures the cost.

DBSCAN also suits this task because the number of hotspots does not have to be known beforehand, and isolated events are left out as noise.

### Also fixed

- `leaflet.markercluster` was loaded without a version. Its 2.0.0 release is an ES module, which causes a script error on the page and disables marker clustering. It is now fixed to 1.5.3.
- Leftover Git merge markers were removed from the README.

## 2. How it works

1. The browser calls `GET /api/admin/hotspots` (supervisors and admins only).
2. `lib/hotspots.js` checks every parameter. Values are sent to PostgreSQL separately from the SQL text, which prevents SQL injection.
3. PostGIS selects active events and transforms them from EPSG:4326 to the UTM zone of the data's centre, so distances are in metres.
4. `ST_ClusterDBSCAN` labels the events. Each cluster becomes a convex hull with a buffer of half the search distance.
5. The server returns a GeoJSON FeatureCollection, and `public/hotspots.js` draws the map and table.

**Area and density.** Because the polygon is in UTM, its area is in square metres. One hectare is 10,000 m², so density is `events × 10,000 / area in m²`. For example, 186 events on 61.41 ha give 3.03 events/ha. The area includes the buffer, so densities are comparable only between searches with the same distance.

The query is explained step by step, together with an SQL injection review, in [docs/hotspot-sql-review.md](docs/hotspot-sql-review.md).

| Parameter | Range | Default |
|---|---|---|
| `eps`: search distance in metres | 10 to 5000 | 250 |
| `minpts`: minimum events, the event itself included | 2 to 200 | 5 |
| `event_type`: ids separated by commas | up to 50 | all |
| `from`, `to`: `YYYY-MM-DD` | | all dates |

**Tests.** `npm test` runs unit tests. With `TEST_DATABASE_URL` set, it also starts the real application on a temporary PostGIS database. These tests check access rights, that the four places planted in the demo data are found, that distances are in metres, that dates and inactive events are respected, that the limits 10 and 5000 of `eps` work, and that SQL injection attempts are refused. All 14 tests passed on 22 December 2026.

**Limitations.** One distance is used for the whole map, so a value that suits a campus may merge separate places in a dense city centre. A convex hull can cover empty ground in a curved cluster. One UTM zone is used, so the tool is meant for city or province scale. DBSCAN shows density, not statistical significance, and more reports can also mean more active users.

## 3. Performance

The load test (`performance/hotspots.jmx`) requests hotspots among 10,000 synthetic events. Each user sends 20 requests. DBSCAN has to process every selected event each time, so results are kept in memory for 30 seconds (`HOTSPOT_CACHE_MS`). The test was run with the cache off and on.

| Run | Requests | Errors | Mean (ms) | Median (ms) | p95 (ms) | Max (ms) | Requests/s |
|---|---:|---:|---:|---:|---:|---:|---:|
| cache_10-users | 200 | 0 | 7 | 3 | 10 | 254 | 118.0 |
| cache_25-users | 500 | 0 | 8 | 4 | 20 | 67 | 282.2 |
| cache_50-users | 1000 | 0 | 35 | 36 | 51 | 95 | 452.9 |
| no-cache_10-users | 200 | 0 | 825 | 879 | 931 | 1092 | 11.1 |
| no-cache_25-users | 500 | 0 | 2241 | 2300 | 2550 | 2724 | 10.7 |
| no-cache_50-users | 1000 | 0 | 4903 | 4906 | 5851 | 6656 | 9.9 |

![Median response time with and without the cache](images/ss/jmeter-cache-comparison.png)

- **Without the cache**, throughput stays at about 10 requests per second. Extra users only wait longer: the median rises from 0.9 s with 10 users to 4.9 s with 50.
- **With the cache**, 50 users get a median of 36 ms. The cost is that a result can be up to 30 seconds old.
- Identical requests that arrive together share one database query.

**Repeated with JMeter 5.6.3.** The same test was run again on GitHub Actions ([run 5](https://github.com/barisersoyy23/GMT458-Final-Project-DiDE/actions/runs/51121029704)):

| Run | Requests | Errors | Mean (ms) | Median (ms) | p95 (ms) | Max (ms) | Requests/s |
|---|---:|---:|---:|---:|---:|---:|---:|
| No cache, 10 users | 200 | 0 | 1,104 | 1,156 | 1,380 | 1,587 | 8.4 |
| No cache, 25 users | 500 | 0 | 3,199 | 3,272 | 3,714 | 4,733 | 7.5 |
| No cache, 50 users | 1,000 | 1 | 6,506 | 6,667 | 7,205 | 7,803 | 7.5 |
| Cache, 10 users | 200 | 0 | 5 | 2 | 6 | 307 | 112.7 |
| Cache, 25 users | 500 | 0 | 2 | 2 | 5 | 30 | 266.7 |
| Cache, 50 users | 1,000 | 0 | 4 | 3 | 12 | 35 | 525.2 |

The machine is different, but the result is the same: without the cache, more users only means longer waiting. One of the 1,000 requests of the largest run without a cache failed with status 500 after 5,009 ms. This matches DiDE's 5-second limit for getting a database connection: the pool holds 20 connections, and 50 users were waiting for them. With the cache there were no errors.

JMeter dashboard, 50 users without the cache:

![JMeter 5.6.3 dashboard without the cache](images/ss/jmeter-5.6.3-no-cache-50-users.png)

JMeter dashboard, 50 users with the cache:

![JMeter 5.6.3 dashboard with the cache](images/ss/jmeter-5.6.3-cache-50-users.png)

**10 or 30 seconds?** The first test above finishes in about 2 seconds, before either cache expires, so it cannot show the difference between the two. A longer test was therefore run with 50 users and 800 requests each, once per setting:

| Cache | Requests | Errors | Mean (ms) | Median (ms) | p95 (ms) | Max (ms) | Requests/s | Expiries during the test |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 s | 40,000 | 0 | 62 | 59 | 78 | 343 | 790.2 | 5 |
| 30 s | 40,000 | 0 | 67 | 66 | 86 | 370 | 727.7 | 1 |

Each time the cache expired, the requests waiting at that moment were slower (120 ms or more) while one new query ran. This happened every 10 seconds with the short setting and once with the long one. The 10-second run was slightly faster overall, but a shorter cache cannot make requests faster, so this is normal variation between two single runs. In practice both perform alike under this load. A 10-second cache gives fresher results for up to three times as many database queries. The default stays at 30 seconds, and `HOTSPOT_CACHE_MS=10000` selects the other.

**Was an index useful?** A partial index on `created_at` was also tried, with the median of five runs for each case:

| Events | All dates | All dates + index | Last 7 days | Last 7 days + index |
|---:|---:|---:|---:|---:|
| 1,000 | 6.1 ms | 5.5 ms | 1.8 ms | 1.6 ms |
| 10,000 | 163.6 ms | 156.1 ms | 4.7 ms | 3.5 ms |
| 50,000 | 2,817.5 ms | 2,894.0 ms | 19.2 ms | 14.8 ms |

It saved only a few milliseconds for short periods and nothing meaningful for all dates, because clustering takes the time, not finding the rows. The index was therefore not added. The last row also shows the limit: 50,000 events take almost 3 seconds, and all of them merge into one cluster with the default values.

*Test conditions: 22 December 2026. Except for the GitHub Actions run, JMeter 2.13 on Linux with 2 CPU cores was used. JMeter, DiDE and PostgreSQL shared the machine, so compare the runs with each other rather than reading them as production speeds. Raw results are in `performance/results/`. The GitHub Actions run used JMeter 5.6.3, and its HTML report is attached to that run.*

## 4. Run it with Docker

```bash
git clone --branch 2220674045-hotspot https://github.com/barisersoyy23/GMT458-Final-Project-DiDE.git
cd GMT458-Final-Project-DiDE
docker compose -f docker-compose.app.yml up -d --build --wait
```

Open <http://localhost:3000>, sign in as `demo_supervisor` with the password `Demo2026!.`, and open **Management > Hotspots**. The tables and 600 demo events are created on the first start. This account has no 2FA so that reviewers can sign in; the demo data is not meant for a real installation.

Stop it with `docker compose -f docker-compose.app.yml down`. Add `-v` to delete the data as well.

## 5. Deployment and HTTPS

`render.yaml` describes the web service and its PostgreSQL database on Render. Render provides the SSL certificate, so the site is served over `https`, which browsers also require before they share a visitor's location.

**Live site:** <https://dide-hotspot.onrender.com> (deployed on 22 December 2026; [health check](https://dide-hotspot.onrender.com/health))

Demo account for reviewers:

| Username | Password | Then open |
|---|---|---|
| `demo_supervisor` | `123456!` | Management > Hotspots |

The site holds only synthetic demo data, and this account is meant for testing. The free service sleeps when it is not used, so the first visit can take about a minute.

![Public map of the live site with clustered demo events](images/ss/live-public-map.jpg)

## 6. CI/CD

`.github/workflows/ci-cd.yml` runs on every push:

1. **Test:** unit and integration tests against PostGIS.
2. **Image:** builds the Docker image, starts it, signs in and checks that the four demo hotspots are found. The tested image is then published to GitHub Container Registry.
3. **Deploy:** Render deploys the commit only after these checks have passed.

The JMeter test is a fourth job that is started by hand.

![Successful GitHub Actions run with the test, image and jmeter jobs](images/ss/github-actions-success.png)

## 7. AI usage

### How I Used AI

In this project (**GMT 458 — DiDE Hotspot Detection**), I used **Claude Opus 5.6** as an end-to-end development and verification assistant. AI was used to scaffold and refine the backend spatial analysis, automated tests, Docker/CI configurations, and documentation draft, while I directed the workflow and reviewed the outputs.

* **Tech Stack & Scope:** PostGIS (`ST_ClusterDBSCAN`, `ST_Transform` to UTM, `ST_ConvexHull`, `ST_Buffer`), Node.js, Express, PostgreSQL 16 with a 30-second in-memory cache (`HOTSPOT_CACHE_MS`), JavaScript/Leaflet/GeoJSON frontend, Node.js built-in test runner (14 tests), Playwright browser verification, JMeter 2.13 load testing (10, 25, and 50 concurrent users over 10,000 events), Docker Compose, GitHub Actions, and Render deployment.

### What I Learned

* **DBSCAN Parameters (`eps` & `minpts`):** Increasing the search distance (`eps`) merges more distant events into larger hotspot clusters; increasing `minpts` requires higher local density, filtering sparser incidents out as noise.
* **Why UTM Transformation Matters:** Coordinates are stored in EPSG:4326 (degrees). Transforming them to an appropriate UTM zone via `ST_Transform` enables accurate meter-based distance calculations for `ST_ClusterDBSCAN` and `ST_Buffer`.
* **Index vs. Cache Trade-off:** A database index speeds up row filtering, but the main bottleneck here is the clustering computation itself. Caching the computed hotspot result in memory (with a short TTL such as 30s or 10s) reduces response times far more effectively than indexing alone.
* **Validation & Security:** Auditing `buildHotspotQuery` and the endpoint highlights how parameterized queries (`$1`, `$2`, `ANY(...)`) and strict parameter validation prevent SQL injection and malformed requests.

### Issues Encountered and Fixes

| Issue | Cause | Resolution |
| --- | --- | --- |
| `node --test` triggered unintended Artillery load test | `run-citizen-test.js` matched the default test discovery pattern and modified result files | Reverted modified files with Git and scoped the test command to `test/*.test.js`. |
| Broken map marker clustering | `leaflet.markercluster` was loaded without a pinned version, pulling an incompatible `2.0.0` release | Pinned the package version to `1.5.3`. |
| JMeter 2.13 failed to open the test plan | Library incompatibility in the older Linux package | Resolved with a lightweight wrapper launcher script. |
| Missing localization key (`gecersiz_istek`) | Error key had no translation entry | Added the corresponding message to EN, TR, and IT locale files. |

### Prompts Used

These are the assignment prompt and the later technical prompts. The core code was written earlier, in response to a general request in Turkish to do the work needed for the assignment. That request and all other prompts are quoted in the full [AI usage log](docs/ai/AI_LOG.md), which was compiled by Claude.

1. Assignment PDF (initial project prompt)
2. *"Add tests for `eps` boundary values 10 and 5000 in `lib/hotspots.js` and `test/*.test.js`, run `node --test test/*.test.js`, and report whether they pass."*
3. *"Add a density (`events/ha`) column to the hotspot table in `public/hotspots.js` and the related UI files, and briefly explain the area/unit calculation."*
4. *"Set `HOTSPOT_CACHE_MS` to 10 seconds, re-run the JMeter test, and summarize the difference from the previous 30-second run with exact numbers."*
5. *"Audit the hotspot endpoint and `buildHotspotQuery` for SQL injection, list any risks line by line, or prove why it is safe."*
6. *"Explain `buildHotspotQuery` step by step, showing parameter validation, UTM transformation, and how filters are bound."*
7. *"Review these changes and my actual prompts, update the AI usage section (especially Prompts used) in `README.md` to match them strictly, and show `git status` and `git diff --stat`."*

## 8. Pull request

The contribution was sent to the original repository as [pull request #6](https://github.com/banbar/GMT458-Final-Project-DiDE/pull/6) on 22 December 2026, from the branch `2220674045-hotspot`.

GitGuardian reports four hardcoded passwords in the pull request. They are the default passwords for the local Docker database, the demo account and the automated tests. None of them protects a real account or the live database, and the Docker values can be replaced with environment variables. The live site's secrets are generated by Render and are not in the repository, except for the password of the demo account, which is published above on purpose.

## References

Chu, H.-J., & Chen, Y.-C. (2018). Crowdsourcing photograph locations for debris flow hot spot mapping. *Natural Hazards, 90*(3), 1259–1276. https://doi.org/10.1007/s11069-017-3098-6 (Scopus EID: 2-s2.0-85033475793)

Schubert, E., Sander, J., Ester, M., Kriegel, H.-P., & Xu, X. (2017). DBSCAN revisited, revisited: Why and how you should (still) use DBSCAN. *ACM Transactions on Database Systems, 42*(3), Article 19. https://doi.org/10.1145/3068335 (Scopus EID: 2-s2.0-85026903118)

Both articles are indexed in Scopus (checked on 22 December 2026):

![Scopus search showing both references](images/ss/scopus-references.png)

---

# DiDe

<div align="center">

![DiDe Logo](https://img.shields.io/badge/DiDe-Location--Based%20Reporting%20Platform-blue?style=for-the-badge)

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg?style=for-the-badge)](https://www.gnu.org/licenses/gpl-3.0)
[![Node.js](https://img.shields.io/badge/Node.js-22+-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-13+-316192?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Bootstrap](https://img.shields.io/badge/Bootstrap-5.x-7952B3?style=for-the-badge&logo=bootstrap&logoColor=white)](https://getbootstrap.com/)

**An open-source, location-based event reporting and monitoring platform built on PostgreSQL/PostGIS. Users submit reports via web or mobile, and administrators track and manage them through an interactive map interface.**

[Features](#features) •
[Quick Start (Localhost)](#quick-start--localhost) •
[Production Deployment (Ubuntu)](#production-deployment--ubuntu-server) •
[Data Integration](#data-integration--case-study) •
[WFS Service](#wfs-service-setup) •
[Environment Variables](#environment-variables)

</div>


---
---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [System Requirements](#system-requirements)
- [Environment Variables](#environment-variables)
- [Quick Start (Localhost)](#quick-start--localhost)
- [Adding Supervisors and Users](#adding-supervisors-and-users)
- [Production Deployment (Ubuntu Server)](#production-deployment--ubuntu-server)
- [Data Integration (Case Study)](#data-integration--case-study)
- [WFS Service Setup](#wfs-service-setup)
- [Security](#security)
- [Project Structure](#project-structure)

---

## Features

**Map-Based Event Management** — Interactive map using Leaflet.js, report submission by clicking on the map or using live location, marker clustering.

**Multimedia Support** — Photo/video upload, direct camera capture, video recording, lightbox preview.

**Voice Input** — Voice descriptions using the Web Speech API.

**Role-Based Access Control** — User (submit reports), Supervisor (manage all reports, event types, users, and existing data integration).

**Filtering & Export** — Filter by date range, event type, user, email domain; GeoJSON export.

**Multi-Language Support** — Dynamic language system (default language configurable via `.env`; TR, EN, IT and more can be added).

**Existing Data Integration** — Display existing geographic data from PostgreSQL (buildings, roads, etc.) on the map as Public or Private layers.

**Aggregation Layer** — Hexagonal grid-based region selection and region-based event management.

**Raster Layer Support** — Display GeoTIFF files as background layers on the map.

**Security** — JWT tokens, 2FA/TOTP, email verification, bcrypt password hashing, XSS and SQL injection protection.

---

## Tech Stack

| Category | Technology |
|----------|-----------|
| Backend | Node.js, Express.js |
| Database | PostgreSQL + PostGIS |
| Authentication | JWT, bcrypt, Speakeasy (TOTP) |
| Frontend | Vanilla JavaScript, Bootstrap 5, Leaflet.js |
| Email | Nodemailer |
| File Handling | Multer |

---

## System Requirements

### For Localhost (Local Development)

- **Node.js** v18 or higher (v22+ recommended)
- **PostgreSQL** v13 or higher + **PostGIS** extension
- **npm**
- **pgAdmin 4** — Required for running SQL queries on your local machine. Download from [pgadmin.org](https://www.pgadmin.org/download/).
- **OS:** Windows, Linux, or macOS

> **Note for localhost users:** All SQL operations in this guide (creating databases, running table scripts, adding data) are performed through the **pgAdmin 4** graphical interface. Instructions below describe exactly where to click in pgAdmin 4.

### For Production (Ubuntu Server)

- **Ubuntu** 22.04 or 24.04 LTS
- **A registered domain name** — Required to obtain an SSL certificate. Without a domain, HTTPS/SSL cannot be configured.
- All other dependencies (Node.js, PostgreSQL, Nginx, etc.) are installed automatically by the setup script.

> **Note for production users:** All SQL operations on Ubuntu Server are performed through the **terminal** (psql command-line tool). There is no graphical interface on the server.

#### PostgreSQL Installation (Localhost only)

**Linux (Ubuntu/Debian):**
```bash
sudo apt update
sudo apt install postgresql postgresql-contrib postgis
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

**macOS:**
```bash
brew install postgresql postgis
brew services start postgresql
```

**Windows:** Download and install from [postgresql.org](https://www.postgresql.org/download/windows/). Install PostGIS via Stack Builder.

#### pgAdmin 4 Installation (Localhost only)

Download and install pgAdmin 4 from [pgadmin.org/download](https://www.pgadmin.org/download/). It is available for Windows, macOS, and Linux.

After installation, open pgAdmin 4 and connect to your local PostgreSQL server:
1. In the left panel, right-click **Servers** → **Register** → **Server**
2. Under the **General** tab, give it a name (e.g. `Local`)
3. Under the **Connection** tab: Host = `127.0.0.1`, Port = `5432`, Username = `postgres`
4. Enter your PostgreSQL password and click **Save**

---

## Environment Variables

Create a `.env` file in the project root directory. Parameters marked as **hardcoded** do not need to be added to `.env` — they are set automatically in the application code.

```env
# ── SERVER ──
PORT=3000                                          # Port the application runs on
                                                   # Example: PORT=3000
CORS_ORIGIN=http://localhost:3000                  # Comma-separated list of allowed frontend origins
                                                   # Example (production): CORS_ORIGIN=https://yourdomain.com

# ── POSTGRESQL DATABASE ──
PGUSER=postgres                                    # PostgreSQL username
PGPASSWORD=your_password                           # Enter your PostgreSQL password
PGDATABASE=dide_db                                 # Enter your Name of the database
PGPOOL_MAX=150                                     # Max number of DB connections in the pool
                                                   

# ── JWT SECURITY ──
JWT_SECRET=dev-secret                              # Secret key used to sign JWT tokens — must be a long random string in production
                                                   #You can write whatever you want in this section, but write something that's not easily guessable.
                                                   # Example: JWT_SECRET=xK9#mP2$qL8vRn5wYz
# ── EMAIL VERIFICATION ──
VERIFY_EMAIL_TEXT=terms_conditions.html            # HTML file displayed during email verification
                                                   # Example: VERIFY_EMAIL_TEXT=terms_conditions.html
# ── SMTP EMAIL ──
SMTP_HOST=smtp.gmail.com                           # SMTP server hostname
SMTP_PORT=587                                      
SMTP_USER=your@gmail.com                           # Enter Sender email address
SMTP_PASS=app_password                             # SMTP password or Gmail App Password  Example: SMTP_PASS=abcdefghijklmnop
SMTP_FROM_NAME=DiDe                                # Display name shown in the From field of outgoing emails
SMTP_FROM_EMAIL=your@gmail.com                     # Enter the same Sender email address
                                                  
# ── SITE SETTINGS ──
SITE_TITLE=DiDe                                    # Browser tab title and page heading
SITE_LOGO_URL=/DiDe-Logo.png                       # Path to the logo 

# ── ALLOWED EMAIL DOMAINS FOR REGISTRATION ──
ALLOWED_EMAIL_DOMAIN=                              # Semicolon-separated list of allowed email domains; leave empty to allow all
                                                   # Example: ALLOWED_EMAIL_DOMAIN=hacettepe.edu.tr;gmail.com
# ── MAP SETTINGS ──
MAP_INITIAL_LAT=45.4642                            # Map center latitude on first load for Milano (45.4642)
MAP_INITIAL_LNG=9.1900                             # Map center longitude on first load for Milano (9.1900)
MAP_INITIAL_ZOOM=12                                # Initial zoom level (1 = world, 12= Campus, 18 = street level)

# ── LANGUAGE SETTING ──
DEFAULT_LANG=IT                                    # Default UI language; must match a file name in the i18n/ folder  
                                                   # Example: TR, IT
# ── CASE STUDY (RASTER LAYER) ──
CASE_STUDY=Milano                                  # Folder name under case_study/; TIF files are read from case_study/<CASE_STUDY>/raw_data/Raster/
                                                   # Example: CASE_STUDY=Ankara  → reads from case_study/Ankara/raw_data/Raster/
# ── GIS / AGGREGATION SETTINGS ──
HOTSPOT_CACHE_MS=30000                             # How long hotspot results are kept in memory (ms); 0 = off
AGGREGATION_LAYER=                                 # PostGIS table name for the aggregation/hexagonal grid layer; leave empty to disable
                                                   # Example: AGGREGATION_LAYER=h3_milan
Display_Attribute=                                 # Column(s) shown in the aggregation grid info popup (semicolon-separated)
                                                   # Example: Display_Attribute=h3_index;district_name

# ── QFIELD SYNC ──
QFIELD_SYNC_ROOT=                                  # Absolute path to the QField sync folder; leave empty to disable
                                                   # Example: QFIELD_SYNC_ROOT=/var/www/dide/qfield-sync

                                                   
# Restrict GNSS? False: Data input by clicking on the map is okay.
restrictGNSS=False

OPEN_DATA=False
LICENSE_CITIZEN=citizen_license.txt
LICENSE_EXPERT=expert_license.txt
LICENSE_SUPERVISOR=expert_license.txt

EMAIL_ENCRYPTION_KEY=cbd22be5476baa21cd11402858bfdde4699d022d90ad83b9246f5f9936fd341e

# ? (EVENT_TYPE_VALIDITY_UNITS=days;months;seconds)
EVENT_TYPE_VALIDITY_UNITS=seconds
```

> **For Gmail users:** Enable 2-Step Verification in your Google Account, then generate an App Password at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) and use it as `SMTP_PASS`.

---

## Quick Start — Localhost

Follow these steps in order to clone the project and run it on your local machine.

### Step 1: Clone the Repository

```bash
git clone https://github.com/Digital-Detectives-of-Environment/DiDe-Web.git
cd DiDe-Web/
```

### Step 2: Install NPM Packages

```bash
npm install
```

### Step 3: Create the Database and Core Tables (pgAdmin 4)

All database operations on localhost are done through **pgAdmin 4**.

**3a — Create the database:**
1. Open pgAdmin 4 and connect to your local server
2. In the left panel, right-click **Databases** → **Create** → **Database**
3. Enter `dide_db` as the database name and click **Save**


**3b — Create the core tables:**
1. In pgAdmin 4, with `dide_db` selected, open the **Query Tool**
2. Click **File** → **Open File** in the Query Tool toolbar
3. Navigate to `docs/initial_setup/1_database_tables.sql` and open it
4. Click **▶ Execute** (or press `F5`) to run the script

This creates the `users`, `event_type`, and `event` tables.

### Step 4: Create the `.env` File

Create a `.env` file in the project root directory. For all parameters and their descriptions, see the [Environment Variables](#environment-variables) section above.

### Step 5: Start the Application

```bash
npm start
```

Open your browser and navigate to `http://localhost:3000`. The system will be up and running.

---

## Adding Supervisors and Users

When the system is first installed, there are no users. Users and supervisors must be added manually.

### Adding Regular Users

**Method 1 — Via the Registration Screen:**
Go to the site and click the **Sign Up** button to create a new user.

**Method 2 — Batch SQL Import:**

*On localhost (pgAdmin 4):*
1. Open pgAdmin 4 → select `dide_db` → open the **Query Tool**
2. Click **File** → **Open File**, navigate to `docs/initial_setup/2_example_experts.sql`, and open it
3. Click **▶ Execute** to run. This adds 8 test users (default password: `12345Aa`).

*On Ubuntu Server (terminal):*
```bash
sudo -u postgres psql -d dide_db -f "docs/initial_setup/2_example_experts.sql"
```

**Method 3 — Manual SQL:**

*On localhost (pgAdmin 4):*
1. Open pgAdmin 4 → select `dide_db` → open the **Query Tool**
2. Paste the SQL below and click **▶ Execute**:

```sql
INSERT INTO public.users (username, password_hash, role, email, email_verified, is_verified, is_active)
VALUES (
  'your_username',
  crypt('YourPassword123.', gen_salt('bf', 10)),
  'user',
  'example@email.com',
  true, true, true
);
```

*On Ubuntu Server (terminal):*
```bash
sudo -u postgres psql -d dide_db -c "
INSERT INTO public.users (username, password_hash, role, email, email_verified, is_verified, is_active)
VALUES (
  'your_username',
  crypt('YourPassword123.', gen_salt('bf', 10)),
  'user',
  'example@email.com',
  true, true, true
);"
```

### Adding a Supervisor

Supervisor accounts require **two-factor authentication (2FA)**, so the creation process is different:

**Step 1 — Generate a 2FA secret code:**
```bash
node "docs/initial_setup/generate-2fa-secret.js"
```
Note down the BASE32 code from the output.

**Step 2 — Add the supervisor to the database:**

*On localhost (pgAdmin 4):*
1. Open pgAdmin 4 → select `dide_db` → open the **Query Tool**
2. Paste the SQL below (replace the placeholder values) and click **▶ Execute**:

```sql
INSERT INTO public.users (
    username, password_hash, role, name, surname, email,
    email_verified, is_verified, is_active,
    two_factor_secret, two_factor_enabled
) VALUES (
    'supervisor_name',
    crypt('StrongPassword123.', gen_salt('bf', 10)),
    'supervisor',
    'FirstName', 'LastName', 'supervisor@example.com',
    TRUE, TRUE, TRUE,
    'GENERATED_BASE32_CODE',
    TRUE
);
```

*On Ubuntu Server (terminal):*
```bash
sudo -u postgres psql -d dide_db -c "
INSERT INTO public.users (
    username, password_hash, role, name, surname, email,
    email_verified, is_verified, is_active,
    two_factor_secret, two_factor_enabled
) VALUES (
    'supervisor_name',
    crypt('StrongPassword123.', gen_salt('bf', 10)),
    'supervisor',
    'FirstName', 'LastName', 'supervisor@example.com',
    TRUE, TRUE, TRUE,
    'GENERATED_BASE32_CODE',
    TRUE
);"
```

**Step 3 — Set up the Authenticator app:**
Enter the BASE32 code into Google Authenticator or a similar app on the supervisor's phone. A 6-digit verification code from this app will be required during login.

For detailed examples, see the `4_adding_a_supervisor.sql` explanation in [docs/README.md](docs/README.md).

---

## Production Deployment — Ubuntu Server

Follow these steps to deploy DiDe in a production environment on Ubuntu 22.04/24.04 LTS.

### 1. Connect to the Server

```bash
ssh -i your-key.pem ubuntu@SERVER_IP
```

### 2. Prepare the Project Directory

```bash
sudo mkdir -p /var/www/dide
sudo chown -R ubuntu:ubuntu /var/www/dide
cd /var/www/dide
sudo apt update && sudo apt install -y git
git clone https://github.com/Digital-Detectives-of-Environment/DiDe-Web.git
cd DiDe-Web
```

### 3. Create the `.env` File

```bash
nano .env
```

Create your `.env` file using the parameters described in the [Environment Variables](#environment-variables) section above. Key values to update for production:

- `CORS_ORIGIN=https://yourdomain.com`
- `JWT_SECRET=a-very-strong-random-key`



### 4. Run the Automated Setup Script

```bash
chmod +x "docs/initial_setup/install_dide.sh"
sudo bash "docs/initial_setup/install_dide.sh"
```

The script will automatically:
- Update the system and install Node.js 22, PostgreSQL, PostGIS, Nginx, UFW
- Read database information from `.env` and create the database and tables
- Install NPM packages
- Start the application with PM2
- Configure Nginx as a reverse proxy (port 80 → application port)

### 5. Post-Installation Checks

```bash
pm2 status
```

### 6. SSL Certificate (HTTPS)

DiDe uses **Let's Encrypt** with **Certbot** to obtain a free SSL/TLS certificate. Let's Encrypt is a free, automated certificate authority — it issues certificates based on domain ownership verification. This means **you must have a registered domain name** pointing to your server's IP address before running these commands.

#### If you have never obtained a certificate before

Run the following two commands. After the first completes, **close and reopen your terminal** before running the second:

```bash
sudo apt update && sudo apt install -y snapd && sudo snap install core && sudo snap refresh core
```

```bash
sudo snap install --classic certbot && sudo ln -sf /snap/bin/certbot /usr/bin/certbot && sudo certbot --nginx -d yourdomain.com
```

Certbot will automatically detect your Nginx configuration and configure HTTPS. The certificate is valid for 90 days and **renews automatically** via a system timer.

After obtaining the certificate, your site will be accessible at `https://yourdomain.com`. The `COOKIE_SECURE` flag is handled automatically by the application — no `.env` change is needed.

#### If a certificate already exists (re-activating)

If a certificate was previously obtained but your Nginx configuration does not reflect it (e.g. after a server rebuild), run the following command to apply the existing certificate to Nginx without requesting a new one:

```bash
sudo certbot install --nginx -d yourdomain.com
```

---

## Data Integration — Case Study

While the system is running, you can integrate study area-specific data (buildings, roads, H3 grid, etc.) into the system. All study area data is kept in the `case_study/` folder.

> The steps below apply to both **localhost** and **production**. SQL execution method differs by environment — use pgAdmin 4 on localhost, and the terminal on Ubuntu Server.

### Adding Existing Data

**1. Run the SQL files in the database:**

*On localhost (pgAdmin 4):*
1. Open pgAdmin 4 → select `dide_db` → open the **Query Tool**
2. Click **File** → **Open File**, navigate to the SQL file, and open it
3. Click **▶ Execute** to run

```
case_study/Milano/existing_data/buildings.sql
case_study/Milano/existing_data/roads.sql
```

*On Ubuntu Server (terminal):*
```bash
sudo -u postgres psql -d dide_db -f case_study/Milano/existing_data/buildings.sql
sudo -u postgres psql -d dide_db -f case_study/Milano/existing_data/roads.sql
```

**2.** Log in as a Supervisor → **Administration Panel** → **Existing Data** tab.

**3.** Select the added tables and configure their visibility:
- **Public** → visible to everyone without logging in
- **Private** → visible only to logged-in users

### Adding the Aggregation Layer

**1. Run the H3 SQL file:**

*On localhost (pgAdmin 4):*
1. Open pgAdmin 4 → select `dide_db` → open the **Query Tool**
2. Click **File** → **Open File**, navigate to `case_study/Milano/aggregation_layer/h3_milan.sql`, and open it
3. Click **▶ Execute** to run

*On Ubuntu Server (terminal):*
```bash
sudo -u postgres psql -d dide_db -f case_study/Milano/aggregation_layer/h3_milan.sql
```

**2.** Update the `.env` file:
```env
AGGREGATION_LAYER=h3_milan
Display_Attribute=h3_index
```

**3.** Restart the application:
```bash
# Localhost
npm start

# Ubuntu Server
pm2 restart dide
```

For details, see [case_study/README.md](case_study/README.md).

---

## WFS Service Setup

To set up a WFS (Web Feature Service) with GeoServer in a production environment, use the `GEOSERVER_WFS_setup.sh` script in the project root directory.

### Prerequisites

- DiDe must be running in a production environment (Nginx + PM2 active)
- The `.env` file must be configured

### Setup Steps

**1. Run the script:**
```bash
sudo bash GEOSERVER_WFS_setup.sh \
  --env-file /var/www/dide/DiDe-Web/.env \
  --gs-admin-user admin \
  --gs-admin-pass geoserver
```

> **Important:** The `--gs-admin-pass` value above is the initial GeoServer admin password used during setup. After installation is complete, **change this password immediately** through the GeoServer web interface: open `http://YOUR_SERVER_IP/geoserver/` in a browser → log in with your admin credentials → **Security** → **Users, Groups, Roles** → edit the `admin` user → set a new strong password.

### What the Script Does

- Installs **Java 17 (JRE)**
- Downloads, installs, and creates a systemd service for **GeoServer**
- Creates a **Flask/Gunicorn**-based authentication service (authenticates WFS requests against DiDe users)
- Adds WFS location blocks to the **Nginx** configuration (`/wfs`, `/geoserver/wfs`)
- Creates a **PostGIS datastore** in GeoServer
- Publishes the `event` table (active events) as a **WFS layer**

### WFS Access

After setup:

```bash
# GeoServer admin panel (in browser):
https://SERVER_IP/geoserver/

# WFS GetCapabilities (GeoServer UI — no auth):
https://SERVER_IP/geoserver/wfs?service=WFS&request=GetCapabilities

# WFS with DiDe user authentication (Basic Auth):
curl -u "username:password" "https://SERVER_IP/wfs?service=WFS&request=GetCapabilities"
```

WFS is protected by the credentials of active users with the `supervisor` role in the DiDe database. You can connect from QGIS or other GIS software using Basic Auth.

---

## Security

- Passwords hashed with **bcrypt** (10 salt rounds)
- **JWT** token-based authentication
- **2FA / TOTP** support for Supervisor accounts
- **Email verification** system
- **SQL injection protection** via parameterized queries
- **CORS** configuration
- **File upload** security checks

**Production recommendations:**
- Always change `JWT_SECRET` to a strong random value
- Use HTTPS — obtain an SSL certificate with Certbot (see [SSL Certificate](#6-ssl-certificate-https))
- Never commit your `.env` file to version control
- Use a strong PostgreSQL password
- Configure the server firewall (UFW)
- Change the default GeoServer admin password after setup

---

## Project Structure

```
dide/
├── index.js                    ← Main server file (Express.js)
├── package.json                ← NPM dependencies
├── .env                        ← Environment variables (must be created — never commit)
├── GEOSERVER_WFS_setup.sh      ← WFS service setup script
├── i18n/                       ← Multi-language translation files
│   ├── main.js                 ← i18n manager
│   ├── TR.js                   ← Turkish translation
│   ├── EN.js                   ← English translation
│   └── IT.js                   ← Italian translation
├── public/                     ← Frontend files
│   ├── index.html              ← Main page
│   ├── app.js                  ← Frontend application logic
│   ├── index.css               ← Stylesheet
│   ├── uploads/                ← User uploads (photos/videos)
│   └── *.svg, *.png            ← Icon and logo files
├── case_study/                 ← Study area data
│   └── Milano/                 ← Example: Milan study area (set via CASE_STUDY in .env)
│       ├── existing_data/      ← SQL data files
│       ├── raw_data/           ← Raw data (Vector + Raster TIF files)
│       └── aggregation_layer/  ← aggregation layer files
├── docs/                       ← Documentation and setup files
│   ├── initial_setup/          ← Initial setup SQL and scripts
│   └── img/                    ← Documentation images
└── qfield-DiDe/                ← QField mobile integration files
```

---

## License

This project is distributed under the [GNU General Public License v3.0](LICENSE).

---

<div align="center">


</div>
