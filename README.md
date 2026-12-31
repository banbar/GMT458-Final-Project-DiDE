# GMT 458 - Web GIS Final Project: DiDE (Digital Detectives of Environment)

This project is an extension of the **DiDE (Digital Detectives of Environment)** Participatory GIS web application. In this project, I added a new community verification feature, packaged the app with Docker, deployed it to Render with HTTPS, ran load tests with Apache JMeter, and set up GitHub Actions CI/CD.

- **Live Application (HTTPS):** https://gmt458-final-project-dide-9h66.onrender.com
- **Pull Request:** https://github.com/banbar/GMT458-Final-Project-DiDE/pull/22

---

## 1. Local Setup and Existing System

First, I ran the DiDE application on my local computer (`http://localhost:3000`). Then, I logged in as a supervisor and added basic event types in the Administration Panel. These event types are: *bench, bin, recycling bin, butt, smoking area,* and *feeding bowl*.

![Local Map View](images/ss/01.png)
*Figure 1: Local DiDE map interface running on `localhost:3000`.*

![Empty Admin Panel](images/ss/figure1.png)
*Figure 2: Administration Panel before adding event types.*

![Event Types List](images/ss/figure2.png)
*Figure 3: Event types added in the Administration Panel.*

---

## 2. Contribution: Community Verification and Feedback System

### Why Did I Add This Feature?
In Volunteered Geographic Information (VGI) apps, users add data to the map. Sometimes, users enter wrong locations or old problems are already fixed. If wrong data stays on the map, people stop trusting the app.

Academic studies show that community verification helps improve VGI data quality (Goodchild & Li, 2012; Senaratne et al., 2017). Because of this, I built a **Verification and Trust Score** module for DiDE.

### What Did I Build?
- **One-Click Voting:** Users can click a point on the map and vote:
  - **Correct:** The problem is really there.
  - **Incorrect:** The location is wrong or there is no problem.
  - **Improved:** The problem is fixed. When a user selects `Improved`, a photo upload field opens for proof.
- **Optional Comments:** Users can write a short comment with their vote.
- **Trust Score (`trust_score`) and Marker Colors:** The system calculates a percentage trust score from the votes. Map markers change color automatically:
  - **Green:** High trust
  - **Yellow:** Medium trust
  - **Red:** Low trust
- **Automatic Moderation (5 Incorrect Votes Rule):** If an event gets **5 `Incorrect` votes**, the system automatically disables it and removes it from the map.
- **New API Endpoints:**
  - `GET /api/event/:id/feedback`: Returns vote counts, comments, and `trust_score` as JSON.
  - `POST /api/event/:id/feedback`: Saves or updates the logged-in user's vote and comment.

### Feature and Test Screenshots

![Feedback API Response](images/ss/02-feedback.png)
*Figure 4: JSON response from `GET /api/event/1/feedback`.*

![Colored Map Markers](images/ss/figure9.png)
*Figure 5: Map markers changing color (green and red) based on user votes.*

![Verification Popup](images/ss/figure10.png)
*Figure 6: Verification popup showing votes, comments, 50% trust score, and yellow marker.*

![Improved Photo Upload](images/ss/figure13.png)
*Figure 7: Photo upload field that appears when `Improved` is selected.*

![SQL Synthetic Vote Test](images/ss/figure14.png)
*Figure 8: Adding 4 synthetic `incorrect` votes in pgAdmin to test the 5-vote removal rule.*

![Auto Removal Before and After](images/ss/figure16.png)
*Figure 9: Left shows 4 `Incorrect` votes (Trust: 20%). Right shows the point removed from the map after the 5th `Incorrect` vote.*

---

## 3. Docker Packaging

To make the application easy to run on any computer or server, I added a `Dockerfile` and a `.dockerignore` file. I also used `docker compose up -d` to start the OSRM routing containers (`dide-osrm-prepare`, `foot`, `bike`, and `car`).

![Docker Compose Up](images/ss/figure4.png)
*Figure 10: Docker version check and OSRM containers running with `docker compose up -d`.*

---

## 4. Cloud Deployment (Render), Database Migration, and HTTPS

