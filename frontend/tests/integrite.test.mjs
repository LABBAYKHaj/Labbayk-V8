import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
test('Interface Aa verrouillée identique à la référence candidate',()=>{
 const data=readFileSync('dist/index.html');
 assert.equal(createHash('sha256').update(data).digest('hex'),'a3bd0aaa35eb5a843b0939cde4b8f4335713b55a37ace2028214d111304b368f');
});
