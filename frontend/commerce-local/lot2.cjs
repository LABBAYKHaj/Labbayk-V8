'use strict';
// Références du nº 19 uniquement. Le build courant peut déjà contenir les lots suivants.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const hashes = require('../../backend/EMPREINTES.json');

function check(file, expected, manifest = true) {
  const data = fs.readFileSync(path.resolve(__dirname, '../..', file));
  const digest = createHash('sha256').update(data).digest('hex');
  if (digest !== expected || (manifest && hashes[file] !== expected)) {
    throw Error('Référence différente pour ' + file);
  }
  return data;
}

module.exports = function readLot2() {
  check('contrat/Commerce-lot2.did', '53bc0ef0bee1f9f571b0b0535ce8925d41184d11bf34f80f66210f101bc4f8e4');
  check('frontend/reference/Commerce-lot2.idl.cjs', '0a21dfac1c2f9656dc49ecb41033f6e0721ce61864d51ef82e4b2f3a309a70ba', false);
  return check('backend/ref/Commerce-lot2.wasm', 'd3dde551978fcf6b6f34caadc4d5a361e70cee3ce80d48766b4d236371ab40d1');
};
