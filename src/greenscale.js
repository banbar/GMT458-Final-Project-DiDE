'use strict';

/**
 * DiDe-GreenScale (v2) — Multi-Ecosystem Gamification & Spatial Discovery Engine
 * ------------------------------------------------------------------------------
 * Designed around:
 *  1. 4-Stage Progressive Characters (5-badge minimum unlock gate per stage)
 *  2. 5 Everyday Ecosystem Badges with street-level examples
 *  3. Positive Observations ("İyi İzler") with 5-item bonus score
 *  4. Inverse-Density Multiplier Hexagonal Grid (Red=1x, Yellow=2x, Light-Green=3x)
 *  5. Avatar Exploration Circle (PostGIS ST_DWithin) & 100m Duplicate Warning
 *  6. PostGIS GiST Spatial Indexing for fast spatial queries (benchmarked with JMeter)
 */

const ECOSYSTEM_BADGES = [
  {
    id: 'water',
    name: 'Su & Akıntı İzi',
    icon: '💧',
    examples: [
      'Taşmış rögar',
      'Yamuk yolda veya kaldırım göçüğünde birikmiş su',
      'Binalardan doğrudan yola verilmiş akıntı',
      'Kirli göl / dere veya boşa akan patlak boru',
    ],
  },
  {
    id: 'green',
    name: 'Yeşil & Canlı Alan',
    icon: '🌿',
    examples: [
      'Zarar görmüş veya kurumuş ağaç',
      'Betonla sıkıştırılmış ağaç dibi',
      'Bakımsız park veya çim alan',
      'Sokak canlıları için su / gölge eksikliği',
    ],
  },
  {
    id: 'clean',
    name: 'Sokak & Toprak Temizliği',
    icon: '♻️',
    examples: [
      'Taşmış çöp konteyneri',
      'Yol kenarına veya boş arsaya dökülmüş moloz / atık',
      'Geri dönüşüm kutusu eksikliği',
      'Yoğun plastik / sigara izmariti birikimi',
    ],
  },
  {
    id: 'air',
    name: 'Temiz Hava & Koku',
    icon: '💨',
    examples: [
      'Rahatsız edici rögar veya çöp kokusu',
      'Yoğun baca / egzoz dumanı',
      'Açıkta yakılan atık',
      'Yoğun inşaat tozu bulutu',
    ],
  },
  {
    id: 'cool',
    name: 'Gölge & Serin Kent',
    icon: '☀️',
    examples: [
      'Gölgesiz ve kavurucu otobüs durağı / meydan',
      'Tamamen asfalt / beton ağaçsız sokak',
      'Çalışmayan su sebili',
      'Güneş altında bunaltan açık alan',
    ],
  },
];

const POSITIVE_EXAMPLES = [
  '🐱 Bakımlı kedi evi ve mama noktası',
  '🐦 Ağaçlara yerleştirilmiş kuş yuvası',
  '🌳 Temiz ve bakımlı ortak park / yaşam alanı',
  '🛣️ Minimum 500 m – 1.000 m temiz yürüyüş / bisiklet yolu',
];

const CHARACTER_STAGES = [
  {
    stage: 1,
    id: 'dunyaya-gelis',
    name: 'Dünyaya Geliş',
    requiredBadges: 0,
    perk: 'Temel harita avatarı ve 500 m keşif çemberi',
    futurePartnerPerk: 'Gelecek İş Birliği: Başlangıç Eko-Üyesi',
  },
  {
    stage: 2,
    id: 'dogaya-ilk-adim',
    name: 'Doğaya İlk Adım',
    requiredBadges: 5,
    perk: 'Yaprak çerçeveli detaylı avatar + 5-rozet ustalık rozeti',
    futurePartnerPerk: 'Gelecek İş Birliği: %5 Eko-Kafe / İşletme İndirimi (Benden modeli)',
  },
  {
    stage: 3,
    id: 'doganin-parcasi-olma',
    name: 'Doğanın Parçası Olma',
    requiredBadges: 10,
    perk: 'Zenginleştirilmiş doğa aksesuarları + parlayan harita aurası',
    futurePartnerPerk: 'Gelecek İş Birliği: %10 Yeşil Marka & Toplu Taşıma Ödülü',
  },
  {
    stage: 4,
    id: 'dogayi-olusturma',
    name: 'Doğayı Oluşturma',
    requiredBadges: 15,
    perk: 'Efsanevi detaylı karakter + tam ekolojik denge vitrini',
    futurePartnerPerk: 'Gelecek İş Birliği: Üst Kademe Eko-İndirim & Fidan Bağış Hakkı',
  },
];

