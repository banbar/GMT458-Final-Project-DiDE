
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
        renderMagnitudeChart();
        renderYearlyChart();
        renderAccessibilityChart(null);
        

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

// ========================================
// DYNAMIC LOCATION ANALYSIS
// ========================================

const locationButton =
    document.getElementById("select-location");

const analysisLayer = L.layerGroup().addTo(map);

let selectingLocation = false;
let analysisRequestId = 0;

locationButton.disabled = false;

locationButton.addEventListener("click", function () {

    selectingLocation = !selectingLocation;

    map.getContainer().style.cursor =
        selectingLocation ? "crosshair" : "";

    locationButton.textContent =
        selectingLocation ? "Seçimi İptal Et" : "Konum Seç";

    setText(
        "analysis-message",
        selectingLocation
            ? "Analiz etmek istediğiniz konuma tıklayın."
            : "Haritadan bir konum seçebilirsiniz."
    );
});

map.on("click", async function (event) {

    if (!selectingLocation) return;

    selectingLocation = false;

    const requestId = ++analysisRequestId;

    const lat = event.latlng.lat;
    const lon = event.latlng.lng;

    map.getContainer().style.cursor = "";
    locationButton.textContent = "Yeni Konum Seç";

    analysisLayer.clearLayers();
    walkingRouteLayer.clearLayers();
    renderAccessibilityChart(null);

    document.getElementById(
        "analysis-results"
    ).innerHTML = "";

    L.circleMarker([lat, lon], {
        radius: 9,
        color: "#ffffff",
        weight: 3,
        fillColor: "#2563eb",
        fillOpacity: 1
    })
    .bindTooltip("Seçilen konum")
    .addTo(analysisLayer);

    setText(
        "analysis-message",
        "Mekânsal analiz hesaplanıyor..."
    );

    try {

        const data = await fetchData(
            `location-analysis?lat=${lat}&lon=${lon}`
        );

        if (requestId !== analysisRequestId) return;

        renderLocationAnalysis(data);
        await loadWalkingAccessibility(
    lat, lon, requestId
);

    } catch (error) {

        if (requestId !== analysisRequestId) return;

        console.error("[LOCATION ANALYSIS]", error);

        setText(
            "analysis-message",
            "Analiz yapılamadı. Çalışma bölgesi içinde bir konum seçin."
        );
    }
});

