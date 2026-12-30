import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
test('Interface verrouillée du ticket 15 identique à la référence candidate',()=>{
 const data=readFileSync('dist/index.html');
 assert.equal(createHash('sha256').update(data).digest('hex'),'3e22e913b7f088bd612cb77b99fd972c6c0a959688016cbc76b2dbf71c1c5ab4');
});
