
"use strict";

// ========================================
// MAP INITIALIZATION
// ========================================

const map = L.map("map", {
    zoomControl: true,
    minZoom: 5,
    maxZoom: 19
}).setView([39.9334, 32.8597], 8);

L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        maxZoom: 19,
        attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
    }
).addTo(map);

L.control.scale({
    imperial: false,
    position: "bottomleft"
}).addTo(map);

// ========================================
// GLOBAL LAYERS
// ========================================

const earthquakeLayer = L.layerGroup().addTo(map);
const faultLayer = L.layerGroup().addTo(map);
const assemblyLayer = L.layerGroup().addTo(map);

let earthquakeData = null;
let faultData = null;
let assemblyData = null;

// ========================================
// HELPER FUNCTIONS
// ========================================

function setText(id, value) {
    document.getElementById(id).textContent = value;
}

function formatNumber(value, digits = 0) {
    if (value === null || value === undefined) {
        return "--";
    }

    return Number(value).toLocaleString("tr-TR", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
    });
}

function escapeHtml(value) {
    return String(value ?? "Bilinmiyor")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

async function fetchData(endpoint) {
    const response = await fetch(
        `/api/disaster/${endpoint}`
    );

    if (!response.ok) {
        throw new Error(
            `${endpoint}: HTTP ${response.status}`
        );
    }

    return response.json();
}

// ========================================
// EARTHQUAKE VISUALIZATION
// ========================================

function earthquakeColor(magnitude) {
    if (magnitude >= 5) return "#b91c1c";
    if (magnitude >= 4) return "#f97316";
    return "#eab308";
}

function renderEarthquakes() {
    earthquakeLayer.clearLayers();

    if (!earthquakeData) return;

    const minimumMagnitude = Number(
        document.getElementById("magnitude-filter").value
    );

    const filteredFeatures =
        earthquakeData.features.filter(feature =>
            Number(feature.properties.magnitude)
                >= minimumMagnitude
        );

    L.geoJSON({
        type: "FeatureCollection",
        features: filteredFeatures
    }, {
        pointToLayer: function (feature, latlng) {

            const magnitude = Number(
                feature.properties.magnitude
            );

            return L.circleMarker(latlng, {
                radius: Math.max(4, magnitude * 2.2),
                color: "#ffffff",
                weight: 1,
                fillColor: earthquakeColor(magnitude),
                fillOpacity: 0.85
            });
        },

        onEachFeature: function (feature, layer) {

            const p = feature.properties;

            const date = new Date(
                p.event_time
            ).toLocaleString("tr-TR", {
                timeZone: "UTC"
            });

            layer.bindPopup(`
                <div class="popup-title">
                    Deprem Kaydı
                </div>

                <b>Konum:</b>
                ${escapeHtml(p.location_name)}<br>

                <b>Büyüklük:</b>
                ${formatNumber(p.magnitude, 2)}<br>

                <b>Büyüklük türü:</b>
                ${escapeHtml(p.magnitude_type)}<br>

                <b>Derinlik:</b>
                ${formatNumber(p.depth_km, 2)} km<br>

                <b>Tarih (UTC):</b>
                ${escapeHtml(date)}

                <div class="popup-source">
                    Kaynak: ${escapeHtml(p.source)}
                </div>
            `);
        }
    }).addTo(earthquakeLayer);

    setText(
        "visible-earthquakes",
        filteredFeatures.length
    );
}

// ========================================
// FAULT LINE VISUALIZATION
// ========================================

function renderFaults() {
    faultLayer.clearLayers();

    if (!faultData) return;

    L.geoJSON(faultData, {
        style: {
            color: "#dc2626",
            weight: 2.8,
            opacity: 0.85
        },

        onEachFeature: function (feature, layer) {

            const p = feature.properties;

            layer.bindPopup(`
                <div class="popup-title">
                    Aktif Fay Segmenti
                </div>

                <b>Fay adı:</b>
                ${escapeHtml(p.fault_name)}<br>

                <b>Fay türü:</b>
                ${escapeHtml(p.fault_type)}<br>

                <b>Segment uzunluğu:</b>
                ${formatNumber(p.length_km, 2)} km<br>

                <b>Kaynak ID:</b>
                ${escapeHtml(p.source_id)}

                <div class="popup-source">
                    Kaynak: ${escapeHtml(p.source)}
                </div>
            `);
        }
    }).addTo(faultLayer);
}

// ========================================
// ASSEMBLY AREA VISUALIZATION
// ========================================

function renderAssemblyAreas() {
    assemblyLayer.clearLayers();

    if (!assemblyData) return;

    L.geoJSON(assemblyData, {
        pointToLayer: function (feature, latlng) {

            return L.circleMarker(latlng, {
                radius: 8,
                color: "#ffffff",
                weight: 2,
                fillColor: "#16a34a",
                fillOpacity: 1
            });
        },

        onEachFeature: function (feature, layer) {

            const p = feature.properties;

            const wheelchairLabels = {
                yes: "Uygun",
                no: "Uygun değil",
                limited: "Sınırlı",
                unknown: "Bilinmiyor"
            };

            const accessibility =
                wheelchairLabels[p.wheelchair]
                || "Bilinmiyor";

            layer.bindPopup(`
                <div class="popup-title">
                    ${escapeHtml(p.area_name)}
                </div>

                <b>Tür:</b> Toplanma alanı<br>

                <b>Kapasite:</b>
                ${escapeHtml(p.capacity)}<br>

                <b>Engelli erişimi:</b>
                ${escapeHtml(accessibility)}<br>

                <b>Adres:</b>
                ${escapeHtml(p.address)}

                <div class="popup-source">
                    Kaynak: OpenStreetMap<br>
                    Resmi statüsü doğrulanmamıştır.
                </div>
            `);
        }
    }).addTo(assemblyLayer);
}

// ========================================
// STATISTICS
// ========================================

function renderStatistics(stats) {

    setText(
        "earthquake-count",
        formatNumber(stats.earthquake_count)
    );

    setText(
        "fault-count",
        formatNumber(stats.fault_count)
    );

    setText(
        "assembly-count",
        formatNumber(stats.assembly_area_count)
    );

    setText(
        "max-magnitude",
        formatNumber(stats.max_magnitude, 1)
    );

    setText(
        "avg-magnitude",
        formatNumber(stats.average_magnitude, 2)
    );

    setText(
        "avg-depth",
        formatNumber(stats.average_depth_km, 2)
        + " km"
    );

    setText(
        "fault-length",
        formatNumber(stats.total_fault_length_km, 2)
        + " km"
    );

    setText(
        "large-earthquakes",
        stats.earthquakes_above_5
    );
}

// ========================================
// LAYER CONTROLS
// ========================================

function bindLayerToggle(id, layer) {

    document.getElementById(id)
        .addEventListener("change", function () {

            if (this.checked) {
                map.addLayer(layer);
            } else {
                map.removeLayer(layer);
            }
        });
}

bindLayerToggle(
    "toggle-earthquakes",
    earthquakeLayer
);

bindLayerToggle(
    "toggle-faults",
    faultLayer
);

bindLayerToggle(
    "toggle-assembly",
    assemblyLayer
);

// ========================================
// MAGNITUDE FILTER
// ========================================

document.getElementById("magnitude-filter")
    .addEventListener("input", function () {

        setText(
            "magnitude-value",
            Number(this.value).toFixed(1)
        );

        renderEarthquakes();
    });

// ========================================
// COORDINATE DISPLAY
// ========================================

map.on("mousemove", function (event) {

    setText(
        "map-coordinates",
        `Enlem: ${event.latlng.lat.toFixed(5)} | ` +
        `Boylam: ${event.latlng.lng.toFixed(5)}`
    );
});

// ========================================
// LOAD ALL DISASTER DATA
// ========================================

async function initializeDashboard() {

    const status =
        document.getElementById("api-status");

    try {

        const results = await Promise.all([
            fetchData("earthquakes"),
            fetchData("faults"),
            fetchData("assembly-areas"),
            fetchData("statistics")
        ]);

        earthquakeData = results[0];
        faultData = results[1];
        assemblyData = results[2];

        renderFaults();
        renderEarthquakes();
        renderAssemblyAreas();
        renderStatistics(results[3]);

        status.textContent = "● Veri bağlantısı aktif";
        status.className = "connected";

        console.log(
            "[DISASTER] All datasets loaded successfully"
        );

    } catch (error) {

        console.error("[DISASTER]", error);

        status.textContent = "● Bağlantı hatası";
        status.className = "error";

        setText(
            "analysis-message",
            "Veriler yüklenemedi. API bağlantısını kontrol edin."
        );
    }
}

initializeDashboard();
