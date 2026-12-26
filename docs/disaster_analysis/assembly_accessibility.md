# Emergency Assembly Area Accessibility Analysis

## 1. Data Source

Emergency assembly point data were obtained from OpenStreetMap using the Overpass API.

- Total assembly points: 15
- Geometry type: Point
- Coordinate reference system: EPSG:4326
- Routing engine: OSRM
- Transportation profile: Walking
- Test location: 39.8667 N, 32.7333 E

## 2. Data Quality Control

All 15 records had valid geometries, unique source identifiers and the correct spatial reference system.

District, address, capacity and area size information were unavailable.

Wheelchair accessibility was unknown for 14 records and limited for one record.

## 3. Spatial Proximity Analysis

PostGIS ST_Distance and ST_DWithin functions were used to calculate geodesic distances and proximity-based accessibility.

| Distance threshold | Assembly point count |
|---|---:|
| 500 m | 0 |
| 1,000 m | 1 |
| 2,000 m | 3 |

## 4. Network-Based Accessibility Analysis

Walking routes were calculated for all assembly points using the OSRM walking profile.

| Parameter | Result |
|---|---:|
| Total route requests | 15 |
| Successful routes | 15 |
| Failed routes | 0 |
| Average walking distance | 4,880.79 m |
| Average walking duration | 58.60 minutes |
| Average detour ratio | 1.456 |

## 5. Walking Time Accessibility

| Walking time threshold | Accessible assembly points |
|---|---:|
| 5 minutes | 0 |
| 10 minutes | 0 |
| 15 minutes | 0 |
| 20 minutes | 1 |
| 30 minutes | 3 |

## 6. Comparison of Distance-Based and Network-Based Accessibility

The nearest assembly point based on geodesic distance was Güzelsanatlar ve Spor Lisesi Bahçesi.

- Geodesic distance: 972.83 m
- Walking distance: 1,821.30 m
- Walking duration: 21.86 minutes

The most accessible assembly point based on estimated walking duration was Misak-ı Milli İlkokulu Bahçesi.

- Geodesic distance: 1,181.69 m
- Walking distance: 1,656.60 m
- Walking duration: 19.91 minutes

Network-based analysis identified a route that was 164.70 m shorter and 1.95 minutes faster than the route to the geographically nearest assembly point.

This result demonstrates the importance of road network analysis in emergency accessibility applications.

## 7. Output Files

- ankara_assembly_areas.geojson
- ankara_assembly_areas.csv
- assembly_accessibility.csv
- assembly_routes.geojson

## 8. Limitations

- OpenStreetMap does not necessarily contain all official emergency assembly areas.
- The official status of individual assembly points has not been independently verified.
- Routing results represent normal road network conditions.
- Road closures, earthquake damage and emergency conditions are not considered.
- Assembly point capacity information is unavailable.
- Route endpoints are snapped to the road network and may not represent actual entrances.
- Walking routes do not guarantee wheelchair accessibility.
- Distance and time thresholds are analytical choices rather than official accessibility standards.

## 9. Data Attribution

Assembly point data: © OpenStreetMap contributors.

https://www.openstreetmap.org/copyright

Routing engine: Open Source Routing Machine.

https://project-osrm.org/

