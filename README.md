# DiDE • Environmental severity for point reports

GMT458 Web GIS final project · Student 2220674024 · Hacettepe University

[Download the six-page report](docs/2220674024-DiDE-Final.pdf) · [Open the live map](https://gmt458-final-project-dide-7l7g.onrender.com/) · [Service health](https://gmt458-final-project-dide-7l7g.onrender.com/health) · [GitHub Actions](https://github.com/ahmtuna1453-netizen/GMT458-Final-Project-DiDE/actions/workflows/unit-tests.yml) · [Upstream pull request #7](https://github.com/banbar/GMT458-Final-Project-DiDE/pull/7)

A person reporting a waste pile on campus can now say how serious it looks. DiDE stores the chosen level with the point, displays it on the map and restores it when the author edits the report. This extension gives a supervisor a consistent first cue when deciding which observations to review. The reporter's judgement is subjective. The application does not estimate physical hazard or validate the report automatically.

| Level | Map pin | Example interpretation for a campus exercise |
| --- | --- | --- |
| Low / Düşük | Green | A few pieces of litter beside a bin |
| Medium / Orta | Orange | Waste accumulating around a full bin |
| High / Yüksek | Red | A large pile obstructing a walkway, flagged for prompt review |

These are illustrative examples. The level, description and location should be read together. The sample markers in the demonstration are synthetic.

## Try the project

**On the [live site](https://gmt458-final-project-dide-7l7g.onrender.com/)** open the red test point on the campus map. The popup identifies the level in words. Public viewing follows the existing event-type permissions. Writing requires a verified account. The hosted instance has a private test account. No passwords are published in this repository. To test the entire workflow independently, run the Docker setup below.

### Start with the packaged image

[Download the Docker ZIP for Linux AMD64](https://github.com/ahmtuna1453-netizen/GMT458-Final-Project-DiDE/releases/download/v1.0.0-gmt458/2220674024-DiDE-Docker.zip) · [Release notes](https://github.com/ahmtuna1453-netizen/GMT458-Final-Project-DiDE/releases/tag/v1.0.0-gmt458)

The package includes the web image, setup script, database schema and campus boundary. With Docker Compose v2 and Node.js 22 installed, extract the ZIP. Open a terminal in the folder containing `dide-web.tar`. Run the following commands. Docker downloads the database and inbox images on first use.

```sh
docker load -i dide-web.tar
node scripts/setup-local.js
docker compose -f compose.dide.yml up -d --wait
```

### Build from source instead

For the source build, install Git as well and run these commands in a separate folder. Choose one installation method to avoid port conflicts.

```sh
git clone --branch 2220674024-docker --single-branch https://github.com/ahmtuna1453-netizen/GMT458-Final-Project-DiDE.git
cd GMT458-Final-Project-DiDE
node scripts/setup-local.js
docker compose -f compose.dide.yml up -d --build --wait
```

### Test either installation

1. Open [localhost:3000](http://localhost:3000). Choose TR or EN. If a location prompt appears, the campus exercise also works by clicking the map.
2. Open **Giriş / Login**. Use `dide_demo` and the value of `DIDE_DEMO_PASSWORD` in your newly generated private `.env`. The script keeps existing settings. Each installation uses independent credentials.
3. Alternatively, choose **Kayıt Ol / Sign Up** with a fictitious email. Open the latest verification message in [Mailpit](http://localhost:8025), follow its link, then sign in. Mailpit catches messages on this computer. No real email is sent.
4. Click inside the Hacettepe campus boundary. Choose **Çevre gözlemi / Environmental observation**, select **Yüksek / High**, enter a short test description and press **Gönder / Submit**.
5. Reload the page and open the red marker. Check the event ID and text. Choose **Güncelle / Update** to change the level, save and check the marker again. Scroll inside the popup if needed.

![Turkish event form with High selected](images/ss/severity-form.png)

*The authenticated reporter chooses High before saving. The test uses a simulated campus location.*

![Saved high severity report on the campus map](images/ss/severity-saved.png)

*After reload, event 3 has a red pin, a written severity and the original description. This local event ID differs from the live demonstration.*

The [Dockerfile](Dockerfile) builds the Node application as a non-root user. [Compose](compose.dide.yml) runs it alongside PostGIS 16 and Mailpit. The web and inbox ports bind only to loopback. The database and uploads use named volumes. Use `docker compose -f compose.dide.yml stop` to pause and `docker compose -f compose.dide.yml up -d --wait` to resume. Keep the private settings with the same database. The classroom setup omits the optional OSRM routing services.

## Why add this field?

Two descriptions of the same kind of problem can differ in wording and perceived urgency. Free text is valuable for context, yet scanning many descriptions is slow. A small set of values lets a reviewer compare reports of the same type. The marker and popup give the same information in two ways so that users do not have to distinguish red and green alone.

Brown and Kyttä [1] identify the choice of mapped attributes, sampling and data quality as important questions in participatory GIS. Here, event type answers *what was observed*, while the new attribute answers *how serious did it seem to the reporter?* A cluster of high reports may reflect where active participants went. It cannot establish the distribution of environmental risk across campus.

Jiang, Bregt and Kooistra [2] report perceived benefits of combining informal environmental observations with formal data, alongside uncertainty about accuracy and standardisation. Their study concerns sensing data. The design implication for this project is to use a consistent vocabulary while keeping the observer's explanation available for review. Neither study validates these three levels. A follow-up study could ask multiple participants to rate the same cases and measure agreement.

### References

1. Brown, G. & Kyttä, M. (2014). Key issues and research priorities for public participation GIS (PPGIS): A synthesis based on empirical research. *Applied Geography, 46*, 122–136. [DOI](https://doi.org/10.1016/j.apgeog.2013.11.004) · [Aalto University record with Scopus citations](https://research.aalto.fi/en/publications/key-issues-and-research-priorities-for-public-participation-gis-p/).
2. Jiang, Q., Bregt, A. K. & Kooistra, L. (2018). Formal and informal environmental sensing data and integration potential: Perceptions of citizens and experts. *Science of the Total Environment, 619–620*, 1133–1142. [DOI](https://doi.org/10.1016/j.scitotenv.2017.10.329) · [Wageningen University record with Scopus citations](https://research.wur.nl/en/publications/formal-and-informal-environmental-sensing-data-and-integration-po/).

## Implementation and checks

| Layer | Change | Verification |
| --- | --- | --- |
| [Form](public/index.html) and [map](public/app.js) | A translated selector, legend, marker titles and popup text share three levels. Editing restores the stored choice. | [Browser test](tests/map.spec.js) signs in, clicks a point, submits, reloads and reopens the right marker by ID. |
| [Server](index.js) and [validation](environmental-severity.js) | POST and PATCH validate the field. Case and whitespace are normalised. Invalid levels and arrays return HTTP 400. Omitting the field on an edit preserves the current level. | [Unit tests](tests/environmental-severity.test.js) and [local API checks](tests/local-api.js). |
| PostgreSQL / PostGIS | The startup migration adds a non-null text column and a check constraint. The point stays in SRID 4326. | The API test creates a record, reads the default, rejects an invalid edit, saves High and Low and reads each back from the public map feed. |
| [Setup](deployment.js) | Empty hosted databases use the project SQL before migrations. Optional demo creation runs after the user schema is ready. | A clean install exposed a missing `dependent_company` column. Reordering startup fixed it and the GitHub runner passed the clean installation. |

**Data limitation.** For compatibility, old records and new submissions without a level receive Medium. This makes a historical default indistinguishable from a deliberate Medium rating. A future migration could record whether the reporter explicitly selected a value. The feature covers the interactive point reporting path. Batch import, QField and polygon classification were outside the scope of the new selector.

Run `npm ci` and `npm test` for the eight unit checks. With a fresh local stack running, `node tests/local-api.js` verifies email confirmation, rejection of unverified login, single-use links, login and the event lifecycle. For the browser test, install Chromium with `npx playwright install chromium` and run `npx playwright test tests/map.spec.js`. These integration tests create synthetic local data. Run them on a test installation.

## Performance with Apache JMeter

On 28 December 2026, Apache JMeter 5.6.3 ran in non-GUI mode against the Windows host's local Docker deployment. The [test plan](performance/public-events.jmx) sends a GET to `http://127.0.0.1:3000/api/events_all`. It checks for the severity field in the response. The test database contained three public points, one per level. Each user made 30 requests with a 100 ms timer and a one-second group ramp-up. The recorded peak thread counts matched 1, 5 and 10.

| Threads | Samples | Mean (ms) | P95 (ms) | Requests/s | Errors | Raw data |
| ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 30 | 6.97 | 10 | 9.51 | 0 | [JTL](performance/events-1.jtl) |
| 5 | 150 | 5.63 | 9 | 39.22 | 0 | [JTL](performance/events-5.jtl) |
| 10 | 300 | 5.85 | 9 | 75.91 | 0 | [JTL](performance/events-10.jtl) |

All 480 requests passed. At ten threads the 95th percentile was 9 ms and the maximum was 36 ms. Throughput rose as more users overlapped, while the mean stayed below 7 ms in these runs. The timer limits the request rate. The smaller mean in later runs could reflect warm caches or normal variation. This short experiment cannot isolate the cost of the new field or establish production capacity. It excludes remote network delays, rendering, authentication and uploads. A useful next comparison would use repeated runs on identical larger datasets before and after the change.

![JMeter dashboard generated from the ten-thread public events run](images/ss/jmeter-dashboard.png)

![JMeter statistics for the same 300 requests](images/ss/jmeter-statistics.png)

[Reproduction guide](performance/README.md) · [Statistics script](performance/summarize.js). The earlier homepage-only plan and samples are retained separately as a preliminary check.

## Deployment, HTTPS and continuous delivery

The hosted service uses Node, `npm ci`, `npm start` and a separate Render PostgreSQL database with PostGIS. The [HTTPS endpoint](https://gmt458-final-project-dide-7l7g.onrender.com/health) checks that the event table and severity column are accessible. On the live map, a verified test user created event 1 as High and reopened it after refresh. The point is clearly labelled as a test. [Hosting settings and limitations](docs/hosting.md).

The [GitHub Actions workflow](.github/workflows/unit-tests.yml) installs locked dependencies, checks JavaScript syntax, runs unit tests, builds the Docker image, starts a clean stack and checks registration and event persistence. Render follows `2220674024-docker` in **After CI Checks Pass** mode. The [successful clean run](https://github.com/ahmtuna1453-netizen/GMT458-Final-Project-DiDE/actions/runs/52315886190) preceded the first successful automatic deployment. The optional browser and performance tests run separately. When a tag such as `v1.0.0-gmt458` is pushed to this fork, the workflow packages the tested image with the [startup instructions](docs/START-HERE.txt) and publishes the ZIP on GitHub Releases.

## Contribution and AI use

[Pull request #7](https://github.com/banbar/GMT458-Final-Project-DiDE/pull/7) proposes the changes from `ahmtuna1453-netizen:2220674024-docker` to `banbar:main`, the upstream default branch. Review and merge belong to the maintainers. [Notes on the two automated security findings](docs/hosting.md#security-review-for-pull-request-7).

[AI reflection, one-page PDF](docs/ai-usage.pdf) · [Text version](docs/ai-usage.md) · [Selected original prompts](docs/prompts.md) · [Assignment review in Turkish](images/ss/project-review.jpg) · [Original DiDE guide](docs/original-guide.md) · [GPL v3 license](LICENSE)
