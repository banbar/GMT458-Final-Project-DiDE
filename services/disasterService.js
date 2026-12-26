
module.exports = function createDisasterService(pool) {

    async function getEarthquakes() {
        const { rows } = await pool.query(`
            SELECT
                id,
                source_id,
                event_time,
                magnitude::float8,
                magnitude_type,
                depth_km::float8,
                location_name,
                source,
                ST_AsGeoJSON(geom)::json AS geometry
            FROM disaster.earthquake_events
            ORDER BY event_time DESC
        `);

        return toFeatureCollection(rows);
    }

    async function getFaults() {
        const { rows } = await pool.query(`
            SELECT
                id,
                source_id,
                fault_name,
                fault_type,
                length_km::float8,
                source,
                ST_AsGeoJSON(geom)::json AS geometry
            FROM disaster.fault_lines_clean
            ORDER BY id
        `);

        return toFeatureCollection(rows);
    }

    async function getAssemblyAreas() {
        const { rows } = await pool.query(`
            SELECT
                id,
                source_id,
                area_name,
                district,
                address,
                capacity,
                area_m2::float8,
                wheelchair,
                source,
                ST_AsGeoJSON(geom)::json AS geometry
            FROM disaster.assembly_areas
            ORDER BY id
        `);

        return toFeatureCollection(rows);
    }

    async function getStatistics() {
        const { rows } = await pool.query(`
            SELECT
                (
                    SELECT COUNT(*)::int
                    FROM disaster.earthquake_events
                ) AS earthquake_count,

                (
                    SELECT COUNT(*)::int
                    FROM disaster.fault_lines_clean
                ) AS fault_count,

                (
                    SELECT COUNT(*)::int
                    FROM disaster.assembly_areas
                ) AS assembly_area_count,

                (
                    SELECT MAX(magnitude)::float8
                    FROM disaster.earthquake_events
                ) AS max_magnitude,

                (
                    SELECT ROUND(AVG(magnitude), 2)::float8
                    FROM disaster.earthquake_events
                ) AS average_magnitude,

                (
                    SELECT ROUND(AVG(depth_km), 2)::float8
                    FROM disaster.earthquake_events
                ) AS average_depth_km,

                (
                    SELECT ROUND(SUM(length_km), 2)::float8
                    FROM disaster.fault_lines_clean
                ) AS total_fault_length_km,

                (
                    SELECT COUNT(*)::int
                    FROM disaster.earthquake_events
                    WHERE magnitude >= 5
                ) AS earthquakes_above_5
        `);

        return rows[0];
    }

    function toFeatureCollection(rows) {
        return {
            type: "FeatureCollection",
            features: rows.map(row => {
                const { geometry, ...properties } = row;

                return {
                    type: "Feature",
                    geometry,
                    properties
                };
            })
        };
    }

    return {
        getEarthquakes,
        getFaults,
        getAssemblyAreas,
        getStatistics
    };
};
