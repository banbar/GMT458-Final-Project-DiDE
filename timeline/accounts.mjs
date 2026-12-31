import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { homedir } from 'node:os';
import { join } from 'node:path';

const derive = promisify(scrypt);
const nonce = () => randomBytes(32).toString('hex');
const digest = s => createHash('sha256').update(s).digest('hex');
let storage, busy=0;
function registrationRules(value){
 return [value.length>=8 && value.length<=24,/[A-Z]/.test(value),/[a-z]/.test(value),/[0-9]/.test(value),/^[a-zA-Z0-9]+$/.test(value)];
}
const attempts=new Map();
function database(){
 if(storage)return storage;
 storage=new DatabaseSync(process.env.TIMELINE_DB || join(homedir(),'.dide-timeline.sqlite'));
 storage.exec(`CREATE TABLE IF NOT EXISTS account (
   name TEXT PRIMARY KEY, salt TEXT NOT NULL, verifier BLOB NOT NULL, prefs TEXT
 );
 CREATE TABLE IF NOT EXISTS session (
   id TEXT PRIMARY KEY, name TEXT NOT NULL, expiry INTEGER NOT NULL
 );`);
 return storage;
}
export async function account(req,res,route){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type','application/json');
 const send=(status,data)=>{res.writeHead(status);res.end(JSON.stringify(data))};
 const fail=(status,error)=>send(status,{error});
 const host=req.headers.host;
 const local=/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
 const cookieName=local?'tm_local':'__Host-tm';
 const cookie=(id,ttl)=>res.setHeader('Set-Cookie',cookieName+'='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+ttl+(local?'':'; Secure'));
 const token=(req.headers.cookie||'').split(/;\s*/).find(x=>x.startsWith(cookieName+'='))?.split('=')[1]||'';
 const key=digest(token);
 try{
  const db=database();
  const user=db.prepare('SELECT a.name, a.prefs FROM account a JOIN session s ON a.name=s.name WHERE s.id=? AND expiry>?').get(key,Date.now());
  const profile=u=>({name:u?.name||null,prefs:u?.prefs?JSON.parse(u.prefs):null});
  if(route==='me'&&req.method==='GET')return send(200,profile(user));
  if(req.method!=='POST')return fail(405,'method');
  if(req.headers.origin!==(local?'http':'https')+'://'+host||req.headers['content-type']!=='application/json'||req.headers['x-timeline']!=='1')return fail(403,'origin');
  let body='';
  req.setEncoding('utf8');
  for await(const chunk of req){body+=chunk;if(body.length>2048)return fail(413,'size')}
  let data;
  try{data=JSON.parse(body)}catch{return fail(400,'invalid')}
  if(route==='logout'){
   db.prepare('DELETE FROM session WHERE id=?').run(key);cookie('',0);return send(200,profile(null));
  }
  if(route==='prefs'){
   if(!user)return fail(401,'login');
   const prefs={dark:!!data?.dark,tr:!!data?.tr,osm:!!data?.osm};
   db.prepare('UPDATE account SET prefs=? WHERE name=?').run(JSON.stringify(prefs),user.name);
   return send(200,{name:user.name,prefs});
  }
  if(!['signup','login'].includes(route))return fail(404,'unknown');
  const name=String(data?.name||'').trim().toLowerCase(),password=data?.password;
  if(!/^[a-z0-9_]{3,24}$/.test(name)||typeof password!=='string'||password.length<8||password.length>128)return fail(400,'invalid');
  if(route==='signup'&&!registrationRules(password).every(Boolean))return fail(400,'weak');
  for(const [k,a] of attempts)if(a.until<=Date.now())attempts.delete(k);
  const addr=req.socket.remoteAddress;
  for(const [k,max] of [['name:'+name,10],['ip:'+addr,80]]){
   if(!attempts.has(k))attempts.set(k,{count:0,until:Date.now()+300000});
   if(++attempts.get(k).count>max||busy>=2)return fail(429,'wait');
  }
  const stored=db.prepare('SELECT * FROM account WHERE name=?').get(name);
  const salt=route==='login'&&stored?stored.salt:nonce();
  let verifier;
  busy++;
  try{verifier=await derive(password,salt,64,{N:131072,r:8,p:1,maxmem:160*1024*1024})}finally{busy--}
  if(route==='signup'){
   if(!db.prepare('INSERT OR IGNORE INTO account(name,salt,verifier) VALUES(?,?,?)').run(name,salt,verifier).changes)return fail(409,'taken');
  }else if(!stored||!timingSafeEqual(verifier,stored.verifier))return fail(401,'denied');
  const id=nonce();
  db.prepare('DELETE FROM session WHERE id=? OR expiry<=?').run(key,Date.now());
  db.prepare('INSERT INTO session VALUES(?,?,?)').run(digest(id),name,Date.now()+28800000);
  cookie(id,28800);
  send(200,profile(stored||{name}));
 }catch{fail(500,'server')}
}
