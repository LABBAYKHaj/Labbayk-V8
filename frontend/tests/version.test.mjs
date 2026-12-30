import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {packageD4,hash,withD4} from '../d4/build.mjs';
import {versionPng} from '../d4/version.mjs';
import {readVersion} from '../src/version.js';

// Gabarit sans destination ni acteur. Aucune requête dans ces tests.
const locked=readFileSync('dist/index.html','utf8');
const fixture=locked.replace("connect-src 'none';","connect-src https://icp-api.io;");
function pixels(png){
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),16);
  assert.equal(png.readUInt32BE(20),8);
  assert.equal(png.subarray(37,41).toString(),'IDAT');
  const raw=inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
  assert.equal(raw.length,24);
  const rgba=[];
  for(let y=0;y<8;y++){
    assert.equal(raw[y*3],0);
    for(let x=0;x<16;x++){
      const value=(raw[y*3+1+(x>>3)]&(128>>(x%8)))?255:0;
      rgba.push(value,value,value,255);
    }
  }
  return rgba;
}

test('Version D4 calculée sur la page, sans modifier les autorisations ni les quatre fichiers installables',()=>{
  const base=packageD4(locked), files=packageD4(fixture);
  assert.equal(base.length,5);
  assert.equal(files.length,6);
  assert.deepEqual(files.slice(1,5),base.slice(1));
  const id=hash(withD4(fixture)).slice(0,16);
  const tag='<meta name="labbayk-version" content="'+id+'">\n';
  assert.equal(files[0].data.toString().replace(tag,''),withD4(fixture));
  assert.equal(files[5].name,'version.png');
  assert.equal(files[5].type,'image/png');
  assert.equal(readVersion(pixels(files[5].data)),id);
  assert.equal(packageD4(fixture)[5].sha256,files[5].sha256);
  assert.notEqual(packageD4(fixture+'\n')[5].sha256,files[5].sha256);
  assert.throws(()=>packageD4(fixture.replace('<title>',tag+'<title>')));
});
test('Un repère incomplet, transparent ou illisible ne signifie jamais « à jour »',()=>{
  assert.throws(()=>versionPng('incorrect'));
  const id='0001abcdef4578ff', data=pixels(versionPng(id));
  assert.equal(readVersion(data),id);
  assert.equal(readVersion(data.slice(4)),null);
  for(const value of [[0,0,0,0],[255,255,255,255],[1,1,1,255],[0,255,0,255]]){
    assert.equal(readVersion([...value,...data.slice(4)]),null);
  }
});
