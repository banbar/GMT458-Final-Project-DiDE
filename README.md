# GMT458 Final Project: Duplicate Report Detection Based on Location Uncertainty

This repository is a fork of **DiDe**, a location-based reporting platform. The original documentation starts at [DiDe](#dide).

- [1. Contribution](#1-contribution)
- [2. How it works](#2-how-it-works)
- [3. Evaluation](#3-evaluation)
- [4. Tests](#4-tests)
- [5. Docker](#5-docker)
- [6. CI/CD](#6-cicd)
- [7. Deployment and HTTPS](#7-deployment-and-https)
- [8. Load test (JMeter)](#8-load-test-jmeter)
- [9. AI usage](#9-ai-usage)
- [10. Limitations](#10-limitations)
- [References](#references)

## 1. Contribution

**Problem.** In a reporting platform, several people report the same broken bench or full bin. DiDe stored each report as a separate event. Duplicate submissions are a known problem of participatory infrastructure reporting [1]. They also carry information: duplicate reports of the same incident have been used to estimate how often residents report problems [2]. This project therefore keeps the measurements of a duplicate instead of discarding them.

**Why a fixed distance is not enough.** Positions come from phones. In an urban study, the average horizontal error of an iPhone 6 was about 7–13 m [3]. With newer phones, 2–6 m can be expected in some forests [4]. Two reports of one object can therefore lie many metres apart, and the distance depends on the quality of both positions. Quality assurance is a general weakness of volunteered geographic information [5], and its positional quality has been studied by comparison with reference data [6].

**What was added.** The browser already returns an accuracy value with every GPS position, but DiDe discarded it. This project stores that value and uses it to

1. decide whether two reports may be the same object,
2. ask the user, and let a supervisor review the remaining pairs,
3. combine the measurements of one object into a more accurate position.

The system never merges or blocks a report on its own.

## 2. How it works

**Location uncertainty.** Each event stores `location_accuracy` (metres) and `location_source` (`gps` or `manual`). The map shows the accuracy in the popup and as a circle.

**Rule per event type.** A supervisor marks each type as a *fixed object* (bin, bench) or *repeatable* (cigarette butts). Repeatable types are never checked.

![Object kind of an event type](images/ss/04-object-kind.jpg)

**Detection.** For active records of the same type with distance *d* and accuracies *a₁*, *a₂*:

| Condition | Result |
|---|---|
| *d* ≤ √(*a₁*² + *a₂*²) | may be the same object, the user is asked |
| accuracy of one record is unknown | fixed threshold of 10 m |
| accuracy of one record is worse than 50 m | uncertain, no decision |

Both limits can be changed in `.env` (`DUPLICATE_FALLBACK_M`, `DUPLICATE_MAX_ACCURACY_M`).

![The user is asked: same or different](images/ss/01-same-or-different.jpg)

**Combining measurements.** "Same" adds the measurement and photo to the existing event (table `event_measurement`) and creates no new event. The position becomes the weighted mean with *w* = 1/*a*², and the new accuracy is 1/√Σ*w*. Only GPS measurements with a known accuracy are used. In the example, ±6 m and ±9 m give ±5 m:

![Combined accuracy](images/ss/02-combined-accuracy.jpg)

**Supervisor review.** The *Possible Duplicates* tab lists the remaining pairs. Merging adds the measurements to the older record and deactivates the other one; nothing is deleted. A rejected pair is not listed again.

![Supervisor list](images/ss/03-supervisor-pairs.jpg)

The rule and the formulas are in [duplicate_detection.js](duplicate_detection.js); the server, the tests and the evaluation all use this file.

## 3. Evaluation

### Detection quality

`node evaluation/detection.js` places 300 objects at random and simulates 1–4 reports of each, so the true answer is known. It uses a fixed seed and 20 repetitions. *Object spacing* is the square root of the area per object.

The meaning of the browser's accuracy value has changed: the W3C text of 2016 describes a 95% confidence level [7], the current draft a 68% level [8]. The rule was designed for 95%, so both cases were tested. F1 scores (full tables with precision and recall: [evaluation/results/detection.md](evaluation/results/detection.md)):

| Object spacing | Rule (95%) | 10 m (95%) | 100 m (95%) | Rule (68%) | 10 m (68%) | 100 m (68%) |
|---|---|---|---|---|---|---|
| 100 m | **0.905** | 0.834 | 0.354 | **0.757** | 0.666 | 0.347 |
| 50 m | **0.789** | 0.784 | 0.125 | **0.646** | 0.625 | 0.125 |
| 25 m | 0.527 | **0.633** | 0.038 | 0.422 | **0.493** | 0.038 |
| 10 m | 0.168 | **0.275** | 0.009 | 0.133 | **0.208** | 0.009 |

- The rule is better than the fixed 10 m threshold when objects are far apart. At 50 m the difference is small (0.789 ± 0.024 and 0.784 ± 0.021).
- **The rule is worse than 10 m when objects are 25 m apart or closer.** It finds more true duplicates (recall 0.91 and 0.74) but also flags more neighbouring objects. No distance rule works well at 10 m spacing. This is why a person makes the final decision.
- If the accuracy value is a 68% radius, the recall of the rule drops from 0.91 to 0.67.
- The 100 m threshold finds nearly all duplicates, but most of the pairs it flags are different objects.

### Query speed

`node evaluation/index_benchmark.js` runs the nearby-records query on 200,000 records ([results and EXPLAIN output](evaluation/results/index.md)):

| Index | Plan | Median time |
|---|---|---|
| none | sequential scan | 109.28 ms |
| GIST on `geom` (already in DiDe) | sequential scan, index not used | 99.65 ms |
| GIST on `(geom::geography)` (added) | index scan | 0.04 ms |

The query measures metres on `geography`, so PostgreSQL cannot use an index on `geometry`. The new index is created by the SQL script and at start-up.

## 4. Tests

```bash
npm test
```

The unit tests cover the rule and the weighted mean. The integration tests start the real server and need PostgreSQL with PostGIS (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`). They drop and recreate a database named `dide_test` and use no other database.

## 5. Docker

```bash
cp .env.example .env      # set PGPASSWORD, JWT_SECRET and EMAIL_ENCRYPTION_KEY
docker compose -f docker-compose.app.yml up -d --build
```

The application runs at `http://localhost:3000`. The [Dockerfile](Dockerfile) builds the application image; the compose file adds PostGIS and creates the tables on the first start. Routing (OSRM) stays in the original `docker-compose.yml`.

## 6. CI/CD

[.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml) runs on every push and pull request:

1. **test**: runs `npm test` against a PostGIS service.
2. **docker**: builds the image, starts it with PostGIS, checks that it answers, and publishes it to GitHub Container Registry (push only).
3. **deploy**: triggers Render through the secret `RENDER_DEPLOY_HOOK_URL` (push to `main` or the student branch only).

<!-- TODO: screenshot of a successful run: images/ss/05-github-actions.jpg -->

## 7. Deployment and HTTPS

[render.yaml](render.yaml) describes the Render service (Docker) and its PostgreSQL database. Render provides the HTTPS certificate, which browsers also require for GPS access.

1. In Render: **New → Blueprint**, select this repository and branch.
2. Enter `EMAIL_ENCRYPTION_KEY` (`openssl rand -hex 32`) and `CORS_ORIGIN` (`https://<service>.onrender.com`).
3. Create the tables once with the external database URL: `psql "<external URL>" -f docs/initial_setup/1_database_tables.sql`
4. Copy the service's deploy hook into the GitHub secret `RENDER_DEPLOY_HOOK_URL`.

On the free plan, uploaded photos are lost when the service restarts because it has no persistent disk.

<!-- TODO: live address and screenshot: images/ss/06-https.jpg -->

## 8. Load test (JMeter)

[jmeter/dide-load-test.jmx](jmeter/dide-load-test.jmx) logs in once per user, then requests the home page, the event list and the duplicate check. It creates no events.

```bash
jmeter -n -t jmeter/dide-load-test.jmx -Juser=USER -Jpassword=PASSWORD -Jtype=EVENT_TYPE_ID -Jusers=50 -l results.jtl -e -o report
```

Measured on 28 December 2026 with JMeter 5.6.3. JMeter, the application and PostgreSQL ran on the same computer (Apple M5, 10 cores, 16 GB). The database held 2,000 events. Users started within 5 seconds, repeated the requests 10 times, and waited 200–800 ms before each request.

| Users | Requests | Errors | Requests/s | Average (ms) | 95th percentile (ms) | Duplicate check, average (ms) |
|---|---|---|---|---|---|---|
| 50 | 1,550 | 0 | 75 | 6 | 19 | 2.5 |
| 100 | 3,100 | 0 | 138 | 6 | 17 | 2.5 |
| 200 | 6,200 | 0 | 270 | 13 | 42 | 9.0 |
| 500 | 15,500 | 0 | 400 | 534 | 1,192 | 439 |

- Up to 200 users, throughput grows with the number of users and responses stay fast.
- At 500 users nothing fails, but the server is saturated at about 400 requests per second and responses slow down. The event list is the slowest request (832 ms on average): it returns all 2,000 events, about 1.2 MB without compression. JMeter did not ask for compression; browsers do.
- The numbers describe this computer without a network. A small cloud server will be slower.

200 users:

![JMeter report, 200 users](images/ss/07-jmeter-200-users.jpg)

500 users:

![JMeter report, 500 users](images/ss/08-jmeter-500-users.jpg)

## 9. AI usage

<!-- TODO: to be written by the student (max. one page, with the prompts used) -->

## 10. Limitations

- The evaluation uses synthetic data with independent, normally distributed errors. Real urban GPS errors are partly systematic: two phones at the same wall can be wrong in the same direction. Real performance may be lower, and the combined accuracy may be too optimistic.
- The method depends on the accuracy value reported by the device. In a forest study with a dedicated GNSS receiver, the real error was on average 2.3 to 7.4 times larger than the reported value [9]. Phones were not tested there, but if they behave similarly, the rule misses more duplicates than in section 3.
- The rule assumes a 95% accuracy radius, but current browsers may report 68% (see section 3).
- If a user reports the same object several times from the same place, these measurements count as independent.
- The description typed by the user is not kept after choosing "Same". The user is told so in the dialog.
- "Same" gives no points; the points system was not changed. Merging deactivates a record, so its reporter loses points as with any deletion by a supervisor.

## References

[1] M. Budde, J. De Melo Borges, S. Tomov, T. Riedel, M. Beigl, "Leveraging Spatio-Temporal Clustering for Participatory Urban Infrastructure Monitoring," *Proc. First International Conference on IoT in Urban Space*, 2014. [doi:10.4108/icst.urb-iot.2014.257282](https://doi.org/10.4108/icst.urb-iot.2014.257282)

[2] Z. Liu, U. Bhandaram, N. Garg, "Quantifying spatial under-reporting disparities in resident crowdsourcing," *Nature Computational Science*, 4(1), 57–65, 2024. [doi:10.1038/s43588-023-00572-6](https://doi.org/10.1038/s43588-023-00572-6)

[3] K. Merry, P. Bettinger, "Smartphone GPS accuracy study in an urban environment," *PLOS ONE*, 14(7), e0219890, 2019. [doi:10.1371/journal.pone.0219890](https://doi.org/10.1371/journal.pone.0219890)

[4] K. Merry, P. Bettinger, R. C. Lowe, "Smartphone GNSS Accuracy Approaches Mapping-Grade Receiver Capabilities in Forest Conditions, and Submeter Accuracy may be Possible using an External Antenna," *Forest Science*, 72(5), 711–730, 2026. [doi:10.1007/s44391-026-00081-9](https://doi.org/10.1007/s44391-026-00081-9)

[5] M. F. Goodchild, L. Li, "Assuring the quality of volunteered geographic information," *Spatial Statistics*, 1, 110–120, 2012. [doi:10.1016/j.spasta.2012.03.002](https://doi.org/10.1016/j.spasta.2012.03.002)

[6] M. Haklay, "How Good is Volunteered Geographical Information? A Comparative Study of OpenStreetMap and Ordnance Survey Datasets," *Environment and Planning B: Planning and Design*, 37(4), 682–703, 2010. [doi:10.1068/b35097](https://doi.org/10.1068/b35097)

[7] W3C, *Geolocation API Specification*, 2016. <https://www.w3.org/TR/2016/REC-geolocation-API-20161108/>

[8] W3C, *Geolocation*, Candidate Recommendation Draft, 23 December 2026. <https://www.w3.org/TR/geolocation/>

[9] V. Kolomazník, O. Nuhlíček, S. P. Garcia Jacome, M. Jankovský, "Reliability of receiver-reported GNSS accuracy in forest conditions," *Frontiers in Remote Sensing*, 7, 2043184, 2026. [doi:10.3389/frsen.2026.2043184](https://doi.org/10.3389/frsen.2026.2043184)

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

# Duplicate detection (metres); the defaults 10 and 50 are used when empty
DUPLICATE_FALLBACK_M=10                            # Threshold when the accuracy of a record is unknown
DUPLICATE_MAX_ACCURACY_M=50                        # No decision when the accuracy is worse than this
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
