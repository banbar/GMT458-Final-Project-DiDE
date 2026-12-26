
from pathlib import Path

import geopandas as gpd
import pandas as pd

BASE_DIR = Path(__file__).resolve().parents[1]

INPUT = BASE_DIR / "data/raw/ankara_assembly_osm.geojson"
OUTPUT = BASE_DIR / "data/processed/ankara_assembly_areas.geojson"
CSV_OUTPUT = BASE_DIR / "data/processed/ankara_assembly_areas.csv"

# Read original data
gdf = gpd.read_file(INPUT)

print("Initial features:", len(gdf))
print("Original CRS:", gdf.crs)

# Convert to WGS84
gdf = gdf.to_crs("EPSG:4326")

# Remove invalid and empty geometries
gdf = gdf[
    gdf.geometry.notna() &
    gdf.geometry.is_valid &
    ~gdf.geometry.is_empty &
    (gdf.geom_type == "Point")
].copy()

# Preserve OSM identifiers
gdf["source_id"] = gdf["@id"]

gdf = gdf.dropna(subset=["source_id"])
gdf = gdf.drop_duplicates(subset=["source_id"])

# Prepare database attributes
gdf["area_name"] = (
    gdf["name"]
    .replace(r"^\s*$", pd.NA, regex=True)
    .fillna("Unnamed assembly point")
)

gdf["district"] = None
gdf["address"] = None
gdf["capacity"] = None
gdf["area_m2"] = None
gdf["source"] = "OpenStreetMap"

# Preserve accessibility information
gdf["wheelchair"] = (
    gdf["wheelchair"].fillna("unknown")
)

# Extract coordinates
gdf["latitude"] = gdf.geometry.y
gdf["longitude"] = gdf.geometry.x

gdf = gdf[
    [
        "area_name",
        "district",
        "address",
        "capacity",
        "area_m2",
        "source",
        "source_id",
        "wheelchair",
        "latitude",
        "longitude",
        "geometry"
    ]
].copy()

# Export GeoJSON
OUTPUT.parent.mkdir(
    parents=True, exist_ok=True
)

gdf.to_file(
    OUTPUT,
    driver="GeoJSON",
    index=False
)

# Export CSV
pd.DataFrame(
    gdf.drop(columns="geometry")
).to_csv(
    CSV_OUTPUT,
    index=False,
    encoding="utf-8"
)

# Quality control
print("\nASSEMBLY AREA SUMMARY")
print("-" * 40)
print("Total features:", len(gdf))
print("CRS:", gdf.crs)
print("Valid geometries:", gdf.is_valid.sum())
print("Empty geometries:", gdf.is_empty.sum())
print("Duplicate IDs:", gdf["source_id"].duplicated().sum())

print(
    "Unnamed areas:",
    (gdf["area_name"] == "Unnamed assembly point").sum()
)

print("\nWHEELCHAIR ACCESSIBILITY:")
print(gdf["wheelchair"].value_counts())

print("\nASSEMBLY AREA RECORDS:")
print(
    gdf[
        [
            "area_name",
            "source_id",
            "wheelchair",
            "latitude",
            "longitude"
        ]
    ].to_string(index=False)
)

print("\nGeoJSON:", OUTPUT)
print("CSV:", CSV_OUTPUT)
print("\nASSEMBLY AREA PROCESSING COMPLETED")
