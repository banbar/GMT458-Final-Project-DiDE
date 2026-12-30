# Suggested PR title

2220674019 — BlindSpot observation coverage and history

## Summary

BlindSpot adds explicit point/topic/time observation records to DiDE, including "I looked and
did not observe the selected issue". No report is not interpreted as no problem. A separate
64-cell Beytepe pilot summarizes recent coverage, unknown cells, stale records and coexisting
positive/negative outcomes. Existing Milan H3 aggregation is left unchanged.

## Main changes

- Shared validation, coverage/history API and Leaflet observation interface.
- Additive PostGIS migration and parameterized store using existing live-mode authentication.
- Separate, clearly labelled synthetic demo; no fallback from real DB failure into demo mode.
- Dependency maintenance and tests; verification-mail resend/setup improvements.
- Actual local JMeter measurements, CSV evidence, genuine dashboard captures and method limitations.
- Research rationale and two Scopus-source DOI/EID matches documented in the report.

## Evidence

- Docker live-mode tests: 43 passed, zero failed (student's supplied output).
- Manual local checks: 64 PostGIS cells, registration, delivered verification mail, ordinary login,
  and one labelled TEST observation remaining after a page refresh.
- Local authenticated JMeter: 60/60 + 600/600 requests, zero recorded errors; not a hosted benchmark.
- Public HTTPS **demo**: https://elif-blindspot-demo.onrender.com/blindspot.html
- README is the report; screenshots are under `images/ss`; details/raw results under `performance`.

## Important limits and checks

The hosted service is an isolated, in-memory demonstration. It has no real DiDE users and resets
temporary writes on restart. Persistent authenticated cloud deployment is not claimed.
The local database volume and credentials were not uploaded. No field campaign is claimed.

The latest observed GitHub Actions jobs were queued for a runner. Local test passes and Render's
successful first deploy are not presented as successful remote CI or a verified CI-gated CD pipeline.
Automatic redeployment remains to be checked in Render after the documentation push.

Please review as an additive pilot contribution. This PR does not ask to remove upstream
authentication, replace the configured production aggregation layer or merge without review.
