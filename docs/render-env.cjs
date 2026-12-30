// Render preloads this file before the DiDE server reads its configuration.
const origin = process.env.RENDER_EXTERNAL_URL;
const seed = process.env.DIDE_EMAIL_KEY_SEED;

if (!origin) throw new Error('RENDER_EXTERNAL_URL is missing.');
if (!seed) throw new Error('DIDE_EMAIL_KEY_SEED is missing.');

process.env.CORS_ORIGIN = origin;
// Preserve the existing mapping from the saved Render secret to DiDE's key.
process.env.EMAIL_ENCRYPTION_KEY = 'DiDE-0123456789-' + seed.replaceAll('/', '_');
