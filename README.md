# GMT458 final project: duplicate report detection based on location uncertainty

This is a fork of DiDe, a location-based reporting platform. The report comes first and the original documentation follows it, starting at [DiDe](#dide).

## Try the application

The site is at <https://dide-gmt458.onrender.com>. The records on the map can be seen without logging in. To add a record, press *Login* and use the demo account:

| Username | Password |
|---|---|
| `Can` | `misafiR123!` |

1. Choose *EN* or *TR* at the top of the page.
2. Allow location access if you want to report from where you are. Otherwise, click a point on the map.
3. Choose an event type, write a short description, add a photo if you want, and press *Submit*.
4. If there is already a record of the same type nearby, the site asks whether it is the same object.

The demo account is shared, so please do not upload personal photos. New accounts cannot be opened from the *Sign Up* form because the site does not send e-mail.

## Contents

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

In a reporting platform, several people can report the same broken bench or full bin. DiDe saved every report as a new event, so one bench could appear on the map many times. Duplicate reports are a known problem in participatory infrastructure monitoring [1]. They are also useful data: one study used duplicate reports of the same incident to estimate how often residents report problems [2]. For this reason the project keeps the measurements that come with a duplicate.

The simplest solution would be a fixed distance, for example 10 m. The difficulty is that the positions come from phones and their quality changes. In an urban study, the average horizontal error of an iPhone 6 was about 7–13 m [3]. With newer phones, 2–6 m can be expected in some forests [4]. Two reports of one object can be many metres apart when both positions are poor. Quality assurance is a general weakness of volunteered geographic information [5], and its positional quality has been studied by comparing it with reference data [6].

The browser already gives an accuracy value with every GPS position, but DiDe did not save it. In this project the value is saved and used to find reports that may be the same object. The user is then asked about it, and a supervisor can review the pairs that are left. When two reports turn out to be the same object, their measurements are combined into a more accurate position. All merges are made by a person.

## 2. How it works

### Location uncertainty

Each event has a `location_accuracy` (metres) and a `location_source` (`gps` or `manual`). The map shows the accuracy as a line in the popup and as a circle around the point.

### Rule per event type

A supervisor marks each event type as a fixed object (bin, bench) or as repeatable (cigarette butts). Repeatable types are never checked.

![Object kind of an event type](images/ss/04-object-kind.jpg)

### Detection

The check compares active records of the same type. In the table, *d* is the distance between two records and *a₁*, *a₂* are their accuracies.

| Condition | Result |
|---|---|
| *d* ≤ √(*a₁*² + *a₂*²) | may be the same object, the user is asked |
| accuracy of one record is unknown | fixed threshold of 10 m |
| accuracy of one record is worse than 50 m | uncertain, no decision |

Both limits can be changed in `.env` (`DUPLICATE_FALLBACK_M`, `DUPLICATE_MAX_ACCURACY_M`).

The rule and the formulas are in [duplicate_detection.js](duplicate_detection.js). The server uses this file, and so do the tests and the evaluation.

![The user is asked: same or different](images/ss/01-same-or-different.jpg)

### Combining measurements

If the user answers "Same", the measurement and the photo are added to the existing event (table `event_measurement`) and no new event is created. The new position is the weighted mean with *w* = 1/*a*², and the new accuracy is 1/√Σ*w*. Only GPS measurements with a known accuracy are used. In the example below, ±6 m and ±9 m give ±5 m.

![Combined accuracy](images/ss/02-combined-accuracy.jpg)

### Supervisor review

The *Possible Duplicates* tab lists the remaining pairs. When a supervisor merges a pair, the measurements are added to the older record and the other record is deactivated. No record is deleted. A rejected pair is not listed again.

![Supervisor list](images/ss/03-supervisor-pairs.jpg)

### Map icons

A supervisor can choose an icon for an event type: bin, recycling bin, bench or smoking area. The choice is saved with the type, so the code never has to look at type names. Types without an icon still have the original marker. The user's own records have a green ring. Every record is drawn at its own position at every zoom level, and records are not grouped into numbered circles.

![Event types with their own icons (test data)](images/ss/09-event-type-icons.jpg)

### Overlapping records

Reports of one object are so close to each other that their icons overlap and the lower ones cannot be clicked. When an icon has others within 20 pixels, clicking it opens a list of these records with the newest first. Below zoom level 16, the map first zooms in to them. Each row has the type, the date and a photo if there is one. Clicking a row opens that record.

![List of overlapping records (test data)](images/ss/10-record-list.jpg)

## 3. Evaluation

### Detection quality

`node evaluation/detection.js` places 300 objects at random and simulates 1–4 reports of each one. Because the data is simulated, the true answer is known. The script uses a fixed seed and 20 repetitions. *Object spacing* is the square root of the area per object.

The meaning of the browser's accuracy value has changed: the W3C text of 2016 describes a 95% confidence level [7], the current draft a 68% level [8]. The rule was designed for 95%, but both cases were tested. The table shows the F1 scores. Precision and recall are in [evaluation/results/detection.md](evaluation/results/detection.md).

| Object spacing | Rule (95%) | 10 m (95%) | 100 m (95%) | Rule (68%) | 10 m (68%) | 100 m (68%) |
|---|---|---|---|---|---|---|
| 100 m | **0.905** | 0.834 | 0.354 | **0.757** | 0.666 | 0.347 |
| 50 m | **0.789** | 0.784 | 0.125 | **0.646** | 0.625 | 0.125 |
| 25 m | 0.527 | **0.633** | 0.038 | 0.422 | **0.493** | 0.038 |
| 10 m | 0.168 | **0.275** | 0.009 | 0.133 | **0.208** | 0.009 |

The rule is better than the fixed 10 m threshold when the objects are far apart. At 50 m the difference is small (0.789 ± 0.024 and 0.784 ± 0.021).

When the objects are 25 m apart or closer, the rule is worse than 10 m. It still finds more of the true duplicates (recall 0.91 and 0.74), but it also flags more neighbouring objects. At 10 m spacing no distance rule works well, and this is the main reason why the final decision is left to a person.

If the accuracy value is a 68% radius, the recall of the rule drops from 0.91 to 0.67. The 100 m threshold finds nearly all of the duplicates, but most of the pairs it flags are different objects.

### Query speed

`node evaluation/index_benchmark.js` runs the nearby-records query on 200,000 records ([results and EXPLAIN output](evaluation/results/index.md)):

| Index | Plan | Median time |
|---|---|---|
| none | sequential scan | 109.28 ms |
| GIST on `geom` (already in DiDe) | sequential scan, index not used | 99.65 ms |
| GIST on `(geom::geography)` (added) | index scan | 0.04 ms |

The query measures distance in metres on `geography`, and PostgreSQL cannot use an index on `geometry` for that. The new index is created by the SQL script and also when the server starts.

## 4. Tests

```bash
npm test
```

The unit tests cover the rule and the weighted mean. The integration tests start the real server and need PostgreSQL with PostGIS (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`). They drop and recreate a database named `dide_test`. No other database is used.

## 5. Docker

```bash
cp .env.example .env      # set PGPASSWORD, JWT_SECRET and EMAIL_ENCRYPTION_KEY
docker compose -f docker-compose.app.yml up -d --build
```

The application runs at `http://localhost:3000`. The [Dockerfile](Dockerfile) builds the application image. The compose file adds PostGIS and creates the tables on the first start. Routing (OSRM) stays in the original `docker-compose.yml`.

The image is also published on GitHub Container Registry. To use it without building, prepare `.env` in the same way and replace the second command with these:

```bash
docker pull --platform linux/amd64 ghcr.io/candagdeviren/gmt458-final-project-dide:latest
docker tag ghcr.io/candagdeviren/gmt458-final-project-dide:latest dide-app
docker compose -f docker-compose.app.yml up -d --no-build
```

## 6. CI/CD

[.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml) runs on every push and pull request:

1. `test` runs `npm test` against a PostGIS service.
2. `docker` builds the image, starts it with PostGIS and checks that it answers. On a push it also publishes the image to GitHub Container Registry.
3. `deploy` triggers Render through the secret `RENDER_DEPLOY_HOOK_URL` (push to `main` or the student branch only).

![Successful GitHub Actions run](images/ss/05-github-actions.jpg)

## 7. Deployment and HTTPS

The application is online at <https://dide-gmt458.onrender.com>. On the free plan it sleeps after 15 minutes without visitors, so the first request can take about a minute.

[render.yaml](render.yaml) describes the Render service (Docker) and its PostgreSQL database. Render provides the HTTPS certificate and redirects HTTP to HTTPS. Browsers also require HTTPS for GPS access.

![The site opened over HTTPS](images/ss/06-https.jpg)

1. In Render, open *New → Blueprint* and select this repository and branch.
2. Enter `EMAIL_ENCRYPTION_KEY` (`openssl rand -hex 32`) and `CORS_ORIGIN` (`https://<service>.onrender.com`).
3. Create the tables once, using the external database URL: `psql "<external URL>" -f docs/initial_setup/1_database_tables.sql`
4. Restart the service so that it finds the new tables.
5. Add a supervisor and a user with your own passwords ([manual SQL](#adding-supervisors-and-users)). The registration form needs an SMTP server, which is not configured here.
6. Copy the service's deploy hook into the GitHub secret `RENDER_DEPLOY_HOOK_URL`.

The free plan has no persistent disk, so files written by the service are lost when it restarts. Uploaded photos are therefore also saved in the database (table `upload_file`) and restored from there. Videos are not, because the free database is limited to 1 GB.

The records on the site whose description starts with "Örnek kayıt" are examples, not real reports.

## 8. Load test (JMeter)

[jmeter/dide-load-test.jmx](jmeter/dide-load-test.jmx) logs in once per user and then requests the home page, the event list and the duplicate check. It does not create any events.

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

Up to 200 users, the throughput grows with the number of users and the responses stay fast. At 500 users there are still no errors, but the server cannot do more than about 400 requests per second and the responses become slow. The event list is the slowest request (832 ms on average) because it returns all 2,000 events, about 1.2 MB without compression. JMeter did not ask for compression, but browsers do.

These numbers are for this computer, without a network in between. A small cloud server will be slower.

200 users:

![JMeter report, 200 users](images/ss/07-jmeter-200-users.jpg)

500 users:

![JMeter report, 500 users](images/ss/08-jmeter-500-users.jpg)

## 9. AI usage

I proceeded by checking each step one by one with Claude Code, fixing possible problems before things got mixed up.

### What I learned

- I learned the main GIS parameters in this project, such as coordinates, GPS accuracy and distance in metres.
- I learned how to improve positional accuracy by combining several measurements, and how to express this with a formula.
- I learned how to put a website online and make it public.
- I learned how the files of a GIS project are organised.
- Docker runs the application in the same environment on every computer.
- A spatial index only helps if it matches the query. The new index reduced the query from about 100 ms to 0.04 ms.

### Errors and how I fixed them

- I signed up on the live site but could not log in. The site saves the new account first and then sends a confirmation e-mail. No mail server was configured, so the e-mail was never sent and the account stayed unconfirmed. I left the sign-up form as it was. My account was confirmed in the database.
- Claude Code first told me that a supervisor could add users on the management page. There was no such form, so I learned to check its answers on the site.
- **GitHub Actions:** The first run failed while publishing the Docker image. I opened the log on GitHub and found the message "denied". The image had no label that links it to the repository. After the label was added, the next run was successful.
- **Map clusters:** The version of the markercluster library was not fixed, so the page loaded version 2.0.0 and clustering stopped working. It was fixed by using version 1.5.3. Later the clusters were replaced with a separate icon for every record.
- **Database index:** The existing index was on `geometry`, but the query used `geography`, so PostgreSQL did not use it. With a new index the query went from about 100 ms to 0.04 ms.
- Other than these it worked well in every step.

### The prompts I wrote


Drop the AI tagging and impact card plan. First check git status and tell me what is already
implemented. Do not remove existing work. Two changes only:

STEP 1 - Icons by event type
- Four SVG files are in public/icons/events/: trash-bin, recycling-bin, bench,
  smoking-area (40x48, the pin tip is at the bottom centre: anchor 20,47).
- Add icon_key (text, nullable) to event_type. The supervisor picks an icon when adding
  or updating a type. Do not match by type name or ID in the code.
- Return icon_key with the events and use it in iconForEvent() in public/app.js. Every map
  that uses this function should get the new icons.
- Types without an icon_key keep the current icons.
- The user's own records must still be distinguishable (e.g. a coloured ring).

STEP 2 - Selecting overlapping records
- Pin leaflet.markercluster to 1.5.3 in public/index.html. The unpinned URL now loads
  2.0.0, which fails to load as a normal script, so clustering is currently broken.
- In makeMarkersLayer(), use a smaller cluster radius (about 40 px) and turn off the
  default zoom/spiderfy on click. Handle cluster clicks as follows:
  - below zoom 16: zoom to the cluster bounds
  - at zoom 16 and above: open a list "N records here"
- Each row: type icon, type name, date and a small photo if there is one. Selecting a row
  opens that record's normal popup, even if its marker is inside a cluster.
- Long lists scroll. The list must work by touch and keyboard and close with Escape.
- Escape all user-written text in the list.

NOTES
- Add the column to docs/initial_setup/1_database_tables.sql and to the startup migrations.
- Add UI texts to the TR, EN and IT files.
- Test with at least 6 records within 5 metres, on desktop and phone width.
- Explain in Turkish, test each step and wait for my approval. Do not add anything else.
- Do not commit .env or test photos. Do not commit, push or open a PR without asking me.

Start with STEP 1 only.

STEP 1 - Location uncertainty
- Add location_accuracy (metres, nullable) and location_source ('gps' | 'manual',
  nullable) to the event table.
- For locations obtained by GPS, store coords.accuracy. For points clicked on the map,
  set source='manual' and leave accuracy empty (do not write 0). Old records should
  be shown as "unknown".
- When restrictGNSS=true, the location is taken at the moment the photo is captured
  (beginPhotoShot); the accuracy must come from that same measurement.
- If a record's location is changed later, clear its old accuracy.
- When a record is clicked, show its uncertainty circle and a line such as
  "Accuracy: ±12 m (GPS)".
- Add both fields to the expert and supervisor GeoJSON exports.

STEP 2 - Rule per event type
- Add duplicate_check (boolean, default false) to the event_type table.
- The supervisor chooses it when adding or updating a type:
  true = fixed object (bin, bench), false = repeatable (cigarette butts).
- For types set to false, run no check at all; the flow must stay as it is today.

STEP 3 - Detection
- Among active records of the same type, if d <= sqrt(a1^2 + a2^2), flag
  "may be the same object".
  (a = 95% accuracy radius, d = distance in metres)
- If a record has no accuracy, use a fixed 10 m. If accuracy is worse than 50 m, make no
  decision and report "uncertain". Both values should be configurable in .env, with
  these defaults when missing.
- Ask the user: "Same" / "Different". The system must never merge or block
  automatically.

STEP 4 - Combining measurements
- New table event_measurement: event_id, location, accuracy, source, photo, added by, date.
  The first measurement is stored here too.
- If the user answers "Same", do not create a new event; add the measurement and photo
  to the existing event.
- Location: weighted mean with w = 1/a^2. New accuracy: 1/sqrt(sum of w).
  Use only GPS measurements with known accuracy.
- The supervisor sees suspected pairs in a list and merges or rejects them.
  Merging must not delete a record, only deactivate it.

STEP 5 - Evaluation
- Generate synthetic data with known true locations (fixed random seed). Compare the
  method with fixed 10 m and 100 m thresholds: precision, recall, F1. Report the results
  as they are, even if they are poor.
- Measure the nearby-records query with and without an index. The existing GIST index is
  on geometry; geography queries may need a separate index. Check with EXPLAIN.

Small extra fix: pin leaflet.markercluster to 1.5.3 in index.html.
Then, in order: tests, Docker, GitHub Actions, deployment + HTTPS, JMeter, README,
pull request.

CODE NOTES
- Also add the new event columns to the EVENT_OWN_COLUMNS list in index.js.
- Add schema changes both to docs/initial_setup/1_database_tables.sql and to the startup
  migrations in index.js; the existing database must not break.
- Add new UI texts to the TR, EN and IT files under i18n.
- Do not break the existing BUFFER_RADIUS flow or the points system.

ENVIRONMENT: Mac, Node 26, Postgres.app 18, database dide_db, .env ready, npm start works.
psql: /Applications/Postgres.app/Contents/Versions/18/bin

RULES
- Explain things to me in Turkish. Go step by step; before each step briefly say what you
  will change, then test it when done and wait for my approval.
- Do not add anything that the assignment does not ask for or that is not written here.
- Do not commit .env or test photos that end up in public/uploads.
- Do not commit, push or open a pull request without asking me.

Start with STEP 1 only.

Claude Code wrote most of the code

## 10. Limitations

- The evaluation uses synthetic data with independent, normally distributed errors. Real GPS errors in a city are partly systematic. For example, two phones next to the same wall can be wrong in the same direction. The real performance may be lower, and the combined accuracy may be too optimistic.
- The method depends on the accuracy value reported by the device. In a forest study with a dedicated GNSS receiver, the real error was on average 2.3 to 7.4 times larger than the reported value [9]. Phones were not tested there, but if they behave similarly, the rule misses more duplicates than in section 3.
- The rule assumes a 95% accuracy radius, but current browsers may report 68% (see section 3).
- If a user reports the same object several times from the same place, these measurements count as independent.
- The description typed by the user is not kept after choosing "Same". The user is told so in the dialog.
- The points system was not changed, so answering "Same" gives no points. Merging deactivates a record, and its reporter loses points in the same way as when a supervisor deletes a record.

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

**Map-Based Event Management** — Interactive map using Leaflet.js, report submission by clicking on the map or using live location, a separate icon for every record.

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
