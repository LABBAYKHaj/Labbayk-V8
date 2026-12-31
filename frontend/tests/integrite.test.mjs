import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
test('Interface verrouillée R4 identique à la référence candidate',()=>{
 const data=readFileSync('dist/index.html');
 assert.equal(createHash('sha256').update(data).digest('hex'),'39e619f9e1fc043f271b0147be4e61ea5b1d7ea6c1b2e69d44b4db4b773fc8d8');
});
