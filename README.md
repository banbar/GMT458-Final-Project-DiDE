# Enhancing Participatory Web GIS with Spatial Disaster Risk Assessment and Emergency Accessibility Analysis

**Student:** Faik Geçdoğan  
**Student ID:** 2220674027  
**Course:** GMT 458 – Web GIS  
**Study Area:** Ankara, Türkiye  
**Final Assignment – January 2027**

## 1. Project Overview

This project extends the Digital Detectives of Environment (DiDE) participatory Web GIS framework by integrating earthquake information, active fault lines, emergency assembly areas and pedestrian accessibility analysis.

The main objective is to provide an interactive environment where users can explore earthquake-related spatial information and evaluate accessibility to mapped assembly areas.

**Live application:** https://dide-disaster-analysis.onrender.com/disaster.html

**Original repository:** https://github.com/banbar/GMT458-Final-Project-DiDE

## 2. Motivation and Scientific Background

The original DiDE framework supports participatory geographic data collection and management. My contribution extends these capabilities by adding spatial disaster analysis and network-based accessibility functions.

Styron and Pagani (2020) developed a global active fault database that provides standardized spatial information for earthquake-related research. This study supports the integration of active fault geometries into the developed Web GIS application.

Ertugay et al. (2016) investigated accessibility to emergency facilities by considering transportation networks and earthquake-related road closure probabilities. Their research demonstrates the importance of network-based accessibility rather than relying only on straight-line distances.

Based on these studies, the project combines earthquake observations, fault proximity and pedestrian accessibility within a single Web GIS interface. However, it does not implement probabilistic seismic risk assessment or earthquake-related road closure modelling.

## 3. Technologies

| Technology | Purpose |
|---|---|
| Node.js and Express.js | Backend and REST API |
| PostgreSQL 17 | Database management |
| PostGIS | Spatial queries and analysis |
| Leaflet | Interactive web mapping |
| Chart.js | Statistical visualization |
| Python | Spatial data preparation |
| OSRM | Network-based accessibility |
| Docker | Application containerization |
| Apache JMeter | Performance testing |
| GitHub Actions | CI/CD automation |
| Render | Cloud deployment and HTTPS |

## 4. Spatial Datasets

| Dataset | Source | Records |
|---|---|---:|
| Earthquake events | USGS | 359 |
| Active fault lines | GEM | 103 |
| Emergency assembly points | OpenStreetMap | 15 |

Earthquake observations were collected for the period between 2000 and December 2026, using a minimum magnitude of 2.5 and a search radius of approximately 200 km around Ankara.

Fault geometries were processed and clipped to the study area. A total of 110 fault records were imported, and seven duplicate records were excluded through a database view.

Assembly points were obtained from OpenStreetMap. Their official designation, capacity and current operational condition have not been independently verified.

## 5. Database Design and Spatial Analysis

A separate PostgreSQL schema named `disaster` was created to preserve the existing DiDE database structure.

The new tables include:

- `disaster.earthquake_events`
- `disaster.fault_lines`
- `disaster.assembly_areas`
- `disaster.hazard_zones`

The hazard zone table was reserved for future development and is not populated in the current implementation.

Spatial geometries were stored using EPSG:4326. GiST indexes were created to support spatial queries.

The main PostGIS functions used were:

| Function | Purpose |
|---|---|
| ST_MakePoint | Creating point geometries |
| ST_SetSRID | Assigning coordinate reference systems |
| ST_GeomFromText | Importing fault geometries |
| ST_Distance | Calculating spatial distances |
| ST_DWithin | Performing proximity analysis |
| ST_Equals | Identifying duplicate geometries |
| ST_AsGeoJSON | Providing spatial API responses |

The analysis includes nearest fault distance, nearest assembly point distance, historical earthquake counts and assembly point availability within predefined distance thresholds.

## 6. REST API Development

Six new REST API endpoints were integrated into the existing Express application.

