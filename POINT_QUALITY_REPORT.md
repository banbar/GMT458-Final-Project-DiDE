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
