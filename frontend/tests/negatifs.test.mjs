// Chaque script est exécuté tel quel dans une copie jetable sous frontend.
// Les modules Node sont résolus depuis le parent. Aucun fichier original n'est modifié.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const idl = 'reference/Entreprise.idl.cjs';
const candid = 'reference/Entreprise.did';
const simulator = 'inscription/wasm-local.cjs';
const sha = data => createHash('sha256').update(data).digest('hex');
const scenarios = [
  ['tests/contrat.mjs', idl, [], 'backend/Entreprise/build/Entreprise.idl.cjs'],
  ['tests/wasm-check.cjs', candid, ['src/registry.cjs', simulator, idl]],
  ['inscription/verifier.cjs', idl, [simulator]]
];

for (const [script, target, dependencies, counterpart] of scenarios) {
  test(script + ' rejette une référence altérée avec le code 1', t => {
    const tmp = mkdtempSync(join(root, '.essai-negatif-'));
    t.after(() => rmSync(tmp, {recursive:true, force:true}));
    function put(file, data) {
      const dest = join(tmp, file);
      mkdirSync(dirname(dest), {recursive:true});
      writeFileSync(dest, data, {flag:'wx'});
    }
    for (const file of [script, ...dependencies]) put(file, readFileSync(join(root, file)));
    const original = readFileSync(join(root, target));
    const changed = Buffer.concat([original, Buffer.from('\n')]);
    put(target, changed);
    if (counterpart) put(counterpart, original);
    const result = spawnSync(process.execPath, [script, ...(counterpart ? [tmp] : [])],
      {cwd:tmp, encoding:'utf8', timeout:15000});
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, 1, result.stderr);
    // Un module absent, une autre assertion ou une erreur de syntaxe ne valent pas réussite.
    assert.match(result.stderr, /ERR_ASSERTION/);
    for (const bytes of [original, changed]) {
      assert.ok(result.stderr.includes(sha(bytes)), result.stderr);
    }
  });
}
