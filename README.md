# DiDE Point Quality — GMT 458 Final Assignment

**Student:** Kerem Efe Yılmaz — 2220674061
**Implementation and test date:** 21 December 2026
**Branch:** `2220674061-point-quality`
**Repository:** [Student fork](https://github.com/keremefeyilmaz/GMT458-Final-Project-DiDE/tree/2220674061-point-quality)
**Live demonstration:** [DiDE Point Quality](https://gmt458-final-project-dide.onrender.com/point-quality/)

## 1. Contribution and motivation

DiDE is a participatory GIS based on Express, PostgreSQL/PostGIS and Leaflet. Its batch import feature makes it possible to submit point-based geographic data, but malformed coordinates and unexpected record structures can reduce data usability. This contribution adds a browser-based GeoJSON point quality checker and strengthens the existing administrator-only `/api/import/geojson` validation guard without replacing its authentication or database insertion logic.

Goodchild and Li (2012) discuss quality assurance challenges in volunteered geographic information (VGI), including logical consistency and positional accuracy. Jackson et al. (2013) evaluate spatial error and completeness in volunteered point datasets and emphasize the usefulness of quality control during collection. These studies motivate checking basic logical and coordinate consistency before importing volunteered points into DiDE. The extension is preventive: users can inspect errors and export usable records before submitting them, rather than treating all structurally valid observations as geographically accurate. RFC 7946 provides the WGS 84 longitude/latitude convention used by the validator.

The validator checks FeatureCollection and feature structure, Point geometry, coordinate dimensions, finite numeric values, longitude bounds (−180 to 180), latitude bounds (−90 to 90), and the properties field. Identical horizontal coordinates are flagged as warnings because multiple events can legitimately occur at the same location. Invalid records are excluded from the downloadable GeoJSON; repeated valid records remain. Browser-side checking does not upload the source file.

**Limitations:** The checker does not establish real-world positional accuracy, detect swapped coordinates when both are numerically in range, identify near-duplicates, assess completeness against reference data or determine study-area membership. Existing server grid checks are retained. Altitude is accepted by the validator but the existing import stores 2D points.

## 2. Implementation and functional verification

- `public/point-quality/`: user interface and reusable validator at `/point-quality/`.
- `index.js`: the shared validation guard is integrated into the existing import route; its authentication and database insertion logic are retained.
- `tests/point-quality.test.cjs`: 13 Node.js unit tests, all passed locally.
- `performance/unit-test-results.txt`: unit test evidence.

The sample dataset was tested locally and on the hosted service. Both interfaces displayed six total records, three valid records, three invalid records and one repeated-location warning. The downloaded local GeoJSON was independently parsed in Python and contained three features. The sample is synthetic; no real participant data was used. An end-to-end authenticated import into the hosted database has not been demonstrated by these tests.

![13 successful unit tests](images/ss/01-unit-tests.png)

![Local Point Quality interface](images/ss/03-point-quality.png)

![Sample validation results](images/ss/04-sample-validation.png)

![Downloaded GeoJSON feature count](images/ss/05-download-verification.png)

## 3. Installation and Docker

Clone the student fork and select the contribution branch:

```bash
git clone --branch 2220674061-point-quality https://github.com/keremefeyilmaz/GMT458-Final-Project-DiDE.git
cd GMT458-Final-Project-DiDE
node --test tests/point-quality.test.cjs
node tools/make-local-env.cjs
docker compose -f compose.point-quality.yml up -d --build
docker compose -f compose.point-quality.yml ps
```

The contribution branch already contains the integrated code. The installer in `tools/apply-point-quality.py` is for applying the integration to an appropriate upstream checkout; it is not necessary for the prepared branch. The environment generator creates local secrets without overwriting an existing `.env`. Do not commit credentials or participant data.

`Dockerfile.point-quality` builds the application image, and `compose.point-quality.yml` provides the application and PostgreSQL/PostGIS database. The local image was built successfully, the PostGIS container reported healthy, and the application was available at http://localhost:3000/point-quality/. The minimal profile does not include OSRM routing data. The Apple Silicon local run displayed a database-image platform warning but the database started successfully.

![Running Docker application and healthy PostGIS database](images/ss/02-docker-status.png)

## 4. JMeter performance analysis

Apache JMeter 5.6.3 with Java 17 was used on the local Docker deployment. The plan in `performance/point-quality.jmx` requests the Point Quality HTML page, the validation JavaScript file and the existing public event-type API backed by PostGIS. The workload uses 10 iterations per thread, 10 seconds ramp-up, and 10, 25 or 50 configured virtual users. HTTP 200 assertions are included. To reproduce the tests against the authorized local service, run `bash performance/run-load.sh`.

| Virtual users | HTTP samples | Mean response (ms) | p95 (ms) | Maximum (ms) | Throughput (requests/s) | Error rate |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | 300 | 2.56 | 5.95 | 58 | 33.17 | 0.00% |
| 25 | 750 | 1.85 | 3.45 | 17 | 77.92 | 0.00% |
| 50 | 1,500 | 1.73 | 3.00 | 14 | 152.77 | 0.00% |

Across the three recorded runs, 2,550 HTTP requests completed without reported failures. At 50 configured users, each of the three endpoints received 500 requests. The high-load dashboard reported an Apdex of 1.000 using a 500 ms satisfied threshold and a 1,500 ms frustrated threshold. Throughput increased with the configured load, while measured mean latency remained below 3 ms in this local environment. The lower latency in later runs may reflect warm-up or other uncontrolled conditions; it does not establish that higher load improves response time.

These measurements describe HTTP delivery and public API access on localhost, not browser-side validator execution time, authenticated import throughput, production network performance, or a measured speedup over upstream. There was one recorded run per configuration, so the results should not be generalized as a capacity guarantee. Raw JMeter files and HTML dashboards were generated locally; screenshots are included as repository evidence.

![JMeter dashboard, high-load scenario](images/ss/06-jmeter-dashboard.png)

![JMeter endpoint statistics](images/ss/07-jmeter-statistics.png)

![All three measured JMeter workloads](images/ss/08-jmeter-all-results.png)

## 5. Deployment, HTTPS and CI/CD

The application is deployed as a Docker web service on Render in Frankfurt, with a managed PostgreSQL/PostGIS database initialized using `docs/initial_setup/1_database_tables.sql`. Credentials are configured as private environment variables. The service uses the provider-managed HTTPS endpoint; no separate custom-domain certificate was installed. The browser demo was successfully exercised through this HTTPS URL.

GitHub Actions workflow `.github/workflows/point-quality.yml` runs tests, builds the Docker image and performs HTTP smoke checks. The deployment job is gated on the contribution branch and student fork. The Render Deploy Hook is stored as the `RENDER_DEPLOY_HOOK` repository secret. Direct automatic deployment in Render is disabled so that the successful GitHub workflow triggers deployment.

On 21 December 2026, commit `da3799b` completed both GitHub Actions jobs: test-and-build in 44 seconds and deploy in 3 seconds (61 seconds total workflow duration). Render independently confirmed that the same commit was deployed via Deploy Hook in 32.2 seconds and marked Live. GitHub displayed a non-blocking Node.js 20 action-runtime deprecation warning.

![Successful GitHub Actions CI/CD](images/ss/09-github-actions-cicd.png)

![Render confirms the automatic deployment](images/ss/10-render-automatic-deploy.png)

![Sample validation on the live HTTPS service](images/ss/11-live-point-quality.png)

**Hosting limitations:** The free web instance can sleep and delay initial requests by 50 seconds or more. The free database is scheduled to expire on 20 January 2027. Persistent availability after that date is not guaranteed. Routing is not configured in this deployment. The exposed database credentials were rotated and revoked on 22 December 2026; do not include any credential-bearing screenshot in the repository.

## 6. Contribution impact and peer review

This extension provides early feedback about malformed point records, allows users to preserve valid observations, and reuses the same coordinate validation rules in the browser and the existing server import guard. It is intended to improve logical consistency without claiming that numerical validity guarantees geographic accuracy. The change can be reviewed independently because the feature is isolated in its own directory, includes automated tests and comes with a reproducible Docker profile.

The contribution was submitted through [Pull Request #5](https://github.com/banbar/GMT458-Final-Project-DiDE/pull/5). GitGuardian scanned all three contribution commits and detected no secrets. The latest CI/CD workflow completed successfully. Peer review and upstream merge are pending.

## 7. AI use and personal reflection

During this project, I used ChatGPT to assist me with code development, technical documentation, software installation and troubleshooting. I followed the suggested steps, ran the commands on my computer and checked the results.

Through this process, I gained practical experience with Docker, JMeter, PostgreSQL/PostGIS, GitHub Actions and cloud deployment.

I encountered several problems, including Docker commands not being recognized, missing Java dependencies and GitHub authentication errors. I resolved these issues by correcting the environment path, installing the required software and configuring GitHub authentication.

Some examples of my actual AI prompts were:

- "doğru mu"
- "neyse devam edelim bu asamadan sonra napıyoruz"
- "ben su an bu sayfaya dondum yanlıslıkla"

AI helped me throughout the development process, while I performed the installation, testing and deployment steps on my computer and verified the results. AI also assisted in drafting this reflection.

## References

1. Goodchild, M. F., & Li, L. (2012). Assuring the quality of volunteered geographic information. *Spatial Statistics, 1*, 110–120. https://doi.org/10.1016/j.spasta.2012.03.002. [Arizona State University research record with Scopus link](https://asu.elsevierpure.com/en/publications/assuring-the-quality-of-volunteered-geographic-information/).
2. Jackson, S. P., Mullen, W., Agouris, P., Crooks, A., Croitoru, A., & Stefanidis, A. (2013). Assessing completeness and spatial error of features in volunteered geographic information. *ISPRS International Journal of Geo-Information, 2*(2), 507–530. https://doi.org/10.3390/ijgi2020507. [University at Buffalo research record with Scopus citation information](https://researchconnect.buffalo.edu/en/publications/assessing-completeness-and-spatial-error-of-features-in-volunteer/).
3. Butler, H., Daly, M., Doyle, A., Gillies, S., Hagen, S., & Schaub, T. (2016). *The GeoJSON Format*. RFC 7946. https://www.rfc-editor.org/rfc/rfc7946.

Both journal articles were directly verified in Scopus through Hacettepe University's institutional access on 22 December 2026.

| Article | Scopus citations | Verification evidence |
|---|---:|---|
| Goodchild and Li (2012) | 673 | [Scopus record](images/ss/12-scopus-goodchild.png) |
| Jackson et al. (2013) | 121 | [Scopus record](images/ss/13-scopus-jackson.png) |

Citation counts reflect the verification date. RFC 7946 is an additional technical standard.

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