/**
 * Inverse-Density Multiplier Rule:
 *  - Dense / Red zone (many reports already)  -> 1x
 *  - Medium / Yellow zone                     -> 2x
 *  - Sparse / Light-Green zone (under-mapped) -> 3x (encourages spatial spreading)
 */
function getMultiplierForCount(count) {
  if (count >= 18) {
    return { multiplier: 1, zone: 'red', label: 'Yoğun Bölge (1×)' };
  }
  if (count >= 6) {
    return { multiplier: 2, zone: 'yellow', label: 'Orta Yoğunluk (2×)' };
  }
  return { multiplier: 3, zone: 'light-green', label: 'Keşif Bölgesi (3× Bonus!)' };
}

/**
 * Positive Observations Bonus Rule:
 * Every 5 positive observations ("İyi İzler") awards +50 bonus points to the overall score.
 */
function computePositiveBonus(positiveCount) {
  const safeCount = Math.max(0, Number(positiveCount) || 0);
  const completedSets = Math.floor(safeCount / 5);
  return {
    positiveCount: safeCount,
    completedSets,
    nextSetProgress: safeCount % 5,
    bonusPoints: completedSets * 50,
  };
}

/**
 * 5-Badge Minimum Gate Rule:
 * Each subsequent character stage unlocks strictly after completing at least 5 badges.
 */
function getCharacterStages(completedBadges) {
  const badges = Math.max(0, Number(completedBadges) || 0);
  return CHARACTER_STAGES.map((c) => ({
    ...c,
    unlocked: badges >= c.requiredBadges,
    badgesRemaining: Math.max(0, c.requiredBadges - badges),
  }));
}

async function ensureGreenScaleIndexes(pool) {
  const fs = require('fs');
  const path = require('path');
  const client = await pool.connect();
  try {
    // Zero-touch cloud bootstrap (e.g. fresh Render PostgreSQL):
    // If core table public.event does not exist yet, run initial schema + demo seed automatically.
    const tblCheck = await client.query(`SELECT to_regclass('public.event') AS tbl`);
    if (!tblCheck.rows[0]?.tbl) {
      console.log('[EcoDiDeloji] Fresh database detected — bootstrapping schema & demo dataset...');
      const sqlDir = path.join(__dirname, '..', 'docs', 'initial_setup');
      const schemaSql = fs.readFileSync(path.join(sqlDir, '1_database_tables.sql'), 'utf8');
      await client.query(schemaSql);
      const seedPath = path.join(sqlDir, '3_seed_demo_data.sql');
      if (fs.existsSync(seedPath)) {
        const seedSql = fs.readFileSync(seedPath, 'utf8');
        await client.query(seedSql);
      }
      console.log('[EcoDiDeloji] Schema & demo dataset bootstrapped successfully.');
    }

    await client.query(`
      UPDATE public.event
      SET geom = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
      WHERE geom IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL
    `);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_event_geom_gist ON public.event USING GIST (geom)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_event_geog_gist ON public.event USING GIST ((geom::geography))`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_event_active_type_id ON public.event (active, event_type, event_id DESC) WHERE active = true`);
    console.log('[EcoDiDeloji] PostGIS GiST & composite indexes verified.');
  } catch (err) {
    console.warn('[EcoDiDeloji] DB bootstrap/index warning:', err.message);
  } finally {
    client.release();
  }
}

function buildHexPolygon(centerLng, centerLat, radiusDegLng, radiusDegLat) {
  const coords = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i + 30);
    coords.push([
      Number((centerLng + radiusDegLng * Math.cos(angle)).toFixed(6)),
      Number((centerLat + radiusDegLat * Math.sin(angle)).toFixed(6)),
    ]);
  }
  coords.push(coords[0]);
  return coords;
}

