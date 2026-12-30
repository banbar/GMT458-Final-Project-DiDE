
# GMT458 Final Project – SafeRoute & ReView

**Student ID:** 2220674004  
**Course:** GMT458 – Web GIS  
**Study Area:** Hacettepe University, Beytepe Campus, Ankara, Türkiye

**Live Application:** https://gmt458-final-project-dide-8xww.onrender.com

**Development Branch:** `2220674004-dide-improvements`

**Pull Request:** https://github.com/yagmurakgul/GMT458-Final-Project-DiDE/pull/8

---

## 1. Project Overview

For my GMT458 Web GIS final project, I worked on improving the existing **DiDe (Digital Detectives of Environment)** platform.

DiDe is a location-based reporting application where users can report problems, such as damaged sidewalks or environmental issues, and view them on an interactive map.

Rather than building a completely new application, I wanted to add features that would make the existing system more useful in everyday situations.

I mainly focused on two developments:

- **SafeRoute:** Warning users about reported problems along their routes.
- **ReView:** Comparing the original and updated photographs of a reported event.

I also worked on Docker integration, PostgreSQL/PostGIS, OSRM routing, performance testing, GitHub Actions and cloud deployment.

My main study area was Hacettepe University's Beytepe Campus, where I tested the new features using sample events.

---

## 2. SafeRoute – Route-Based Event Warnings

### Why I Developed SafeRoute

The original DiDe application allows users to see reported problems on the map. However, I wanted to connect this information with route planning.

For example, someone walking across campus might choose a route that passes a damaged sidewalk. Even if the problem has already been reported, the user might not notice it while navigating.

SafeRoute was developed to address this situation.

### How It Works

SafeRoute uses routes calculated by OSRM (Open Source Routing Machine) and compares them with the reported events stored in DiDe.

The main steps are:

1. The user selects a route on the map.
2. OSRM calculates the route.
3. SafeRoute retrieves the visible reported events.
4. The application checks whether events are located within approximately 50 metres of the calculated route.
5. Nearby reports appear as orange warning markers.
6. The user can open a warning to see information about the reported issue.

This allows users to become aware of possible problems before reaching them.

### SafeRoute – Visual Demonstration

<table>
  <tr>
    <th width="50%">Example</th>
    <th width="50%">My Implementation</th>
  </tr>
  <tr>
    <td>
      <img src="docs/img/saferoute-example.jpeg" alt="SafeRoute example" width="100%">
    </td>
    <td>
      <img src="docs/img/saferoute-demo.jpeg" alt="SafeRoute implemented in DiDe" width="100%">
    </td>
  </tr>
</table>

*Figure 1. SafeRoute example and my implementation in the DiDe application.*

### My Local Test

I tested SafeRoute using a reported damaged sidewalk near a calculated route on Beytepe Campus.

During the test, the application displayed the route on the Leaflet map and showed a **SafeRoute Alert** for the nearby report.

The warning marker appeared close to the route, allowing the user to identify the reported problem.

One important point is that SafeRoute does not automatically calculate a safer alternative route. It provides information about reported problems so users can make their own decisions.

Also, these are user-submitted reports, so they should not automatically be treated as verified hazards.

---

## 3. ReView – Before/After Photo Comparison

### Why I Developed ReView

Another part of the project was improving how reported problems can be followed over time.

In the original reporting process, users can upload photographs when creating an event. However, I wanted to make it easier to compare the original condition with a later photograph.

For example, if someone reports a broken sidewalk and it is repaired later, the two photographs can help show how the location has changed.

This idea became **ReView**.

### How It Works

ReView adds an interactive before/after image comparison feature.

Its main components are:

- An interactive comparison slider.
- The original photograph stored with the reported event.
- A follow-up photograph linked to the same event.
- A dedicated PostgreSQL table called `review_photos`.
- API endpoints for retrieving and uploading follow-up images.

The feature uses the existing DiDe application structure and its authentication system.

### ReView – Visual Demonstration