function renderLocationAnalysis(data) {

    const fault = data.nearest_fault;
    const assembly = data.nearest_assembly;
    const earthquakes = data.earthquake_summary;
    const areas = data.assembly_summary;

    const lat = data.location.latitude;
    const lon = data.location.longitude;

    setText(
        "analysis-message",
        "Mekânsal analiz tamamlandı."
    );

    const faultTypes = {
        "Sinistral": "Sol yanal",
        "Dextral": "Sağ yanal",
        "Normal": "Normal fay",
        "Sinistral-Normal": "Sol yanal-normal",
        "Dextral-Normal": "Sağ yanal-normal",
        "Sinistral-Reverse": "Sol yanal-ters"
    };

    document.getElementById(
        "analysis-results"
    ).innerHTML = `

        <div class="selected-coordinates">
            ${lat.toFixed(5)}° N |
            ${lon.toFixed(5)}° E
        </div>

        <div class="analysis-card fault-result">
            <h3>En Yakın Fay Segmenti</h3>

            <strong class="result-value">
                ${fault
                    ? formatNumber(fault.distance_m / 1000, 2) + " km"
                    : "--"}
            </strong>

            <p>
                ${escapeHtml(
                    fault
                        ? faultTypes[fault.fault_type]
                            || fault.fault_type
                        : "Kayıt bulunamadı"
                )}
            </p>
        </div>

        <div class="analysis-card assembly-result">
            <h3>En Yakın Toplanma Alanı</h3>

            <strong class="result-value">
                ${assembly
                    ? formatNumber(assembly.distance_m, 2) + " m"
                    : "--"}
            </strong>

            <p>
                ${escapeHtml(
                    assembly?.area_name || "Kayıt bulunamadı"
                )}
            </p>

            <small>Kuş uçuşu mesafe</small>
        </div>

        <div class="analysis-card earthquake-result">

            <h3>Çevredeki Deprem Kayıtları</h3>

            <div class="detail-row">
                <span>10 km içinde</span>
                <strong>${earthquakes.within_10km}</strong>
            </div>

            <div class="detail-row">
                <span>25 km içinde</span>
                <strong>${earthquakes.within_25km}</strong>
            </div>

            <div class="detail-row">
                <span>50 km içinde</span>
                <strong>${earthquakes.within_50km}</strong>
            </div>

            <div class="detail-row">
                <span>Maks. büyüklük (50 km)</span>
                <strong>
                    ${formatNumber(
                        earthquakes.max_magnitude_50km, 1
                    )}
                </strong>
            </div>

        </div>

        <div class="analysis-card">

            <h3>Toplanma Alanı Yakınlığı</h3>

            <div class="detail-row">
                <span>500 m içinde</span>
                <strong>${areas.within_500m}</strong>
            </div>

            <div class="detail-row">
                <span>1 km içinde</span>
                <strong>${areas.within_1000m}</strong>
            </div>

            <div class="detail-row">
                <span>2 km içinde</span>
                <strong>${areas.within_2000m}</strong>
            </div>

        </div>

        <p class="analysis-warning">
            Sonuçlar mevcut veri setlerine dayalı yakınlık
            göstergeleridir. Resmi afet risk değerlendirmesi
            veya güvenlik garantisi değildir.
        </p>
    `;

    // Draw proximity buffers

    [500, 1000, 2000].forEach(radius => {

        L.circle([lat, lon], {
            radius: radius,
            color: "#2563eb",
            weight: 1.5,
            dashArray: "5 5",
            fillOpacity: 0.025,
            interactive: false
        }).addTo(analysisLayer);
    });

    // Draw straight-line connection

    if (assembly) {

        const target = [
            assembly.latitude,
            assembly.longitude
        ];

        L.polyline([
            [lat, lon],
            target
        ], {
            color: "#16a34a",
            weight: 3,
            dashArray: "8 6"
        })
        .bindTooltip("Kuş uçuşu bağlantı")
        .addTo(analysisLayer);

        L.circleMarker(target, {
            radius: 11,
            color: "#15803d",
            weight: 3,
            fillColor: "#86efac",
            fillOpacity: 0.7
        })
        .bindTooltip("En yakın kayıtlı toplanma alanı")
        .addTo(analysisLayer);
    }
}

// ========================================
// DYNAMIC WALKING ACCESSIBILITY
// ========================================

const walkingRouteLayer =
    L.layerGroup().addTo(map);

