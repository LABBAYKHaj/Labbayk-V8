// Banc isolé sur la boucle locale. Les profils sont tous fictifs.
import {createServer} from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createLab} from './tests/banc.cjs';
const port=Number(process.argv[2]||4393);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Port local invalide.');
const origin='http://127.0.0.1:'+port;
const lab=await createLab();
const resources=new Map();
for(const file of ['index.html','style.css','app.js','dossier.js','chambres.js','paiements.js','plans.js']){
  resources.set(file==='index.html'?'/':'/'+file,readFileSync(new URL(file,import.meta.url)));
}
const booking=fileURLToPath(new URL('../commerce-local/reservations-pdf.js',import.meta.url));
if(!existsSync(booking))throw Error('Les PDF du lot 2 sont requis (n° 40).');
resources.set('/bon.js',readFileSync(booking));
const encode=(_,v)=>typeof v==='bigint'?{$nat:String(v)}:v;
const decode=(_,v)=>v&&typeof v.$nat==='string'&&Object.keys(v).length===1?BigInt(v.$nat):v;
let queue=Promise.resolve();
const server=createServer(async(req,res)=>{
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; img-src data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('X-Content-Type-Options','nosniff');
  const reply=(value,code=200)=>{
    res.writeHead(code,{'Content-Type':'application/json'});
    res.end(JSON.stringify(value,encode));
  };
  if('http://'+req.headers.host!==origin||req.headers.origin&&req.headers.origin!==origin)return reply({},403);
  if(req.method==='GET'&&resources.has(req.url)){
    const type=req.url==='/'?'text/html':req.url==='/style.css'?'text/css':'text/javascript';
    res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});res.end(resources.get(req.url));return;
  }
  if(req.method!=='POST'||req.url!=='/local'||req.headers.origin!==origin||
    req.headers['content-type']!=='application/json')return reply({},403);
  try{
    let body='';
    req.setEncoding('utf8');
    for await(const chunk of req){body+=chunk;if(body.length>65536)return reply({},413)}
    const {role,method,args}=JSON.parse(body,decode);
    if(method==='profiles')return reply({profiles:lab.profiles,pdf:resources.has('/bon.js')});
    if(!Object.hasOwn(lab.profiles,role)||!Array.isArray(args)||typeof method!=='string')return reply({},400);
    const task=queue.then(()=>lab.request(role,method,args));
    queue=task.catch(()=>{});
    reply(await task);
  }catch{reply({},400)}
});
server.listen(port,'127.0.0.1',()=>console.log('Suivi local prêt sur '+origin));
process.on('SIGTERM',()=>server.close(()=>lab.close()));
