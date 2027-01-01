'use strict';

/**
 * Repeatable Before vs After Performance Benchmark for DiDE Security Hardening.
 * Mirrors the exact endpoints in performance/dide-load-test.jmx:
 *   GET /health, GET /api/config, GET /api/public/event_types, GET /api/events_all, POST /api/upload/photo
 * Compares Baseline (no Helmet / no rate-limit / raw upload) vs Hardened (Helmet + Rate Limiter + Magic-byte & Sharp re-encode).
 */

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const sharp = require('sharp');
const {
  createHelmetMiddleware,
  createRateLimiters,
  validateAndSavePhotoBuffer,
} = require('../security/hardening');

const CONCURRENCY = 50;
const REQUESTS_PER_ENDPOINT = 250; // 50 threads x 5 loops (matches JMeter plan)
const VALID_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

function buildApp(hardened, uploadDir) {
  const app = express();
  if (hardened) {
    app.disable('x-powered-by');
    app.use(createHelmetMiddleware());
    process.env.RATE_LIMIT_API_MAX = '100000';
    process.env.RATE_LIMIT_UPLOAD_MAX = '100000';
    const { apiLimiter, uploadLimiter } = createRateLimiters();
    app.use('/api/upload', uploadLimiter);
    app.use('/api/', apiLimiter);
  }
  app.use(express.json({ limit: '15mb' }));

  app.get('/health', (_req, res) => res.type('text/plain').send('OK'));
  app.get('/api/config', (_req, res) =>
    res.json({ ok: true, defaultLang: 'TR', openData: true, restrictGNSS: false })
  );
  app.get('/api/public/event_types', (_req, res) =>
    res.json({
      ok: true,
      types: [
        { id: 1, name: 'Waste', public_: true },
        { id: 2, name: 'Noise', public_: true },
        { id: 3, name: 'Water', public_: true },
      ],
    })
  );
  app.get('/api/events_all', (_req, res) => {
    const features = Array.from({ length: 50 }, (_, i) => ({
      event_id: i + 1,
      latitude: 39.865 + i * 0.0001,
      longitude: 32.733 + i * 0.0001,
      event_type: 1,
      description: `Sample spatial event #${i + 1}`,
    }));
    res.json({ ok: true, events: features });
  });
  app.post('/api/upload/photo', async (req, res) => {
    try {
      const m = String(req.body?.dataUrl || '').match(/^data:(.*?);base64,(.*)$/);
      if (!m) return res.status(400).json({ error: 'invalid' });
      const buf = Buffer.from(m[2], 'base64');
      if (hardened) {
        const saved = await validateAndSavePhotoBuffer(buf, uploadDir);
        return res.json({ ok: true, url: saved.url });
      }
      const fname = `${Date.now()}_${Math.random().toString(36).slice(2)}.png`;
      await fs.promises.writeFile(path.join(uploadDir, fname), buf);
      return res.json({ ok: true, url: `/uploads/${fname}` });
    } catch {
      return res.status(400).json({ error: 'upload_failed' });
    }
  });
  return app;
}

function sendReq(port, method, reqPath, bodyStr) {
  return new Promise((resolve, reject) => {
    const t0 = process.hrtime.bigint();
    const headers = bodyStr
      ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(bodyStr) }
      : {};
    const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method, headers }, (res) => {
      res.resume();
      res.on('end', () => {
        const ms = Number(process.hrtime.bigint() - t0) / 1e6;
        resolve({ status: res.statusCode, ms });
      });
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

async function benchEndpoint(port, label, method, reqPath, total, concurrency, bodyStr) {
  const latencies = [];
  let errors = 0;
  let nextIdx = 0;
  const startAll = process.hrtime.bigint();

  async function worker() {
    while (true) {
      const i = nextIdx++;
      if (i >= total) break;
      try {
        const r = await sendReq(port, method, reqPath, bodyStr);
        latencies.push(r.ms);
        if (r.status >= 400) errors++;
      } catch {
        errors++;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const elapsedSec = Number(process.hrtime.bigint() - startAll) / 1e9;
  latencies.sort((a, b) => a - b);
  const avg = latencies.reduce((s, v) => s + v, 0) / (latencies.length || 1);
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  const p99 = latencies[Math.floor(latencies.length * 0.99)] || 0;
  const rps = total / elapsedSec;

  return {
    label,
    samples: total,
    avgMs: Number(avg.toFixed(2)),
    p95Ms: Number(p95.toFixed(2)),
    p99Ms: Number(p99.toFixed(2)),
    rps: Number(rps.toFixed(1)),
    errorPct: Number(((errors / total) * 100).toFixed(2)),
  };
}

async function runSuite(hardened) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), hardened ? 'dide-hard-' : 'dide-base-'));
  const app = buildApp(hardened, tmpDir);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;
  const photoBody = JSON.stringify({ dataUrl: `data:image/png;base64,${VALID_1X1_PNG.toString('base64')}` });

  const results = [];
  results.push(await benchEndpoint(port, 'GET /health', 'GET', '/health', REQUESTS_PER_ENDPOINT, CONCURRENCY));
  results.push(await benchEndpoint(port, 'GET /api/config', 'GET', '/api/config', REQUESTS_PER_ENDPOINT, CONCURRENCY));
  results.push(await benchEndpoint(port, 'GET /api/public/event_types', 'GET', '/api/public/event_types', REQUESTS_PER_ENDPOINT, CONCURRENCY));
  results.push(await benchEndpoint(port, 'GET /api/events_all', 'GET', '/api/events_all', REQUESTS_PER_ENDPOINT, CONCURRENCY));
  results.push(await benchEndpoint(port, 'POST /api/upload/photo', 'POST', '/api/upload/photo', 100, 20, photoBody));

  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tmpDir, { recursive: true, force: true });
  return results;
}

