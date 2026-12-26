# DiDE | Spatial and temporal analysis of event reports

**Burak Üçüncü · 2220674009 · GMT 458 Web GIS · Hacettepe University**

[Original project](https://github.com/banbar/GMT458-Final-Project-DiDE) · [Development branch](https://github.com/burakucncu/GMT458-Final-Project-DiDE/tree/2220674009-dide-enhancement) · [Original setup guide](#dide)

[Live demo](https://dide-burak-2220674009.onrender.com) · [Docker setup](#run-the-ankara-demo) · [Validation](#local-validation) · [Load test](#apache-jmeter-load-test) · [Deployment](#deployment-and-automated-tests) · [References](#references) · [AI usage report (PDF)](docs/AI_Usage_Report.pdf)

## What problem does the dashboard solve?

A supervisor wants to know where reports are concentrated and whether reports in a selected area came in during the same week. The original DiDE map groups markers for display and the event table supports filtering. I added an **Analytics** tab so the supervisor can draw an area, run a distance-based analysis and compare the results with a chart of report dates. The map, counts and downloads use the same selection.

## Why I chose these methods

Kitchin, Lauriault and McArdle (2015) discuss how urban indicators and dashboards shape the way people interpret a city. A high count can reflect the size of the area or how often people report events. I show the area, report count and reports per square kilometre together. For example, a selection with 58 reports over 432.6 km² has about 0.1341 reports per km². This describes reporting activity. It cannot establish the level of environmental risk.

Schubert et al. (2017) discuss the role of parameter choices in DBSCAN. I made the neighbourhood distance and minimum number of points editable. Supervisors can see how many points fall outside clusters after each run. These points remain in the charts and exports.

Ozer et al. (2024) compared spatial DBSCAN and spatial–temporal DBSCAN using transit data from Konya. Their comparison highlights why the role of time must be clear. In DiDE, the date filter selects reports before spatial DBSCAN runs. The chart then groups reports by day, week or month. Two nearby reports can belong to one cluster even if they occurred on different days.

I chose DBSCAN because supervisors do not know how many groups of reports to expect. A group can follow an irregular street pattern, and isolated reports can remain unassigned. The 2,000 m neighbourhood determines which points are neighbours. A chain of neighbours can span more than 2,000 m. The settings below provide a reproducible example for Ankara. They would need evaluation before use in another city.

## Run the Ankara demo

The hosted dashboard requires a supervisor account. Reviewers can create their own credentials locally with Docker Compose, Bash and OpenSSL. From a fresh checkout, use the student branch below. If you already have that branch checked out, start with the third command.

```bash
git clone --branch 2220674009-dide-enhancement --single-branch https://github.com/burakucncu/GMT458-Final-Project-DiDE.git
cd GMT458-Final-Project-DiDE
bash docker/demo.sh up
bash docker/demo.sh ps
bash docker/demo.sh login
```

Keep the login output private. Follow the [authenticator instructions](docker/README.md) and open [the local demo](http://127.0.0.1:3100) as `demo_admin`. Select **All** under **Status**, leave the type and dates unrestricted, and use 2,000 m and three points. On first setup, expect **100 reports in 12 clusters**. Run `bash docker/demo.sh stop` when finished.

| Docker services | Local analytics view |
| --- | --- |
| ![Application and database containers](images/ss/after/docker_containers.png) | ![Ankara demo with all reports selected](images/ss/after/docker_analytics.png) |

## How to use the extension

1. Sign in as a supervisor. Open **Management → Analytics** or **Yönetim → Analizler**.
2. Choose a status, event type and date range. The default selection includes active reports with point geometry.
3. Set the distance in metres and the minimum number of points. Run the analysis. Grey markers show points outside the clusters.
4. Select **Draw polygon**, click at least three corners and choose **Finish**. PostGIS includes points on the boundary and recalculates clusters using only the selected points.
5. Click a category to filter or a cluster to zoom. Use CSV or GeoJSON to download the selected points. A blank CSV cluster field or a null GeoJSON cluster value marks an unclustered point.

The server uses the existing supervisor/admin access checks. PostGIS transforms WGS 84 points to UTM zone 36N (EPSG:32636) for the Ankara case study. A different study region may require another projected CRS. The area calculation uses PostGIS geography. Calendar dates follow Europe/Istanbul time and weeks start on Monday.

## Interface changes

| Original event map | First DBSCAN dashboard |
| --- | --- |
| ![Original expert map](images/ss/before/expert_map.png) | ![Initial analysis dashboard](images/ss/after/analytics_v1.png) |

| Selected area and relative intensity | Cluster envelopes |
| --- | --- |
| ![Heatmap with a polygon selection](images/ss/after/heatmap_polygon.png) | ![DBSCAN clusters with convex hulls](images/ss/after/dbscan_hulls.png) |

The heatmap uses a 36-pixel radius, so the visible pattern depends on zoom. The numerical density uses the selected area in km². A convex hull outlines the outer points of a cluster and can include empty space.

![Report counts over time for a selected area](images/ss/after/temporal_analysis.png)

## Local validation

The local database used for validation and JMeter was separate from the 100-point Docker and Render demos. It contained five manually entered test reports and 100 synthetic reports. The synthetic locations were generated randomly and the four categories received 25 records each. The following results describe this test dataset at the time of the run. Time-dependent reports can expire.

With a 2,000 m neighbourhood and a minimum of three points, the local PostGIS check returned the following results.

| Status | Points | Clusters | Clustered points | Noise |
| --- | ---: | ---: | ---: | ---: |
| Active | 79 | 6 | 33 | 46 |
| Inactive | 26 | 1 | 3 | 23 |
| All | 105 | 11 | 61 | 44 |

DBSCAN runs separately for each selection. Adding points can create new clusters or connect existing ones. This explains why the cluster counts cannot simply be added.

- All nine automated tests passed. They cover counts, input checks, date labels, calendar grouping, hulls, heatmap clipping logic and export formatting.
- The read-only database check found 42 points in a 284.76 km² rectangle. It compared the API handler result with a separate PostGIS envelope query.
- A different polygon drawn in the interface contained 58 reports. The weekly counts (1, 12, 11, 5, 15, 14) and monthly counts (25, 33) both sum to 58.

Run the following commands from the project root after local database setup.

```bash
node --test tests/analytics.test.js
node scripts/check-analytics.js
```

## Apache JMeter load test

On 20 December 2026, I tested the DiDE analytics API on my MacBook Air using Apache JMeter 5.6.3. The application, PostgreSQL and JMeter ran on the same computer. I used the [test plan](performance/analytics.jmx) and [Python runner](performance/run.py) with one authenticated supervisor session shared by all virtual users.

Each stage lasted 30 seconds, including a 5-second ramp-up. Each virtual user waited 500 ms before each request. The same query selected all 105 test points and used a 2,000 m radius and a minimum of three points. The initial check returned 11 clusters. Each measured response had to return HTTP 200, the expected number of points and the required fields for the map.

```http
GET /api/admin/analytics?state=all&eps=2000&min=3
```

### Results

| Virtual users | Requests | Errors | Mean (ms) | P95 (ms) | Max (ms) | Requests/s |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 57 | 0 | 7.04 | 8 | 49 | 1.97 |
| 10 | 535 | 0 | 6.04 | 8 | 82 | 18.28 |
| 50 | 2,677 | 0 | 4.72 | 8 | 67 | 91.43 |
| 100 | 5,334 | 0 | 5.83 | 14 | 68 | 182.45 |

All 8,603 requests passed the response checks. At 100 virtual users, 95% of requests finished within 14 ms. At both 50 and 100 users the mean was below 6 ms, but the 95th percentile increased from 8 ms at 50 users to 14 ms at 100 users.

The [CSV summary](performance/summary_20261220.csv) uses the time from the first request start to the last response. JMeter's console summary covers a slightly longer interval. At 100 users these two windows gave 182.45 and 177.9 requests/s respectively. The table uses the CSV method throughout.

These measurements cover a single local run per load level with a small test dataset. Login, browser rendering and map tiles were outside the timed requests. The results do not establish production capacity or the maximum number of independent users.

### JMeter dashboard for 100 virtual users

![JMeter statistics for the analytics endpoint](images/ss/after/jmeter_100_stats.png)

![JMeter response time percentiles at 100 virtual users](images/ss/after/jmeter_100_percentiles.png)

[Steps to repeat the test](performance/README.md)

## Deployment and automated tests

On 26 December 2026, I deployed [DiDE Ankara](https://dide-burak-2220674009.onrender.com) to Render in Frankfurt. The Docker container runs Node.js and Express with a managed PostgreSQL 17 database and PostGIS 3.6. The site uses HTTPS and supervisor login requires two-factor authentication.

The cloud demo started with 100 synthetic reports across four categories. Selecting all reports with the same parameters as the local Docker demo produced 12 clusters. The free web service may take time to start after inactivity. Render listed 24 January 2027 as the free database expiry date. The Docker demo can run independently of the hosted database.

<details>
<summary>First deployment and hosted analytics dashboard</summary>

![First Render deployment of 4f440d7](images/ss/after/render_deployment.png)

![Ankara analytics on Render](images/ss/after/render_analytics.png)

</details>

### Continuous integration

[DiDE CI](.github/workflows/dide-ci.yml) runs on pushes and pull requests. It builds the app and PostGIS images, runs the unit tests, checks the polygon query and exercises the HTTP API with temporary demo credentials. It verifies 100 events and 12 clusters again after a credential change and restart. No deployment credentials are required.

For a running local demo, use `bash docker/rotate.sh` to replace the supervisor password, authenticator key and session signing key. This signs out demo sessions and retains the database. Run `bash docker/demo.sh login` privately and set up the new time-based key.

| Workflow | Commit | Duration | CI result |
| --- | --- | ---: | --- |
| DiDE CI #1 | `7e80c9e` | 68 s | Passed |
| DiDE CI #2 | `4f440d7` | 77 s | Passed |
| DiDE CI #3 | `2184d33` | 72 s | Passed |
| DiDE CI #4 | `ef32b08` | 97 s | Passed |

<details>
<summary>Earlier runs and individual test steps</summary>

![First CI run](images/ss/after/github_actions.png)

![Job steps for the first run](images/ss/after/github_actions_tests.png)

![First three successful runs](images/ss/after/github_ci_final.png)

</details>

### Continuous deployment

Render waits for GitHub Actions checks to pass on the development branch. Commit `2184d33` passed CI, but Render timed out while checking the port and `/api/config`. A manual retry of the same revision succeeded in 41.5 seconds. The logs did not establish the cause of the timeout.

On 26 December 2026, **commit `ef32b08` passed CI in 97 seconds and Render automatically deployed it in 27.9 seconds**. The matching commit IDs link the successful workflow to the live revision. The Render entry shows **Auto-Deploy** as the trigger.

![GitHub Actions run 4 for ef32b08](images/ss/after/github_ci_4.png)

![Render automatic deployment of ef32b08](images/ss/after/render_auto_deploy.png)

## References

1. Kitchin, R., Lauriault, T. P., & McArdle, G. (2015). [Knowing and governing cities through urban indicators, city benchmarking and real-time dashboards](https://doi.org/10.1080/21681376.2014.983149). *Regional Studies, Regional Science, 2*(1), 6–28.
2. Schubert, E., Sander, J., Ester, M., Kriegel, H.-P., & Xu, X. (2017). [DBSCAN Revisited, Revisited: Why and How You Should (Still) Use DBSCAN](https://doi.org/10.1145/3068335). *ACM Transactions on Database Systems, 42*(3), Article 19.
3. Ozer, F. C., Tuydes-Yaman, H., & Dalkic-Melek, G. (2024). [Increasing the precision of public transit user activity location detection from smart card data analysis via spatial–temporal DBSCAN](https://doi.org/10.1016/j.datak.2024.102343). *Data & Knowledge Engineering, 153*, 102343.

---

# DiDe

> The following guide describes the original DiDE platform. Its clone commands target the upstream DiDe-Web repository. For the GMT 458 analytics extension, use the [student branch and Docker instructions](#run-the-ankara-demo) above.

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
