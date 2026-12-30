'use strict';
// Built-in Node modules only. No npm install, .env access or Docker mutation.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const readline = require('node:readline/promises');
const { Writable } = require('node:stream');

const BASE_URL = 'http://127.0.0.1:3001';
const CASES = Object.freeze([
  { name: 'baseline_1_reader', users: 1, loops: 30, ramp: 1, pause: 500 },
  { name: 'concurrent_10_readers', users: 10, loops: 30, ramp: 10, pause: 500 }
]);
const URLS = Object.freeze({ config: '/api/blindspot/config',
  coverage: '/api/blindspot/coverage?topic=litter&days=30',
  history: '/api/blindspot/history/B-1-1?topic=litter' });

function runtimeEnv(token) {
  const safe = {};
  // Do not forward unrelated application/SMTP credentials or injected JVM options.
  const permitted = /^(path|java_home|systemroot|windir|temp|tmp|userprofile|home|lang|lc_all|tz|appdata|localappdata|comspec)$/i;
  for (const [key, value] of Object.entries(process.env)) if (permitted.test(key)) safe[key] = value;
  if (token) safe.BLINDSPOT_JMETER_TOKEN = token;
  return safe;
}

function javaCommand() {
  const executable = process.platform === 'win32' ? 'java.exe' : 'java';
  if (process.env.JAVA_HOME) {
    const located = path.join(process.env.JAVA_HOME, 'bin', executable);
    if (fs.existsSync(located)) return located;
  }
  return 'java';
}
function checkJmeterHome(candidate) {
  if (!candidate) return null;
  const resolved = path.resolve(candidate.trim().replace(/^"|"$/g, ''));
  return fs.existsSync(path.join(resolved, 'bin', 'ApacheJMeter.jar')) &&
    fs.existsSync(path.join(resolved, 'bin', 'jmeter.properties')) ? resolved : null;
}
function findJmeterHome() {
  const downloads = path.join(os.homedir(), 'Downloads');
  for (const root of [downloads, __dirname, path.dirname(__dirname)]) {
    for (const relative of ['apache-jmeter-5.6.3',
      'apache-jmeter-5.6.3/apache-jmeter-5.6.3']) {
      const found = checkJmeterHome(path.join(root, relative));
      if (found) return found;
    }
  }
  return null;
}
function verifyJmeterVersion(home) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'BlindSpot_JMeter_version_'));
  const result = spawnSync(javaCommand(), ['-Djmeter.home=' + home, '-jar',
    path.join(home, 'bin', 'ApacheJMeter.jar'), '-v',
    '-j', path.join(temporary, 'version.log')],
  { cwd: temporary, encoding: 'utf8', shell: false, windowsHide: true, timeout: 30000, env: runtimeEnv() });
  if (result.status !== 0 || !/\b5\.6\.3\b/.test(String(result.stdout)))
    throw new Error('Apache JMeter 5.6.3 surumu dogrulanamadi. Dogru binary ZIP klasorunu secin.');
  return '5.6.3';
}
async function requestJson(url, { token, body, method = 'GET' } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(url, { method, headers, redirect: 'error',
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  } catch {
    throw new Error('Yerel uygulamaya ulasilamadi. Docker Desktop ve localhost:3001 acik olmali.');
  }
  let data;
  try { data = await response.json(); } catch { throw new Error('Yerel uygulama beklenen JSON yanitini vermedi.'); }
  if (!response.ok) {
    const allowed = ['accountNotFound', 'wrongPassword', 'emailNotVerified',
      'totp_gerekli', 'totp_gecersiz', 'kullanici_pasif', 'unauthorized'];
    const safe = allowed.includes(data?.error) ? data.error : 'HTTP_' + response.status;
    throw new Error('Yerel istek tamamlanamadi (' + safe + '). Sifre veya token paylasmayin.');
  }
  return data;
}
function validateOrigin(base) {
  const url = new URL(base);
  if (url.origin !== BASE_URL || url.pathname !== '/' || url.search || url.hash)
    throw new Error('Bu paket yalnizca kendi yerel 127.0.0.1:3001 uygulamaniz icindir.');
}
async function preflight(base, token) {
  validateOrigin(base);
  const config = await requestJson(base + URLS.config);
  if (config.demo !== false) throw new Error('DEMO modu bulundu. Kalici verili localhost:3001 uygulamasi gerekli.');
  const summary = await requestJson(base + URLS.coverage, { token });
  if (summary.type !== 'FeatureCollection' || summary.features?.length !== 64 ||
      summary.topic !== 'litter' || summary.days !== 30)
    throw new Error('64 hucreli canli BlindSpot ozeti dogrulanamadi.');
  await requestJson(base + URLS.history, { token });
  return { cells: summary.features.length,
    selectedTopicObservationCount: summary.features.reduce((n, f) => n + Number(f.properties.total_count || 0), 0) };
}
function parseCsv(text) {
  const records = []; let record = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (c === ',' && !quoted) { record.push(field); field = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      record.push(field); if (record.some(Boolean)) records.push(record);
      record = []; field = '';
    } else field += c;
  }
  if (quoted) throw new Error('Sonuc CSV dosyasi tamamlanmamis.');
  if (field || record.length) { record.push(field); records.push(record); }
  const columns = records.shift();
  if (!columns || !['timeStamp', 'elapsed', 'label', 'success'].every(c => columns.includes(c)))
    throw new Error('JMeter CSV basliklari eksik.');
  return records.map(values => Object.fromEntries(columns.map((c, i) => [c, values[i] ?? ''])));
}
function metrics(rows) {
  if (!rows.length) throw new Error('JMeter sonuc ornegi uretmedi.');
  const values = rows.map(r => Number(r.elapsed)).sort((a, b) => a - b);
  const times = rows.map(r => Number(r.timeStamp));
  if (values.some(v => !Number.isFinite(v) || v < 0) || times.some(t => !Number.isFinite(t)))
    throw new Error('Gecersiz JMeter zaman olcumu.');
  const failed = rows.filter(r => r.success !== 'true').length;
  const spanMs = Math.max(...rows.map(r => Number(r.timeStamp) + Number(r.elapsed))) - Math.min(...times);
  const percentile = p => values[Math.max(0, Math.ceil(p * values.length) - 1)];
  return { samples: rows.length, failed, errorPercent: 100 * failed / rows.length,
    meanMs: values.reduce((n, v) => n + v, 0) / values.length,
    medianMs: percentile(0.5), p95NearestRankMs: percentile(0.95),
    minMs: values[0], maxMs: values.at(-1),
    wallSpanMs: spanMs, throughputPerSecond: spanMs > 0 ? 1000 * rows.length / spanMs : null };
}
function summarizeCsv(text) {
  const rows = parseCsv(text);
  const permitted = ['coverage_litter_30d', 'history_litter_B-1-1'];
  if (rows.some(r => !permitted.includes(r.label))) throw new Error('Beklenmeyen test istegi bulundu.');
  return { combined: metrics(rows), endpoints: Object.fromEntries(permitted.map(label =>
    [label, metrics(rows.filter(r => r.label === label))])) };
}
function runProcess(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, windowsHide: true,
      stdio: 'inherit', timeout: 180000, ...options });
    child.once('error', () => reject(new Error('Java/JMeter baslatilamadi veya sure siniri asildi.')));
    child.once('close', (code, signal) => code === 0 && !signal ? resolve() :
      reject(new Error('JMeter tamamlanamadi. Kismi sonuclar basarili olcum sayilmaz.')));
  });
}
async function runJmeter({ home, root, scenario, token, port = 3001, childRunner = runProcess }) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Gecersiz yerel port.');
  const directory = path.join(root, scenario.name);
  fs.mkdirSync(directory, { mode: 0o700 });
  const csv = path.join(directory, 'samples.csv');
  const args = ['-Xms128m', '-Xmx512m', '-Djava.awt.headless=true',
    '-Djmeter.home=' + home, '-jar', path.join(home, 'bin', 'ApacheJMeter.jar'),
    '-n', '-t', path.join(__dirname, 'blindspot-read.jmx'),
    '-q', path.join(__dirname, 'private.properties'), '-l', csv,
    '-j', path.join(directory, 'jmeter.log'), '-e', '-o', path.join(directory, 'dashboard'),
    '-Jusers=' + scenario.users, '-Jloops=' + scenario.loops, '-Jramp=' + scenario.ramp,
    '-Jpause=' + scenario.pause, '-Jport=' + port,
    '-Jjmeter.reportgenerator.report_title=BlindSpot_' + scenario.name];
  await childRunner(javaCommand(), args, { cwd: directory,
    env: runtimeEnv(token) });
  const stats = summarizeCsv(fs.readFileSync(csv, 'utf8'));
  const expected = scenario.users * scenario.loops * 2;
  return { ...scenario, expectedSamples: expected, ...stats,
    passed: stats.combined.failed === 0 && stats.combined.samples === expected };
}
function htmlEscape(value) {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
function writeSummary(root, metadata, cases) {
  const record = { ...metadata, cases, limitations: [
    'Local loopback API benchmark, not a hosted-network or browser rendering test.',
    'All concurrent readers share one existing authenticated account; no login/SMTP load is measured.',
    'One run per scenario; no controlled cold/warm cache, index before/after, or maximum capacity claim.',
    'Client, application and database compete for resources on the same computer.',
    'Only litter/30-day coverage and one history cell; no map tiles or observation writes.',
    'Custom p95 uses nearest-rank; JMeter dashboard may use another percentile estimator.'
  ] };
  fs.writeFileSync(path.join(root, 'SUMMARY.json'), JSON.stringify(record, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  const number = n => n === null ? 'n/a' : Number(n).toFixed(2);
  const rows = cases.map(c => `<tr><td>${htmlEscape(c.name)}</td><td>${c.users}</td><td>${c.combined.samples}/${c.expectedSamples}</td><td>${c.combined.failed}</td><td>${number(c.combined.meanMs)}</td><td>${number(c.combined.p95NearestRankMs)}</td><td>${number(c.combined.throughputPerSecond)}</td><td><a href="${c.name}/dashboard/index.html">Dashboard</a></td></tr>`).join('');
  const html = `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BlindSpot - Yerel JMeter Sonuclari</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:1100px;margin:40px auto;padding:0 20px;background:#faf9f5;color:#193238}h1{line-height:1.2}table{border-collapse:collapse;width:100%;background:white}th,td{border:1px solid #dce2dc;padding:10px;text-align:left}th{background:#edf1e9}a{color:#17656a}.notice{padding:16px;background:#fff1ce;border:1px solid #dfcc99}.scroll{overflow:auto}</style><h1>BlindSpot - Yerel JMeter Sonuclari</h1><p>Olcum zamani (UTC): ${htmlEscape(metadata.startedAtUtc)}<br>Hedef: ${BASE_URL}; 64 hucre; konu: litter; sure filtresi: 30 gun.</p><p class="notice">Bu sayfadaki degerler bu calistirmada uretilen CSV kayitlarindan hesaplanmistir. Bir karsilastirma tablosudur; canli yayin, saha gozlemi veya uretim kapasitesi kaniti degildir. Hazir/ornek basari sayilari eklenmez.</p><div class="scroll"><table><thead><tr><th>Senaryo</th><th>Eszamanli istemci</th><th>Istekte olculen/beklenen</th><th>Hatali</th><th>Ort. ms</th><th>p95 ms (nearest-rank)</th><th>Ist./sn</th><th>JMeter raporu</th></tr></thead><tbody>${rows}</tbody></table></div><h2>Yontem ve sinirlar</h2><ul>${record.limitations.map(t => '<li>' + htmlEscape(t) + '</li>').join('')}</ul><p>Ham olcum: her senaryodaki samples.csv. Istatistik kaydi: SUMMARY.json. Sifre ve oturum tokeni bu dosyalara yazilmaz. JMeter gunluklerini paylasmadan once kontrol edin.</p></html>`;
  fs.writeFileSync(path.join(root, 'index.html'), html, { flag: 'wx', mode: 0o600 });
  return record;
}
function containsSecret(directory, secrets) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const located = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Sonuc klasorunde beklenmeyen baglanti bulundu.');
    if (entry.isDirectory()) { if (containsSecret(located, secrets)) return true; }
    else if (entry.isFile()) {
      const bytes = fs.readFileSync(located);
      if (secrets.some(secret => secret && secret.length >= 8 && bytes.includes(Buffer.from(secret)))) return true;
    }
  }
  return false;
}
async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error('BASLAT_WINDOWS.cmd dosyasini cift tiklayarak acin; sifreyi komut argumanina yazmayin.');
  let muted = false;
  const output = new Writable({ write(chunk, _encoding, done) { if (!muted) process.stdout.write(chunk); done(); } });
  const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
  rl.on('SIGINT', () => { rl.close(); process.exit(130); });
  let token = '', password = '', root = '';
  try {
    console.log('BlindSpot - SADECE YEREL JMeter testi (127.0.0.1:3001).');
    console.log('Bu test hesap olusturmaz, mail gondermez, kayit eklemez, .env okumaz veya degistirmez.');
    console.log('Docker Desktop acik olmali. Sonuclar kendi bilgisayarinizda olusacak.');
    const java = spawnSync(javaCommand(), ['-version'], { encoding: 'utf8', windowsHide: true, shell: false, env: runtimeEnv() });
    if (java.status !== 0) throw new Error('Java bulunamadi. Yeni bir terminal acin; Java 21 kurulu olmali.');
    let home = findJmeterHome();
    if (!home) {
      console.log('JMeter otomatik bulunamadi. ZIP ayiklanmis olmali.');
      home = checkJmeterHome(await rl.question('Icinde bin klasoru bulunan apache-jmeter-5.6.3 klasorunun tam yolu: '));
    }
    if (!home) throw new Error('Gecerli JMeter klasoru bulunamadi. Dosya veya proje ayari degistirilmedi.');
    console.log('JMeter klasoru bulundu: ' + home);
    const jmeterVersion = verifyJmeterVersion(home);
    const config = await requestJson(BASE_URL + URLS.config);
    if (config.demo !== false) throw new Error('Kalici verili yerel uygulama gerekli.');
    const consent = (await rl.question('Kendi yerel uygulamanizda 1 ve 10 eszamanli okuyucu testi yapilsin mi? (EVET / iptal): ')).trim();
    if (consent.toUpperCase() !== 'EVET') { console.log('Iptal edildi; test baslatilmadi.'); return; }
    const usernameOrEmail = (await rl.question('DiDE kullanici adi veya kayitli e-posta: ')).trim();
    if (!usernameOrEmail || usernameOrEmail.length > 254) throw new Error('DiDE kullanici adi gerekli.');
    console.log('Gmail/Google parolasi veya 16 karakterli SMTP uygulama sifresi DEGIL.');
    process.stdout.write('DiDE GIRIS parolasi (yazi ve imlec gorunmez; bir kez girin, Enter): ');
    muted = true;
    try { password = await rl.question(''); }
    finally { muted = false; process.stdout.write('\n'); }
    if (!password || password.length > 1024) throw new Error('DiDE giris parolasi gerekli.');
    const login = await requestJson(BASE_URL + '/api/auth/login', {
      method: 'POST', body: { usernameOrEmail, password } });
    if (typeof login.token !== 'string' || login.token.length < 20)
      throw new Error('Giris yanitinda beklenen oturum bilgisi bulunamadi.');
    token = login.token;
    const dataset = await preflight(BASE_URL, token);
    root = path.join(os.homedir(), 'Downloads', 'BlindSpot_JMeter_Sonuclar',
      new Date().toISOString().replace(/[:.]/g, '-') + '_' + crypto.randomUUID().slice(0, 8));
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    const metadata = { kind: 'actual-local-run', startedAtUtc: new Date().toISOString(),
      baseUrl: BASE_URL, jmeterVersion,
      javaVersion: String(java.stderr || java.stdout).split(/\r?\n/)[0],
      nodeVersion: process.version, os: os.type() + ' ' + os.release(), architecture: os.arch(),
      logicalCpuCount: os.cpus().length, totalMemoryBytes: os.totalmem(), dataset,
      sharedAuthenticatedAccount: true, readOnly: true, measuredLoginRequests: false,
      maxHeapMiB: 512, thinkTimePerRequestMs: 500, jsonAssertions: true,
      targetEndpoints: [URLS.coverage, URLS.history],
      percentileMethod: 'nearest-rank in SUMMARY.json; JMeter dashboard estimator can differ' };
    const results = [];
    try {
      for (const scenario of CASES) {
        console.log('\nOlcum: ' + scenario.name + ' - ' + scenario.users + ' eszamanli istemci. Lutfen bekleyin.');
        const result = await runJmeter({ home, root, scenario, token });
        results.push(result);
        if (!result.passed) break;
      }
      writeSummary(root, metadata, results);
    } finally {
      if (containsSecret(root, [token, password])) {
        const quarantine = root + '_OZEL_PAYLASMA';
        fs.renameSync(root, quarantine);
        root = quarantine;
        throw new Error('Gizlilik kontrolu durdurdu. OZEL_PAYLASMA klasorunu YUKLEMEYIN. Yalnizca bu hata metnini gonderin.');
      }
    }
    console.log('\nSONUC OZETI - Sadece bu satirlari sohbete gonderebilirsiniz:');
    for (const result of results) {
      const m = result.combined;
      console.log('SONUC ' + result.name + ': istek=' + m.samples + '/' + result.expectedSamples +
        ', hata=' + m.failed + ', ort_ms=' + m.meanMs.toFixed(2) +
        ', p95_ms=' + m.p95NearestRankMs.toFixed(2) +
        ', istek_sn=' + (m.throughputPerSecond ?? 0).toFixed(2));
    }
    console.log('Sonuc klasoru: ' + root);
    console.log('Tarayicida bu klasordeki index.html dosyasini acabilirsiniz.');
    if (results.length !== CASES.length || results.some(r => !r.passed))
      throw new Error('Olcumde hatali veya eksik istek var. Sonuclari basarili diye sunmayin; SONUC satirlarini gonderin.');
    console.log('TAMAM: Iki JMeter senaryosu tamamlandi. Canli yayin ve final rapor ayri adimlardir.');
  } finally {
    token = ''; password = ''; rl.close();
  }
}
if (require.main === module) main().catch(error => {
  console.error('DURDURULDU: ' + error.message); process.exitCode = 1;
});
module.exports = { CASES, BASE_URL, URLS, parseCsv, metrics, summarizeCsv, validateOrigin,
  runtimeEnv, checkJmeterHome, findJmeterHome, javaCommand, verifyJmeterVersion, requestJson, preflight, runJmeter,
  writeSummary, containsSecret, main };
