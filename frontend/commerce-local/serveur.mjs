import {createServer} from 'node:http';
import {targets} from './cibles.mjs';
import {compile} from './compiler.mjs';
const config=targets(...process.argv.slice(2));
const html=await compile(config);
const {host,hostname,port}=new URL(config.origin);
const server=createServer((req,res)=>{
  if(req.method!=='GET'||req.url!=='/'||req.headers.host!==host||
     (req.headers['sec-fetch-site'] && !['none','same-origin'].includes(req.headers['sec-fetch-site']))){
    res.writeHead(403);res.end();return;
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
    'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
    'Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"frame-ancestors 'none'"});
  res.end(html);
});
server.listen(Number(port),hostname,()=>console.log('Portail de test local',config.origin,'— passerelle',config.gateway));
