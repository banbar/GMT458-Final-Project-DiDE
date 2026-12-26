# Active Fault and Earthquake Spatial Analysis

## 1. Data Source

The Global Earthquake Model (GEM) Global Active Faults Database was used to obtain active fault geometries.

- Original features: 16,195
- Original CRS: EPSG:4979
- Output CRS: EPSG:4326
- Study area: 200 km radius around Ankara
- Processing tools: Python, GeoPandas, Shapely and PostGIS

## 2. Spatial Data Processing

The original fault geometries were converted to two-dimensional geometries. An Ankara-centered Azimuthal Equidistant projection was used to create the study area.

Intersecting fault lines were selected, clipped and converted into MultiLineString geometries.

The processed data were exported in GeoJSON and CSV/WKT formats and imported into PostGIS.

## 3. Data Quality Control

| Parameter | Result |
|---|---:|
| Imported features | 110 |
| Valid geometries | 110 |
| Correct SRID | 110 |
| Empty geometries | 0 |
| Duplicate geometry pairs | 7 |
| Cleaned features | 103 |
| Remaining exact duplicate pairs | 0 |

A database view was created to exclude exact duplicate geometries with matching fault types without deleting the original records.

## 4. Fault Length Statistics

| Parameter | Result |
|---|---:|
| Original total length | 5,902.00 km |
| Cleaned total length | 5,094.02 km |
| Minimum length | 1.94 km |
| Maximum length | 168.54 km |
| Average length | 49.46 km |

## 5. Fault Type Distribution

| Fault type | Feature count |
|---|---:|
| Dextral | 32 |
| Sinistral-Normal | 22 |
| Dextral-Normal | 19 |
| Normal | 16 |
| Sinistral | 13 |
| Sinistral-Reverse | 1 |
| Total | 103 |

## 6. Nearest Fault to Ankara Center

- Source identifier: GEM_7525
- Fault name: Unknown
- Fault type: Sinistral
- Clipped length: 22.451 km
- Distance to Ankara center: 7.907 km

## 7. Earthquake-Fault Spatial Analysis

A spatial analysis view was implemented using CROSS JOIN LATERAL and ST_Distance to identify the nearest available fault geometry for each earthquake.

| Parameter | Result |
|---|---:|
| Matched earthquakes | 359 |
| Distinct matched fault geometries | 77 |
| Minimum distance | 0.005 km |
| Maximum distance | 93.758 km |
| Average distance | 10.896 km |
| Earthquakes within 5 km | 164 |
| Percentage within 5 km | 45.68% |
| Earthquakes with magnitude ≥ 5 | 11 |

## 8. Limitations

- Spatial proximity does not establish a causal relationship between earthquakes and faults.
- Distance classes are analytical categories rather than official disaster risk classifications.
- Fault geometries were clipped to the study area.
- Faults outside the study area were not included in the nearest-fault analysis.
- Partial geometric overlaps may remain after exact duplicate removal.
- Generated source identifiers depend on the original dataset record order.
- The completeness of the fault inventory has not been independently verified.
- Fault proximity alone is insufficient for comprehensive earthquake risk assessment.

## 9. Reference

Styron, R., & Pagani, M. (2020). The GEM Global Active Faults Database. Earthquake Spectra.

https://doi.org/10.1177/8755293020944182

Data repository:

https://github.com/GEMScienceTools/gem-global-active-faults