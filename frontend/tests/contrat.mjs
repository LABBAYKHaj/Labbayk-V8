// Rapprochement local avec la branche backend compilée. Aucun appel réseau.
import {readFileSync as read, writeFileSync, existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const base=resolve(process.argv[2]||'..');
const source=p=>read(join(base,p));
const sha=b=>createHash('sha256').update(b).digest('hex');
const same=(local,remote)=>assert.deepEqual(sha(read(local)),sha(source(remote)),remote);
for(const name of ['Entreprise','Temoin']){
  same('reference/'+name+'.idl.cjs','backend/'+name+'/build/'+name+'.idl.cjs');
  for(const dir of ['backend/','backend/essai-1c/']){
    const file=name+'.did';
    assert.equal(sha(source(dir+name+'/build/'+file)),sha(source('contrat/'+file)),dir+file);
  }
}
same('reference/Entreprise.did','contrat/Entreprise.did');
same('src/registry.cjs','backend/essai-1c/interface-idl-45b.cjs');
const fixtures=[
 ['Entreprise/build/Entreprise.wasm','inscription/Entreprise-45B.wasm','a314a2bb8b937b40ef554f67a04df113d6d226eaa9eb8f686d8bcc27d80ede59'],
 ['Temoin/build/Temoin.wasm','reference/Temoin-43.wasm','c0090dab610e07c67607343b75b7536cbfdb87237793f43ac40da3bd4f81a1d3'],
 ['src/Entreprise.mo','inscription/Entreprise.mo','e986af7ce18058dfe457d36db1100342d224f529df58af5868e57e85d08bdd2d']
];
for(const [file,dest,expected] of fixtures){
 const data=source('backend/essai-1c/'+file);
 assert.equal(sha(data),expected,file);
 if(existsSync(dest)) assert.equal(sha(read(dest)),expected,dest);
 else writeFileSync(dest,data,{flag:'wx'});
}
console.log('Contrats, client 45B et modules de test conformes.');