async function loadWalkingAccessibility(
    lat, lon, requestId
) {

    walkingRouteLayer.clearLayers();

    const panel = document.createElement("div");

    panel.className =
        "analysis-card accessibility-result";

    panel.innerHTML = `
        <h3>Yürüyüş Erişilebilirliği</h3>
        <p>OSRM rotası hesaplanıyor...</p>
    `;

    document.getElementById(
        "analysis-results"
    ).appendChild(panel);

    try {

        const data = await fetchData(
            `accessibility?lat=${lat}&lon=${lon}`
        );

        if (requestId !== analysisRequestId) return;

        if (data.status !== "success") {

            panel.innerHTML = `
                <h3>Yürüyüş Erişilebilirliği</h3>
                <p>Uygun rota hesaplanamadı.</p>
                <small>
                    Yol ağı veya kayıtlı toplanma
                    alanı kapsamı yetersiz olabilir.
                </small>
            `;

            return;
        }

        const best = data.fastest_assembly;
        renderAccessibilityChart(data.accessibility_summary);
        const summary = data.accessibility_summary;
        const quality = data.routing_quality;

        const ranking = data.top_3_areas.map(
            (area, index) => `
                <div class="ranking-item">
                    <span>
                        ${index + 1}.
                        ${escapeHtml(area.area_name)}
                    </span>
                    <strong>
                        ${formatNumber(
                            area.duration_min, 2
                        )} dk
                    </strong>
                </div>
            `
        ).join("");

        panel.innerHTML = `

            <h3>En Hızlı Yürüyüş Rotası</h3>

            <strong class="result-value">
                ${formatNumber(
                    best.duration_min, 2
                )} dk
            </strong>

            <p>
                ${escapeHtml(best.area_name)}
            </p>

            <div class="detail-row">
                <span>Yürüyüş mesafesi</span>
                <strong>
                    ${formatNumber(
                        best.distance_m / 1000, 2
                    )} km
                </strong>
            </div>

            <div class="detail-row">
                <span>Ulaşılabilen kayıtlı alan</span>
                <strong>
                    ${data.reachable_areas}/${data.total_areas}
                </strong>
            </div>

            <div class="detail-row">
                <span>Başlangıç-yol bağlantısı</span>
                <strong>
                    ${formatNumber(
                        quality.start_snap_m, 2
                    )} m
                </strong>
            </div>

            <div class="detail-row">
                <span>Hedef-yol bağlantısı</span>
                <strong>
                    ${formatNumber(
                        quality.end_snap_m, 2
                    )} m
                </strong>
            </div>

            <h3 class="accessibility-heading">
                Zamansal Erişilebilirlik
            </h3>

            <div class="detail-row">
                <span>5 dakika içinde</span>
                <strong>${summary.within_5min}</strong>
            </div>

            <div class="detail-row">
                <span>10 dakika içinde</span>
                <strong>${summary.within_10min}</strong>
            </div>

            <div class="detail-row">
                <span>15 dakika içinde</span>
                <strong>${summary.within_15min}</strong>
            </div>

            <div class="detail-row">
                <span>20 dakika içinde</span>
                <strong>${summary.within_20min}</strong>
            </div>

            <div class="detail-row">
                <span>30 dakika içinde</span>
                <strong>${summary.within_30min}</strong>
            </div>

            <h3 class="accessibility-heading">
                En Hızlı 3 Alan
            </h3>

            ${ranking}

            <button
                type="button"
                id="zoom-walking-route"
                class="route-button">
                Rotaya Yakınlaş
            </button>

            <p class="analysis-warning">
                OSRM normal yol ağı koşullarını kullanır.
                Yol hasarı, giriş engelleri ve afet
                sonrası koşullar doğrulanmamıştır.
                Bu rota güvenli tahliye garantisi değildir.
            </p>
        `;

        // Draw route outline

        L.geoJSON(data.route, {
            style: {
                color: "#ffffff",
                weight: 8,
                opacity: 0.95
            },
            interactive: false
        }).addTo(walkingRouteLayer);

        // Draw walking route

        const routeGeometry = L.geoJSON(
            data.route,
            {
                style: {
                    color: "#7c3aed",
                    weight: 5,
                    opacity: 0.95
                }
            }
        ).addTo(walkingRouteLayer);

        routeGeometry.bindTooltip(
            `Yürüyüş: ${formatNumber(
                best.duration_min, 2
            )} dk`
        );

        // Mark the selected destination

        L.circleMarker(
            [best.latitude, best.longitude],
            {
                radius: 11,
                color: "#7c3aed",
                weight: 3,
                fillColor: "#c4b5fd",
                fillOpacity: 1
            }
        )
        .bindTooltip("En hızlı ulaşılabilen kayıtlı alan")
        .addTo(walkingRouteLayer);

        document.getElementById(
            "zoom-walking-route"
        ).addEventListener("click", function () {

            map.fitBounds(
                routeGeometry.getBounds(),
                {
                    paddingTopLeft: [30, 30],
                    paddingBottomRight: [340, 30],
                    maxZoom: 16
                }
            );
        });

    } catch (error) {

        if (requestId !== analysisRequestId) return;

        console.error("[WALKING ACCESSIBILITY]", error);

        panel.innerHTML = `
            <h3>Yürüyüş Erişilebilirliği</h3>
            <p>OSRM servisine erişilemedi.</p>
            <small>
                Mekânsal yakınlık analizi kullanılabilir.
            </small>
        `;
    }
}

