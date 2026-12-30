# DiDE BlindSpot

**Elif Ertuğrul · 2220674019 · GMT458 Web GIS**

> Bildirim yoksa sorun da mı yok? Yoksa kayıtlı bir gözlem mi yok?

Extension of [DiDE](https://github.com/banbar/GMT458-Final-Project-DiDE), based on upstream
`6606e8573e9dc8b146c5650c2059bb7046ecaf59`. Implemented and locally tested, with a publicly hosted
HTTPS demonstration. The public demo and the authenticated local PostGIS installation are separate.

**[Open the HTTPS demo](https://elif-blindspot-demo.onrender.com/blindspot.html)**

No Docker installation or DiDE account is needed to try the public demo. It uses labelled synthetic
examples and temporary in-memory records, not the student's private local database. Do not enter
personal or real field data. Demo records are lost when the service restarts or redeploys.

Windows instructions: [START_HERE_TR.md](START_HERE_TR.md).
Original documentation: [docs/README_UPSTREAM.md](docs/README_UPSTREAM.md).
Upstream authorship, licence and code are retained.

## Motivation and original contribution

Incident maps record reported problems. An empty cell cannot distinguish no problems from no recorded
observation effort. BlindSpot adds explicit point observations, including “I looked for this problem
and did not see it”, with topic, time and description.

DiDE already has aggregation grids. The contribution is **observation semantics, time-windowed coverage,
and coexistence of different outcomes**, not the invention of grids. The first version uses a separate
8×8 geographic pilot around Beytepe. It leaves the original Milan H3 aggregation untouched.
Integration with an arbitrary configured aggregation layer remains future work.

## Features

- 64 selectable cells and a precise point marker.
- Separate litter, lighting and accessibility topics.
- 7/30/90-day windows based on observation time, not submission time.
- Immutable observation history through the API, latest 100 records per topic/cell.
- Coverage: cells with at least one recent record / total cells; **not surveyed area**.
- GeoJSON summary without observer identities, notes or precise observation points.
- Additive PostGIS migration, spatial indexes and existing DiDE account authentication.
- A clearly labelled, isolated, in-memory demo with synthetic records.

| State | Rule for selected topic and time window | Does not mean |
| --- | --- | --- |
| Unknown | No history | Nobody ever physically visited |
| Not observed | Recent negative observations only | Whole cell is clean/safe |
| Issue | Recent positive reports only | Independently verified issue |
| Mixed | Both outcomes in recent records | One report disproves another |
| Stale | History exists, but none in the window | No issue now |

A newer negative observation does not erase a positive report; records can describe different points.
BlindSpot is not a resolution workflow and does not automatically create a conventional DiDE event or award points.

## Run

```sh
npm ci
npm run demo:blindspot
```

Open http://localhost:3000/blindspot.html. Demo writes are lost on restart. Leaflet 1.9.4 is vendored
with its licence; only OpenStreetMap tiles require Internet. `npm start` launches full **live DiDE**, not the demo.

```sh
npm test
docker build -f Dockerfile.blindspot -t dide-blindspot .
docker run --rm -p 127.0.0.1:3000:3000 dide-blindspot
```

Docker defaults to DEMO. Live setup is documented in START_HERE_TR.md. It needs the complete DiDE
database, `.env`, SMTP for registration and the BlindSpot migration. Log in through DiDE first.
Real-mode DB failures never silently switch the application to demo data.

## Architecture

| File | Responsibility |
| --- | --- |
| `blindspot/core.js` | Grid, validation, temporal summarisation |
| `blindspot/store.js` | Demo memory / parameterised PostgreSQL storage |
| `blindspot/router.js` | Shared API, injected authentication, validation, throttling |
| `blindspot/001_schema.sql` | Tables, indexes, point-in-cell trigger |
| `blindspot/demo-server.js` | Independent synthetic demo; no real users |
| `public/blindspot.*` | Leaflet interface, history, form and export |
| `index.js`, `public/index.html` | Existing auth middleware + navigation integration |

API under `/api/blindspot`: GET `/config`, GET `/coverage?topic=litter&days=30`,
GET `/history/B-1-2?topic=litter`, POST `/observations`.
Only non-sensitive config is public in live mode; other routes require an active DiDE account.
The demo has no account authentication because it is an isolated process without persistent user data.

## Research grounding

1. Mair, L., & Ruete, A. (2016). *Explaining Spatial Variation in the Recording Effort of Citizen Science Data across Multiple Taxa.* PLOS ONE, 11(1), e0147796. https://doi.org/10.1371/journal.pone.0147796
   Motivation: recording effort is spatially uneven, and missing reports do not establish absence.
2. Padilla-Pozo, Á., Bartumeus, F., Montalvo, T., Sanpera-Calbet, I., Valsecchi, A., & Palmer, J. R. B. (2024). *Assessing and correcting neighborhood socioeconomic spatial sampling biases in citizen science mosquito data collection.* Scientific Reports, 14, 22462. https://doi.org/10.1038/s41598-024-73416-6
   Motivation: reporting patterns can reflect participation effort as well as the underlying phenomenon.
3. Mair, L., Harrison, P. J., Jönsson, M., Löbel, S., Nordén, J., Siitonen, J., Lämås, T., Lundström, A., & Snäll, T. (2017). *Evaluating citizen science data for forecasting species responses to national forest management.* Ecology and Evolution, 7(1), 368–378. https://doi.org/10.1002/ece3.2601
   Motivation: citizen-science inference should be evaluated against independent systematic data;
   BlindSpot therefore distinguishes user-reported observations from verified environmental truth.

Two Scopus DOI/EID matches were verified in the author's public ORCID works metadata, whose source
is explicitly **Scopus - Elsevier**: references 1 and 3. The subscription Scopus interface was not
accessed. Reference 2 is additional publisher/author-confirmed context; its individual Scopus record
was not independently checked. Source URLs and identifiers are in
[reference verification](docs/REFERENCES_CHECK.md); indexing is not inferred from journal titles.
These biodiversity/vector-surveillance studies
motivate recording effort; they do not validate an inference of urban cleanliness or safety.
BlindSpot does not implement their ecological models or claim to eliminate sampling bias.

## Verification and limitations

See [docs/BLINDSPOT_VERIFICATION.md](docs/BLINDSPOT_VERIFICATION.md). Unit/HTTP tests alone do not prove
full PostGIS operation, SMTP or deployment. The manual local checks and hosted read-only checks below
are separate evidence. GitHub Actions checks tests/build: **CI, not a verified CI-gated CD pipeline**.

### Public HTTPS demonstration

The student deployed `ac0a134e88828e110eb4697ae79c973140670705` to **Render Free** on
31 December 2026 using `Dockerfile.blindspot` on branch `2220674019-blindspot`.
The public service runs the Dockerfile's isolated demo command, not `index.js`.
No `.env`, SMTP credential, local user account or local database was uploaded.

Read-only external checks returned HTTP 200 for health, config, litter/30-day coverage and history.
The health/config responses identify demo mode, and coverage contains 64 GeoJSON features.
The browser loaded 64 grid paths, map tiles and the DEMO notice; no application console error was observed.
See [deployment details](docs/HOSTED_DEMO.md) and [check record](docs/DEPLOYMENT_CHECK.json).
These are availability/rendering checks, not a new JMeter test or proof of hosted persistence.

![Public HTTPS demo with the DEMO notice and pilot grid](images/ss/blindspot-hosted-demo.jpg)

*Actual browser render of the public site. Labelled examples, not field-survey findings.
The student's submitted browser screenshot independently showed the same demo and grid.*

Free hosting may sleep after inactivity, so the first request can be slow. This is not an always-on
production service. The first deployment is verified; automatic redeployment after a later push
has not yet been demonstrated. The latest observed GitHub Actions run was queued for a runner,
not reported as passed. Render deployment success must not be confused with CI test success.

### Local functional checks

The student completed the local Docker/PostGIS setup, queried 64 pilot cells, registered an account,
received and opened a verification e-mail, and signed in through the ordinary DiDE workflow.
One explicitly labelled **TEST** observation was saved and remained visible after a page refresh.
This is a functional test, not a real field observation or a database/container-restart persistence test.
The updated test suite passed **43/43 tests inside the running Docker application container**.
The Windows-host test attempt could not find local Node dependencies; it was not counted as a pass.
Registration, e-mail delivery, sign-in and refreshed history were checked manually; unit tests alone
are not presented as proof of those end-to-end steps. See [mail setup](docs/AUTH_MAIL_SETUP_TR.md).

### Measured local JMeter results

On **30 December 2026, 23:58 TRT (20:58 UTC)**, Apache JMeter 5.6.3 issued authenticated,
read-only requests to the local coverage and history endpoints. The dataset contained **64 cells
and one selected-topic TEST observation**. Concurrent clients shared one existing account.

| Concurrent clients | Successful / expected requests | Failed | Mean response | p95 (nearest-rank) | Throughput |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 60 / 60 | 0 | 7.42 ms | 11 ms | 1.96 requests/s |
| 10 | 600 / 600 | 0 | 6.95 ms | 11 ms | 15.71 requests/s |

The uploaded raw CSV files were independently recomputed and agree with the summary. JMeter's
counts, means and throughput also agree; its percentile estimator differs (baseline p95:
11.95 ms in the dashboard versus 11 ms nearest-rank). These are small, single-run,
**local-loopback API measurements**, not hosted-network,
browser-rendering or production-capacity results. The slightly lower mean in the second run is not
evidence of an optimization or a general speedup. No index-before/after experiment was performed.
Full method, raw data, test plan and genuine dashboard captures: [performance report](performance/README.md).

![JMeter statistics, ten concurrent local readers](images/ss/jmeter-local-10-readers-statistics.png)

*Cropped render of the student's submitted JMeter HTML dashboard; 600 actual requests, zero errors.
This is not a fabricated terminal output or a screenshot of a publicly hosted application.*

- Geographic cells: 0.003°×0.00225°, not equal-area or a legal campus boundary.
- Observations are user assertions, not GPS-attested visits or expert validation.
- Other signed-in users can read notes/points. Do not enter personal or sensitive information.
- Summary currently loads a topic's history into Node. Large installations need SQL aggregation and pagination.
- Write throttling is best-effort/in-process; multi-instance operation needs shared controls.
- This extension is not a security audit of the entire upstream application.

## AI assistance and learning notes

AI assisted with feature implementation, tests, troubleshooting and documentation. The following
notes summarize the actual work and checks, rather than treating generated output as proof:

- **Local versus hosted runtime:** Docker runs the application and its dependencies separately from
  Windows. A successful container does not mean `express` is installed for a Windows-host `npm test`.
  The host attempt failed on missing modules; the Docker test run passed 43/43.
- **Account and mail flow:** SMTP connection verification does not create a DiDE account or prove mail
  delivery. Registration, actual mailbox delivery, clicking the verification link and ordinary login
  were checked separately. An unknown address cannot receive an account-verification resend.
- **Configuration errors:** Docker initially stopped because `EVENT_TYPE_VALIDITY_UNITS` was missing.
  The documented setting was supplied; rebuilding a container alone does not repair missing config.
- **Evidence and limits:** The local JMeter CSVs were checked independently (660 successful samples).
  Loopback timing is not hosted-site performance. Percentile estimators can differ, and a lower
  second-run mean does not prove an optimization.
- **Private versus public data:** `.env`, app passwords and backup folders stay private. The public
  hosted demo is not the authenticated local database; it intentionally resets temporary data.

Examples of actual troubleshooting messages supplied to AI included “gelmedi mail”,
“daha kayıt olmadım”, and the `Cannot find module 'express'` test output. The work also included
manual inspection of the map/history, e-mail verification and GitHub changes before committing.
This is an AI-assisted technical summary, not a claim of an independently written personal reflection.

## Submission status

- Application/test screenshots under `/images/ss`, with TEST and demo records clearly distinguished
  from real observations. A real field campaign is not claimed.
- Local JMeter measurements, CSV files and dashboard captures are now in `/performance` and
  `/images/ss`. Inherited Artillery outputs are **not Elif's tests**.
- The isolated demo is hosted on Render over HTTPS. Full authenticated PostGIS operation was tested
  locally; a persistent authenticated cloud deployment is **not** claimed.
- The first Render deployment succeeded. A CI-controlled deploy job and automatic-redeploy evidence
  are not yet verified; the initial hosted success is not a substitute for them.
- Development is on `2220674019-blindspot`. The [upstream comparison/PR entry](https://github.com/banbar/GMT458-Final-Project-DiDE/compare/main...elifertugrul777:2220674019-blindspot?expand=1)
  leads to the contribution review workflow. Acceptance/merge is controlled by the upstream
  maintainer, not assumed here. The latest remote CI result is not inferred from local passes.
- Per the student's report of the instructor's updated instruction, a separate AI-reflection file
  is not included. The short assistance/learning summary above is retained at the student's request.

This report distinguishes verified evidence, synthetic demonstrations and the remaining limitations.
