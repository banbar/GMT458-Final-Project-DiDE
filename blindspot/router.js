'use strict';
const express = require('express');
const { TOPICS, AREA, topic, days, validate, summarize } = require('./core');
module.exports = function makeRouter({ store, auth, demo = false }) {
  const router = express.Router();
  router.use((_req,res,next) => { res.set('Cache-Control','no-store'); next(); });
  router.get('/config', (_req,res) => res.json({ demo, topics:TOPICS, area:AREA, title:'Beytepe pilot alanı' }));
  router.use(auth);
  router.get('/coverage', async (req,res,next) => {
    try {
      const selected = topic(req.query.topic || 'litter');
      const window = days(req.query.days);
      res.json(summarize(await store.features(), await store.list(selected), selected,window));
    } catch(e) { next(e); }
  });
  router.get('/history/:cell', async (req,res,next) => {
    try {
      if (!/^B-[0-7]-[0-7]$/.test(req.params.cell)) return res.status(400).json({ error:'Geçersiz hücre.' });
      const rows = await store.list(topic(req.query.topic || 'litter'), req.params.cell);
      res.json(rows.sort((a,b) => Date.parse(b.observed_at)-Date.parse(a.observed_at)).slice(0,100));
    } catch(e) { next(e); }
  });
  const limits = new Map();
  router.post('/observations', express.json({ limit:'8kb' }), async (req,res,next) => {
    try {
      const record = validate(req.body);
      const id = demo ? 'demo' : Number(req.user && (req.user.id ?? req.user.sub));
      if (!demo && (!Number.isInteger(id) || id <= 0)) return res.status(401).json({ error:'DiDE hesabınızla giriş yapın.' });
      const now = Date.now();
      if (limits.has(id) && now - limits.get(id) < 3000) return res.status(429).json({ error:'Yeni bir kayıt için 3 saniye bekleyin.' });
      // Bound this in-process, best-effort limiter. Distributed deployments need a shared limiter.
      for (const [key,time] of limits) if (now-time > 60000) limits.delete(key);
      limits.set(id,now);
      const item = await store.add(record,id);
      res.status(201).json(item);
    } catch(e) { next(e); }
  });
  router.use((err,_req,res,_next) => {
    const status = err.status || (err.type === 'entity.too.large' ? 413 : 500);
    if (status >= 500) console.error('[BlindSpot]',err.message);
    res.status(status).json({ error:status < 500 ? err.message : 'BlindSpot veritabanına ulaşılamadı. Kurulum ve migration adımını kontrol edin.' });
  });
  return router;
};
