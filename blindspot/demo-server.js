'use strict';
// ISOLATED DEMO ONLY: no DiDE authentication, database, real reports or saved users.
const express = require('express');
const path = require('path');
const { MemoryStore } = require('./store');
const { AREA, DAY } = require('./core');
const router = require('./router');
function createDemo() {
  const app = express();
  const now = Date.now();
  const samples = [
    [1,2,'litter','not_seen',1,'ÖRNEK: Patika girişinde görünür çöp görmedim.'],
    [4,3,'litter','issue',2,'ÖRNEK: Otobüs durağı yanında ambalaj atıkları.'],
    [4,3,'litter','not_seen',1,'ÖRNEK: Aynı hücrenin başka bir noktasında sorun görmedim.'],
    [2,5,'litter','not_seen',45,'ÖRNEK: Eski gözlem; yeniden kontrol gerekli.'],
    [6,4,'lighting','issue',1,'ÖRNEK: Akşam kontrolünde bir lamba çalışmıyordu.'],
    [3,1,'accessibility','not_seen',4,'ÖRNEK: Yalnızca seçtiğim rampada engel görmedim.']
  ].map(([x,y,topic,outcome,age,note],i) => ({ id:i+1,cell_id:`B-${x}-${y}`,topic,outcome,note,
    lng:AREA.west+(x+0.5)*AREA.dx,lat:AREA.south+(y+0.5)*AREA.dy,
    observed_at:new Date(now-age*DAY).toISOString(),created_at:new Date(now).toISOString() }));
  app.use('/api/blindspot',router({ store:new MemoryStore(samples),demo:true,auth:(_req,_res,next)=>next() }));
  app.get('/',(_req,res)=>res.redirect('/blindspot.html'));
  app.get('/health',(_req,res)=>res.json({ ok:true,mode:'demo' }));
  app.use(express.static(path.join(__dirname,'../public')));
  return app;
}
if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createDemo().listen(port,'0.0.0.0',()=>console.log(`BlindSpot DEMO: http://localhost:${port}/blindspot.html — temporary sample data only`));
}
module.exports = { createDemo };
