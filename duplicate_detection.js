/* ===================== Konum belirsizliğine dayalı tekrar kayıt tespiti =====================
   Yan etkisi olmayan fonksiyonlar: sunucu (index.js), testler (test/) ve değerlendirme betikleri
   (evaluation/) AYNI kuralı buradan kullanır.

   a = coords.accuracy (metre), d = iki kayıt arasındaki mesafe (metre).
   Not: a, W3C Geolocation 2016 metninde %95, güncel taslakta %68 güven yarıçapıdır; kural a'yı %95 kabul
   eder. Farkın etkisi: evaluation/results/detection.md                                          
   Kural:  d <= sqrt(a1² + a2²)  →  "aynı nesne olabilir"                                        */

const DEFAULTS = Object.freeze({
  fallbackM: 10,      // doğruluğu bilinmeyen kayıt varsa kullanılan sabit eşik (.env: DUPLICATE_FALLBACK_M)
  maxAccuracyM: 50    // doğruluk bundan kötüyse karar verilmez               (.env: DUPLICATE_MAX_ACCURACY_M)
});

const known = (a) => a != null && Number.isFinite(Number(a)) && Number(a) > 0;

/* Dönen status:
     'suspect'   → aynı nesne olabilir (kullanıcıya / supervisor'a sorulur)
     'uncertain' → yakın olabilir ama konumlardan biri karar vermek için fazla belirsiz
     'none'      → eşiğin dışında                                                                */
function classifyPair(distanceM, a1, a2, opts = DEFAULTS) {
  const { fallbackM, maxAccuracyM } = opts;
  const k1 = known(a1), k2 = known(a2);
  if ((k1 && a1 > maxAccuracyM) || (k2 && a2 > maxAccuracyM)) {
    const reach = Math.hypot(k1 ? a1 : fallbackM, k2 ? a2 : fallbackM);
    return { status: distanceM <= reach ? 'uncertain' : 'none', thresholdM: null };
  }
  const thresholdM = (k1 && k2) ? Math.hypot(a1, a2) : fallbackM;
  return { status: distanceM <= thresholdM ? 'suspect' : 'none', thresholdM };
}

/* Yeni kaydın çevresinde aranacak yarıçap: classifyPair'in 'suspect' diyebileceği en uzak mesafe
   (yeni konumun doğruluğu kötüyse 'uncertain' için daha geniş). */
function searchRadiusM(accuracy, opts = DEFAULTS) {
  const a = known(accuracy) ? Math.max(Number(accuracy), opts.maxAccuracyM) : opts.maxAccuracyM;
  return Math.max(Math.hypot(a, opts.maxAccuracyM), opts.fallbackM);
}

/* Aynı nesnenin ölçümlerini birleştirir: ağırlıklı ortalama, w = 1/a²; yeni doğruluk = 1/sqrt(Σw).
   Yalnızca doğruluğu bilinen GPS ölçümleri kullanılır; hiç yoksa null döner (konum değişmez). */
function combineMeasurements(measurements) {
  let sw = 0, lat = 0, lng = 0, n = 0;
  for (const m of measurements) {
    if (m.source !== 'gps' || !known(m.accuracy)) continue;
    const w = 1 / (m.accuracy * m.accuracy);
    sw += w; lat += w * m.lat; lng += w * m.lng; n++;
  }
  return n ? { lat: lat / sw, lng: lng / sw, accuracy: 1 / Math.sqrt(sw), n } : null;
}

// Yeni konumun çevresindeki aynı türden aktif kayıtlar: $1 tür, $2 boylam, $3 enlem, $4 yarıçap (metre)
const CANDIDATES_SQL = `
  SELECT e.event_id, e.description, e.photo_urls, e.created_at, e.created_by_name,
         e.location_accuracy, e.location_source,
         ST_Distance(e.geom::geography, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography) AS d
    FROM public.event e
   WHERE e.event_type = $1
     AND COALESCE(e.active, true) = true
     AND ST_DWithin(e.geom::geography, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, $4)
   ORDER BY d
   LIMIT 100`;

module.exports = { DEFAULTS, classifyPair, searchRadiusM, combineMeasurements, CANDIDATES_SQL };
