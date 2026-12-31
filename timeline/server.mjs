import {account} from './accounts.mjs';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {read,series,compare} from '../public/timeline/time.mjs';
const files=new Map();
for(const file of ['index.html','app.mjs','time.mjs','style.css','leaflet.js','leaflet.css','leaflet-heat.js','demo.geojson','wc.geojson','Leaflet-LICENSE.txt','Heat-LICENSE.txt']){
 const type={html:'text/html',css:'text/css',mjs:'text/javascript',js:'text/javascript',geojson:'application/geo+json',txt:'text/plain'}[file.split('.').at(-1)];
 files.set('/timeline/'+file,[type,readFileSync(new URL('../public/timeline/'+file,import.meta.url))]);
}
const sample=JSON.parse(files.get('/timeline/demo.geojson')[1]);
export const server=createServer((req,res)=>{
 const path=req.url.split('?')[0];
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: https://tile.openstreetmap.org; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
 if(path.startsWith('/timeline/account/'))return account(req,res,path.slice('/timeline/account/'.length));
 if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
 if(path==='/'||path==='/timeline')return res.writeHead(302,{Location:'/timeline/'}).end();
 if(path==='/health')return res.writeHead(200,{'Content-Type':'application/json'}).end('{"ok":true}');
 if(path==='/sample-time'){
  const s=series(read(sample).rows);
  const {current,previous,delta}=compare(s.at(-1).items,s.at(-2).items);
  return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({current,previous,delta}));
 }
 const item=files.get(path==='/timeline/'?'/timeline/index.html':path);
 if(!item)return res.writeHead(404).end();
 res.writeHead(200,{'Content-Type':item[0]+'; charset=utf-8'}).end(item[1]);
});
