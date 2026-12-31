import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
test('Interface verrouillée R4 identique à la référence candidate',()=>{
 const data=readFileSync('dist/index.html');
 assert.equal(createHash('sha256').update(data).digest('hex'),'3b31ef089a5ce37802e4e244fdeafca8a622bb216e58dead95768349b38540f8');
});
