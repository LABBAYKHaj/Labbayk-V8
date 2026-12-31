import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
test('Interface verrouillée R4 identique à la référence candidate',()=>{
 const data=readFileSync('dist/index.html');
 assert.equal(createHash('sha256').update(data).digest('hex'),'7accd59a46e020fad40434b6f0324fcc61d969dfb76cc8a02d369b19bf4c64cd');
});
