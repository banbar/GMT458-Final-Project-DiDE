// routes/offlineSync.js
// Idempotent batch synchronization endpoint for Offline-First PWA field observations.
// Uses event.client_uuid unique index so unstable mobile retries never duplicate reports.

const express = require('express');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BATCH_SIZE = 50;

function validateOfflineObservation(item) {
  if (!item || typeof item !== 'object') return { error: 'Observation must be an object' };
  const client_uuid = String(item.client_uuid || '').trim();
  if (!UUID_RE.test(client_uuid)) return { error: 'Invalid or missing client_uuid (UUID expected)' };

  const lat = parseFloat(item.latitude);
  const lng = parseFloat(item.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { error: 'Invalid latitude/longitude coordinates' };
  }

  let capturedAt = null;
  if (item.captured_at) {
    const d = new Date(item.captured_at);
    if (!Number.isNaN(d.getTime())) capturedAt = d.toISOString();
  }

  const description = item.description != null ? String(item.description).slice(0, 2000) : null;
  return {
    ok: true,
    client_uuid,
    latitude: lat,
    longitude: lng,
    event_type: item.event_type ?? null,
    description,
    direction: item.direction ?? null,
    captured_at: capturedAt,
    photo_data_url: typeof item.photo_data_url === 'string' ? item.photo_data_url : null,
    photo_urls: Array.isArray(item.photo_urls) ? item.photo_urls : null,
  };
}

function createOfflineSyncRouter({
  pool,
  requireAuth,
  normalizeDirection,
  restrictGNSS,
  saveDataUrlToUploads,
  recomputeUserStats,
  onDataChanged,
}) {
  const router = express.Router();

  async function ensureOfflineSchema() {
    try {
      await pool.query(`ALTER TABLE public.event ADD COLUMN IF NOT EXISTS client_uuid text`);
      await pool.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS event_client_uuid_uniq ON public.event (client_uuid) WHERE client_uuid IS NOT NULL`
      );
    } catch (e) {
      console.warn('[OFFLINE-SYNC] schema ensure warning:', e.message);
    }
  }

  router.post('/api/offline/sync', requireAuth, async (req, res) => {
    try {
      if (req.user.role === 'user' && req.user.solver === true) {
        return res.status(403).json({ error: 'solver_cannot_add', message: 'Solver accounts cannot submit new observations.' });
      }

      const list = Array.isArray(req.body?.observations) ? req.body.observations : null;
      if (!list || list.length === 0) {
        return res.status(400).json({ error: 'empty_batch', message: 'observations must be a non-empty array' });
      }
      if (list.length > MAX_BATCH_SIZE) {
        return res.status(400).json({ error: 'batch_too_large', message: `Maximum ${MAX_BATCH_SIZE} observations per sync batch` });
      }

      const results = [];
      let syncedCount = 0;

      for (const rawItem of list) {
        const parsed = validateOfflineObservation(rawItem);
        if (parsed.error) {
          results.push({ client_uuid: rawItem?.client_uuid || null, status: 'rejected', error: parsed.error });
          continue;
        }

        // Check idempotency first
        const existing = await pool.query(
          `SELECT event_id FROM public.event WHERE client_uuid = $1 LIMIT 1`,
          [parsed.client_uuid]
        );
        if (existing.rowCount > 0) {
          results.push({
            client_uuid: parsed.client_uuid,
            status: 'duplicate',
            event_id: existing.rows[0].event_id,
          });
          continue;
        }

        // Resolve event_type
        let eventTypeId = null;
        if (parsed.event_type !== null && parsed.event_type !== '') {
          const asNum = parseInt(parsed.event_type, 10);
          if (!Number.isNaN(asNum)) {
            const t = await pool.query(
              `SELECT event_type_id FROM public.event_type WHERE event_type_id = $1 AND COALESCE(active,true) = true`,
              [asNum]
            );
            if (!t.rowCount) {
              results.push({ client_uuid: parsed.client_uuid, status: 'rejected', error: 'Invalid event_type' });
              continue;
            }
            eventTypeId = asNum;
          } else {
            const t = await pool.query(
              `SELECT event_type_id FROM public.event_type WHERE event_type_name = $1 AND COALESCE(active,true) = true`,
              [String(parsed.event_type)]
            );
            if (!t.rowCount) {
              results.push({ client_uuid: parsed.client_uuid, status: 'rejected', error: 'Invalid event_type' });
              continue;
            }
            eventTypeId = t.rows[0].event_type_id;
          }
        }

        let photoUrls = [];
        if (parsed.photo_data_url && typeof saveDataUrlToUploads === 'function') {
          try {
            const saved = saveDataUrlToUploads(parsed.photo_data_url, 'photo');
            if (saved) photoUrls = [saved];
          } catch (e) {
            console.warn('[OFFLINE-SYNC] photo decode skipped:', e.message);
          }
        } else if (Array.isArray(parsed.photo_urls) && parsed.photo_urls.length) {
          photoUrls = parsed.photo_urls.slice(0, 1);
        }

        const dir =
          restrictGNSS && typeof normalizeDirection === 'function'
            ? normalizeDirection(parsed.direction)
            : null;

        try {
          const ins = await pool.query(
            `INSERT INTO public.event (
               latitude, longitude, event_type, description, geom,
               created_by_name, created_by_role_name, created_by_id, active,
               photo_urls, video_urls, created_at, last_agreed_date, direction, client_uuid
             )
             VALUES (
               $1, $2, $3, $4, ST_SetSRID(ST_MakePoint($2, $1), 4326),
               $5, $6, $7, true,
               $8::text, '[]', COALESCE($9::timestamptz, now()), now(), $10, $11
             )
             RETURNING event_id`,
            [
              parsed.latitude,
              parsed.longitude,
              eventTypeId,
              parsed.description,
              req.user.username,
              req.user.role,
              req.user.id,
              JSON.stringify(photoUrls),
              parsed.captured_at,
              dir,
              parsed.client_uuid,
            ]
          );
          syncedCount++;
          results.push({
            client_uuid: parsed.client_uuid,
            status: 'synced',
            event_id: ins.rows[0].event_id,
            photo_urls: photoUrls,
          });
        } catch (err) {
          if (err && err.code === '23505') {
            const dup = await pool.query(`SELECT event_id FROM public.event WHERE client_uuid = $1 LIMIT 1`, [parsed.client_uuid]);
            results.push({
              client_uuid: parsed.client_uuid,
              status: 'duplicate',
              event_id: dup.rows[0]?.event_id || null,
            });
          } else {
            results.push({ client_uuid: parsed.client_uuid, status: 'rejected', error: err.message || 'Database error' });
          }
        }
      }

      if (syncedCount > 0) {
        if (typeof recomputeUserStats === 'function') {
          try { await recomputeUserStats(req.user.id); } catch {}
        }
        if (typeof onDataChanged === 'function') {
          try { onDataChanged(); } catch {}
        }
      }

      return res.json({
        ok: true,
        synced: syncedCount,
        total: list.length,
        results,
      });
    } catch (e) {
      console.error('[OFFLINE-SYNC] fatal error:', e.message);
      return res.status(500).json({ error: 'sync_failed', message: 'Offline synchronization failed' });
    }
  });

  return { router, ensureOfflineSchema };
}

module.exports = {
  createOfflineSyncRouter,
  validateOfflineObservation,
  MAX_BATCH_SIZE,
};