// ========================================
// ANALYTICAL CHARTS
// ========================================

let magnitudeChart = null;
let yearlyChart = null;
let accessibilityChart = null;

function createChart(
    canvasId,
    type,
    labels,
    values,
    datasetLabel,
    colors
) {

    const canvas = document.getElementById(canvasId);

    return new Chart(canvas, {

        type: type,

        data: {
            labels: labels,
            datasets: [{
                label: datasetLabel,
                data: values,
                backgroundColor: colors,
                borderColor: colors,
                borderWidth: 1,
                borderRadius: 5,
                tension: 0.3,
                fill: false
            }]
        },

        options: {

            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    display: false
                }
            },

            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    },
                    grid: {
                        color: "#e2e8f0"
                    }
                },

                x: {
                    grid: {
                        display: false
                    }
                }
            }
        }
    });
}


// EARTHQUAKE MAGNITUDE DISTRIBUTION

function renderMagnitudeChart() {

    const counts = [0, 0, 0, 0, 0];

    earthquakeData.features.forEach(feature => {

        const raw = feature.properties.magnitude;

        if (raw == null) return;

        const magnitude = Number(raw);

        if (!Number.isFinite(magnitude)) return;

        if (magnitude < 2.5) return;

        if (magnitude < 3) counts[0]++;
        else if (magnitude < 4) counts[1]++;
        else if (magnitude < 5) counts[2]++;
        else if (magnitude < 6) counts[3]++;
        else counts[4]++;
    });

    if (magnitudeChart) {
        magnitudeChart.destroy();
    }

    magnitudeChart = createChart(

        "magnitude-chart",

        "bar",

        [
            "2,5–2,9",
            "3–3,9",
            "4–4,9",
            "5–5,9",
            "6+"
        ],

        counts,

        "Deprem sayısı",

        [
            "#facc15",
            "#eab308",
            "#f97316",
            "#dc2626",
            "#991b1b"
        ]
    );
}


// YEARLY EARTHQUAKE DISTRIBUTION

function renderYearlyChart() {

    const years = Array.from(
        { length: 27 },
        (_, index) => 2000 + index
    );

    const counts = years.map(() => 0);

    earthquakeData.features.forEach(feature => {

        const raw = feature.properties.event_time;

        if (!raw) return;

        const date = new Date(raw);

        if (Number.isNaN(date.getTime())) return;

        const year = date.getUTCFullYear();

        const index = years.indexOf(year);

        if (index !== -1) {
            counts[index]++;
        }
    });

    if (yearlyChart) {
        yearlyChart.destroy();
    }

    yearlyChart = createChart(

        "yearly-chart",

        "line",

        years,

        counts,

        "Deprem sayısı",

        "#2563eb"
    );
}


// WALKING ACCESSIBILITY DISTRIBUTION

function renderAccessibilityChart(summary) {

    if (accessibilityChart) {
        accessibilityChart.destroy();
    }

    const values = summary
        ? [
            summary.within_5min,
            summary.within_10min,
            summary.within_15min,
            summary.within_20min,
            summary.within_30min
        ]
        : [null, null, null, null, null];

    accessibilityChart = createChart(

        "accessibility-chart",

        "bar",

        [
            "5 dk",
            "10 dk",
            "15 dk",
            "20 dk",
            "30 dk"
        ],

        values,

        "Toplanma alanı sayısı",

        "#7c3aed"
    );

    setText(
        "accessibility-chart-message",
        summary
            ? "Seçilen konuma göre kümülatif erişilebilirlik"
            : "Haritadan bir konum seçiniz."
    );
}

