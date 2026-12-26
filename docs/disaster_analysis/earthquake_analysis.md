# Earthquake Spatial Analysis

## Dataset

- Data source: USGS Earthquake Catalog
- Study area: Ankara and surrounding regions
- Search radius: 200 km
- Minimum magnitude: 2.5
- Total records: 359
- Coordinate reference system: EPSG:4326
- Missing values: 0
- Duplicate records: 0
- Valid geometries: 359

## Statistical Results

| Parameter | Value |
|---|---:|
| Minimum magnitude | 2.50 |
| Maximum magnitude | 6.10 |
| Average magnitude | 3.67 |
| Average depth | 10.86 km |
| Nearest earthquake | 8.07 km |

## Distance-Based Distribution

| Distance zone | Earthquake count |
|---|---:|
| 0–50 km | 32 |
| 50–100 km | 116 |
| 100–200 km | 210 |
| Over 200 km | 1 |
| Total | 359 |

## Distance Validation

One earthquake record exceeded the 200 km threshold when calculated using the PostGIS spheroidal distance method.

- Earthquake ID: usp000c9d3
- Spheroidal distance: 200.024 km
- Spherical distance: 199.539 km
- Difference: 485 m

The difference is consistent with the use of different Earth models in distance calculations. The original record was retained to preserve dataset integrity.

## Limitations

Historical earthquake distribution alone does not represent seismic risk. The distance zones are analytical classifications rather than official hazard zones. Different magnitude types are retained, and average magnitude is used only as a descriptive statistic.