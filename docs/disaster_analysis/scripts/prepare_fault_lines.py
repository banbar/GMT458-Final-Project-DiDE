
from pathlib import Path

import geopandas as gpd
import pandas as pd

from shapely import force_2d
from shapely.geometry import Point, MultiLineString

BASE_DIR = Path(__file__).resolve().parents[1]

INPUT = BASE_DIR / "data/raw/gem_active_faults.geojson"
OUTPUT = BASE_DIR / "data/processed/ankara_fault_lines.geojson"
CSV_OUTPUT = BASE_DIR / "data/processed/ankara_fault_lines.csv"

# Read original dataset
gdf = gpd.read_file(INPUT)

print("Initial features:", len(gdf))
print("Original CRS:", gdf.crs)

# Preserve original feature identifiers
gdf["source_id"] = [
    f"GEM_{i}" for i in range(len(gdf))
]

# Convert to 2D WGS84
gdf.geometry = gdf.geometry.apply(force_2d)
gdf = gdf.to_crs("EPSG:4326")

# Remove invalid or empty geometries
gdf = gdf[
    gdf.geometry.notna() &
    gdf.geometry.is_valid &
    ~gdf.geometry.is_empty
].copy()

# Create Ankara-centered metric projection
metric_crs = (
    "+proj=aeqd +lat_0=39.9334 "
    "+lon_0=32.8597 +datum=WGS84 "
    "+units=m +no_defs"
)

center = gpd.GeoSeries(
    [Point(32.8597, 39.9334)],
    crs="EPSG:4326"
).to_crs(metric_crs)

# Create 200 km study area
study_area = center.buffer(
    200000, resolution=128
).iloc[0]

# Project fault lines into metric CRS
faults = gdf.to_crs(metric_crs)

# Select intersecting fault lines
faults = faults[
    faults.intersects(study_area)
].copy()

print("Intersecting features:", len(faults))

# Clip fault lines to study area
faults = gpd.clip(
    faults,
    study_area,
    keep_geom_type=True
)

# Remove empty geometries
faults = faults[
    faults.geometry.notna() &
    faults.geometry.is_valid &
    ~faults.geometry.is_empty
].copy()

# Keep line geometries
faults = faults[
    faults.geom_type.isin(
        ["LineString", "MultiLineString"]
    )
].copy()

# Convert LineString to MultiLineString
faults.geometry = faults.geometry.apply(
    lambda geom: MultiLineString([geom])
    if geom.geom_type == "LineString"
    else geom
)

# Calculate clipped fault lengths
faults["length_km"] = faults.length / 1000

# Prepare database attributes
faults["fault_name"] = (
    faults["name"]
    .fillna(faults["fs_name"])
    .fillna("Unknown fault")
)

faults["fault_type"] = (
    faults["slip_type"]
    .fillna("Unknown")
)

faults["source"] = "GEM Global Active Faults"

# Convert back to WGS84
faults = faults.to_crs("EPSG:4326")

# Select output columns
faults = faults[
    [
        "fault_name",
        "fault_type",
        "source",
        "source_id",
        "length_km",
        "geometry"
    ]
].copy()

# Export GeoJSON
OUTPUT.parent.mkdir(
    parents=True, exist_ok=True
)

faults.to_file(
    OUTPUT,
    driver="GeoJSON",
    index=False
)

# Export WKT CSV for PostGIS
csv_data = pd.DataFrame(
    faults.drop(columns="geometry")
)

csv_data["wkt"] = faults.geometry.to_wkt()

csv_data.to_csv(
    CSV_OUTPUT,
    index=False,
    encoding="utf-8"
)

# Summary
print("\nFAULT LINE SUMMARY")
print("-" * 40)
print("Selected features:", len(faults))
print("Output CRS:", faults.crs)
print("Valid geometries:", faults.is_valid.sum())
print("Empty geometries:", faults.is_empty.sum())
print("Duplicate IDs:", faults["source_id"].duplicated().sum())

print(
    "Total fault length (km):",
    round(faults["length_km"].sum(), 2)
)

print("\nGEOMETRY TYPES:")
print(faults.geom_type.value_counts())

print("\nFAULT TYPES:")
print(faults["fault_type"].value_counts())

print("\nFIRST 10 RECORDS:")
print(
    faults[
        ["fault_name", "fault_type", "length_km"]
    ].head(10).to_string(index=False)
)

print("\nGeoJSON:", OUTPUT)
print("CSV:", CSV_OUTPUT)
print("\nFAULT PROCESSING COMPLETED")
