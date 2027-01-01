'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const express = require('express');
const {
  MAX_PHOTO_BYTES,
  detectImageFormat,
  validateAndSavePhotoBuffer,
  applySafeUploadHeaders,
  createHelmetMiddleware,
  createRateLimiters,
  canDeleteEvent,
  getExportScopeForUser,
  isValidCoordinate,
  buildCorsOriginValidator,
  validateJwtSecret,
} = require('../security/hardening');

// Minimal valid 1x1 PNG binary
const VALID_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

function httpRequest(port, reqPath, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('A. Secure File Upload & Image Re-encoding', () => {
  let tmpDir;
  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dide-sec-test-'));
  });
  after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects fake .png containing HTML/JS script (magic-byte check)', async () => {
    const fakePng = Buffer.from('<html><body><script>alert("xss")</script></body></html>', 'utf8');
    assert.equal(detectImageFormat(fakePng), null);
    await assert.rejects(
      () => validateAndSavePhotoBuffer(fakePng, tmpDir),
      (err) => err.statusCode === 400
    );
  });

  it('rejects SVG payload with embedded XSS script', async () => {
    const svgXss = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>', 'utf8');
    assert.equal(detectImageFormat(svgXss), null);
    await assert.rejects(
      () => validateAndSavePhotoBuffer(svgXss, tmpDir),
      (err) => err.statusCode === 400
    );
  });

  it('rejects oversized image exceeding MAX_PHOTO_BYTES', async () => {
    const big = Buffer.alloc(MAX_PHOTO_BYTES + 1024, 0);
    VALID_1X1_PNG.copy(big, 0);
    await assert.rejects(
      () => validateAndSavePhotoBuffer(big, tmpDir),
      (err) => err.statusCode === 413
    );
  });

  it('accepts valid PNG, re-encodes via sharp, and strips appended polyglot payload', async () => {
    const polyglot = Buffer.concat([VALID_1X1_PNG, Buffer.from('<script>alert("polyglot")</script>', 'utf8')]);
    const saved = await validateAndSavePhotoBuffer(polyglot, tmpDir);
    assert.equal(saved.format, 'png');
    assert.match(saved.filename, /^\d+_[a-f0-9]{24}\.png$/);
    const onDisk = fs.readFileSync(path.join(tmpDir, saved.filename));
    assert.equal(detectImageFormat(onDisk), 'png');
    assert.equal(onDisk.includes(Buffer.from('<script>alert("polyglot")</script>')), false);
  });

  it('forces attachment + sandbox CSP headers for legacy .svg and .html files in /uploads', () => {
    const headers = {};
    const mockRes = { setHeader: (k, v) => { headers[k.toLowerCase()] = v; } };
    applySafeUploadHeaders(mockRes, '/app/public/uploads/legacy.svg', 'image/svg+xml');
    assert.equal(headers['x-content-type-options'], 'nosniff');
    assert.equal(headers['content-type'], 'application/octet-stream');
    assert.match(headers['content-disposition'], /^attachment;/);
    assert.match(headers['content-security-policy'], /sandbox/);
  });
});

describe('B. SQL / Coordinate / Config Hardening', () => {
  it('validates geographic coordinates within WGS84 bounds', () => {
    assert.equal(isValidCoordinate(39.865, 32.733), true);
    assert.equal(isValidCoordinate(-90, 180), true);
    assert.equal(isValidCoordinate(91, 32.733), false);
    assert.equal(isValidCoordinate(39.865, -181), false);
    assert.equal(isValidCoordinate('39.8; DROP TABLE event;--', 32.7), false);
    assert.equal(isValidCoordinate(NaN, 32.7), false);
  });

  it('enforces strong JWT_SECRET length', () => {
    assert.equal(validateJwtSecret('').valid, false);
    assert.equal(validateJwtSecret('short').valid, false);
    assert.equal(validateJwtSecret('super-strong-random-jwt-secret-2027').valid, true);
  });

  it('validates CORS origins safely even when CORS_ORIGIN is empty', () => {
    const validatorEmpty = buildCorsOriginValidator('');
    validatorEmpty(undefined, (err, ok) => {
      assert.equal(err, null);
      assert.equal(ok, true);
    });
    validatorEmpty('https://evil.example', (err, ok) => {
      assert.ok(err instanceof Error);
      assert.equal(ok, false);
    });

    const validatorAllow = buildCorsOriginValidator('https://dide.example.com, http://localhost:3000');
    validatorAllow('https://dide.example.com', (err, ok) => {
      assert.equal(err, null);
      assert.equal(ok, true);
    });
    validatorAllow('https://attacker.example.com', (err, ok) => {
      assert.ok(err instanceof Error);
      assert.equal(ok, false);
    });
  });
});

