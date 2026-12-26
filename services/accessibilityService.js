
"use strict";

module.exports = function createAccessibilityService(pool) {

    const OSRM_URL = (
        process.env.OSRM_FOOT_URL ||
        "http://127.0.0.1:5003"
    ).replace(/\/+$/, "");

    const MAX_SNAP_DISTANCE = 100;

    async function requestOSRM(path) {

        const response = await fetch(
            `${OSRM_URL}${path}`,
            {
                signal: AbortSignal.timeout(15000)
            }
        );

        const data = await response.json();

        if (!response.ok || data.code !== "Ok") {
            throw new Error(
                `OSRM error: ${data.code}`
            );
        }

        return data;
    }

    async function analyzeAccessibility(lat, lon) {

        // Retrieve registered assembly areas

        const { rows: areas } = await pool.query(`
            SELECT
                id,
                area_name,
                wheelchair,
                ST_Y(geom) AS latitude,
                ST_X(geom) AS longitude
            FROM disaster.assembly_areas
            ORDER BY id
        `);

        if (areas.length === 0) {
            return {
                status: "no_assembly_areas"
            };
        }

        // Build OSRM coordinate list

        const coordinates = [
            `${lon},${lat}`,
            ...areas.map(area =>
                `${area.longitude},${area.latitude}`
            )
        ].join(";");

        const destinations = areas.map(
            (_, index) => index + 1
        ).join(";");

        // Calculate travel-time matrix

        const table = await requestOSRM(
            `/table/v1/foot/${coordinates}` +
            `?sources=0` +
            `&destinations=${destinations}` +
            `&annotations=duration,distance`
        );

        const startSnap =
            table.sources[0].distance;

        if (
            !Number.isFinite(startSnap) ||
            startSnap > MAX_SNAP_DISTANCE
        ) {
            return {
                status: "outside_routing_network",
                start_snap_m: startSnap
            };
        }

        // Match OSRM results with assembly areas

        const candidates = areas.map(
            (area, index) => {

                const duration =
                    table.durations[0][index];

                const distance =
                    table.distances[0][index];

                const endSnap =
                    table.destinations[index]?.distance;

                if (
                    !Number.isFinite(duration) ||
                    !Number.isFinite(distance) ||
                    !Number.isFinite(endSnap) ||
                    endSnap > MAX_SNAP_DISTANCE
                ) {
                    return null;
                }

                return {
                    ...area,
                    distance_m: distance,
                    duration_s: duration,
                    duration_min: Number(
                        (duration / 60).toFixed(2)
                    ),
                    end_snap_m: endSnap
                };
            }
        )
        .filter(Boolean)
        .sort((a, b) =>
            a.duration_s - b.duration_s ||
            a.distance_m - b.distance_m ||
            a.id - b.id
        );

        if (candidates.length === 0) {
            return {
                status: "no_reachable_areas",
                total_areas: areas.length,
                reachable_areas: 0
            };
        }

        // Select the fastest registered destination

        const best = candidates[0];

        // Retrieve detailed route geometry

        const routeData = await requestOSRM(
            `/route/v1/foot/${lon},${lat};` +
            `${best.longitude},${best.latitude}` +
            `?overview=full` +
            `&geometries=geojson` +
            `&steps=false` +
            `&alternatives=false`
        );

        const route = routeData.routes[0];

        const routeStartSnap =
            routeData.waypoints[0].distance;

        const routeEndSnap =
            routeData.waypoints[1].distance;

        if (
            !Number.isFinite(routeStartSnap) ||
            !Number.isFinite(routeEndSnap) ||
            routeStartSnap > MAX_SNAP_DISTANCE ||
            routeEndSnap > MAX_SNAP_DISTANCE
        ) {
            return {
                status: "route_snap_limit_exceeded"
            };
        }

        // Return accessibility results

        return {
            status: "success",

            travel_mode: "walking",

            location: {
                latitude: lat,
                longitude: lon
            },

            total_areas: areas.length,

            reachable_areas: candidates.length,

            excluded_areas:
                areas.length - candidates.length,

            fastest_assembly: {
                ...best,
                distance_m: route.distance,
                duration_s: route.duration,
                duration_min: Number(
                    (route.duration / 60).toFixed(2)
                )
            },

            accessibility_summary: {

                within_5min: candidates.filter(
                    a => a.duration_s <= 300
                ).length,

                within_10min: candidates.filter(
                    a => a.duration_s <= 600
                ).length,

                within_15min: candidates.filter(
                    a => a.duration_s <= 900
                ).length,

                within_20min: candidates.filter(
                    a => a.duration_s <= 1200
                ).length,

                within_30min: candidates.filter(
                    a => a.duration_s <= 1800
                ).length
            },

            top_3_areas: candidates.slice(0, 3),

            routing_quality: {
                start_snap_m: routeStartSnap,
                end_snap_m: routeEndSnap,
                max_snap_distance_m: MAX_SNAP_DISTANCE
            },

            route: {
                type: "Feature",
                geometry: route.geometry,
                properties: {
                    distance_m: route.distance,
                    duration_s: route.duration
                }
            },

            disclaimer:
                "Estimated walking accessibility under " +
                "normal network conditions. Not a verified " +
                "emergency evacuation route."
        };
    }

    return {
        analyzeAccessibility
    };
};
