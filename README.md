# DiDE Ankara

## 1. Project Aim

This project adapts the existing DiDE application to Ankara as part of the GMT458 final project. The aim is to collect location-based information about everyday urban and environmental conditions. The main changes concern the study area, report categories, location restrictions, weather information and access to personal contributions.

Original project: [GMT458-Final-Project-DiDE](https://github.com/banbar/GMT458-Final-Project-DiDE)

## 2. Study Area

The map was restricted to the administrative boundaries of Ankara Province. A GeoJSON boundary file defines the study area. The map outside the boundary is masked and zooming out is limited to keep the view focused on Ankara. New reports outside the study area are rejected.

![Ankara boundary](images/ss/ankara-boundary.webp)

## 3. Report Types

Five report categories were selected for the Ankara version. These cover everyday observations related to waste, pedestrian infrastructure and street animals.

| Report type | Purpose |
| --- | --- |
| Trash Bin | Record the locations of public trash bins. |
| Recycling Bin | Record the locations of recycling bins. |
| Waste Pile | Report accumulated waste in public areas. |
| Damaged Sidewalk | Report damaged pavement or sidewalk sections. |
| Cat Shelter | Record the locations of shelters for street cats. |

![Report categories](images/ss/report-categories.webp)

## 4. Updates and New Features

### 4.1. Location-Based Reporting

In the original workflow, users could select a point on the map without being physically near it. The reporting area is now limited to a radius of 25 metres around the location provided by the browser. A circle on the map shows the area in which a user can place a new point.

The same distance limit applies when users contribute to an existing report. The distance is checked on both the client and the server. Access to the device location is required for these operations.

![Reporting radius](images/ss/report-radius-25m.webp)

### 4.2. Weather Information

Current temperature is displayed in the upper-right corner of the application, between the profile and logout buttons. The temperature and weather icon are obtained from the free Open-Meteo API using the user's location and are refreshed automatically.

![Weather in the header](images/ss/header-weather.webp)

A separate weather layer was added to the map to show weather conditions across Ankara. When enabled from the layer menu, it displays weather information at different locations within the province. This allows users to view the spatial distribution of weather conditions rather than checking only their current location.

![Ankara weather layer](images/ss/ankara-weather-layer.webp)

### 4.3. Personal Photo Gallery

Users can access their own uploaded photographs from the profile menu. The photographs appear together in a gallery without having to open each report on the map.

![Personal photo gallery](images/ss/photo-gallery.webp)

Selecting a photograph opens a detail view containing the report type, date and time of the report and its coordinates.

![Photo details](images/ss/photo-details.webp)

### 4.4. CSV Export

A download button was added next to the user's score in the profile. Users can export all reports they have created as a CSV file. The export includes both active and inactive reports and does not require users to be within the 25-metre reporting area.

The exported fields are:

| Field | Description |
| --- | --- |
| event_id | Identification number of the report |
| event_type_name | Report category |
| description | Description entered by the user |
| latitude | Latitude of the reported location |
| longitude | Longitude of the reported location |
| created_at | Date and time of the report |
| active | Current status of the report |
| num_agrees | Number of supporting contributions |

The CSV file can be opened in spreadsheet software or imported into QGIS as a point layer using the latitude and longitude columns.

### 4.5. Interface Changes

The profile menu was simplified to display the user's score, CSV download button, personal map reports and photo gallery. The leaderboard was moved from the profile menu to the main navigation bar.

![Updated user profile](images/ss/user-profile.webp)

The report form, profile, gallery and leaderboard can be closed by clicking outside the open window. These clicks no longer interact with the map or change the selected reporting location.

### 4.6. Language Support

The language selector was updated to provide Turkish (TR) and English (EN) options for the Ankara version.

## 5. Technologies

| Technology | Use in the project |
| --- | --- |
| HTML, CSS and JavaScript | Web interface and user interactions |
| Node.js and Express | Server-side application and API endpoints |
| Leaflet | Interactive web map |
| PostgreSQL and PostGIS | Storage of reports and spatial data |
| GeoJSON | Ankara administrative boundary |
| OpenStreetMap | Basemap |
| Open-Meteo API | Current weather information and weather layer |
| Docker and Docker Compose | Local application deployment |
| Git and GitHub | Version control and project repository |
| Apache JMeter | HTTP load testing |
| Node.js test runner | Unit and integration tests |
| GitHub Actions | Automated unit testing |

## 6. Running the Application with Docker

The application runs locally through Docker Compose. The web application and the PostgreSQL/PostGIS database run in separate containers (`dide-web` and `dide-db`).

![Running Docker containers](images/ss/docker-containers.webp)

Docker Desktop must be running before starting the application on Windows. Configure the local environment variables required by the project, then open a terminal in the project root and run:

```bash
docker compose -f docker-compose.local.yml up --build -d
```

Once the containers are running, the application can be opened at [http://localhost:3000](http://localhost:3000).

To stop the containers:

```bash
docker compose -f docker-compose.local.yml down
```

## 7. Performance Testing with JMeter

Apache JMeter 5.6.3 was used on 26 December 2026 to test the application running locally in Docker. Two HTTP GET requests were tested: the homepage (`/`) and the public event types API (`/api/public/event_types`). Each test group had a ramp-up period of 5 seconds and 10 iterations per virtual user.

| Virtual users | Ramp-up (s) | Iterations per user | Requests per group |
| --- | ---: | ---: | ---: |
| 10 | 5 | 10 | 100 |
| 50 | 5 | 10 | 500 |
| 100 | 5 | 10 | 1000 |

### 7.1. Homepage Test

The homepage was requested at `http://localhost:3000/`. The first 50-user attempt failed because the sampler used HTTPS against an HTTP server. After correcting the protocol and clearing the previous results, all requests in the reports below were successful.

| Metric | 10 users | 50 users | 100 users |
| --- | ---: | ---: | ---: |
| Samples | 100 | 500 | 1000 |
| Average response time (ms) | 3 | 2 | 2 |
| Minimum (ms) | 1 | 1 | 1 |
| Maximum (ms) | 45 | 13 | 35 |
| Median (ms) | 3 | 2 | 2 |
| 90th percentile (ms) | 5 | 5 | 4 |
| 95th percentile (ms) | 7 | 6 | 5 |
| 99th percentile (ms) | 11 | 7 | 7 |
| Standard deviation (ms) | 4.49 | 1.48 | 1.68 |
| Throughput (requests/s) | 22.4 | 101.5 | 200.9 |
| Error rate (%) | 0.00 | 0.00 | 0.00 |

The mean response time remained between 2 and 3 ms. The 50-user and 100-user reports were recorded while other thread groups may also have been running, so these two results should be treated as group-specific observations rather than isolated load tests.

#### 10 users

![Homepage summary report, 10 users](images/ss/jmeter-homepage-10-summary.webp)

![Homepage aggregate report, 10 users](images/ss/jmeter-homepage-10-aggregate.webp)

#### 50 users

![Homepage summary report, 50 users](images/ss/jmeter-homepage-50-summary.webp)

![Homepage aggregate report, 50 users](images/ss/jmeter-homepage-50-aggregate.webp)

#### 100 users

![Homepage summary report, 100 users](images/ss/jmeter-homepage-100-summary.webp)

![Homepage aggregate report, 100 users](images/ss/jmeter-homepage-100-aggregate.webp)

### 7.2. Event Types API Test

The second test used `http://localhost:3000/api/public/event_types`. This endpoint queries the active public event categories in PostgreSQL and returns them as JSON. A browser check confirmed that the response contained the five Ankara report categories before testing. A single thread group was used for each run.

| Metric | 10 users | 50 users | 100 users |
| --- | ---: | ---: | ---: |
| Samples | 100 | 500 | 1000 |
| Average response time (ms) | 2 | 1 | 1 |
| Minimum (ms) | 1 | 0 | 0 |
| Maximum (ms) | 9 | 20 | 14 |
| Median (ms) | 2 | 1 | 1 |
| 90th percentile (ms) | 3 | 3 | 3 |
| 95th percentile (ms) | 6 | 6 | 4 |
| 99th percentile (ms) | 8 | 7 | 5 |
| Standard deviation (ms) | 1.60 | 1.63 | 1.17 |
| Throughput (requests/s) | 22.1 | 101.6 | 201.0 |
| Error rate (%) | 0.00 | 0.00 | 0.00 |

All 1,600 API requests completed without HTTP errors. Mean response time was 1 ms in both the 50-user and 100-user runs. The 0 ms minimum values reflect the millisecond resolution of the measurement.

#### 10 users

![API summary report, 10 users](images/ss/jmeter-api-10-summary.webp)

![API aggregate report, 10 users](images/ss/jmeter-api-10-aggregate.webp)

#### 50 users

![API summary report, 50 users](images/ss/jmeter-api-50-summary.webp)

![API aggregate report, 50 users](images/ss/jmeter-api-50-aggregate.webp)

#### 100 users

![API summary report, 100 users](images/ss/jmeter-api-100-summary.webp)

![API aggregate report, 100 users](images/ss/jmeter-api-100-aggregate.webp)

### 7.3. Test Scope

Both endpoints returned without HTTP errors in the reported successful runs. The tests lasted approximately five seconds per run and were performed on a local machine. They do not measure browser rendering, map interactions, sustained server capacity or database performance with large datasets. The API test covers a read-only query of five event categories.

## 8. Automated Testing and GitHub Actions

### 8.1. Unit Tests

Node.js's built-in test runner was used to test the server-side functions without starting Docker or connecting to PostgreSQL. The functions used by the application were separated into `report-utils.js`. The tests are stored in `unit-tests/report-utils.cjs`.

```bash
npm test
```

| Test group | Tests | Passed | Failed |
| --- | ---: | ---: | ---: |
| Report location validation | 7 | 7 | 0 |
| Contribution distance | 2 | 2 | 0 |
| Spatial boundary query | 5 | 5 | 0 |
| Public event types API | 2 | 2 | 0 |
| Personal CSV export | 5 | 5 | 0 |
| Total | 21 | 21 | 0 |

The local test run on 26 December 2026 passed all 21 tests in 51.78 ms. Database responses were simulated in the unit tests. They check how the application handles query results and errors but do not validate the actual Ankara boundary geometry in PostGIS. The existing behaviour of allowing a point when a boundary query fails was retained.

![Local unit test results](images/ss/unit-test-results.webp)

### 8.2. Integration Tests

The application was rebuilt in Docker before running two HTTP integration tests against `http://localhost:3000`.

```bash
npm run test:integration
```

| Test | Result |
| --- | --- |
| Homepage returns HTTP 200 and the expected HTML resources | Passed |
| Public event types API returns the five Ankara report categories | Passed |

The initial homepage test expected the application name in the raw HTML. This assertion failed because the initial page title is set to Loading… and is updated after JavaScript runs. The test was changed to check the expected stylesheet references instead. Both tests passed on the next run in 104.77 ms.

![Local integration test results](images/ss/integration-test-results.webp)

### 8.3. GitHub Actions

A workflow named `DiDE Unit Tests` was added to `.github/workflows/unit-tests.yml`. It runs `npm test` on an Ubuntu runner with Node.js 24 when code is pushed or a pull request is opened or updated.

The first workflow run on the `2220674028-ankara-dide` branch completed successfully. All 21 unit tests passed on GitHub with no failures. The test command took approximately 62.98 ms according to the Node.js test log. The complete test job took 8 seconds.

![GitHub Actions workflow result](images/ss/github-actions-workflow.webp)

![GitHub Actions unit test log](images/ss/github-actions-unit-tests.webp)

The workflow runs unit tests without a database. The integration tests still require the application and PostgreSQL to be running and were executed locally.

## 9. Deployment on Render

DiDE Ankara is hosted on Render as a Node.js web service connected to a PostgreSQL 16 database with PostGIS 3.6.4. Both services are located in Frankfurt. The web service is linked to the `2220674028-ankara-dide` branch of the GitHub repository.

Live application: [DiDE Ankara](https://gmt458-final-project-dide-js1n.onrender.com)

### 9.1. Database and Application Configuration

The database used in Docker was transferred to Render through a PostgreSQL backup created in pgAdmin. The database contains user accounts, reports, report categories, contributions and the Ankara boundary. Record counts were compared after the transfer and all seven application tables contained the same number of records as the local database.

The web service accesses PostgreSQL through the internal database connection on Render. Application settings and database credentials are stored as environment variables. The application is built with `npm install` and runs with `npm run start` on port `10000`.

### 9.2. HTTPS and Web GIS Features

Render provides the TLS certificate for the published address. The application can be accessed through HTTPS from a browser without a local Docker installation. The HTTPS connection also allows users to grant location permission for reporting.

The published version uses the Ankara GeoJSON boundary to define the study area. Current weather information is obtained from Open-Meteo through the application API or directly from the browser when required. Authentication headers are restricted to the application's own requests.

Media storage was configured for the hosted application so uploaded photographs can be accessed through personal galleries and reports on the map. The hosted application retains the reporting radius and personal CSV export functions developed for the local version.

The application uses Render's free hosting plan. The free database provisioned for the project is scheduled to expire on 25 January 2027.

## 10. Limitations and Possible Improvements

| Limitation | Possible improvement |
| --- | --- |
| Uploaded photographs are not automatically checked against the selected report category. | Use image classification to flag photographs that do not match the report. |
| Photo quality is not automatically assessed. | Check resolution, blur and exposure before accepting photographs. |
| Repeated reports at the same location are not automatically detected. | Compare nearby reports of the same type and warn users about potential duplicates. |
| Browser-based positioning can have limited accuracy, particularly on desktop computers. | Test the location restriction with more accurate mobile positioning and account for reported location uncertainty. |
| Users cannot generally add new photographs to reports created by other ordinary users. | Allow nearby users to attach updated photographs to existing reports while keeping the original report and its history. |

## 11. References

1. Tavra, M., Lisec, A., Galešić Divić, M. & Cetl, V. (2024). Unpacking the role of volunteered geographic information in disaster management: focus on data quality. *Geomatics, Natural Hazards and Risk*, 15(1), 2300825. [https://doi.org/10.1080/19475705.2023.2300825](https://www.tandfonline.com/doi/full/10.1080/19475705.2023.2300825)

2. Matthews, P., Parsons, A., Nyanzu, E. & Rae, A. (2022). Dog fouling and potholes: understanding the role of coproducing ‘citizen sensors’ in local governance. *Local Government Studies*. [https://doi.org/10.1080/03003930.2022.2116575](https://www.tandfonline.com/doi/full/10.1080/03003930.2022.2116575)

3. Kako, S., Muroya, R., Matsuoka, D. & Isobe, A. (2024). Quantification of litter in cities using a smartphone application and citizen science in conjunction with deep learning-based image processing. *Waste Management*, 186, 271–279. [https://doi.org/10.1016/j.wasman.2024.06.026](https://www.sciencedirect.com/science/article/pii/S0956053X24003817?via%3Dihub)
