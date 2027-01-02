const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const settings = require('dotenv').parse(fs.readFileSync('.env'));
const baseURL = 'http://127.0.0.1:3000';
const capture = !!process.env.CAPTURE_REPORT;
const folder = path.join(__dirname, '..', 'images', 'ss');
test.use({ baseURL, viewport: { width: 1440, height: 900 }, locale: 'tr-TR',
  geolocation: {latitude:39.869, longitude:32.734}, permissions:['geolocation'],
  ...(process.env.USE_CHROME ? {channel: 'chrome'} : {}) });

test('a reporter chooses a level and sees the saved point after reload', async ({page}) => {
  const description = 'TEST • Kampüste atık birikimi (örnek gözlem)';
  await page.goto('/', {waitUntil:'load'});
  await page.waitForLoadState('networkidle');
  await page.locator('#btn-open-login').click();
  await page.locator('#login-user').fill('dide_demo');
  await page.locator('#login-pass').fill(settings.DIDE_DEMO_PASSWORD);
  const login = page.waitForResponse(r => r.url().endsWith('/api/auth/login'));
  await page.locator('#btn-login').click();
  expect((await login).status()).toBe(200);
  await expect(page.locator('#login-card')).toBeHidden();
  const map = page.locator('#map');
  await expect(map.locator('.map-legend')).toContainText('Yüksek');
  await expect(page.locator('#event_type option', {hasText:'Çevre gözlemi'})).toHaveCount(1);
  const box = await map.boundingBox();
  const existing = await (await page.request.get('/api/events_all')).json();
  const x = Math.round(box.width * (0.37 + (existing.length % 4) * 0.075));
  await map.click({position:{x, y:Math.round(box.height*0.64)}});
  const severity = page.locator('#environmental_severity');
  await expect(severity).toBeVisible();
  await expect(severity).toHaveValue('medium');
  await page.selectOption('#event_type', {label:'Çevre gözlemi'});
  await severity.selectOption('high');
  await page.locator('#aciklama').fill(description);
  await page.locator('#aciklama').blur();
  if (capture) await page.screenshot({path:path.join(folder,'severity-form.png'),animations:'disabled'});
  const response = page.waitForResponse(r=>r.url().endsWith('/api/submit_olay'));
  await page.locator('#submit-btn').click();
  const created = await response;
  expect(created.status()).toBe(200);
  const {event_id} = await created.json();
  expect(event_id).toBeGreaterThan(0);
  await page.reload({waitUntil:'domcontentloaded'});
  const pin = map.locator(`.leaflet-marker-icon[title$=" ${event_id} · Yüksek"]`);
  await pin.click();
  const popup = map.locator('.leaflet-popup-content');
  await expect(popup).toContainText(description);
  await expect(popup).toContainText('Yüksek');
  if (capture) {
    await page.waitForLoadState('networkidle');
    await page.screenshot({path:path.join(folder,'severity-saved.png'),animations:'disabled'});
  }
  await popup.getByRole('button',{name:'Güncelle'}).click();
  await expect(severity).toHaveValue('high');
  const rows = await (await page.request.get('/api/events_all')).json();
  expect(rows.find(row=>row.event_id === event_id).environmental_severity).toBe('high');
});
