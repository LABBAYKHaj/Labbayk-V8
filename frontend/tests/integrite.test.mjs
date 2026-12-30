import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
test('Interface verrouillée avec rattachement identique à la référence candidate',()=>{
 const data=readFileSync('dist/index.html');
 assert.equal(createHash('sha256').update(data).digest('hex'),'1db883d00e7835d17b8d4a3ebd420835844ef76b271c855fc445158d00c77574');
});
