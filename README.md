# DiDE Ankara | Weather and nearby reports

**[Open the live map](https://dide-ankara.onrender.com/)** · [Branch checks](https://github.com/mert0037/GMT458-Final-Project-DiDE/actions?query=branch%3A2200674058-weather-integration) · [Render configuration](render.yaml)

1. Open the upper-right blue marker near the Rectorate on the Beytepe campus. Select EN for English or keep Turkish.
2. Check Demo 2, dated 12 May 2025. The saved Open-Meteo estimate shows 17.7 °C, 0 mm precipitation and 7 km/h wind.
3. Select **Yakındaki tekrarları incele** to draw the 100 m circle. The two sample reports fall on 10 and 12 May. Select the earlier marker to see why only one date counts at that point in time.

4. Select **Try point** (Nokta dene), then click beside the two markers. The temporary circle counts all loaded public reports within 100 m using Leaflet distances. Close the popup to clear it. This browser-only exercise does not submit a report or request weather. Saved reports use the PostGIS analysis below.

The HTTPS preview runs on Render in Frankfurt with a separate PostGIS database. Both reports are fictional. The public demo is read-only. Use Docker below for sign-in and data entry. The pgAdmin example below comes from the local database, where event 2 is a different report. Allow about a minute for a cold start. The free database expires on 26 January 2027.

GMT458 Web GIS · Hacettepe University · 2200674058

A puddle is reported at 12:56. Was there precipitation around that time? Has anyone reported the same problem on another day within walking distance? Open a marker to inspect the saved weather, then check the surrounding 100 m for reports of the same type.

This branch extends [Digital Detectives of Environment](https://github.com/banbar/GMT458-Final-Project-DiDE/tree/6606e8573e9dc8b146c5650c2059bb7046ecaf59). The original application supplies the map, authentication, roles and event forms. This contribution adds an optional weather lookup, persistent event context, a PostGIS recurrence query, translated controls, a Docker demo and automated verification.

## Why combine weather and location?

Helmrich et al. [1] describe the value of crowdsourced observations for urban flood monitoring and the difficulty of assessing their reliability. A person might notice water on a road at noon and submit the report after returning home. Looking up the weather at submission time would then describe a different hour. The form accepts the observation time, and the marker preserves the model hour separately.

Goodchild and Li [2] discuss geographic context as a way to assess volunteered information. In DiDE, several people can photograph the same puddle. Counting distinct local dates alongside reports helps a reviewer distinguish a burst of submissions from a location worth revisiting. The 100 m radius and 90 calendar days are exploratory choices for this demo. A road across a junction may be included, and one long incident may span two dates.

## Start a local copy

```sh
git clone --branch 2200674058-weather-integration https://github.com/mert0037/GMT458-Final-Project-DiDE.git
cd GMT458-Final-Project-DiDE
node docker/start.cjs
```

## Local Docker demo

Use Node.js 22 or later and Docker Desktop with Linux containers. The launcher builds `dide-ankara-weather:local` from the [Dockerfile](Dockerfile). The first run installs locked dependencies with npm ci, initializes PostGIS and starts a Mailpit inbox. Keep the generated .env.weather.local private and retain it for subsequent starts.

Open [DiDE Ankara](http://127.0.0.1:33061/) and click the Beytepe marker. The report is a demonstration. The model values are requested from Open-Meteo for 10 May 2025 at 10:00 UTC. If the request fails, run the same command again to retry. Sign in as weatherdemo with the password printed in your terminal to submit another report.

Use [Mailpit](http://127.0.0.1:8026/) for local verification emails. In pgAdmin use host 127.0.0.1, port 55461, database dide_ankara, user dide and DIDE_DB_PASSWORD from the local settings file. The database and uploads use named volumes. Routing is disabled for this demo.

Stop with `docker compose --env-file .env.weather.local -f compose.weather.yaml down`. This preserves the data volumes.

## Try it

1. Sign in with a reporting account and select a location on the map.
2. Choose an event type. Optionally check **Include weather**. Leave the time blank for a new event or enter the local date and time of an earlier event. The browser converts the time to UTC.
3. Submit the report and open its marker. The weather card displays temperature, precipitation for the hour ending at the model timestamp and wind speed. Both timestamps are displayed in the viewer's local time.
4. Reload the map. The stored values come from PostgreSQL. In pgAdmin, run the following query to compare the marker with its database row.

```sql
SELECT event_id, ST_AsText(geom) AS location, created_at,
       weather->>'eventTime' AS event_time, weather->>'hour' AS model_hour,
       weather->>'status' AS status, weather->>'temperature' AS celsius,
       weather->>'precipitation' AS mm, weather->>'wind' AS km_h
FROM public.event WHERE weather IS NOT NULL
ORDER BY event_id DESC LIMIT 10;
```

### Checking a saved report in pgAdmin

Report 2 returned 5.5 °C, 0.2 mm precipitation and 1.4 km/h wind. Its coordinates come from the PostGIS geometry and its hourly model values from JSONB.

![Stored time, weather values, provider and status in pgAdmin](images/ss/pgadmin-result.png)

The screenshot shows the result columns for the test report. The location and reporter are cropped out. The timestamp is in Istanbul local time.

## Nearby recurrence

### Compare precipitation across report dates

Open Demo 2. Switch from 100 m to 50 m to exclude the earlier point, then return to 100 m. Use 7, 30 or 90 local calendar days. The map outlines each matching point in blue for precipitation, amber for zero or grey for unknown. Download **GeoJSON** to inspect the matching points in QGIS (WGS84, longitude first). The export excludes reporter identities.

Each report uses 24 consecutive hourly precipitation amounts ending at the last full UTC hour. Missing hours remain unknown. The chart shows the largest available rolling total on each Istanbul date. A day is wet if any total exceeds 0 mm and dry only if all are known and zero. The percentage excludes unknown days. It describes report dates only and cannot establish flooding risk or causation. Historical reports without a complete window remain unclassified.

![Event 2 showing hourly weather and one report on one day](images/ss/event-card.png)

![Demo 2 rainfall comparison at 100 metres](images/ss/rainfall-card.svg)

On the live map, the two dates have 0.6 mm and 0 mm respectively. One of two dates is wet (50%). At 50 m only 12 May remains (0%).

For local Docker event 2, the 12:00 model hour precedes the 12:56 observation. The panel counts one report on one date, including the selected report. No earlier matching day was found.

Open an active event on the main map and choose **Check nearby recurrence**. The dashed circle has a 100 m radius. Zoom in to street level to see its extent. Close the panel or marker to remove the circle.

PostGIS uses ST_DWithin on WGS84 geography to find active reports of the same type. The selected report counts once. The window runs from midnight 89 days before the event through the selected timestamp in Europe/Istanbul. The query uses the observation time independently of weather consent. Older rows fall back to the stored weather time and then submission time. A later report on the same day is excluded.

Two reports on one day produce two reports and one distinct day. A report on an earlier eligible day changes the result to three reports on two days. This indicates repeated reporting and does not establish that separate incidents occurred. The panel shows precipitation by date without showing reporter names. Inspect the query with [the SQL example](test/recurrence.sql).


## Implementation and limits

The server adds a nullable JSONB column at startup. A closure in weather.js binds the HTTP client and clock so tests can supply fixed data. POST /api/submit_olay accepts include_weather (boolean) and an optional occurred_at (UTC ISO string with milliseconds). GET /api/events_all returns the saved snapshot. A position change clears it. Existing records and bulk imports are left untouched.

With consent, only coordinates rounded to two decimals and the UTC date are used for the weather lookup. The latest whole UTC hour at or before the event is selected. [Open-Meteo Forecast](https://open-meteo.com/en/docs) covers recent events and [Historical Weather](https://open-meteo.com/en/docs/historical-weather-api) covers events older than seven days. These are gridded model estimates. Missing data or a timeout leaves the report available with an unavailable status. Weather data by [Open-Meteo](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Run `node --test test/weather.test.js` for offline tests. Set `EVENT_WEATHER=false` to disable provider calls during load testing.

## Performance on localhost

On 27 December 2026, Apache JMeter 5.6.3 sent three GET requests per loop to the local Docker stack. Each virtual user ran ten loops with a 250 ms pause per request and a three-second ramp-up per run. The sequence fetched the map HTML, the public event list and the recurrence result for event 2. This baseline preceded the interactive rainfall filters and GeoJSON export.

| Virtual users | Requests | Failures | Mean (ms) | 95th percentile (ms) | Requests/s |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 30 | 0 | 14.37 | 99.10 | 3.77 |
| 5 | 150 | 0 | 8.20 | 16.45 | 15.00 |
| 10 | 300 | 0 | 8.10 | 18.00 | 29.34 |

All 480 requests succeeded. The ten-user dashboard below covers the last 300 requests.

![JMeter overview for ten users showing a 100% pass rate](images/ss/jmeter-summary.webp)

At ten users, 95% of requests across all three endpoints finished within 18 ms. Recurrence had the highest endpoint p95 at 27.75 ms, compared with 16 ms for the event list and 14.90 ms for the map HTML. With a larger dataset, the spatial query is the first place to investigate. The small first run is sensitive to individual slow requests. These short runs cannot establish capacity or a speedup with more users.

![JMeter response times and zero errors by endpoint](images/ss/jmeter-statistics.webp)

The test excludes browser rendering, tiles, uploads, writes and live weather calls. See the [test plan](performance/DiDE.jmx) and [per-endpoint results](performance/results.csv). To repeat on Windows with Java 17+ and the local stack running, use the following command from the repository root. Replace 1 with an active public event ID if needed.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\performance\run.ps1 -EventId 1
```

The [runner](performance/run.ps1) caches JMeter under the local DiDE-Tools directory and generates a separate HTML dashboard for each run.

### Additional rainfall test

A separate local PostgreSQL 18 test used 1,010 records including 1,000 synthetic reports. The 250 m, 30-day query matched 695 reports. With 25 virtual users, a 3 s ramp-up and 10 loops, each user requested the map, event list and recurrence endpoint in sequence. All 750 requests succeeded. Mean latency was 35.61 ms and the nearest-rank 95th percentile was 84 ms. The recurrence endpoint averaged 43.26 ms (p95 95 ms). These figures describe this local dataset only.

[Plan](performance/rainfall.jmx) · [Samples](performance/rainfall.jtl) · [Summary](performance/rainfall.csv)

Run against an isolated local instance on port 33068 with an active event 2. Change -JeventId to match your fixture.

    jmeter -n -t performance/rainfall.jmx -Jusers=25 -Jloops=10 -JeventId=2 -l run.jtl

## Verification and deployment

The [GitHub Actions workflow](.github/workflows/dide.yml) checks JavaScript syntax, runs offline weather tests, builds the image and exercises the recurrence API against disposable PostGIS data. The [integration test](test/ci-spatial.cjs) checks private and inactive records, distances just inside and outside 100 m, the date boundary in Istanbul and future observations. It writes fixtures and must only run on a disposable database.

After verification, pushes to this fork’s submission branch can trigger Render for the tested SHA when RENDER_DEPLOY_HOOK is configured. Otherwise the workflow records a manual release step. Pull requests cannot trigger deployment. See the [deployment checklist](docs/deployment.md). The local demo uses HTTP on the loopback interface.

## References

1. Helmrich et al. (2021). [Opportunities for crowdsourcing in urban flood monitoring](https://doi.org/10.1016/j.envsoft.2021.105124). *Environmental Modelling & Software*, 143, 105124. [Scopus](https://www.scopus.com/pages/publications/85109590524).
2. Goodchild, M. F. & Li, L. (2012). [Assuring the quality of volunteered geographic information](https://www.sciencedirect.com/science/article/pii/S2211675312000097). *Spatial Statistics*, 1, 110–120. [Institutional record and Scopus citations](https://asu.elsevierpure.com/en/publications/assuring-the-quality-of-volunteered-geographic-information/).

## AI Activity

Throughout this project, I used ChatGPT and Gemini as supporting tools to break down the assignment requirements, plan my workflow, and troubleshoot technical issues. I used them to understand unfamiliar concepts and debug specific problems as they came up.

### How I Used AI

At the start of the project, I used AI to turn the assignment guidelines into a step-by-step roadmap. Breaking the work into smaller milestones, from backend development to Docker, deployment, and JMeter testing, made the process much easier to manage.

I also used AI as a sounding board to brainstorm practical extensions for the existing DiDE application. After comparing a few ideas, I decided to combine historical weather data for reported events with a spatial recurrence analysis.

### What I Learned

Working through the project with AI guidance gave me a much clearer picture of how a Node.js backend communicates with a PostgreSQL/PostGIS database in practice. I became more comfortable writing spatial queries, consuming external APIs, containerizing the application with Docker, and automating checks with GitHub Actions before deploying the tested commit manually on Render.

On the testing side, I also gained hands-on experience with Apache JMeter, learning how to simulate concurrent users and interpret response times and throughput metrics.

### Problems and Solutions

One of the most time-consuming issues happened during deployment. Even though the application ran smoothly on my local machine, it failed to connect to the database once deployed on Render, throwing connection and SSL-related errors. By sharing the deployment logs with AI, I realized that my local database configuration did not account for Render's managed PostgreSQL requirements. I resolved the connection issue by configuring Render’s managed database URL through `DATABASE_URL` and checking the SSL settings used by the backend.

Another tricky bug appeared when I tested the temporary point analysis feature as an anonymous visitor. Clicking on the map did nothing. At first, I assumed the new endpoint was failing, but after reviewing the frontend logic with AI, I saw that the original DiDE map click handler was tied directly to authenticated user roles. To avoid breaking the existing expert data-collection workflow, I added a separate map click listener specifically for preview users, which fixed the interaction.

### Example Prompts

The following prompts are paraphrased examples of how I interacted with AI during development.

- *How can I organize the project requirements into a step-by-step workflow?*
- *How can I connect a Node.js web application to a PostgreSQL database using environment variables?*
- *How can I integrate historical weather information based on event coordinates and time?*
- *How can I identify recurring events within a specific meter radius using PostGIS?*
- *Why does my application work locally but fail with database/SSL errors during deployment on Render?*
- *Why is my map click event not triggering for anonymous users in an authentication-based Leaflet setup?*
- *How can I test my web application's performance using Apache JMeter?*

[AI Link · Gemini conversation](https://share.gemini.google/hKXpvruUrC89)

Hüsamettin Mert Mutlu - 2200674058 - GMT 458 Final Project
