
from pathlib import Path
import pandas as pd

BASE_DIR = Path(__file__).resolve().parents[1]

INPUT = BASE_DIR / "data/raw/ankara_earthquakes_usgs.csv"
OUTPUT = BASE_DIR / "data/processed/ankara_earthquakes_clean.csv"

df = pd.read_csv(INPUT)
initial_count = len(df)

# Select required columns
df = df[
    [
        "id", "time", "latitude", "longitude",
        "depth", "mag", "magType", "place"
    ]
].copy()

# Rename columns
df = df.rename(columns={
    "id": "source_id",
    "time": "event_time",
    "depth": "depth_km",
    "mag": "magnitude",
    "magType": "magnitude_type",
    "place": "location_name"
})

# Convert data types
df["event_time"] = pd.to_datetime(
    df["event_time"], errors="coerce", utc=True
)

for col in ["latitude", "longitude", "depth_km", "magnitude"]:
    df[col] = pd.to_numeric(df[col], errors="coerce")

# Check missing values
print("\nMISSING VALUES:")
print(df.isna().sum())

# Remove invalid essential records
df = df.dropna(subset=[
    "source_id", "event_time",
    "latitude", "longitude", "magnitude"
])

# Validate coordinates and magnitude
df = df[
    df["latitude"].between(-90, 90) &
    df["longitude"].between(-180, 180) &
    (df["magnitude"] >= 2.5)
]

# Remove duplicate earthquake IDs
df = df.drop_duplicates(subset=["source_id"])

# Add source information
df["source"] = "USGS"

# Sort chronologically
df = df.sort_values("event_time", ascending=False)

# Export cleaned dataset
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
df.to_csv(OUTPUT, index=False, encoding="utf-8")

# Summary statistics
print("\nEARTHQUAKE DATA SUMMARY")
print("-" * 40)
print("Initial records:", initial_count)
print("Clean records:", len(df))
print("Removed records:", initial_count - len(df))
print("Minimum magnitude:", df["magnitude"].min())
print("Maximum magnitude:", df["magnitude"].max())
print("Average magnitude:", round(df["magnitude"].mean(), 2))
print("Average depth (km):", round(df["depth_km"].mean(), 2))
print("Earliest event:", df["event_time"].min())
print("Latest event:", df["event_time"].max())
print("Duplicate IDs:", df["source_id"].duplicated().sum())
print("\nOutput:", OUTPUT)
print("\nDATA PROCESSING COMPLETED")