| Endpoint | Function |
|---|---|
| `/api/disaster/earthquakes` | Earthquake geometries |
| `/api/disaster/faults` | Active fault geometries |
| `/api/disaster/assembly-areas` | Assembly point locations |
| `/api/disaster/statistics` | Summary statistics |
| `/api/disaster/location-analysis` | Dynamic spatial analysis |
| `/api/disaster/accessibility` | Walking accessibility analysis |

The spatial endpoints return GeoJSON data. Coordinate-based endpoints validate user input and restrict analysis to the defined study region.

## 7. Web GIS Interface

A separate disaster analysis dashboard was developed and connected to the original DiDE interface.

The dashboard provides interactive layers, earthquake magnitude filtering, feature information, location selection, proximity analysis and statistical charts.

![Analytical charts](images/ss/07_analytical_charts.png)

*Figure 1. Earthquake statistics and accessibility charts.*

## 8. Earthquake and Fault Analysis

| Indicator | Result |
|---|---:|
| Earthquake observations | 359 |
| Maximum magnitude | 6.1 |
| Average magnitude | 3.67 |
| Average depth | 10.86 km |
| Earthquakes with magnitude ≥ 5 | 11 |
| Cleaned fault records | 103 |
| Total cleaned fault length | 5,094.02 km |

A nearest-fault analysis was performed for each earthquake observation. The average distance between earthquake epicentres and their nearest mapped faults was approximately 10.90 km.

A total of 164 earthquake observations were located within 5 km of a mapped fault.

These results describe spatial proximity and do not establish a causal relationship between individual earthquakes and fault segments.

## 9. Emergency Accessibility Analysis

OSRM was integrated to calculate pedestrian travel distances and estimated travel times.

A sample analysis was conducted near Hacettepe University Beytepe Campus using coordinates 39.8667° N and 32.7333° E.

| Assembly point | Walking distance | Estimated time |
|---|---:|---:|
| Misak-ı Milli İlkokulu Bahçesi | 1,656.6 m | 19.91 min |
| Güzelsanatlar ve Spor Lisesi Bahçesi | 1,821.3 m | 21.86 min |
| Fine Arts | 1,860.8 m | 22.36 min |

Although Güzelsanatlar ve Spor Lisesi Bahçesi was the closest mapped assembly point in straight-line distance, Misak-ı Milli İlkokulu Bahçesi provided the shortest estimated walking time.

This result demonstrates why road network analysis can provide different accessibility results from Euclidean proximity analysis.

The OSRM functionality was successfully tested locally. Cloud-based routing integration remains incomplete.

## 10. Performance Testing

Apache JMeter 5.6.3 was used to evaluate the performance of the six disaster API endpoints.

Three valid test scenarios were conducted with five iterations per simulated user.

| Users | Ramp-up | Requests | Average response | Maximum response | Error rate |
|---:|---:|---:|---:|---:|---:|
| 10 | 10 s | 300 | 7 ms | 120 ms | 0% |
| 50 | 30 s | 1,500 | 6 ms | 140 ms | 0% |
| 100 | 60 s | 3,000 | 5 ms | 98 ms | 0% |

A total of 4,800 requests were completed without reported request errors in the valid local test runs.

These tests used ramped user arrivals and fixed analysis coordinates. They do not establish maximum concurrent capacity or production performance.

### 10-user test

![10-user JMeter test](images/ss/08_jmeter_10_users.png)

### 50-user test

![50-user JMeter test](images/ss/09_jmeter_50_users.png)

### 100-user test

![100-user JMeter test](images/ss/10_jmeter_100_users.png)

The JMeter test plan and valid result files are available under `docs/disaster_analysis/jmeter/`.

## 11. Docker Containerization

A Dockerfile and `.dockerignore` file were created to package the Node.js application.

The application image was built using:

```bash
docker build -t dide-disaster-analysis:1.0 .
```

The application container was connected to PostgreSQL/PostGIS and OSRM through a shared Docker network.

![Docker image](images/ss/11_docker_image.png)

![Running Docker application](images/ss/12_docker_running_application.png)

An automated database initialization script was developed:

```text
docs/disaster_analysis/setup_database.sh
```

