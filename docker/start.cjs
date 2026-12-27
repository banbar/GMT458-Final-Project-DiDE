const fs=require('fs'),path=require('path'),crypto=require('crypto'),{execFileSync}=require('child_process');
process.chdir(path.join(__dirname,'..'));
const keyfile='.env.weather.local';
const fields=['DIDE_DB_PASSWORD','DIDE_EMAIL_KEY','DIDE_JWT','DIDE_DEMO_PASSWORD'];
if(!fs.existsSync(keyfile)){
  fs.writeFileSync(keyfile,fields.map(name=>name+'='+crypto.randomBytes(name==='DIDE_DEMO_PASSWORD'?10:32).toString('hex')).join('\n')+'\n',{flag:'wx',mode:0o600});
}
const env={...process.env};
for(const line of fs.readFileSync(keyfile,'utf8').split(/\r?\n/)){
  const [key,value]=line.split('=');
  if(fields.includes(key))env[key]=value;
}
const docker=(...args)=>execFileSync('docker',args,{env,stdio:'inherit',windowsHide:true});
// The original installer saved a hex-only seed. Derive a policy-compliant
// demo password without rewriting any existing keys.
if(/^[a-f0-9]{20}$/.test(env.DIDE_DEMO_PASSWORD))env.DIDE_DEMO_PASSWORD+='Aa1!';
const compose=(...args)=>docker('compose','--env-file',keyfile,'-f','compose.weather.yaml',...args);
try{
  docker('version','--format','Docker Engine {{.Server.Version}}');
  compose('config','--quiet');
  compose('up','--build','-d','--wait','--wait-timeout','200');
  compose('ps');
  compose('exec','-T','-e','DIDE_DEMO_PASSWORD','web','node','docker/demo.cjs');
  const url='http://127.0.0.1:33061/';
  console.log(url,'\nMailpit: http://127.0.0.1:8026/\npgAdmin: 127.0.0.1:55461 / dide_ankara / dide');
  console.log('Local demo: weatherdemo\nPassword:',env.DIDE_DEMO_PASSWORD);
  if(process.platform==='win32')execFileSync('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true});
}catch(e){console.error(e.message);process.exitCode=1}
