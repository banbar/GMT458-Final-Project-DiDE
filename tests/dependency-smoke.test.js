'use strict';
// Compatibility checks only. No email is sent and no external service is contacted.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bodyParser = require('body-parser');
const multer = require('multer');
const nodemailer = require('nodemailer');

test('updated mail library builds DiDE-style text/html messages without SMTP', async () => {
  const transport = nodemailer.createTransport({ jsonTransport:true });
  const result = await transport.sendMail({
    from:'DiDE <noreply@example.com>', to:'student@example.com',
    subject:'DiDE — e-posta doğrulama denemesi',
    text:'Bu yalnızca bir yerel uyumluluk testidir.',
    html:'<p>Bu yalnızca bir yerel uyumluluk testidir.</p>'
  });
  const message = JSON.parse(result.message);
  assert.equal(message.subject,'DiDE — e-posta doğrulama denemesi');
  assert.deepEqual(result.envelope.to,['student@example.com']);
  assert.ok(message.html.includes('yerel uyumluluk'));
  transport.close();
});

test('updated body parser handles ordinary JSON and URL-encoded forms', async t => {
  const app = express();
  app.post('/json',bodyParser.json(),(req,res)=>res.json({name:req.body.name}));
  app.post('/form',bodyParser.urlencoded({extended:true}),(req,res)=>res.json({name:req.body.name}));
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const json = await fetch(base+'/json',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Elif Ertuğrul'})});
  assert.equal(json.status,200);
  assert.equal((await json.json()).name,'Elif Ertuğrul');
  const form = await fetch(base+'/form',{method:'POST',body:new URLSearchParams({name:'Beytepe gözlemi'})});
  assert.equal(form.status,200);
  assert.equal((await form.json()).name,'Beytepe gözlemi');
});

test('updated upload library accepts an ordinary in-memory multipart upload', async t => {
  const app = express();
  const upload = multer({storage:multer.memoryStorage(),limits:{fileSize:1024}});
  app.post('/upload',upload.single('file'),(req,res)=>res.json({name:req.file.originalname,size:req.file.size}));
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const data = new FormData();data.append('file',new Blob(['DEMO'],{type:'text/plain'}),'demo.txt');
  const response = await fetch(`http://127.0.0.1:${server.address().port}/upload`,{method:'POST',body:data});
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{name:'demo.txt',size:4});
});
