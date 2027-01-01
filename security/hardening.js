'use strict';

const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
let sharp = null;
try {
  sharp = require('sharp');
} catch {
  sharp = null;
}

/* ===================== Constants ===================== */
const MAX_PHOTO_BYTES = parseInt(process.env.MAX_PHOTO_BYTES, 10) || 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = parseInt(process.env.MAX_VIDEO_BYTES, 10) || 25 * 1024 * 1024; // 25 MB
const ALLOWED_IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif']);
const ALLOWED_IMAGE_EXTS = {
  jpeg: '.jpg',
  png: '.png',
  webp: '.webp',
  gif: '.gif',
};
const ALLOWED_IMAGE_MIMES = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};
// Active content extensions that must NEVER be rendered inline from /uploads
const DANGEROUS_INLINE_EXTS = new Set(['.svg', '.svgz', '.html', '.htm', '.xhtml', '.xml', '.js', '.mjs', '.cjs', '.swf']);

/* ===================== 1. Magic-Byte Image Validation ===================== */
/**
 * Detects real image format from magic bytes (file header signature).
 * Rejects SVG, HTML, scripts, polyglots with non-image headers, and unknown formats.
 * @param {Buffer} buf
 * @returns {'jpeg'|'png'|'webp'|'gif'|null}
 */
function detectImageFormat(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return 'png';
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpeg';
  }

  // GIF: GIF87a or GIF89a
  if (
    buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) && buf[5] === 0x61
  ) {
    return 'gif';
  }

  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return 'webp';
  }

  return null;
}

/**
 * Generates a cryptographically random safe filename with a server-controlled extension.
 * @param {string} ext
 * @returns {string}
 */
function generateSafeFilename(ext) {
  const safeExt = /^\.[a-z0-9]{2,5}$/i.test(ext) ? ext.toLowerCase() : '.bin';
  return `${Date.now()}_${crypto.randomBytes(12).toString('hex')}${safeExt}`;
}

/**
 * Validates raw image buffer by magic bytes & size, re-encodes via sharp to strip
 * EXIF/GPS metadata and neutralize polyglot payloads, and writes to uploadDir.
 * @param {Buffer} rawBuffer
 * @param {string} uploadDir
 * @returns {Promise<{ filename: string, url: string, format: string, size: number }>}
 */
async function validateAndSavePhotoBuffer(rawBuffer, uploadDir) {
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) {
    const err = new Error('empty_image_file');
    err.statusCode = 400;
    throw err;
  }
  if (rawBuffer.length > MAX_PHOTO_BYTES) {
    const err = new Error('photo_too_large');
    err.statusCode = 413;
    throw err;
  }

  const detected = detectImageFormat(rawBuffer);
  if (!detected || !ALLOWED_IMAGE_FORMATS.has(detected)) {
    const err = new Error('unsupported_or_invalid_image_content');
    err.statusCode = 400;
    throw err;
  }

  let outputBuffer = rawBuffer;
  let finalFormat = detected;

  if (sharp) {
    try {
      // limitInputPixels prevents decompression bomb (image DoS)
      const img = sharp(rawBuffer, { failOn: 'error', limitInputPixels: 100000000, animated: detected === 'gif' });
      const meta = await img.metadata();
      if (!meta || !ALLOWED_IMAGE_FORMATS.has(meta.format)) {
        const err = new Error('invalid_image_structure');
        err.statusCode = 400;
        throw err;
      }
      finalFormat = meta.format;
      // Re-encoding without .withMetadata() strips all EXIF, GPS, IPTC, XMP and trailing polyglot bytes
      if (finalFormat === 'jpeg') {
        outputBuffer = await img.rotate().jpeg({ quality: 88, mozjpeg: true }).toBuffer();
      } else if (finalFormat === 'png') {
        outputBuffer = await img.rotate().png({ compressionLevel: 8 }).toBuffer();
      } else if (finalFormat === 'webp') {
        outputBuffer = await img.rotate().webp({ quality: 88 }).toBuffer();
      } else if (finalFormat === 'gif') {
        outputBuffer = await img.gif().toBuffer();
      }
    } catch (e) {
      const err = new Error(e.statusCode ? e.message : 'corrupted_or_malicious_image');
      err.statusCode = e.statusCode || 400;
      throw err;
    }
  }

  const ext = ALLOWED_IMAGE_EXTS[finalFormat] || '.jpg';
  const filename = generateSafeFilename(ext);
  const targetPath = path.join(uploadDir, filename);

  // Path traversal guard
  const resolvedTarget = path.resolve(targetPath);
  const resolvedRoot = path.resolve(uploadDir);
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    const err = new Error('invalid_upload_path');
    err.statusCode = 400;
    throw err;
  }

  await fs.promises.writeFile(resolvedTarget, outputBuffer);
  return {
    filename,
    url: `/uploads/${filename}`,
    format: finalFormat,
    size: outputBuffer.length,
  };
}

/**
 * Sets safe response headers when serving uploaded files.
 * Forces download + sandbox CSP if legacy active files (e.g. .svg, .html) exist on disk.
 */
function applySafeUploadHeaders(res, filePath, mime) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (DANGEROUS_INLINE_EXTS.has(ext)) {
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  } else {
    res.setHeader('Content-Type', mime || 'application/octet-stream');
  }
}

