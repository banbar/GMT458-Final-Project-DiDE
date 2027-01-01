'use strict';

/**
 * Lightweight hardened HTTP target server for running Apache JMeter in CI
 * against the real Helmet + Rate-Limit middleware stack without requiring a live PostgreSQL instance.
 */
const express = require('express');
const { createHelmetMiddleware, createRateLimiters } = require('../security/hardening');

const PORT = parseInt(process.env.PORT, 10) || 3099;
process.env.RATE_LIMIT_API_MAX = '100000';

const app = express();
app.disable('x-powered-by');
app.use(createHelmetMiddleware());
const { apiLimiter } = createRateLimiters();
app.use('/api/', apiLimiter);

app.get('/', (_req, res) => res.type('text/html').send('<!doctype html><html><body>DiDE Hardened</body></html>'));
app.get('/health', (_req, res) => res.type('text/plain').send('OK'));
app.get('/api/config', (_req, res) => res.json({ ok: true, defaultLang: 'TR', openData: true }));
app.get('/api/public/event_types', (_req, res) => res.json({ ok: true, types: [{ id: 1, name: 'Waste', public_: true }] }));
app.get('/api/events_all', (_req, res) => res.json({ ok: true, events: [{ event_id: 1, lat: 39.865, lng: 32.733 }] }));

app.listen(PORT, '127.0.0.1', () => {
  console.log(`[JMeter Target] Listening on http://127.0.0.1:${PORT}`);
});
