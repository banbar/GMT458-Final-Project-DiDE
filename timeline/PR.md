# 2220674058 - Environmental Time Machine for DiDE

## Student Information

Utku Keklik · 2220674058 · Hacettepe University · Geomatics Engineering · GMT458 - Web GIS

## Project Description

In this project, we developed Environmental Time Machine
as a new feature for the DiDE platform.

Our main goal is to help users understand how environmental
reports change over time and compare different periods
on an interactive map.

## Main Features

- Interactive timeline and playback controls
- Monthly and yearly comparison
- Heatmap visualization
- Split map comparison
- Environmental event filtering
- GeoJSON import and CSV export
- Turkish and English language options
- Dark and light themes
- Mobile-friendly design
- OpenStreetMap integration
- Demo registration and login system
- User preferences
- Location-based data collection
- Ankara toilet map with real geographic data

## Data

We used 521 synthetic environmental reports to test
our temporal analysis features.

We also added real geographic data from OpenStreetMap.
The dataset includes 99 toilet locations and 4 mosques
with toilets. Public access is confirmed by an OSM tag for 22 of the 99 locations. Access to the other 77 and the four mosque facilities is unknown.

We added filters for nearby parks, fuel stations and
mosques. We also included Google Maps directions.

We kept real facility data separate from synthetic
environmental reports because they have different purposes.

## Testing and Deployment

We ran 11 automated tests and all of them passed.

We also used Apache JMeter to check the performance
of our application.

We prepared a Docker image and deployed our application
on Render with HTTPS support.

We integrated GitHub Actions to automate testing
and deployment.

## Live Application

https://dide-time-2220674058.onrender.com/timeline/

## Documentation

The project report, academic references, screenshots,
performance results and installation instructions
are available in README.md.

We used the main branch as the base because the
original repository does not have a master branch.