/* ===================== 2. HTTP Security Headers (Helmet) ===================== */
function createHelmetMiddleware() {
  const isProd = process.env.NODE_ENV === 'production';
  return helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://unpkg.com',
          'https://cdn.jsdelivr.net',
        ],
        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://unpkg.com',
          'https://cdn.jsdelivr.net',
        ],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://*.tile.openstreetmap.org',
          'https://*.basemaps.cartocdn.com',
          'https://server.arcgisonline.com',
          'https://*.tile.opentopomap.org',
          'https://unpkg.com',
          'https://cdn.jsdelivr.net',
          'https://mt0.google.com',
          'https://mt1.google.com',
          'https://mt2.google.com',
          'https://mt3.google.com',
        ],
        connectSrc: [
          "'self'",
          'https://unpkg.com',
          'https://cdn.jsdelivr.net',
          'https://nominatim.openstreetmap.org',
        ],
        mediaSrc: ["'self'", 'blob:', 'data:'],
        fontSrc: ["'self'", 'data:', 'https://cdn.jsdelivr.net'],
        upgradeInsecureRequests: isProd ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
  });
}

/* ===================== 3. Rate Limiting ===================== */
function createRateLimiters() {
  const disabled = String(process.env.DISABLE_RATE_LIMIT || '').toLowerCase() === 'true';
  const noop = (_req, _res, next) => next();
  if (disabled) {
    return { authLimiter: noop, uploadLimiter: noop, apiLimiter: noop };
  }

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_AUTH_MAX, 10) || 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'too_many_requests', message: 'Too many authentication attempts. Please try again later.' },
  });

  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_UPLOAD_MAX, 10) || 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'too_many_uploads', message: 'Upload rate limit exceeded. Please try again later.' },
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_API_MAX, 10) || 1000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'too_many_requests', message: 'Too many requests. Please slow down.' },
  });

  return { authLimiter, uploadLimiter, apiLimiter };
}

/* ===================== 4. Authorization & Ownership Controls ===================== */
function isSupervisorOrAdmin(user) {
  const role = String(user?.role || '').toLowerCase();
  return role === 'admin' || role === 'supervisor';
}

/**
 * Checks whether `user` is authorized to delete/deactivate `eventRow`.
 * Fixes IDOR vulnerability on DELETE /api/event/:id.
 */
function canDeleteEvent(user, eventRow) {
  if (!user || !eventRow) return { allowed: false, code: 'yetkisiz' };
  const role = String(user.role || '').toLowerCase();

  if (role === 'admin' || role === 'supervisor') {
    return { allowed: true };
  }

  if (role === 'user') {
    // Solver users can close time-dependent events (existing business rule)
    if (user.solver === true) {
      const td = eventRow.time_dependent;
      const isTd = td === true || td === 'true' || td === 1;
      if (isTd) return { allowed: true };
      return { allowed: false, code: 'solver_only_time_dependent' };
    }
    // Regular experts (openers) can ONLY delete their own events
    const isOwner =
      (eventRow.created_by_id != null && Number(eventRow.created_by_id) === Number(user.id)) ||
      (eventRow.created_by_name && user.username && String(eventRow.created_by_name) === String(user.username));
    return isOwner ? { allowed: true } : { allowed: false, code: 'yetkisiz' };
  }

  return { allowed: false, code: 'yetkisiz' };
}

/**
 * Checks whether `user` can export events via POST /api/export/geojson.
 * Supervisors/admins can export any requested event; experts can only export their own.
 */
function getExportScopeForUser(user) {
  if (!user) return { allowed: false, ownerOnly: true };
  const role = String(user.role || '').toLowerCase();
  if (role === 'admin' || role === 'supervisor') {
    return { allowed: true, ownerOnly: false };
  }
  if (role === 'user') {
    return { allowed: true, ownerOnly: true, ownerId: Number(user.id) };
  }
  return { allowed: false, ownerOnly: true };
}

/* ===================== 5. Geospatial & Config Validation ===================== */
function isValidCoordinate(lat, lng) {
  const la = Number(lat);
  const lo = Number(lng);
  return Number.isFinite(la) && Number.isFinite(lo) && la >= -90 && la <= 90 && lo >= -180 && lo <= 180;
}

function buildCorsOriginValidator(frontendOriginRaw) {
  const allowList = String(frontendOriginRaw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return function (origin, cb) {
    // Allow non-browser / same-origin requests with no Origin header
    if (!origin) return cb(null, true);
    if (allowList.length > 0 && allowList.includes(origin)) return cb(null, true);
    const err = new Error('CORS blocked');
    err.statusCode = 403;
    return cb(err, false);
  };
}

function validateJwtSecret(secret) {
  const s = String(secret || '').trim();
  if (s.length < 16) {
    return { valid: false, reason: 'JWT_SECRET must be set and at least 16 characters long (32+ recommended).' };
  }
  return { valid: true };
}

module.exports = {
  MAX_PHOTO_BYTES,
  MAX_VIDEO_BYTES,
  ALLOWED_IMAGE_FORMATS,
  ALLOWED_IMAGE_EXTS,
  ALLOWED_IMAGE_MIMES,
  DANGEROUS_INLINE_EXTS,
  detectImageFormat,
  generateSafeFilename,
  validateAndSavePhotoBuffer,
  applySafeUploadHeaders,
  createHelmetMiddleware,
  createRateLimiters,
  isSupervisorOrAdmin,
  canDeleteEvent,
  getExportScopeForUser,
  isValidCoordinate,
  buildCorsOriginValidator,
  validateJwtSecret,
};
