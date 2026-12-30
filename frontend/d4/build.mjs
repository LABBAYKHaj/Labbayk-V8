import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {versionPng} from './version.mjs';
import {pathToFileURL} from 'node:url';

export const types = Object.freeze({
  'index.html':'text/html; charset=utf-8',
  'manifest.webmanifest':'application/manifest+json',
  'labbayk-192.png':'image/png',
  'labbayk-512.png':'image/png',
  'labbayk-maskable-512.png':'image/png'
});
export const hash = data=>createHash('sha256').update(data).digest('hex');

// Décorer uniquement le gabarit reconnu. Ne pas changer les scripts ou leurs autorisations.
export function withD4(html){
  const icon='<link rel="icon" href="data:,">';
  const img='img-src data:;';
  if(html.split(icon).length!==2 || html.split(img).length!==2 ||
     /manifest-src|rel="manifest"/.test(html))throw Error('Gabarit D4 inattendu');
  return html.replace(img,"img-src data: 'self'; manifest-src 'self';")
    .replace(icon,'<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" type="image/png" sizes="192x192" href="/labbayk-192.png">');
}
export function packageD4(html){
  let page=withD4(html);
  const files={...types};
  let marker;
  if(page.includes('connect-src https://icp-api.io;')){
    if(page.split('<title>').length!==2||page.includes('<meta name="labbayk-version"'))
      throw Error('Gabarit de version inattendu');
    const id=hash(page).slice(0,16);
    page=page.replace('<title>','<meta name="labbayk-version" content="'+id+'">\n<title>');
    marker=versionPng(id);
    files['version.png']='image/png';
  }
  return Object.entries(files).map(([name,type])=>{
    const data=name==='index.html'?Buffer.from(page):
      name==='version.png'?marker:readFileSync(new URL(name,import.meta.url));
    return {name,type,data,sha256:hash(data)};
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const html=readFileSync('dist/index.html','utf8');
  if(!html.includes("connect-src 'none'") || hash(html)!=='3e22e913b7f088bd612cb77b99fd972c6c0a959688016cbc76b2dbf71c1c5ab4')
    throw Error('Référence verrouillée du ticket 15 attendue');
  const entries=packageD4(html);
  mkdirSync('dist-d4',{recursive:true});
  for(const item of entries){
    writeFileSync('dist-d4/'+item.name,item.data);
    console.log(item.sha256,item.name,item.type);
  }
}
