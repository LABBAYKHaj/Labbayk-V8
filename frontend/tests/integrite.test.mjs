import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
test('45B verrouillée identique à la référence validée',()=>{
 const data=readFileSync('dist/index.html');
 assert.equal(createHash('sha256').update(data).digest('hex'),'dedb2f95e9d4bc1c62fde33976729c958a7ea21561b18a6d92964db068dad428');
});
