
const express = require("express");

const createDisasterService = require(
    "../services/disasterService"
);

module.exports = function createDisasterRouter(pool) {

    const router = express.Router();
    const service = createDisasterService(pool);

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

    return router;
};
