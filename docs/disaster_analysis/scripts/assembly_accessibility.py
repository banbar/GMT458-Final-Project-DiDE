
from pathlib import Path
import json
from urllib.request import urlopen

import pandas as pd
import geopandas as gpd

from pyproj import Geod
from shapely.geometry import shape

BASE_DIR = Path(__file__).resolve().parents[1]

INPUT = BASE_DIR / "data/processed/ankara_assembly_areas.csv"
OUTPUT = BASE_DIR / "data/processed/assembly_accessibility.csv"
ROUTES_OUTPUT = BASE_DIR / "data/processed/assembly_routes.geojson"

START_LAT = 39.8667
START_LON = 32.7333

OSRM_URL = "http://127.0.0.1:5003"

geod = Geod(ellps="WGS84")

areas = pd.read_csv(INPUT)

results = []
route_features = []

print("ASSEMBLY ACCESSIBILITY ANALYSIS")
print("-" * 50)

for _, area in areas.iterrows():

    name = area["area_name"]
    lat = float(area["latitude"])
    lon = float(area["longitude"])

    # Calculate geodesic distance
    _, _, straight_distance = geod.inv(
        START_LON,
        START_LAT,
        lon,
        lat
    )

    # Request walking route
    url = (
        f"{OSRM_URL}/route/v1/foot/"
        f"{START_LON},{START_LAT};{lon},{lat}"
        "?overview=full&geometries=geojson"
        "&steps=false"
    )

    record = {
        "source_id": area["source_id"],
        "area_name": name,
        "wheelchair": area["wheelchair"],
        "latitude": lat,
        "longitude": lon,
        "straight_distance_m": round(straight_distance, 2),
        "walking_distance_m": None,
        "walking_duration_min": None,
        "detour_ratio": None,
        "start_snap_m": None,
        "end_snap_m": None,
        "route_status": "unknown"
    }

    try:
        with urlopen(url, timeout=30) as response:
            data = json.load(response)

        if data.get("code") == "Ok" and data.get("routes"):

            route = data["routes"][0]

            walking_distance = route["distance"]
            walking_duration = route["duration"] / 60

            record.update({
                "walking_distance_m": round(walking_distance, 2),
                "walking_duration_min": round(walking_duration, 2),
                "detour_ratio": round(
                    walking_distance / straight_distance, 3
                ) if straight_distance > 0 else None,
                "start_snap_m": round(
                    data["waypoints"][0]["distance"], 2
                ),
                "end_snap_m": round(
                    data["waypoints"][1]["distance"], 2
                ),
                "route_status": "Ok"
            })

            route_features.append({
                **record,
                "geometry": shape(route["geometry"])
            })

            print(
                f"{name}: "
                f"{walking_distance:.2f} m | "
                f"{walking_duration:.2f} min"
            )

        else:
            record["route_status"] = data.get("code", "NoRoute")
            print(f"{name}: No route")

    except Exception as error:
        record["route_status"] = str(error)
        print(f"{name}: ERROR - {error}")

    results.append(record)

# Create result table
df = pd.DataFrame(results)

df = df.sort_values(
    ["walking_duration_min", "walking_distance_m"],
    na_position="last"
)

df.to_csv(
    OUTPUT,
    index=False,
    encoding="utf-8"
)

# Export route geometries
if route_features:

    routes_gdf = gpd.GeoDataFrame(
        route_features,
        geometry="geometry",
        crs="EPSG:4326"
    )

    routes_gdf.to_file(
        ROUTES_OUTPUT,
        driver="GeoJSON",
        index=False
    )

# Analysis summary
successful = df[df["route_status"] == "Ok"]

print("\nANALYSIS SUMMARY")
print("-" * 50)

print("Total assembly areas:", len(df))
print("Successful routes:", len(successful))
print("Failed routes:", len(df) - len(successful))

if not successful.empty:

    print(
        "Average walking distance (m):",
        round(successful["walking_distance_m"].mean(), 2)
    )

    print(
        "Average walking duration (min):",
        round(successful["walking_duration_min"].mean(), 2)
    )

    print(
        "Average detour ratio:",
        round(successful["detour_ratio"].mean(), 3)
    )

    print("\nWALKING TIME ACCESSIBILITY")

    for minutes in [5, 10, 15, 20, 30]:
        count = (
            successful["walking_duration_min"] <= minutes
        ).sum()

        print(f"Within {minutes} minutes: {count}")

    print("\nTOP 5 ASSEMBLY AREAS")

    print(
        successful[
            [
                "area_name",
                "straight_distance_m",
                "walking_distance_m",
                "walking_duration_min",
                "detour_ratio",
                "end_snap_m"
            ]
        ].head(5).to_string(index=False)
    )

print("\nCSV:", OUTPUT)
print("Routes GeoJSON:", ROUTES_OUTPUT)
print("\nACCESSIBILITY ANALYSIS COMPLETED")