function renderComparisonSvg(baseline, hardened) {
  const width = 920;
  const height = 460;
  const margin = { top: 70, right: 40, bottom: 85, left: 70 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;
  const maxVal = Math.max(...baseline.map((r) => r.avgMs), ...hardened.map((r) => r.avgMs), 10) * 1.2;

  const groupW = plotW / baseline.length;
  const barW = Math.min(46, groupW * 0.32);

  let bars = '';
  baseline.forEach((b, i) => {
    const h = hardened[i];
    const cx = margin.left + i * groupW + groupW / 2;
    const bh = (b.avgMs / maxVal) * plotH;
    const hh = (h.avgMs / maxVal) * plotH;
    const by = margin.top + plotH - bh;
    const hy = margin.top + plotH - hh;

    bars += `
      <rect x="${cx - barW - 4}" y="${by}" width="${barW}" height="${bh}" rx="4" fill="#3b82f6"/>
      <text x="${cx - barW / 2 - 4}" y="${by - 6}" text-anchor="middle" font-size="11" fill="#1e3a8a" font-family="Arial">${b.avgMs} ms</text>
      <rect x="${cx + 4}" y="${hy}" width="${barW}" height="${hh}" rx="4" fill="#10b981"/>
      <text x="${cx + barW / 2 + 4}" y="${hy - 6}" text-anchor="middle" font-size="11" fill="#065f46" font-family="Arial">${h.avgMs} ms</text>
      <text x="${cx}" y="${margin.top + plotH + 22}" text-anchor="middle" font-size="11" fill="#1f2937" font-family="Arial">${b.label.replace('GET ', '').replace('POST ', '')}</text>
      <text x="${cx}" y="${margin.top + plotH + 38}" text-anchor="middle" font-size="10" fill="#6b7280" font-family="Arial">(${b.rps} vs ${h.rps} req/s)</text>
    `;
  });

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <text x="${width / 2}" y="30" text-anchor="middle" font-size="18" font-weight="bold" fill="#111827" font-family="Arial">DiDE Load Test: Baseline vs. Security-Hardened (50 Concurrent Users)</text>
  <text x="${width / 2}" y="50" text-anchor="middle" font-size="12" fill="#4b5563" font-family="Arial">Average Response Time (ms) &amp; Throughput (req/s) — Helmet + Rate Limiting + Magic-Byte/Sharp Re-encoding</text>
  <line x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${margin.top + plotH}" stroke="#9ca3af" stroke-width="1.5"/>
  <line x1="${margin.left}" y1="${margin.top + plotH}" x2="${width - margin.right}" y2="${margin.top + plotH}" stroke="#9ca3af" stroke-width="1.5"/>
  ${bars}
  <rect x="${width / 2 - 170}" y="${height - 28}" width="14" height="14" rx="2" fill="#3b82f6"/>
  <text x="${width / 2 - 150}" y="${height - 17}" font-size="12" fill="#111827" font-family="Arial">Before (Baseline)</text>
  <rect x="${width / 2 + 10}" y="${height - 28}" width="14" height="14" rx="2" fill="#10b981"/>
  <text x="${width / 2 + 30}" y="${height - 17}" font-size="12" fill="#111827" font-family="Arial">After (Security-Hardened)</text>
</svg>`;
}

(async () => {
  console.log('Running Baseline (Before) benchmark...');
  const baseline = await runSuite(false);
  console.log('Running Security-Hardened (After) benchmark...');
  const hardened = await runSuite(true);

  const summary = {
    generatedAt: new Date().toISOString(),
    config: { concurrency: CONCURRENCY, requestsPerReadEndpoint: REQUESTS_PER_ENDPOINT, photoUploadRequests: 100 },
    baseline,
    hardened,
  };

  fs.writeFileSync(path.join(__dirname, 'benchmark-results.json'), JSON.stringify(summary, null, 2));

  const svg = renderComparisonSvg(baseline, hardened);
  const outPng = path.join(__dirname, '..', 'images', 'ss', 'performance-comparison.png');
  await sharp(Buffer.from(svg)).png().toFile(outPng);

  console.log('\n=== BASELINE (BEFORE) ===');
  console.table(baseline);
  console.log('\n=== HARDENED (AFTER) ===');
  console.table(hardened);
  console.log(`\nSaved chart to: ${outPng}`);
})();
