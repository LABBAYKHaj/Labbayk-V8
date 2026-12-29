import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withD4,packageD4} from '../d4/build.mjs';
const aa=readFileSync('dist/index.html','utf8');
const files=packageD4(aa);
const html=files[0].data.toString();
const manifest=JSON.parse(files[1].data);
test('D4 — identité locale, démarrage autonome et même origine',()=>{
  assert.equal(files[1].type,'application/manifest+json');
  assert.ok(html.includes('<link rel="manifest" href="/manifest.webmanifest">'));
  assert.equal(manifest.display,'standalone');
  assert.ok(manifest.name && manifest.short_name);
  for(const key of ['start_url','scope','id'])assert.equal(manifest[key],'/');
  assert.equal(manifest.prefer_related_applications,false);
});
test('D4 — dimensions et types des trois PNG embarqués',()=>{
  assert.equal(manifest.icons.length,3);
  for(const [size,purpose] of [[192,'any'],[512,'any'],[512,'maskable']]){
    const icon=manifest.icons.find(i=>i.purpose===purpose && i.sizes===size+'x'+size);
    assert.equal(icon.type,'image/png');
    const asset=files.find(f=>'/'+f.name===icon.src);
    assert.equal(asset.type,icon.type);
    assert.equal(asset.data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    for(const offset of [16,20])assert.equal(asset.data.readUInt32BE(offset),size);
  }
});
test('D4 — seuls les liens et les sources locales du manifeste et des images changent',()=>{
  assert.ok(html.includes("connect-src 'none'"));
  assert.ok(html.includes("img-src data: 'self'; manifest-src 'self';"));
  assert.ok(html.slice(html.indexOf('<style>'))===aa.slice(aa.indexOf('<style>')));
  assert.throws(()=>withD4(html));
  assert.throws(()=>withD4(aa.replace('img-src data:;','')));
  for(const {id} of JSON.parse(readFileSync('hebergement/site/.well-known/ic-architecture')).canisters)
    for(const file of files)assert.ok(!file.data.includes(id));
});
test('D4 — empreintes du paquet local soumis à relecture',()=>{
  const reference=JSON.parse(readFileSync('d4/empreintes.json'));
  assert.deepEqual(Object.fromEntries(files.map(f=>[f.name,f.sha256])),reference);
});
