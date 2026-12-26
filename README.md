![DiDE at Beytepe. Mapping clusters of environmental reports.](images/beytepe.svg)

<p align="center"><strong>Egemen Erken</strong> &nbsp; · &nbsp; 21967483 &nbsp; · &nbsp; GMT 458 final report &nbsp; · &nbsp; December 2026</p>

<p align="center"><a href="https://dide-beytepe-21967483.onrender.com/"><strong>Live demo</strong></a> &nbsp; · &nbsp; <a href="#local-demo">Run locally</a> &nbsp; · &nbsp; <a href="#field-of-view">Compare maps</a> &nbsp; · &nbsp; <a href="#performance">JMeter</a> &nbsp; · &nbsp; <a href="#delivery">Deployment</a> &nbsp; · &nbsp; <a href="#references">References</a></p>

## When do three clusters disappear?

I filtered the Beytepe map to show only road damage. The same 27 reports formed three clusters in one run and none in the next. I had changed just one setting, the minimum number of nearby reports needed to form a cluster.

That difference is why I added a spatial analysis panel to [Digital Detectives of Environment](https://github.com/banbar/GMT458-Final-Project-DiDE). A supervisor can now check how much a pattern depends on the settings before deciding which reports to investigate together.

![Live supervisor panel with the default DBSCAN result](images/ss/render-dbscan.webp)

*Figure 1. The hosted demo with all event types and dates selected. Each coloured group contains 25 points. The six grey points fall outside the groups.*

All 81 locations are synthetic. The map shows how the method behaves on a known arrangement of points. It cannot tell us which parts of campus have more environmental problems.

<a id="field-of-view"></a>

## What the map shows

| Road damage · MinPts 5 | Road damage · MinPts 10 |
|:---:|:---:|
| [![Three clusters at the lower threshold](images/ss/dbscan-road.webp)](images/ss/dbscan-road.webp) | [![All 27 reports appear grey at the higher threshold](images/ss/dbscan-road-min10.webp)](images/ss/dbscan-road-min10.webp) |
| 8 + 8 + 9 reports in clusters, 2 outside | All 27 reports outside clusters |

*Figure 2. Both runs use a 25 m radius. Open either image for the full map.*

DBSCAN counts the point itself when it checks a neighbourhood. At MinPts 5, a report needs four other reports within 25 m to qualify as a core point. At MinPts 10, even the largest road damage group is one report short. The grey points still represent reports that a supervisor can review.

The [demo script](docker/points.sql) places points 10 m apart in three 5 × 5 grids. It adds six isolated points and cycles through waste accumulation, water leaks and road damage. This arrangement also gives a simple check on the distance calculation. At a radius of 1 m, no point can reach its nearest neighbour.

| Local run | Radius | MinPts | Reports | Clusters | Outside |
|---|---:|---:|---:|---:|---:|
| [All dates](images/ss/dbscan-default.webp) | 25 m | 5 | 81 | 3 | 6 |
| [All dates](images/ss/dbscan-eps1.webp) | 1 m | 5 | 81 | 0 | 81 |
| [Road damage](images/ss/dbscan-road.webp) | 25 m | 5 | 27 | 3 | 2 |
| [Road damage](images/ss/dbscan-road-min10.webp) | 25 m | 10 | 27 | 0 | 27 |
| [Previous seven days](images/ss/dbscan-7days.webp) | 25 m | 5 | 28 | 4 | 1 |

The last row records the day I ran the test. The seven-day window moves with the server clock. For a repeatable check, use all dates on a fresh demo database.

### Reading the heatmap

| DBSCAN | Heatmap |
|:---:|:---:|
| [![Groups at 25 metres](images/ss/dbscan-default.webp)](images/ss/dbscan-default.webp) | [![Heatmap of the same reports](images/ss/heatmap.webp)](images/ss/heatmap.webp) |
| Neighbourhood radius in metres | Drawing radius of 32 pixels |

Zoom in and the heatmap changes because 32 pixels cover less ground. The cluster count stays the same. I kept the same set of reports when switching views so a supervisor can inspect the individual markers behind a bright patch.

Goodchild and Li (2012) describe geographic context as one way to assess volunteered information. In DiDE, I used proximity to bring reports together for review. Two people could report the same leak, or they could describe different leaks along one path. The panel keeps both records.

Zhang and Zhu (2018) discuss how uneven participation can affect a map of volunteered data. A path used by hundreds of students might attract more reports than a quiet path with similar conditions. DiDE has no count of passers-by here, so I cannot estimate incident rates from these colours.

## How the query works

The [supervisor panel](public/spatial.js) sends the selected event type, time window, radius and MinPts to the [protected route](index.js). The [PostGIS query](spatial-analysis.js) filters the reports **before** it calculates clusters. Hiding a layer on the main map leaves the analysis unchanged.

```sql
ST_ClusterDBSCAN(ST_Transform(geom, 32636), $1::float8, $2::int)
  OVER (ORDER BY event_id) AS cid
```

At Beytepe I used WGS 84 / UTM zone 36N (EPSG:32636) so the distance parameter is in metres. Leaflet receives the original longitude and latitude. Ordering by event ID makes the assignment of a border point repeatable when it could belong to either of two clusters. PostGIS returns a null cluster ID for noise.

Schubert et al. (2017) discuss how neighbourhood size and point density affect DBSCAN. The two road maps illustrate why I exposed both settings in the [interface](public/spatial.css). The default 25 m radius works for this test layout. A different campus would need a suitable projected coordinate system and a fresh assessment of report spacing.

<details>
<summary>API parameters and limits</summary>

`GET /api/admin/spatial-analysis?type=0&days=0&eps=25&min=5`

The route requires an administrator or supervisor session. It selects active reports with a nonempty geometry and an active event type.

| Parameter | Accepted values |
|---|---|
| `type` | 0 for all types, otherwise the event type ID |
| `days` | 0 for all dates, or 7, 30 or 90 days since creation |
| `eps` | 1 to 500 metres |
| `min` | 2 to 100 points |

Invalid parameters return HTTP 400. Above 5,000 matching points the interface asks for a narrower filter. [PostGIS function reference](https://postgis.net/docs/ST_ClusterDBSCAN.html)

</details>

<a id="performance"></a>

## What JMeter measured

My first test loaded the homepage and `spatial.js`. It told me how quickly the server delivered the code, but it never ran the clustering query. I added a second plan that signed in and requested the analysis itself.

Both tests ran on **localhost:3000** in Apache JMeter 5.6.3. Each plan used ten threads, a five-second ramp-up and ten iterations per thread.

| Request | Samples | Mean (ms) | Max (ms) | Errors |
|---|---:|---:|---:|---:|
| Homepage | 100 | 1.67 | 37 | 0 |
| Spatial analysis JavaScript | 100 | 1.13 | 3 | 0 |
| Authenticated DBSCAN API | 100 | 3 | 51 | 0 |

![JMeter summary of 100 authenticated DBSCAN requests](images/ss/jmeter-dbscan-api.webp)

*Figure 3. The API test averaged 3 ms. The slowest request took 51 ms.*

The [API plan](performance/DiDE_DBSCAN_API.jmx) signed in once and shared that session across threads. Each response had to contain 81 points, three groups of 25 and six noise points. All 100 passed. JMeter recorded 22.4 requests per second. The timing excludes sign-in.

The [raw page and script results](performance/results.jtl) show one active thread at every recorded sample. The requests finished quickly enough that this run provides little evidence about sustained concurrent use. Neither test measures the time a remote user waits for Render to wake up or for the browser to draw the map.

<details>
<summary>Page and script results · 200 samples</summary>

The [first plan](performance/DiDE_Performance_Test.jmx) recorded a combined mean of 1.40 ms, a 95th percentile of 2 ms and throughput of 44.93 requests per second.

![JMeter dashboard](images/ss/jmeter-dashboard.webp)
![Response time statistics by request](images/ss/jmeter-statistics.webp)

To repeat the tests, open each plan separately and clear previous results. The original plans target port 3000. For the Docker demo, change the HTTP sampler ports and the login URL in the API setup script to 3001. Enter the local supervisor credentials when prompted.

</details>

<a id="local-demo"></a>

## Run the demo locally

The local demo provides a supervisor account without sharing credentials for the hosted database. Install Git, Node.js and Docker with Compose v2 and Linux containers. In PowerShell, run the following from a directory where you want a new checkout.

```powershell
git clone --branch 21967483 --single-branch https://github.com/Nekrege/GMT458-Final-Project-DiDE.git DiDE-Beytepe
Set-Location DiDE-Beytepe
node docker/init-demo.cjs
$dc = @('compose','--env-file','docker/.env','-f','docker-compose.yml','-f','compose.beytepe.yml')
docker @dc up -d --build --wait --wait-timeout 240 web-demo
```

Open [localhost:3001](http://localhost:3001). Sign in as `demo_supervisor` with the locally generated `DIDE_DEMO_PASSWORD` from `docker/.env`. Keep this file private. Select **Analiz**, choose all event types and dates, enter **25** for EPS and **5** for MinPts, then select **Analizi çalıştır**. Switch the map to the heatmap to compare the two views.

To verify the untouched sample and stop the demo, use the same terminal.

```powershell
$pw = (Get-Content docker/.env | Where-Object { $_ -match '^DIDE_DEMO_PASSWORD=' }) -replace '^DIDE_DEMO_PASSWORD=',''
$pw | docker @dc exec -T web-demo node check-demo.cjs
Remove-Variable pw
docker @dc stop web-demo db-demo
```

The [Dockerfile](Dockerfile) builds the Node.js 24 application image. [Compose](compose.beytepe.yml) starts the app and a separate PostGIS 16/3.5 database. The [seed script](docker/points.sql) runs on first initialization. Stopping the containers preserves the data, so edits can change subsequent test results. See the [Docker guide](docker/README.md) for Linux, macOS and optional routing. The demo does not require host PostgreSQL, a Neon account or an SMTP server.

<details>
<summary>Local Docker build and automated check</summary>

![Docker image build and healthy containers](images/ss/docker-build.png)
![Local supervisor login and DBSCAN check](images/ss/docker-dbscan.png)

</details>

<a id="delivery"></a>

## From a commit to the live site

The [GitHub Actions run](https://github.com/Nekrege/GMT458-Final-Project-DiDE/actions/runs/51985406133/job/160731208038) for [commit e0d761b](https://github.com/Nekrege/GMT458-Final-Project-DiDE/commit/e0d761b) took 41 seconds. The integration job took 34 seconds. Render published the same commit after the checks passed.

| GitHub Actions | Render |
|:---:|:---:|
| [![Supervisor login and DBSCAN check passed](images/ss/github-dbscan.webp)](images/ss/github-dbscan.webp) | [![Automatic deployment of e0d761b](images/ss/render-auto-deploy.webp)](images/ss/render-auto-deploy.webp) |

The [workflow](.github/workflows/dide.yml) builds the Docker image and starts a temporary PostGIS database. It sends an Origin header to the configuration endpoint, signs in as the demo supervisor and checks the cluster sizes. The job then removes its containers and volumes. The hosted data stays in Neon.

### Two deployment problems

On the first deployment the application stopped because its email encryption key was 28 characters long. The startup check requires at least 32. I generated a new 64-character value and saved it in Render.

The second problem was harder to spot. The [configuration endpoint](https://dide-beytepe-21967483.onrender.com/api/config) returned HTTP 200 in a basic check, yet browser sign-in failed. Sending the site origin with the request reproduced an HTTP 500 response. I added the exact HTTPS origin to `CORS_ORIGIN` and signed in again. Figure 1 shows the result after that change.

<details>
<summary>Deployment settings and run history</summary>

![Successful GitHub Actions workflow](images/ss/github-actions.webp)
![Render waits for CI checks](images/ss/render-ci-settings.webp)
![First successful Render deployment](images/ss/render-live.webp)

</details>

The [live site](https://dide-beytepe-21967483.onrender.com/) uses Render HTTPS and a Neon PostGIS database in Frankfurt. The free web service may take time to wake up. Uploaded files have no persistent disk on this instance. I tested the hosted analysis with a supervisor account. Routing was outside this test.

## AI Usage and Personal Reflection

[Read my AI usage and personal reflection report (PDF)](docs/AI_Usage_Egemen_Erken_21967483.pdf)

## References

1. Goodchild, M. F., & Li, L. (2012). [Assuring the quality of volunteered geographic information](https://doi.org/10.1016/j.spasta.2012.03.002). *Spatial Statistics, 1*, 110–120.
2. Zhang, G., & Zhu, A.-X. (2018). [The representativeness and spatial bias of volunteered geographic information: A review](https://doi.org/10.1080/19475683.2018.1501607). *Annals of GIS, 24*(3), 151–162.
3. Schubert, E., Sander, J., Ester, M., Kriegel, H.-P., & Xu, X. (2017). [DBSCAN revisited, revisited: Why and how you should (still) use DBSCAN](https://doi.org/10.1145/3068335). *ACM Transactions on Database Systems, 42*(3), Article 19.



---

<details>
<summary>Original DiDE project documentation and installation guide</summary>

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

</details>
