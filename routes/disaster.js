const express = require("express");

const createDisasterService = require(
    "../services/disasterService"
);

const createAccessibilityService = require(
    "../services/accessibilityService"
);

module.exports = function createDisasterRouter(pool) {

    const router = express.Router();
    const service = createDisasterService(pool);

    const accessibilityService =
        createAccessibilityService(pool);

    

    function handle(handler) {
        return async (req, res) => {
            try {
                const result = await handler();
                res.json(result);

            } catch (error) {
                console.error(
                    "[DISASTER API]",
                    error.message
                );

                res.status(500).json({
                    error: "disaster_api_error"
                });
            }
        };
    }

    router.get(
        "/earthquakes",
        handle(service.getEarthquakes)
    );

    router.get(
        "/faults",
        handle(service.getFaults)
    );

    router.get(
        "/assembly-areas",
        handle(service.getAssemblyAreas)
    );

    router.get(
        "/statistics",
        handle(service.getStatistics)
    );

    // LOCATION ANALYSIS API

    router.get("/location-analysis", async (req, res) => {

        const rawLat = req.query.lat;
        const rawLon = req.query.lon;

        if (
            typeof rawLat !== "string" ||
            typeof rawLon !== "string" ||
            !rawLat.trim() ||
            !rawLon.trim()
        ) {
            return res.status(400).json({
                error: "coordinates_required"
            });
        }

        const lat = Number(rawLat);
        const lon = Number(rawLon);

        if (
            !Number.isFinite(lat) ||
            !Number.isFinite(lon) ||
            lat < -90 ||
            lat > 90 ||
            lon < -180 ||
            lon > 180
        ) {
            return res.status(400).json({
                error: "invalid_coordinates"
            });
        }

        try {

            const { rows } = await pool.query(`
                SELECT ST_DWithin(
                    ST_SetSRID(
                        ST_MakePoint($2, $1),
                        4326
                    )::geography,
                    ST_SetSRID(
                        ST_MakePoint(32.8597, 39.9334),
                        4326
                    )::geography,
                    200000
                ) AS inside_study_area
            `, [lat, lon]);

            if (!rows[0].inside_study_area) {
                return res.status(400).json({
                    error: "outside_study_area"
                });
            }

            const result = await service.analyzeLocation(
                lat,
                lon
            );

            res.json(result);

        } catch (error) {

            console.error(
                "[LOCATION ANALYSIS]",
                error.message
            );

            res.status(500).json({
                error: "location_analysis_failed"
            });
        }
    });
    
    
    
    // WALKING ACCESSIBILITY API

    router.get("/accessibility", async (req, res) => {

        const rawLat = req.query.lat;
        const rawLon = req.query.lon;

        if (
            typeof rawLat !== "string" ||
            typeof rawLon !== "string" ||
            !rawLat.trim() ||
            !rawLon.trim()
        ) {
            return res.status(400).json({
                error: "coordinates_required"
            });
        }

        const lat = Number(rawLat);
        const lon = Number(rawLon);

        if (
            !Number.isFinite(lat) ||
            !Number.isFinite(lon) ||
            lat < -90 ||
            lat > 90 ||
            lon < -180 ||
            lon > 180
        ) {
            return res.status(400).json({
                error: "invalid_coordinates"
            });
        }

        try {

            const { rows } = await pool.query(`
                SELECT ST_DWithin(
                    ST_SetSRID(
                        ST_MakePoint($2, $1),
                        4326
                    )::geography,
                    ST_SetSRID(
                        ST_MakePoint(32.8597, 39.9334),
                        4326
                    )::geography,
                    200000
                ) AS inside_study_area
            `, [lat, lon]);

            if (!rows[0].inside_study_area) {
                return res.status(400).json({
                    error: "outside_study_area"
                });
            }

            const result =
                await accessibilityService
                    .analyzeAccessibility(lat, lon);

            res.json(result);

        } catch (error) {

            console.error(
                "[ACCESSIBILITY API]",
                error.message
            );

            res.status(503).json({
                error: "accessibility_analysis_failed"
            });
        }
    });

    return router;
};
