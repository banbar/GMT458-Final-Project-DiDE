'use strict';
const crypto = require('node:crypto');

const COPY = {
  tr: {
    unavailable: 'E-posta gönderimi henüz ayarlanmamış; işlem gerçekleştirilmedi. Site yöneticisi posta ayarlarını tamamlamalı.',
    email: 'Geçerli bir e-posta adresi girin.',
    wait: 'Çok sık istek gönderildi. Bir dakika sonra tekrar deneyin.',
    busy: 'Posta kuyruğu dolu. Biraz sonra tekrar deneyin.',
    accepted: 'Adres aktif ve doğrulanmamış bir hesaba aitse yeni doğrulama bağlantısı gönderilecek. Gelen kutusu ve spam klasörünü kontrol edin.',
    subject: 'DiDE - E-posta Doğrulama',
    body: 'Hesabını doğrulamak için bağlantıyı aç. Bağlantı 24 saat geçerlidir; önceki doğrulama bağlantısının yerini alır.'
  },
  en: {
    unavailable: 'Email delivery is not configured; no action was performed. The site administrator must finish mail setup.',
    email: 'Enter a valid email address.',
    wait: 'Too many requests. Please try again in one minute.',
    busy: 'The mail queue is full. Please try again later.',
    accepted: 'If the address belongs to an active, unverified account, a new verification link will be sent. Check your inbox and spam folder.',
    subject: 'DiDE - Email Verification',
    body: 'Open the link to verify your account. It expires in 24 hours and replaces the previous verification link.'
  },
  it: {
    unavailable: 'Invio email non configurato; operazione non eseguita. Contattare il gestore del sito.',
    email: 'Inserisci un indirizzo email valido.',
    wait: 'Troppe richieste. Riprova tra un minuto.',
    busy: 'Coda email piena. Riprova piu tardi.',
    accepted: 'Se l\'indirizzo appartiene a un account attivo non verificato, verra inviato un nuovo link. Controlla anche lo spam.',
    subject: 'DiDE - Verifica Email',
    body: 'Apri il link per verificare il tuo account. Scade tra 24 ore e sostituisce il link precedente.'
  }
};

function canonicalOrigin(value) {
  const url = new URL(String(value || '').trim());
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error('PUBLIC_BASE_URL must be an HTTPS origin, or HTTP localhost for local development.');
  }
  return url.origin;
}

function createAuthMail({ pool, mailer, from, baseUrl, emailMatchSql, emailMatchParams,
  detectLang = () => 'tr', now = () => Date.now(), logger = console,
  schedule = setImmediate, maxQueue = 32, workers = 2 }) {
  const origin = canonicalOrigin(baseUrl);
  const quota = new Map();
  const jobs = [];
  const idleWaiters = [];
  let active = 0;
  const text = req => COPY[String(detectLang(req)).toLowerCase()] || COPY.tr;
  function safeLog(error) {
    // Never log email addresses, tokens, SMTP responses, passwords, or links.
    const code = ['EAUTH', 'ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'EENVELOPE', 'EMESSAGE'].includes(error?.code)
      ? error.code : 'DELIVERY_FAILED';
    logger.warn('[auth-mail] Verification delivery failed (' + code + ').');
  }
  function requireDelivery(req, res, next) {
    if (!mailer) return res.status(503).json({ error: 'mailNotConfigured', message: text(req).unavailable });
    next();
  }
  function reserve(req, res, next) {
    const time = now();
    for (const [key, entry] of quota) if (entry.until <= time) quota.delete(key);
    const email = typeof req.body?.email === 'string' && req.body.email.length <= 254
      ? req.body.email.trim().toLowerCase() : '';
    const emailKey = 'email:' + crypto.createHash('sha256').update(email).digest('hex');
    const ipKey = 'ip:' + String(req.ip || req.socket?.remoteAddress || 'unknown');
    const e = quota.get(emailKey);
    const ip = quota.get(ipKey);
    if ((email && e) || (ip && ip.count >= 10) || quota.size > 10000) {
      res.set('Retry-After', '60');
      return res.status(429).json({ error: 'rateLimited', message: text(req).wait });
    }
    if (email) quota.set(emailKey, { until: time + 60000, count: 1 });
    quota.set(ipKey, { until: ip?.until || time + 600000, count: (ip?.count || 0) + 1 });
    next();
  }
  function verificationMessage({ email, token, language = 'tr' }) {
    const copy = COPY[String(language).toLowerCase()] || COPY.tr;
    const link = origin + '/api/auth/verify?token=' + encodeURIComponent(token);
    return { from, to: email, subject: copy.subject,
      text: copy.body + '\n\n' + link,
      html: '<p>' + copy.body + '</p><p><a href="' + link + '">DiDE</a></p>' };
  }
  async function deliver({ email, language }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `SELECT id FROM public.users WHERE ${emailMatchSql('email', 1, 2)}
         AND role='user' AND COALESCE(is_active,true)=true
         AND COALESCE(email_verified,false)=false LIMIT 1 FOR UPDATE`, emailMatchParams(email));
      if (!result.rows.length) { await client.query('ROLLBACK'); return; }
      const token = crypto.randomBytes(20).toString('hex');
      await client.query(`UPDATE public.users SET verify_token=$1, verify_expires=$2
        WHERE id=$3 AND COALESCE(email_verified,false)=false`,
        [token, new Date(now() + 24 * 60 * 60 * 1000), result.rows[0].id]);
      await mailer.sendMail(verificationMessage({ email, token, language }));
      await client.query('COMMIT');
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch {}
      safeLog(error);
    } finally { client.release(); }
  }
  function pump() {
    while (active < workers && jobs.length) {
      const job = jobs.shift(); active++;
      Promise.resolve().then(() => deliver(job)).catch(safeLog).finally(() => {
        active--; pump();
        if (!active && !jobs.length) idleWaiters.splice(0).forEach(resolve => resolve());
      });
    }
  }
  function resend(req, res) {
    res.set('Cache-Control', 'no-store');
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || email.length > 254 || !/^[^\s@<>"';:]+@[^\s@<>"';:]+\.[^\s@<>"';:]{2,}$/.test(email))
      return res.status(400).json({ error: 'invalidEmail', message: text(req).email });
    if (jobs.length + active >= maxQueue)
      return res.status(503).json({ error: 'mailBusy', message: text(req).busy });
    // Account lookup/delivery starts after the same public response for every
    // valid address. No account state or verification token is returned.
    jobs.push({ email, language: detectLang(req) });
    res.status(202).json({ ok: true, message: text(req).accepted });
    schedule(pump);
  }
  return { requireDelivery, reserve, resend, verificationMessage,
    verificationLink: token => origin + '/api/auth/verify?token=' + encodeURIComponent(token),
    flush: () => !active && !jobs.length ? Promise.resolve() : new Promise(resolve => idleWaiters.push(resolve)) };
}

module.exports = { canonicalOrigin, createAuthMail };
