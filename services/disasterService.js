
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


    
    async function analyzeLocation(lat, lon) {

        const { rows } = await pool.query(`
            WITH selected_location AS (
                SELECT ST_SetSRID(
                    ST_MakePoint($2, $1),
                    4326
                )::geography AS geom
            ),

            nearest_fault AS (
                SELECT
                    f.id,
                    f.fault_name,
                    f.fault_type,
                    ROUND(
                        ST_Distance(
                            f.geom::geography,
                            p.geom
                        )::numeric, 2
                    )::float8 AS distance_m
                FROM disaster.fault_lines_clean f
                CROSS JOIN selected_location p
                ORDER BY ST_Distance(
                    f.geom::geography,
                    p.geom
                ), f.id
                LIMIT 1
            ),

            nearest_assembly AS (
                SELECT
                    a.id,
                    a.area_name,
                    a.wheelchair,
                    ST_Y(a.geom) AS latitude,
                    ST_X(a.geom) AS longitude,
                    ROUND(
                        ST_Distance(
                            a.geom::geography,
                            p.geom
                        )::numeric, 2
                    )::float8 AS distance_m
                FROM disaster.assembly_areas a
                CROSS JOIN selected_location p
                ORDER BY ST_Distance(
                    a.geom::geography,
                    p.geom
                ), a.id
                LIMIT 1
            ),

            earthquake_summary AS (
                SELECT
                    COUNT(*) FILTER (
                        WHERE ST_DWithin(
                            e.geom::geography,
                            p.geom,
                            10000
                        )
                    )::int AS within_10km,

                    COUNT(*) FILTER (
                        WHERE ST_DWithin(
                            e.geom::geography,
                            p.geom,
                            25000
                        )
                    )::int AS within_25km,

                    COUNT(*) FILTER (
                        WHERE ST_DWithin(
                            e.geom::geography,
                            p.geom,
                            50000
                        )
                    )::int AS within_50km,

                    MAX(e.magnitude) FILTER (
                        WHERE ST_DWithin(
                            e.geom::geography,
                            p.geom,
                            50000
                        )
                    )::float8 AS max_magnitude_50km

                FROM disaster.earthquake_events e
                CROSS JOIN selected_location p
            ),

            assembly_summary AS (
                SELECT
                    COUNT(*) FILTER (
                        WHERE ST_DWithin(
                            a.geom::geography,
                            p.geom,
                            500
                        )
                    )::int AS within_500m,

                    COUNT(*) FILTER (
                        WHERE ST_DWithin(
                            a.geom::geography,
                            p.geom,
                            1000
                        )
                    )::int AS within_1000m,

                    COUNT(*) FILTER (
                        WHERE ST_DWithin(
                            a.geom::geography,
                            p.geom,
                            2000
                        )
                    )::int AS within_2000m

                FROM disaster.assembly_areas a
                CROSS JOIN selected_location p
            )

            SELECT
                (
                    SELECT row_to_json(f)
                    FROM nearest_fault f
                ) AS nearest_fault,

                (
                    SELECT row_to_json(a)
                    FROM nearest_assembly a
                ) AS nearest_assembly,

                (
                    SELECT row_to_json(e)
                    FROM earthquake_summary e
                ) AS earthquake_summary,

                (
                    SELECT row_to_json(s)
                    FROM assembly_summary s
                ) AS assembly_summary
        `, [lat, lon]);

        return {
            location: {
                latitude: lat,
                longitude: lon
            },
            ...rows[0]
        };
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
    getStatistics,
    analyzeLocation
};
};