The script was tested against a separate clean database. The expected counts of 359 earthquake records, 103 cleaned fault records and 15 assembly points were successfully obtained.

Independent installation requires the processed CSV datasets and appropriate environment variables. Dataset redistribution and complete standalone installation remain limitations of the current repository.

## 12. Cloud Deployment and HTTPS

The application was deployed on Render using its Docker runtime and managed PostgreSQL 17 database.

The clean disaster database was transferred to Render, and the expected record counts were verified.

The application is accessible through an HTTPS endpoint:

https://dide-disaster-analysis.onrender.com

![Render deployment](images/ss/13_render_deployment.png)

![Live application](images/ss/14_live_application.png)

The hosted application provides the dashboard and database-backed spatial analysis. The pedestrian routing service is currently available in the local environment but has not been fully deployed to the cloud.

## 13. Continuous Integration and Deployment

A GitHub Actions workflow was created at:

```text
.github/workflows/ci-cd.yml
```

The CI/CD pipeline performs dependency installation, JavaScript syntax validation, Docker image building and deployment triggering through a protected Render deploy hook.

![Successful GitHub Actions workflow](images/ss/15_github_actions.png)

The workflow completed successfully. Deployment triggering and successful application startup are separate verification steps.

## 14. Contribution to the Original DiDE Framework

The developed extension adds the following capabilities:

- Earthquake and active fault visualization.
- Emergency assembly point mapping.
- Dynamic spatial proximity analysis.
- Pedestrian network accessibility.
- Statistical charts.
- Disaster-related REST API endpoints.
- Docker containerization.
- Automated CI/CD workflow.

The original DiDE interface and database structure were retained while the disaster analysis functionality was implemented as a separate module.

Development branch:

`2220674027-disaster-risk-analysis`

## 15. Limitations and Future Improvements

The project is an academic decision-support prototype rather than an official disaster management system.

The current limitations include incomplete assembly point coverage, unavailable capacity information, unverified assembly point status, incomplete cloud routing integration and pending dataset redistribution arrangements.

The routing analysis assumes ordinary road network conditions. It does not account for earthquake damage, road closures or evacuation congestion.

Fault proximity and historical earthquake counts are not sufficient to calculate comprehensive seismic risk because exposure, vulnerability and probabilistic hazard information are not included.

Dependency security warnings and deployment credential management also require further attention before production use.

## 16. Conclusion

This project demonstrates how an existing participatory Web GIS framework can be extended with spatial disaster information and emergency accessibility analysis.

PostGIS, Leaflet, OSRM and REST API services were combined to provide interactive spatial analysis. The application was packaged with Docker, tested using JMeter and deployed through Render with HTTPS.

The developed module provides a foundation for future improvements in participatory disaster management and spatial decision support.

## 17. References

1. Styron, R., & Pagani, M. (2020). The GEM Global Active Faults Database. *Earthquake Spectra, 36*(1_suppl), 160–180. https://doi.org/10.1177/8755293020944182

2. Ertugay, K., Argyroudis, S., & Düzgün, H. Ş. (2016). Accessibility modeling in earthquake case considering road closure probabilities: A case study of health and shelter service accessibility in Thessaloniki, Greece. *International Journal of Disaster Risk Reduction, 17*, 49–66. https://doi.org/10.1016/j.ijdrr.2016.03.005

## 18. Data Sources

- USGS Earthquake Catalog: https://earthquake.usgs.gov/
- GEM Global Active Faults Database: https://github.com/GEMScienceTools/gem-global-active-faults
- OpenStreetMap contributors: https://www.openstreetmap.org/copyright
- OSRM: https://project-osrm.org/

Data remain subject to their respective source licenses and attribution requirements.

---

# Original DiDE Documentation

<<<<<<< HEAD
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
=======
# GMT458-Final-Project-DiDE
>>>>>>> f9c8b80fdbf87a3a44210d82f4b835f37bbbded4


## AI Usage and Learning Report

[View the AI usage report](AI_USAGE.md)
