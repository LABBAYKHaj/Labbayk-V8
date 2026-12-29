import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
const root=process.cwd();
const expected=readFileSync('dist/index.html','utf8');
const initial=JSON.parse(readFileSync('cibles.json'));
const manifest=JSON.parse(readFileSync('hebergement/site/.well-known/ic-architecture'));
test('manifeste séparé du HTML hors ligne, destinations absentes et réglage d’autorisation inactif',()=>{
  assert.deepEqual(readdirSync('dist'),['index.html']);
  assert.deepEqual(initial,{autorisation1C:false,'LBK8-ESSAI-REGISTRE':'','LBK8-ESSAI-TEMOIN':'','LBK8-ESSAI-INTERFACE':''});
  for(const {id} of manifest.canisters)assert.ok(!expected.includes(id));
  assert.ok(!expected.includes('ic-architecture') && expected.includes("connect-src 'none'"));
  assert.ok(expected.includes('Confidentialité') && expected.includes('#confidentialite'));
});
test('le générateur de contrôle refuse un changement de drapeau ou de cibles avant toute compilation',()=>{
  const dir=mkdtempSync(join(tmpdir(),'labbayk-verrou-'));
  const filled={...initial};
  for(const {name,id} of manifest.canisters)filled['LBK8-ESSAI-'+(name==='frontend'?'INTERFACE':name.toUpperCase())]=id;
  try {
    for(const variant of [{...initial,autorisation1C:true},filled,{...filled,autorisation1C:true}]){
      writeFileSync(join(dir,'cibles.json'),JSON.stringify(variant));
      const outcome=spawnSync(process.execPath,[resolve(root,'build.mjs')],{cwd:dir,encoding:'utf8'});
      assert.equal(outcome.status,1);
      assert.match(outcome.stderr,/ne génère que la version verrouillée/);
      assert.deepEqual(readdirSync(dir),['cibles.json']);
    }
  }finally{rmSync(dir,{recursive:true,force:true})}
  assert.equal(readFileSync('dist/index.html','utf8'),expected);
});
