import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {methods,unpackCommerce} from '../commerce-local/droits.js';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../commerce-local/', import.meta.url));

test('Nº 19 · les conditions concernent uniquement un refus explicite de publication ou de reprise',()=>{
  for(const method of methods){
    const expected=['publishOffer','resumeOffer'].includes(method);
    assert.throws(()=>unpackCommerce(method,{err:{invalid:'policyRequired'}}),
      expected?{code:'policyRequired',message:/chef de l’agence.*conditions/}:
        {code:'invalid',message:'Vérifiez les valeurs saisies.'});
  }
  for(const method of ['publishOffer','resumeOffer']){
    assert.equal(unpackCommerce(method,{ok:12n}),12n);
    assert.throws(()=>unpackCommerce(method,{err:{forbidden:null}}),
      {code:'forbidden',message:'Vos droits ne permettent pas cette opération.'});
    for(const detail of ['recoveryRequired','policyRequired ','PolicyRequired','<b>policyRequired</b>'])
      assert.throws(()=>unpackCommerce(method,{err:{invalid:detail}}),
        {code:'invalid',message:'Vérifiez les valeurs saisies.'});
  }
});

// Contrôle statique des chemins directs et des deux formes de chargement du banc.
// Les empreintes restent indispensables pour les chemins construits dynamiquement.
function checkSource(source, file) {
  assert.doesNotMatch(source, /\bCommerce[\\/]+build\b|\bCommerce['"\x60]\s*,\s*['"\x60]build\b|\bload\s*\(\s*['"\x60]Commerce['"\x60]/, file);
}

test('Nº 19 · aucun nouveau fichier du portail ne doit viser le build courant', () => {
  for (const entry of fs.readdirSync(root, {recursive:true, withFileTypes:true})) {
    if (!entry.isFile() || !/\.(?:[cm]?[jt]sx?|html?|css|json|py|sh)$/i.test(entry.name)) continue;
    const path = join(entry.parentPath, entry.name);
    checkSource(fs.readFileSync(path, 'utf8'), relative(root, path));
  }
});

test('Nº 19 · reconnaître les références directes et les chargeurs du banc', () => {
  for (const source of [
    "import c from '../../backend/Commerce/build/Commerce.idl.cjs'",
    String.raw`backend\Commerce\build\Commerce.wasm`,
    "join('backend', 'Commerce', 'build', 'Commerce.did')",
    "load( 'Commerce', 'Commerce', contract, hash)"
  ]) assert.throws(() => checkSource(source, 'copie'), assert.AssertionError);
  checkSource("load('essai-1c/Entreprise', 'Entreprise', contract, hash)", 'registre');
  checkSource("require('../reference/Commerce-lot2.idl.cjs')", 'lot 2');
});

test('Nº 19 · le portail et le banc restent indépendants du build Commerce courant', () => {
  for (const file of ['compiler.mjs', 'transport.js', 'tests/transport.js', 'tests/banc.cjs',
    'tests/connexion.test.mjs', 'tests/reservations-local.test.mjs']) {
    const source = fs.readFileSync(join(root, file), 'utf8');
    if (file === 'compiler.mjs' || file === 'tests/banc.cjs') assert.match(source, /lot2\.cjs/, file);
    if (file !== 'compiler.mjs') assert.match(source, /reference\/Commerce-lot2\.idl\.cjs/, file);
  }
});

test('Nº 19 · le module gelé expose exactement les 46 appels du portail', () => {
  const wasm = require('../commerce-local/lot2.cjs')();
  const names = WebAssembly.Module.exports(new WebAssembly.Module(wasm))
    .map(e => /^canister_(?:query|update) ([A-Za-z]\w*)$/.exec(e.name)?.[1]).filter(Boolean);
  assert.equal(names.length, 46);
  assert.deepEqual(new Set(names), methods);
});

for (const suffix of ['.did', '.idl.cjs', '.wasm']) {
  test('Nº 19 · refuser une copie modifiée de Commerce-lot2' + suffix, t => {
    const readLot2 = require('../commerce-local/lot2.cjs');
    const read = fs.readFileSync;
    t.mock.method(fs, 'readFileSync', (file, ...args) => {
      const value = read(file, ...args);
      if (String(file).endsWith('Commerce-lot2' + suffix)) value[0] ^= 1;
      return value;
    });
    assert.throws(readLot2, /Référence différente pour .*Commerce-lot2/);
  });
}

test('Nº 19 · le SDK retrouve les 46 appels et leur mode dans le module gelé', () => {
  const wasm = require('../commerce-local/lot2.cjs')();
  const {IDL} = require('@icp-sdk/core/candid');
  const {idlFactory} = require('../reference/Commerce-lot2.idl.cjs');
  const fields = idlFactory({IDL})._fields;
  const exports = new Set(WebAssembly.Module.exports(new WebAssembly.Module(wasm)).map(e => e.name));
  assert.equal(fields.length, 46);
  assert.deepEqual(new Set(fields.map(([name]) => name)), methods);
  for (const [name, fn] of fields) {
    const mode = fn.annotations.includes('query') ? 'query' : 'update';
    assert.ok(exports.has('canister_' + mode + ' ' + name), name);
  }
});
