#!/usr/bin/env bash

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SQL="$ROOT/docs/disaster_analysis/sql"
DATA="$ROOT/docs/disaster_analysis/data/processed"

DB_CONTAINER="${DB_CONTAINER:-dide-postgis}"
DB_NAME="${DB_NAME:-dide_db}"
DB_USER="${DB_USER:-postgres}"

echo "Checking required datasets..."

for file in ankara_earthquakes_clean.csv ankara_fault_lines.csv ankara_assembly_areas.csv; do
    test -s "$DATA/$file"
    docker cp "$DATA/$file" "$DB_CONTAINER:/tmp/$file"
done

run_sql() {
    echo "Executing: $1"
    docker exec -i "$DB_CONTAINER" \
        psql -v ON_ERROR_STOP=1 \
        -U "$DB_USER" -d "$DB_NAME" < "$1"
}

run_sql "$ROOT/docs/initial_setup/1_database_tables.sql"
run_sql "$SQL/01_create_disaster_tables.sql"
run_sql "$SQL/02_import_earthquakes.sql"
run_sql "$SQL/04_import_fault_lines.sql"
run_sql "$SQL/05_fault_quality_control.sql"
run_sql "$SQL/06_earthquake_fault_analysis.sql"
run_sql "$SQL/07_import_assembly_areas.sql"

echo "Database setup completed."

docker exec "$DB_CONTAINER" \
    psql -U "$DB_USER" -d "$DB_NAME" -c "
    SELECT
        (SELECT COUNT(*) FROM disaster.earthquake_events) AS earthquakes,
        (SELECT COUNT(*) FROM disaster.fault_lines_clean) AS faults,
        (SELECT COUNT(*) FROM disaster.assembly_areas) AS assembly_areas;
    "