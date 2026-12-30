# GMT458 Final Project — SafeRoute & ReView

**Student ID:** 2220674004  
**Course:** GMT458 — Web GIS  
**Case study:** Hacettepe University, Beytepe Campus, Ankara, Türkiye  
**Development branch:** `2220674004-dide-improvements`

[**Live DiDe Demo (Render)**](https://gmt458-final-project-dide-8xww.onrender.com) · [**Pull Request #8**](https://github.com/yagmurakgul/GMT458-Final-Project-DiDE/pull/8) · [**Project Repository**](https://github.com/yagmurakgul/GMT458-Final-Project-DiDE)

## About My Project

For the GMT458 final project, I worked on **DiDe**, an existing location-based reporting application built with Leaflet, Node.js and PostgreSQL/PostGIS. Rather than creating a new mapping platform from scratch, I wanted to add features that make the reported events more useful to people using the map.

My two main contributions are **SafeRoute**, which warns users about reported problems near a calculated route, and **ReView**, which makes it possible to compare an event's original photograph with a later follow-up image. I also worked on testing, containerization, documentation and a public cloud deployment.

| Area | My contribution |
|---|---|
| **SafeRoute** | Route proximity checks and visible event warnings |
| **ReView** | Before/after image slider, upload API and database integration |
| **Docker & OSRM** | Local application and routing environment |
| **Testing** | Functional tests and JMeter performance measurements |
| **GitHub Actions** | Automated dependency installation and JavaScript checks |
| **Render** | Docker deployment, cloud PostgreSQL/PostGIS and HTTPS access |

## 1. SafeRoute — Warnings Along a Route

I added SafeRoute because an event reported on the map can be especially relevant when someone is planning to pass through that area. The feature checks the distance between the calculated OSRM route and the active events displayed in DiDe.

The workflow is straightforward:

1. The user calculates a route using OSRM.
2. SafeRoute reads the route geometry and available reported events.
3. Events approximately **50 metres or less** from the route are identified.
4. Nearby reports are highlighted with **orange markers**, and a warning displays the number of relevant reports.

This lets users notice reported issues, such as a damaged sidewalk, before following the route. The warnings reflect **user-submitted reports**; they are not independently verified hazards. SafeRoute also **does not automatically generate a safer alternative route**.

![SafeRoute route and warning demonstration](docs/img/saferoute-demo.jpeg)

*Figure 1. SafeRoute tested locally: a calculated route, nearby reported events and the warning notification.*

**Implementation notes:** The feature uses OSRM route coordinates, events retrieved from `/api/events_all`, point-to-route distance checks and Leaflet markers. It was tested in the local environment with the OSRM services running.

## 2. ReView — Before/After Photo Comparison

My second feature, ReView, focuses on what happens **after** an event has been reported. A single photo shows the original situation, but it may be useful to compare it with a later image of the same place.

With ReView, a user can open a reported event and compare its original image with a follow-up photograph using an interactive slider. Moving the slider makes differences between the two photos easier to inspect.

The implementation includes:

- An interactive **before/after comparison slider** in the web interface.
- A separate PostgreSQL **`review_photos`** table for follow-up photo records.
- Authenticated **GET and POST `/api/review/:id`** endpoints.
- Integration with the existing DiDe photo-upload mechanism.
- A migration script at **`migrations/review_photos.sql`**.

![ReView before and after photo slider](docs/img/review-demo.jpeg)

*Figure 2. Local ReView test showing the original event photo and a follow-up image in the comparison slider.*

The comparison makes changes easier to see, but a follow-up photograph alone **does not prove that a reported issue has been resolved**.

## 3. Development Environment

The project was developed and tested using the following technologies:

| Component | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript, Leaflet |
| Backend | Node.js, Express |
| Spatial database | PostgreSQL, PostGIS |
| Routing | OSRM (car, bicycle and pedestrian services locally) |
| Containerization | Docker, Docker Compose |
| Performance tests | Apache JMeter 5.6.3 |
| CI | GitHub Actions |
| Hosting | Render |

I used PostgreSQL/PostGIS to work with the spatial events and ReView records, and Docker Compose to bring up the local OSRM routing services. Having a reproducible local environment made it easier to test both the route warnings and photo comparison without relying on the cloud deployment.

### Local setup notes

The application requires Node.js, its dependencies, a configured PostgreSQL/PostGIS database, and appropriate environment variables. The local routing features also require OSRM services and case-study map data.

```bash
npm ci
node index.js
```

Set up the database and the required values in a local `.env` file before starting the server. The ReView table can be created using:

```bash
psql -h localhost -U postgres -d dide \
  -v ON_ERROR_STOP=1 \
  -f migrations/review_photos.sql
```

**Important:** These commands are only a starting point; the full application also depends on the existing DiDe database schema, configured secrets and local routing data. Never commit your `.env` file or database credentials.

## 4. Testing and Results

### Functional tests

I tested SafeRoute and ReView **locally**. SafeRoute identified events near an OSRM route and displayed warning markers. ReView allowed me to upload a follow-up photograph and compare it with the original image using the slider.

I also verified the Docker-based application environment and its connection to PostgreSQL and local OSRM services.

### Apache JMeter performance test

I used **Apache JMeter 5.6.3** to test the local `GET /api/route/status` endpoint with two different loads.

| Metric | Unrestricted test | Controlled test |
|---|---:|---:|
| Virtual users | 10 | 10 |
| Duration | 60 s | About 59 s |
| Requests / samples | 147,404 | 60 |
| Average response time | 3 ms | 6 ms |
| Throughput | 2,455.7 requests/s | About 1 request/s |
| Error rate | 77.81% | **0%** |

The unrestricted test produced **114,700 Java `BindException` errors on the load-generator side**. Because of that, I do not treat its throughput as a reliable measure of the server's maximum capacity.

The controlled test successfully completed **60 requests with no errors**. This demonstrates that the tested endpoint responded under the lower request rate; it does not measure full route computation performance or prove maximum application capacity.

JMeter plans are included in `tests/jmeter/dide-performance.jmx` and `tests/jmeter/dide-controlled.jmx`.

### GitHub Actions

I added a GitHub Actions workflow to install dependencies using `npm ci`, check JavaScript syntax, and verify that the ReView database migration file is present. It provides a basic repeatable check when code changes are pushed to the repository.

## 5. Docker and Render Deployment

After the local tests, I wanted to make the application accessible without requiring others to install it on their computers. I prepared a Dockerfile, connected the development branch to **Render**, and deployed the Node.js application as a web service.

**Live application:** https://gmt458-final-project-dide-8xww.onrender.com

I also created a PostgreSQL database on Render, transferred the missing database tables, and migrated **three sample event records** from the local database. I checked that the application opened through **HTTPS**, the Leaflet map was displayed, and the migrated event markers appeared.

For the migration, I first made a backup of my local database. Database credentials, JWT secrets and email-encryption keys were configured as environment variables rather than committed to GitHub.

The public deployment demonstrates the web interface and event display, but it is **not identical to my full local testing environment**.

## 6. Current Limitations

- **SafeRoute / OSRM:** Routing was tested locally. The full OSRM routing setup has not been verified on Render.
- **ReView:** The slider and upload workflow were tested locally. The complete cloud workflow has not been verified.
- **Images:** Some original event images may be missing from the hosted version, and permanent storage for future uploads has not been configured.
- **Accounts:** Local test accounts were not fully migrated to Render.
- **Security:** Additional authorization and upload-security checks are needed before the application is used beyond a controlled demonstration.

I have listed these limitations because I want to distinguish the features I implemented and tested locally from those I have also verified in the cloud.

## 7. AI Assistance

I used ChatGPT during development for troubleshooting, JavaScript and SQL implementation support, test planning, and documentation.

## Conclusion

This project helped me work with several parts of a Web GIS application in one workflow: interactive mapping, route analysis, spatial databases, image handling, testing, Docker and cloud deployment. **SafeRoute** and **ReView** are my main feature contributions, while the tests and Render deployment document how I developed and evaluated them.

The existing DiDe application provided the starting point for this work. The additions and their implementation history can be reviewed in [Pull Request #8](https://github.com/yagmurakgul/GMT458-Final-Project-DiDE/pull/8).

---

**Note on screenshots:** This README expects `docs/img/saferoute-demo.jpeg` to show **SafeRoute** and `docs/img/review-demo.jpeg` to show **ReView**. If the files are reversed, swap the image paths above. Commit both images to the branch so they display on GitHub.
