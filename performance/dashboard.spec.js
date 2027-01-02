const {test, expect} = require('@playwright/test');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
test.use({viewport:{width:1620,height:1100}, ...(process.env.USE_CHROME ? {channel:'chrome'} : {})});
test('the generated JMeter report renders the correct transaction and sample count', async ({page})=>{
  const root = path.resolve(__dirname, 'repeat-dashboard');
  const stats = require(path.join(root, 'statistics.json'));
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
  const table = page.locator('#statisticsTable');
  await expect(table).toContainText('GET public map events');
  await expect(table).toContainText(String(stats.Total.sampleCount));
  await expect(table).toContainText(stats.Total.meanResTime.toFixed(2));
  if (process.env.CAPTURE_REPORT) {
    const file = name => path.resolve(__dirname, '../images/ss/', name + '.png');
    await page.screenshot({path:file('jmeter-dashboard'),animations:'disabled'});
    await table.screenshot({path:file('jmeter-statistics'),animations:'disabled'});
  }
});