<table>
  <tr>
    <th width="50%">Example</th>
    <th width="50%">My Implementation</th>
  </tr>
  <tr>
    <td>
      <img src="docs/img/review-example.jpeg" alt="ReView example" width="100%">
    </td>
    <td>
      <img src="docs/img/review-demo.jpeg" alt="ReView comparison implemented in DiDe" width="100%">
    </td>
  </tr>
</table>

*Figure 2. ReView example and my locally tested before/after comparison slider.*

### My Local Test

I tested ReView with photographs showing different conditions of a sidewalk.

The slider allows the user to move between the original and follow-up photographs within the same window.

This makes visual comparison easier than opening two separate images.

The follow-up photograph is associated with the original event through the database, while the original photograph remains available.

ReView provides a useful way to document changes, although a follow-up photo alone does not prove that a reported issue has officially been resolved.

---

## 4. Technologies Used

The project combines several technologies that we studied or worked with during the Web GIS course.

| Technology | Purpose |
|---|---|
| JavaScript | Frontend functionality and interaction |
| Node.js & Express | Backend application and APIs |
| Leaflet | Interactive map visualization |
| OpenStreetMap | Basemap data |
| PostgreSQL | Application database |
| PostGIS | Spatial database functionality |
| OSRM | Route calculation |
| Docker | Containerization |
| GitHub Actions | Continuous integration |
| Apache JMeter | Performance testing |
| Render | Cloud deployment |
| GitHub | Version control and Pull Request submission |

---

## 5. Docker and OSRM Integration

One of the additional tasks I worked on was running the project in a Docker-based environment.

I prepared a Dockerfile for the Node.js application and tested its integration with the database and routing services.

For local development, OSRM was configured through Docker Compose.

The routing environment included:

- Car routing
- Bicycle routing
- Pedestrian routing

The route calculation functionality was particularly important for SafeRoute because the warning system depends on the geometry of the calculated route.

Working with Docker helped me understand how different services can be organized and tested together instead of running everything manually.

The local implementation was tested on my MacBook using the Hacettepe case study.

---

## 6. PostgreSQL and PostGIS Integration

PostgreSQL/PostGIS was used to manage application records and spatial data.

For my developments, two tables were especially important:

| Table | Purpose |
|---|---|
| `event` | Stores information about reported events |
| `review_photos` | Stores metadata and references for follow-up photographs |

I used SQL queries to inspect and verify event records, database relationships and stored photo information.

For ReView, I also worked with a database migration script:

`migrations/review_photos.sql`

This allowed the follow-up image functionality to be integrated into the existing database structure.

During cloud deployment, I also created a backup of my local database, prepared the required schema and transferred sample event records to Render PostgreSQL.

---

## 7. Performance Testing with Apache JMeter

I used **Apache JMeter 5.6.3** to evaluate the application's response under different request workloads.

The endpoint tested was:

`GET /api/route/status`

I performed an unrestricted test and a more controlled test to compare their results.

### Performance Results

| Metric | Unrestricted Test | Controlled Test |
|---|---:|---:|
| Virtual users | 10 | 10 |
| Duration | 60 s | Approximately 59 s |
| Total requests | 147,404 | 60 |
| Average response time | 3 ms | 6 ms |
| Throughput | 2,455.7 requests/s | Approximately 1 request/s |
| Error rate | 77.81% | 0% |

### Interpretation

The unrestricted test generated a large number of errors, including `BindException` errors on the load-generating side.

For this reason, I did not consider that test a reliable measurement of the application's maximum capacity.

I then performed a controlled test at a lower request rate.

In the controlled test, **all 60 requests completed successfully, with a 0% error rate and an average response time of 6 ms**.

This showed that the tested endpoint could respond successfully under the selected controlled conditions.

However, these results do not represent the maximum capacity of the entire application or the performance of all OSRM route calculations.

The JMeter test files and results are included in the project repository.

---

## 8. GitHub Actions – Continuous Integration

I also added a GitHub Actions workflow to perform basic checks automatically.

The workflow includes:

- Installing project dependencies using `npm ci`.
- Checking JavaScript syntax.
- Verifying that the ReView database migration file exists.

This was my first step towards making project testing more systematic.

Although the workflow does not replace full functional or security testing, it helps identify basic problems during development.

