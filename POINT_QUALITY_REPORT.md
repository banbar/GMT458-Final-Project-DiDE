# DiDE Point Quality — GMT 458 Final Assignment

**Status:** Development draft; live deployment and JMeter evidence pending.

## 1. Contribution and motivation
DiDE is an existing participatory GIS built on Express, PostgreSQL/PostGIS and Leaflet. This extension adds a local GeoJSON point-data quality checker and strengthens the existing administrator-only `/api/import/geojson` route. The original route checks point type and finite numbers but does not explicitly check longitude and latitude bounds at that stage. The new shared validator checks feature structure, coordinate dimensions, finite numeric values, longitude (−180 to 180), latitude (−90 to 90), and properties. The browser reports exact repeated horizontal locations as warnings, not necessarily duplicate events. Valid features can be downloaded without uploading the source file.

Goodchild and Li (2012) identify quality assurance as a central issue in volunteered geographic information. Jackson et al. (2013) assess the completeness and spatial errors of volunteered point features and discuss the value of quality control during data collection. These studies motivate a lightweight pre-import check rather than a claim that valid numerical coordinates guarantee accuracy. RFC 7946 establishes the longitude/latitude convention and WGS 84 coordinate system. The tool does not verify real-world accuracy, coordinate order when both values are in range, feature completeness against reference data, near-duplicates, or the study-area boundary; the existing server's grid checks remain in place. Altitude is accepted but the current import stores 2D points.

## 2. Implementation
- `public/point-quality/`: browser UI and shared validator, available at `/point-quality/`.
- `index.js`: the installer replaces only the existing point validation guard in the import loop; authentication and DB insertion are retained.
- `tests/`: dependency-free Node test runner, 13 passing tests in the development environment (see `performance/unit-test-results.txt`). Full upstream integration still needs verification on the fork.

## 3. Installation and Docker
Run `python3 tools/apply-point-quality.py` on the fork root and inspect `git diff`. Run `node --test tests/point-quality.test.cjs`. Generate local secrets with `node tools/make-local-env.cjs` (does not overwrite an existing `.env`). Run `docker compose -f compose.point-quality.yml up -d --build`. The database starts from the original SQL schema; optional OSRM/routing is not included in this minimal profile. Open `http://localhost:3000/point-quality/` and the main map at `http://localhost:3000/`. Keep the original upstream deployment documentation below. Do not commit credentials or real participant data.

## 4. JMeter methodology
On an authorized local test deployment, execute `bash performance/run-load.sh`. The plan requests the quality checker HTML, validator script and the existing public event-type API; each thread performs 10 iterations, with 10 seconds ramp-up at 10, 25 and 50 concurrent users (300, 750 and 1500 planned HTTP samples respectively). Assertions require HTTP 200. The workload does not exercise authenticated writes or measure browser-side validation CPU time. Use the same dataset, hardware and network conditions for each comparison. Record mean, p95, throughput and error rate per workload; retain `.jtl` files, HTML report and screenshots in `images/ss/`. Repeat runs if possible. Actual measured results have not yet been collected.

| Users | Average (ms) | p95 (ms) | Requests/s | Errors (%) |
|---:|---:|---:|---:|---:|
| 10 | Pending | Pending | Pending | Pending |
| 25 | Pending | Pending | Pending | Pending |
| 50 | Pending | Pending | Pending | Pending |

## 5. Deployment and CI/CD
`Dockerfile.point-quality` builds the application; `compose.point-quality.yml` adds a local PostGIS instance. For cloud hosting, configure a Docker web service with managed PostGIS, initialize using upstream `docs/initial_setup/1_database_tables.sql`, set required environment variables, and use the provider HTTPS URL. GitHub Actions tests and builds, then runs HTTP smoke checks. A deployment hook must be configured on the fork and automatic provider deploys disabled if using the gated hook. No deployment URL or successful cloud pipeline is claimed yet.

## 6. Contribution and peer review
Push a branch beginning with the student ID and open a pull request to upstream `main` (the current default branch). Include a concise explanation, test evidence and live HTTPS link. No PR or fork URL has yet been verified.

## 7. AI use and personal reflection
See `AI_REFLECTION_GUIDE.md`. The final one-page reflection must be written by the student after reviewing, running and understanding the code. Include actual prompts and observed errors; do not claim unperformed work.

## References
1. Goodchild, M. F., & Li, L. (2012). Assuring the quality of volunteered geographic information. *Spatial Statistics, 1*, 110–120. https://doi.org/10.1016/j.spasta.2012.03.002
2. Jackson, S. P., Mullen, W., Agouris, P., Crooks, A., Croitoru, A., & Stefanidis, A. (2013). Assessing completeness and spatial error of features in volunteered geographic information. *ISPRS International Journal of Geo-Information, 2*(2), 507–530. https://doi.org/10.3390/ijgi2020507
3. Butler, H., et al. (2016). The GeoJSON Format. RFC 7946. https://www.rfc-editor.org/rfc/rfc7946

The first two articles have publicly visible Scopus citation information; verify their records using institutional Scopus access before submission.
