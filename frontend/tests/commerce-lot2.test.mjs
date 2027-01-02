import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {methods} from '../commerce-local/droits.js';

const require = createRequire(import.meta.url);
const root = new URL('../commerce-local/', import.meta.url);

test('Nº 19 · le portail et le banc restent indépendants du build Commerce courant', () => {
  for (const file of ['compiler.mjs', 'transport.js', 'tests/transport.js', 'tests/banc.cjs',
    'tests/connexion.test.mjs', 'tests/reservations-local.test.mjs']) {
    const source = fs.readFileSync(new URL(file, root), 'utf8');
    assert.doesNotMatch(source, /Commerce\/build|load\(['"]Commerce['"]/, file);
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