---

## 9. Cloud Deployment with Render

In addition to local development, I wanted to make the application accessible through a public HTTPS address.

For this purpose, I used **Render**.

### Deployment Process

My deployment work included:

1. Preparing the Docker configuration.
2. Connecting my GitHub development branch to Render.
3. Creating a PostgreSQL database on Render.
4. Configuring the required environment variables.
5. Resolving deployment and application startup errors.
6. Creating the missing database tables.
7. Migrating three sample event records from the local database.
8. Verifying the application through its HTTPS address.

### Live Application

**https://gmt458-final-project-dide-8xww.onrender.com**

I confirmed that the application opened successfully through HTTPS.

The interactive map displayed the Hacettepe Beytepe Campus area, and the three transferred sample events appeared on the map.

### Local and Cloud Environments

| Component | Local Environment | Render |
|---|---|---|
| Node.js application | Tested | Deployed |
| PostgreSQL/PostGIS | Tested | Connected |
| Leaflet map | Working | Working |
| Sample event visualization | Working | Verified |
| OSRM routing | Tested | Not fully configured |
| SafeRoute | Tested | Not fully verified |
| ReView | Tested | Not fully verified |
| Persistent photo storage | Local files | Not configured |

The cloud deployment provides a publicly accessible demonstration of the application, but it does not yet reproduce every feature of the local environment.

---

## 10. Running the Project Locally

The repository contains the source code for the DiDe application and my extensions.

Clone the development branch:

```bash
git clone -b 2220674004-dide-improvements https://github.com/yagmurakgul/GMT458-Final-Project-DiDE.git
```

Enter the project directory:

```bash
cd GMT458-Final-Project-DiDE
```

Install the Node.js dependencies:

```bash
npm ci
```

The application also requires a configured PostgreSQL/PostGIS database and the necessary environment variables.

After configuring the database and local environment, the application can be started with:

```bash
node index.js
```

The local routing features require the OSRM services to be available separately.

These steps are an overview rather than a complete installation guide. Some environment-specific configuration and database initialization are necessary before all features can be used.

---

## 11. Known Limitations

Although I completed the main developments and tested them locally, there are still several limitations.

**SafeRoute**
- The current implementation provides warnings but does not automatically generate alternative routes.
- Nearby reported events are not necessarily verified hazards.
- Full OSRM routing has not been verified on the Render deployment.

**ReView**
- A follow-up image does not automatically confirm that an issue is resolved.
- The complete cloud workflow has not been verified.
- Permanent external storage for uploaded images has not been configured.

**Cloud Deployment**
- Some local event images are not available in the cloud environment.
- Local user accounts were not fully migrated to Render.
- Further security testing and deployment improvements would be necessary before wider public use.

I included these limitations because I wanted to distinguish between features that I implemented and tested locally and those that are fully operational in the cloud.

---

## 12. AI Assistance

During the project, I used ChatGPT as a support tool for understanding errors, discussing implementation approaches, debugging, SQL migration development, test planning and documentation.

I reviewed the suggested solutions, adjusted them to the project requirements and tested the implementations in my local environment.

The project was developed and evaluated through practical testing rather than relying only on generated explanations.

---

## 13. Conclusion

Working on this project helped me understand how a Web GIS application can be extended beyond basic map visualization.

With **SafeRoute**, I explored how reported spatial information could be connected with route planning.

With **ReView**, I focused on how photographs and database records could be used to follow changes in reported locations.

The additional Docker, OSRM, PostgreSQL/PostGIS, JMeter, GitHub Actions and Render tasks also gave me practical experience with the technical side of developing and deploying a Web GIS application.

The most challenging part was connecting the different components and making sure they worked together. I encountered several errors during database configuration, Docker integration and cloud deployment, but solving them helped me understand the system better.

Overall, this project allowed me to practice both GIS concepts and software development in a real application.

---

## License and Original Project

This work extends the existing open-source DiDe platform. The original application and its existing functionality are acknowledged as the starting point of this project.

The project is distributed under the GNU General Public License v3.0. See the repository's `LICENSE` file for details.