function registerGreenScaleRoutes(app, pool) {
  // 1) Healthcheck + PostGIS GiST Index Status
  app.get('/api/health', async (_req, res) => {
    const t0 = process.hrtime.bigint();
    try {
      const r = await pool.query(`
        SELECT
          1 AS ok,
          EXISTS (
            SELECT 1 FROM pg_indexes
            WHERE schemaname = 'public' AND tablename = 'event' AND indexname = 'idx_event_geom_gist'
          ) AS has_gist_index
      `);
      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      res.json({
        status: 'ok',
        service: 'DiDe-GreenScale-v2',
        db: 'connected',
        spatialIndex: Boolean(r.rows[0]?.has_gist_index),
        dbLatencyMs: Number(ms.toFixed(2)),
        uptimeSec: Math.round(process.uptime()),
      });
    } catch (err) {
      res.status(503).json({ status: 'degraded', db: 'error', error: err.message });
    }
  });

  // 2) Avatar Exploration Circle (PostGIS ST_DWithin) + 100m Duplicate Warning + 1x/2x/3x Multiplier
  //    This is the primary PostGIS spatial query benchmarked with JMeter (GiST OFF vs ON).
  app.get('/api/eco/explore', async (req, res) => {
    const t0 = process.hrtime.bigint();
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const radius = Math.min(Math.max(parseFloat(req.query.radius) || 500, 100), 3000);

    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'invalid_coordinates', message: 'Valid lat and lng are required.' });
    }

    try {
      const [circleRes, dupRes] = await Promise.all([
        pool.query(
          `
          SELECT
            COUNT(*)::int AS events_in_circle,
            COUNT(DISTINCT o.event_type)::int AS distinct_categories
          FROM public.event o
          WHERE COALESCE(o.active, true) = true
            AND o.geom IS NOT NULL
            AND ST_DWithin(
              o.geom::geography,
              ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
              $3
            )
          `,
          [lng, lat, radius]
        ),
        pool.query(
          `
          SELECT
            o.event_id,
            COALESCE(l.event_type_name, 'Gözlem') AS category,
            o.description,
            ROUND(ST_Distance(
              o.geom::geography,
              ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
            )::numeric, 1) AS distance_m
          FROM public.event o
          LEFT JOIN public.event_type l ON l.event_type_id = o.event_type
          WHERE COALESCE(o.active, true) = true
            AND o.geom IS NOT NULL
            AND ST_DWithin(
              o.geom::geography,
              ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
              100
            )
          ORDER BY distance_m ASC
          LIMIT 5
          `,
          [lng, lat]
        ),
      ]);

      const countInCircle = circleRes.rows[0]?.events_in_circle || 0;
      const mult = getMultiplierForCount(countInCircle);
      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      res.set('X-Query-Time-Ms', ms.toFixed(2));

      return res.json({
        center: { lat, lng },
        radiusMeters: radius,
        eventsInCircle: countInCircle,
        distinctCategories: circleRes.rows[0]?.distinct_categories || 0,
        ...mult,
        hasDuplicateWarning: dupRes.rows.length > 0,
        nearbyWithin100m: dupRes.rows,
        queryTimeMs: Number(ms.toFixed(2)),
      });
    } catch (err) {
      console.error('[DiDe-Eco v2] GET /api/eco/explore error:', err);
      return res.status(500).json({ error: 'explore_failed', message: err.message });
    }
  });

  // 3) Fixed-Scale Global-Lattice Hexagonal Multiplier Grid (Bal Peteği: Red=1x, Yellow=2x, Light-Green=3x)
  //    Hexagon size & coordinates stay strictly FIXED regardless of zoom or pan!
  app.get('/api/eco/grid', async (req, res) => {
    const t0 = process.hrtime.bigint();
    const centerLat = parseFloat(req.query.lat) || parseFloat(process.env.MAP_INITIAL_LAT) || 39.8656;
    const centerLng = parseFloat(req.query.lng) || parseFloat(process.env.MAP_INITIAL_LNG) || 32.7339;

    const minLatParam = parseFloat(req.query.minLat);
    const maxLatParam = parseFloat(req.query.maxLat);
    const minLngParam = parseFloat(req.query.minLng);
    const maxLngParam = parseFloat(req.query.maxLng);

    const hasBounds = ![minLatParam, maxLatParam, minLngParam, maxLngParam].some(Number.isNaN)
      && maxLatParam > minLatParam && maxLngParam > minLngParam;

    // FIXED real-world hexagon dimensions (~950 m radius at Ankara latitude)
    const hexLatR = 0.0085;
    const hexLngR = 0.0110;
    const stepLat = hexLatR * 1.5;
    const stepLng = hexLngR * Math.sqrt(3);

    const rawMinLat = hasBounds ? minLatParam : centerLat - 0.08;
    const rawMaxLat = hasBounds ? maxLatParam : centerLat + 0.08;
    const rawMinLng = hasBounds ? minLngParam : centerLng - 0.12;
    const rawMaxLng = hasBounds ? maxLngParam : centerLng + 0.12;

    // Snap rows & cols to a FIXED geographic lattice so cells never shift or resize on zoom/pan
    let rowStart = Math.floor(rawMinLat / stepLat) - 1;
    let rowEnd = Math.ceil(rawMaxLat / stepLat) + 1;
    let colStart = Math.floor(rawMinLng / stepLng) - 1;
    let colEnd = Math.ceil(rawMaxLng / stepLng) + 1;

    // Guard maximum cell count if zoomed far out (keeps fixed cell size centered on view)
    const maxSpan = 20;
    if (rowEnd - rowStart > maxSpan) {
      const midR = Math.round(centerLat / stepLat);
      rowStart = midR - Math.floor(maxSpan / 2);
      rowEnd = midR + Math.floor(maxSpan / 2);
    }
    if (colEnd - colStart > maxSpan) {
      const midC = Math.round(centerLng / stepLng);
      colStart = midC - Math.floor(maxSpan / 2);
      colEnd = midC + Math.floor(maxSpan / 2);
    }

    const qMinLat = rowStart * stepLat - hexLatR;
    const qMaxLat = rowEnd * stepLat + hexLatR;
    const qMinLng = colStart * stepLng - hexLngR * 2;
    const qMaxLng = colEnd * stepLng + hexLngR * 2;

    try {
      const evRes = await pool.query(
        `
        SELECT o.latitude, o.longitude, o.event_type
        FROM public.event o
        WHERE COALESCE(o.active, true) = true
          AND o.geom IS NOT NULL
          AND o.geom && ST_MakeEnvelope($1, $2, $3, $4, 4326)
        `,
        [qMinLng, qMinLat, qMaxLng, qMaxLat]
      );

      const pts = evRes.rows;
      const features = [];
      let id = 1;

      for (let r = rowStart; r <= rowEnd; r++) {
        const hLat = r * stepLat;
        const offsetLng = (Math.abs(r) % 2 === 1) ? stepLng * 0.5 : 0;
        for (let c = colStart; c <= colEnd; c++) {
          const hLng = c * stepLng + offsetLng;
          let count = 0;
          const cats = new Set();
          for (const p of pts) {
            const dLat = (p.latitude - hLat) / hexLatR;
            const dLng = (p.longitude - hLng) / hexLngR;
            if (dLat * dLat + dLng * dLng <= 0.90) {
              count += 1;
              if (p.event_type) cats.add(p.event_type);
            }
          }

          const mult = getMultiplierForCount(count);
          features.push({
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [buildHexPolygon(hLng, hLat, hexLngR, hexLatR)],
            },
            properties: {
              hex_id: id++,
              count,
              distinct_categories: cats.size,
              multiplier: mult.multiplier,
              zone: mult.zone,
              label: mult.label,
              center_lat: Number(hLat.toFixed(5)),
              center_lng: Number(hLng.toFixed(5)),
            },
          });
        }
      }

      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      res.set('X-Query-Time-Ms', ms.toFixed(2));
      return res.json({
        type: 'FeatureCollection',
        meta: { hexCount: features.length, fixedRadiusMeters: 950, queryTimeMs: Number(ms.toFixed(2)) },
        features,
      });
    } catch (err) {
      console.error('[DiDe-Eco v2] GET /api/eco/grid error:', err);
      return res.status(500).json({ error: 'grid_failed', message: err.message });
    }
  });

  // 4) Eco-Balance Score, 4-Stage Characters (5-Badge Gate), 5 Everyday Badges & Positive Bonus
  app.get('/api/eco/profile', async (req, res) => {
    const t0 = process.hrtime.bigint();
    try {
      const [totalsRes, catRes, heatRes] = await Promise.all([
        pool.query(`
          SELECT
            COUNT(*)::int AS total_events,
            COUNT(*) FILTER (WHERE l.event_type_name = 'İyi İz (Doğa Dostu Örnek)')::int AS positive_events,
            COUNT(DISTINCT o.event_type)::int AS active_categories
          FROM public.event o
          LEFT JOIN public.event_type l ON l.event_type_id = o.event_type
          WHERE COALESCE(o.active, true) = true
        `),
        pool.query(`
          SELECT
            COALESCE(l.event_type_name, 'Diğer') AS category,
            COUNT(*)::int AS count
          FROM public.event o
          LEFT JOIN public.event_type l ON l.event_type_id = o.event_type
          WHERE COALESCE(o.active, true) = true
          GROUP BY COALESCE(l.event_type_name, 'Diğer')
          ORDER BY count DESC
        `),
        pool.query(`
          SELECT o.latitude, o.longitude
          FROM public.event o
          WHERE COALESCE(o.active, true) = true
            AND o.latitude IS NOT NULL AND o.longitude IS NOT NULL
          ORDER BY o.event_id DESC
          LIMIT 1200
        `),
      ]);

      const t = totalsRes.rows[0] || { total_events: 0, positive_events: 0, active_categories: 0 };
      const catCounts = new Map(catRes.rows.map((r) => [r.category, Number(r.count)]));

      // Compute badge progress for the 5 everyday ecosystem categories
      const badges = ECOSYSTEM_BADGES.map((b) => {
        const count = catCounts.get(b.name) || 0;
        return {
          ...b,
          count,
          completed: count > 0,
        };
      });

      const completedEcosystemBadges = badges.filter((b) => b.completed).length;
      const positiveBonus = computePositiveBonus(t.positive_events);

      // Allow optional ?demoBadges=0..15 for live instructor/peer testing of the 5-badge unlock gate
      const effectiveBadges = req.query.demoBadges !== undefined
        ? Math.min(20, Math.max(0, parseInt(req.query.demoBadges, 10) || 0))
        : completedEcosystemBadges;

      // Ecological Balance Score (0-100): combines 5-ecosystem coverage + positive observations bonus
      const ecosystemCoverageScore = Math.round((completedEcosystemBadges / 5) * 70);
      const positiveScoreBoost = Math.min(30, Math.round((positiveBonus.completedSets / 10) * 30));
      const ecoBalanceScore = Math.min(100, ecosystemCoverageScore + positiveScoreBoost);

      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      res.set('X-Query-Time-Ms', ms.toFixed(2));

      return res.json({
        ecoBalanceScore,
        totalEvents: t.total_events,
        completedBadges: effectiveBadges,
        characters: getCharacterStages(effectiveBadges),
        badges,
        positiveBonus,
        positiveExamples: POSITIVE_EXAMPLES,
        heatmapPoints: heatRes.rows.map((r) => [Number(r.latitude), Number(r.longitude), 0.7]),
        queryTimeMs: Number(ms.toFixed(2)),
      });
    } catch (err) {
      console.error('[DiDe-Eco v2] GET /api/eco/profile error:', err);
      return res.status(500).json({ error: 'profile_failed', message: err.message });
    }
  });
}

module.exports = {
  ECOSYSTEM_BADGES,
  POSITIVE_EXAMPLES,
  CHARACTER_STAGES,
  getMultiplierForCount,
  computePositiveBonus,
  getCharacterStages,
  ensureGreenScaleIndexes,
  registerGreenScaleRoutes,
};