describe('C. HTTP Security Headers (Helmet) & Rate Limiting', () => {
  let server;
  let port;

  before(async () => {
    process.env.RATE_LIMIT_AUTH_MAX = '3';
    delete process.env.DISABLE_RATE_LIMIT;
    const app = express();
    app.disable('x-powered-by');
    app.use(createHelmetMiddleware());
    const { authLimiter } = createRateLimiters();
    app.get('/health', (_req, res) => res.send('OK'));
    app.post('/api/auth/login', authLimiter, (_req, res) => res.json({ ok: true }));

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        port = server.address().port;
        resolve();
      });
    });
  });

  after(async () => {
    delete process.env.RATE_LIMIT_AUTH_MAX;
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  it('sets Helmet security headers and hides X-Powered-By', async () => {
    const res = await httpRequest(port, '/health', 'GET');
    assert.equal(res.status, 200);
    assert.equal(res.headers['x-powered-by'], undefined);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(res.headers['referrer-policy'], 'strict-origin-when-cross-origin');
    assert.ok(res.headers['content-security-policy']);
    assert.match(res.headers['content-security-policy'], /object-src 'none'/);
  });

  it('rate-limits repeated auth attempts with HTTP 429', async () => {
    const r1 = await httpRequest(port, '/api/auth/login', 'POST');
    const r2 = await httpRequest(port, '/api/auth/login', 'POST');
    const r3 = await httpRequest(port, '/api/auth/login', 'POST');
    const r4 = await httpRequest(port, '/api/auth/login', 'POST');
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 200);
    assert.equal(r4.status, 429);
  });
});

describe('D. Authorization & IDOR Prevention (RBAC / Ownership)', () => {
  const expertA = { id: 10, username: 'expert_a', role: 'user', solver: false };
  const expertB = { id: 20, username: 'expert_b', role: 'user', solver: false };
  const solverUser = { id: 30, username: 'solver_1', role: 'user', solver: true };
  const supervisor = { id: 1, username: 'sup_1', role: 'supervisor' };
  const companyUser = { id: 40, username: 'comp_1', role: 'company' };

  const eventOwnedByA = { event_id: 101, created_by_id: 10, created_by_name: 'expert_a', time_dependent: false };
  const eventTimeDepByA = { event_id: 102, created_by_id: 10, created_by_name: 'expert_a', time_dependent: true };

  it('allows expert to delete own event, blocks deleting another expert event (IDOR)', () => {
    assert.equal(canDeleteEvent(expertA, eventOwnedByA).allowed, true);
    assert.equal(canDeleteEvent(expertB, eventOwnedByA).allowed, false);
    assert.equal(canDeleteEvent(companyUser, eventOwnedByA).allowed, false);
  });

  it('enforces solver rule (time-dependent only) and allows supervisor full access', () => {
    assert.equal(canDeleteEvent(solverUser, eventOwnedByA).allowed, false);
    assert.equal(canDeleteEvent(solverUser, eventOwnedByA).code, 'solver_only_time_dependent');
    assert.equal(canDeleteEvent(solverUser, eventTimeDepByA).allowed, true);
    assert.equal(canDeleteEvent(supervisor, eventOwnedByA).allowed, true);
  });

  it('restricts GeoJSON export to own records for experts and full access for supervisors', () => {
    const expScope = getExportScopeForUser(expertA);
    assert.equal(expScope.allowed, true);
    assert.equal(expScope.ownerOnly, true);
    assert.equal(expScope.ownerId, 10);

    const supScope = getExportScopeForUser(supervisor);
    assert.equal(supScope.allowed, true);
    assert.equal(supScope.ownerOnly, false);

    assert.equal(getExportScopeForUser(companyUser).allowed, false);
    assert.equal(getExportScopeForUser(null).allowed, false);
  });
});