- I deployed the web application to **Render**.
- I created a free **PostgreSQL 18** database (`dide-db`, Frankfurt region) on Render.
- I exported my local PostGIS database using `pg_dump` and imported it into the Render database using `psql`.
- Render provides an automatic SSL/TLS certificate. Because of this, the live site works securely over **HTTPS**.

![Live Site HTTPS](images/ss/figure19.png)
*Figure 11: Live DiDE map on Render with HTTPS and migrated database points.*

---

## 5. Performance and Load Testing (Apache JMeter)

I used **Apache JMeter 5.6.3** to test how the live application handles multiple users at the same time.

- **Target URL:** `https://gmt458-final-project-dide-9h66.onrender.com/` (`GET`)
- **Test Settings:** 20 virtual users (Threads), 5 seconds ramp-up, 2 loops (40 total requests)

| Metric | Result |
| :--- | :--- |
| Total Requests (`# Samples`) | 40 |
| Error Rate (`Error %`) | 0.00% |
| Average Response Time (`Average`) | 274 ms |
| Minimum Response Time (`Min`) | 86 ms |
| Maximum Response Time (`Max`) | 2201 ms |
| Throughput | 5.7 requests/sec |

The app handled all 40 requests with **0.00% error** and an average response time of **274 ms**. The maximum time (`2201 ms`) happened because the free Render server needs a short wake-up time on the first request.

![JMeter Summary Report](images/ss/figure23.png)
*Figure 12: Apache JMeter Summary Report results.*

---

## 6. CI/CD (GitHub Actions)

I added a GitHub Actions workflow file at `.github/workflows/ci.yml`. On every `push` and `pull request`, GitHub Actions automatically:
1. Checks out the repository code.
2. Sets up Node.js 20 and runs `npm install`.
3. Builds the Docker image (`docker build -t dide-app:ci .`) to verify there are no build errors.

![GitHub Actions CI/CD](images/ss/github_actions.png)
*Figure 13: GitHub Actions CI/CD pipeline passing successfully.*

---

## 7. AI Usage Report

### How I Used AI and What I Learned
I used Gemini as a helper during this project. It helped me understand the existing DiDE code, plan the verification module, configure Docker and Render, and set up JMeter and GitHub Actions. Through this process, I learned how to move a Web GIS app from local to cloud, migrate a PostGIS database, and run load tests.

### Errors I Faced and How I Fixed Them
1. **Database Password Error (`28P01 - auth_failed`):** On Render, I mixed up the number `1` and the letter `l` in `PGPASSWORD`. I fixed it by copying the password directly from the Render dashboard.
2. **Missing Table Error (`relation "public.event" does not exist`):** The cloud database was empty after the first deploy. I fixed it by exporting my local database with `pg_dump` and importing it with `psql`.
3. **`pg_dump` Not Found in PowerShell:** PostgreSQL was not in my Windows PATH. I fixed it by running the full path: `C:\Program Files\PostgreSQL\*\bin\pg_dump.exe`.

### Sample Prompts Used
- *"How can I add a community verification system to DiDE where users vote Correct, Incorrect, or Improved and calculate a trust score?"*
- *"How do I migrate my local PostgreSQL database to Render PostgreSQL?"*
- *"How can I run a load test with 20 users on my live website using Apache JMeter?"*

---

## 8. References (Scopus)

- Goodchild, M. F., & Li, L. (2012). Assuring the quality of volunteered geographic information. *Spatial Statistics*, 1, 110–120. https://doi.org/10.1016/j.spasta.2012.03.002
- Senaratne, H., Mobasheri, A., Ali, A. L., Capineri, C., & Haklay, M. (2017). A review of volunteered geographic information quality assessment methods. *International Journal of Geographical Information Science*, 31(1), 139–167. https://doi.org/10.1080/13658816.2016.1189556

---

## 9. Pull Request

All changes were developed in the `2220674006-dide-extension` branch and submitted to the main repository (`banbar/GMT458-Final-Project-DiDE`, `main` branch) via Pull Request:

- **PR #22:** https://github.com/banbar/GMT458-Final-Project-DiDE/pull/22
