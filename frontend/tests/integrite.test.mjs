import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
test('Interface verrouillée avec rattachement identique à la référence candidate',()=>{
 const data=readFileSync('dist/index.html');
 assert.equal(createHash('sha256').update(data).digest('hex'),'18ed38c229740b94f111c4322ad9bfbe28127a2ea62cc57f1332e9a06b56915b');
});
