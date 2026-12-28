# Environmental Time Machine for DiDE

## 🌐 Current Link

**[https://dide-time-2220674058.onrender.com/timeline/](https://dide-time-2220674058.onrender.com/timeline/)**

Utku Keklik · 2220674058 · Hacettepe University · Geomatics Engineering · GMT458 Web GIS

<!-- proof-start -->
[Open the map](https://dide-time-2220674058.onrender.com/timeline/) · [GitHub Actions](https://github.com/utkukeklik04/GMT458-Final-Project-DiDE/actions) · [Health check](https://dide-time-2220674058.onrender.com/health)
<!-- proof-end -->

## 1. What changed in December?

We want to know when and where people send more reports. DiDE already has date filters. To compare two months, we also want to see the first month while we look at the second one. We add a **Time Machine** link next to the download button in the profile. We use the existing export and keep the original DiDE accounts unchanged.

![December compared with November](images/ss/timeline.png)

We use 521 artificial reports around Ankara to test the tool. We made up the five areas for this example. We see 24 reports in November 2026 and 36 in December. We get 36 − 24 = 12 more reports, or 50% more. Centre goes from 5 to 15. This helps us see where most of the change comes from. These numbers tell us about the sample only. More people may use the app, or someone may enter an old event today. We cannot say that pollution went up by 50%.

<!-- tm-v2 -->
<!-- tm-v3 -->
### Compare two maps

We click **Split** and move the handle. The left side shows the comparison period. The right side shows the selected period. Both maps move together. We show the dates next to the colours so we can also compare months that are far apart. On a phone, we drag the blue handle on the map. We can see where the points change and check the numbers in the table. In the sample, the count goes from 24 to 36. We show +50% because 12 divided by 24 is 0.5. We leave the percentage blank when the reference is zero or missing.

![November and December in split view](images/ss/split.png)

We use **TR** or **EN** to change the main controls. We can change the theme or expand the map. We press Escape to return. [Light theme](images/ss/light.png)

### Deployment test

The first GitHub Actions run stopped during the Docker check. We saw curl error 56. We added more retries with a short delay and the next run passed. In run 3, GitHub Actions sent a request to Render after the tests. Render showed commit 851e3dd as Live with Deploy Hook as the trigger.

[Live demo](https://dide-time-2220674058.onrender.com/timeline/) · [HTTPS](images/ss/https.png) · [Location test](images/ss/location.png) · [First deployment](images/ss/render.png)

<!-- evidence-3 -->
[GitHub Actions run 3](images/ss/ci.png) · [Render deployment for 851e3dd](images/ss/deploy.png) · [Docker test](images/ss/docker.png)

## 2. Why we use a map and a chart

Multimäki and colleagues [1] study how people read changes in animated maps. It can be hard to remember many moving points. We keep a second period on the map and show the difference in a table. A user can stop the animation and check the numbers.

Kveladze and colleagues [2] study how people use different views to understand movement over time. Our reports are separate points. We use the idea of linked views. When we click a bar, the date, points and table change together. We have not tested how fast people learn to use our design.

1. S. Multimäki, A. Hall & P. Ahonen-Rainio (2015). [Comparison of Temporally Classified and Unclassified Map Animations](https://doi.org/10.14714/CP82.1296). Cartographic Perspectives. [Aalto record](https://research.aalto.fi/en/publications/comparison-of-temporally-classified-and-unclassified-map-animatio/).
2. I. Kveladze, M. J. Kraak & C. P. J. M. van Elzakker (2015). [The space-time cube as part of a GeoVisual analytics environment to support the understanding of movement data](https://doi.org/10.1080/13658816.2015.1058386). International Journal of Geographical Information Science, 29(11), 2001–2016. [Twente record](https://research.utwente.nl/en/publications/the-space-time-cube-as-part-of-a-geovisual-analytics-environment-/).

[Scopus record 1](images/ss/scopus1.png) · [Scopus record 2](images/ss/scopus2.png)

## 3. Try the feature

<!-- tm-v4 -->
### Map controls and demo accounts

We start with the Ankara sample and OpenStreetMap (OSM). Heat starts on. We use **Heat** in the top left corner and open the menu next to it to turn OSM off. If the map tiles do not load, we can still use the points and the timeline. The screenshot tool can work with or without OSM. We used a simulated location for the GPS test.

We press **EN** for English. We use the menu on the left to choose a month or a year, filter events, change OSM or open a GeoJSON file. When we open a local file, the app switches off OSM to keep the map area private. We use **Analysis** to see the numbers, **Split** to compare two maps and **Open data** to download the sample or trend CSV.

In the separate demo, we can use the person icon to register, sign in and save our language, theme and map settings. We use a test name and a unique test password. We can sign out from the same menu. These accounts only work in this demo. They do not give us a DiDE role. In the full DiDE app we use the original login and registration page.

The demo uses SQLite in the server user's home folder. We can set TIMELINE_DB to a writable path on a persistent volume. With free Render storage, accounts and settings may disappear after a restart or a new deployment. We can use the map without an account.

[Registration screen](images/ss/account.png) · [Simulated location](images/ss/simulated-location.png)

[Map settings](images/ss/settings.png) · Heat and OpenStreetMap are on by default for new visitors.

### Run the demo


From the repository root with Node.js 22.13+ (22.x), 24 or 26, run

```sh
node --test timeline/time.test.mjs
node timeline/start.mjs
```

Open http://localhost:8080/timeline/ manually. Press Ctrl+C to stop the server.

1. Press **Play**. We can pause, change speed or drag the slider. The heat layer shows where the selected points are close together. Orange rings show the reference points. Use the table for exact counts.
2. Choose **Year**. We get 249 reports in 2025 and 272 in 2026. Choose a fixed reference to compare other periods with the same year.
3. Choose **Month**, then **Noise**. Use **Save trend CSV** to save counts for the filter. We include the [full monthly example](timeline/trend.csv).
4. In a full DiDE installation, download your own ZIP from your profile. Extract events.geojson and use **Open GeoJSON**. We read it in the browser. Keep **OSM** off for private data. Turning it on requests tiles for the visible area from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

![Annual view](images/ss/years.png)
![Noise filter](images/ss/noise.png)

[Phone view](images/ss/mobile.png) · [Sample data](public/timeline/demo.geojson) · [Sample generator](timeline/generate.mjs)

We read Point features in longitude, latitude order. We group created_at in UTC and filter by event_type. We accept dates or timestamps with a time zone. We skip invalid dates and points outside the map. We reject grid summaries. Missing district or zone labels appear as Unknown. We do not guess district names. A zero means we found no matching reports in the file. We limit files to 5 MiB and 20,000 features. We use Leaflet and Leaflet.heat. The source and licenses are in [public/timeline](public/timeline/).

### Ankara toilet map · real data

> [!NOTE]
> The Ankara Toilet Map is an optional feature that we added
> out of personal interest. It is not part of the main assignment
> requirements. We wanted to explore real geographic data and
> show another practical use of Web GIS.
>
> Our main contribution is the Environmental Time Machine.

We press **WC** next to the timeline. We use a separate map because these places have no report dates. They do not change the 521 sample reports. We can filter the points, read the original record or open Google Maps for directions. We use OpenStreetMap for the data.

[WC screenshot](images/ss/wc.png) · [Download the GeoJSON](public/timeline/wc.geojson)

We used the Ankara province boundary (TR-06) on 28 December 2026 at 10:24 UTC. We found 102 toilet features. We left out one locked toilet, one with no access and one for customers only. Of the 99 remaining records, 22 have an explicit public access tag and 77 have no access tag. We also show four mosques with a toilet in a separate filter. A mosque point may show the building centre. We do not know if visitors can use these toilets. The data can be incomplete, and we did not visit these places.

We compared the toilet points with nearby map features. We found 56 near parks, 15 near mosques and 1 near a fuel station. We used about 120 metres in a straight line, including points inside mapped areas. The groups can overlap. A nearby place may not own the toilet. We do not assume that a toilet is free or open.

Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The [derived database](public/timeline/wc.geojson) is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). We used Overpass at maps.mail.ru/osm/tools/overpass/api/interpreter. To repeat the work, run the [facility query](timeline/wc/ankara.ql) and the [nearby query](timeline/wc/nearby.ql). Save the two JSON responses and run `python timeline/wc/prepare.py facilities.json nearby.json public/timeline/wc.geojson`. New results can change. Update dates and counts before sharing a new version.


## 4. Performance

We ran Apache JMeter 5.6.3 locally with Java 21 and Node.js 24. We used GET /sample-time on 127.0.0.1 port 8080. Each request reads the sample in memory, groups valid reports and compares the last two months. We use 50 loops per user, a 1 second ramp-up and a 20 ms delay. We check for a change of 12.

| Users | Requests | Errors | Mean ms | Median ms | p95 ms | Max ms | Requests/s |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 50 | 0 | 9.30 | 6 | 45.60 | 69 | 31.47 |
| 10 | 500 | 0 | 18.29 | 12 | 58.95 | 152 | 203.09 |

We see more requests per second with ten users. The average wait also goes up by 8.99 ms. These short runs measure the sample route only. They do not measure map drawing, database access or the public service.

![JMeter one user](images/ss/jmeter-1.png)
![JMeter ten users](images/ss/jmeter-10.png)

[Plan, raw results and summaries](performance/). Start the local server first. Use fresh output names for each run.

```sh
jmeter -n -t performance/timeline.jmx -Jusers=1 -l ../one.jtl -e -o ../dash1
jmeter -n -t performance/timeline.jmx -Jusers=10 -l ../ten.jtl -e -o ../dash10
```

## 5. Docker and peer test

The Docker image runs the timeline, the Ankara WC map and demo accounts. For this version, use the [2220674058-time-machine branch](https://github.com/utkukeklik04/GMT458-Final-Project-DiDE/tree/2220674058-time-machine). The full DiDE project serves the same files under public/timeline. Stop the local server before using port 8080 again.

```sh
docker build -f timeline/Dockerfile -t dide-time:2220674058 .
docker run --rm -p 127.0.0.1:8080:8080 dide-time:2220674058
```

Peers can also download the image artifact from a successful Actions run. Unzip it and use `docker load -i dide-time.tar.gz` in place of the build step. Open /timeline/ at the address above. Check /health for {"ok":true} and /sample-time for {"current":36,"previous":24,"delta":12}.

## 6. Hosting and automation

We use a Render web service with the repository root as the build context, timeline/Dockerfile and /health. The service reads PORT. On HTTPS or localhost, open **Collect a private test point**. Choose an event type, allow location access and save one point on the device. We do not send this point to the DiDE database. [Simulated location test in a local browser](images/ss/simulated-location.png).

Our [GitHub Actions workflow](.github/workflows/time-machine.yml) runs the tests, checks the link, builds the image and tests it. It saves the image for 14 days. For deployment, turn off automatic deploys in Render and add RENDER_DEPLOY_HOOK as a GitHub Actions secret. After a successful check on a push to 2220674058-time-machine, the workflow requests a deploy. Without the secret it only runs CI. Check the commit on Render and open /health over HTTPS to confirm the result.

## 7. AI use

We used ChatGPT to help with the code, tests, setup and documentation. See our [AI use report and selected prompts](timeline/AI.md) for what we learned and how we fixed a setup problem.

## 8. Pull Request

We created a new branch called 2220674058-time-machine
and submitted our contribution to the original DiDE
repository.

We used the main branch as the target because the original
repository does not have a master branch.

GitHub showed that there were no merge conflicts.
The GitGuardian security check also passed.

[Pull Request #13](https://github.com/banbar/GMT458-Final-Project-DiDE/pull/13)

![Pull Request](images/ss/pr.png)

## 9. Conclusion

We used 521 sample reports to test the timeline. The count increased from 24 in November 2026 to 36 in December. This shows how the comparison works. We cannot use these sample numbers to measure pollution in Ankara.

We also mapped 99 toilet locations from OpenStreetMap. Only 22 had a clear public access tag. Access was unknown for the other 77. We listed four mosques with toilets separately. We kept these locations out of the monthly totals because we did not have observation dates for them.

All 11 automated tests passed. We tested the Docker container and used JMeter to check the sample endpoint. We also published the demo on Render with HTTPS. A useful next step is to check access and opening hours in the field.

## Original DiDE documentation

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
