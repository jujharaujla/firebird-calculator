// Optional provenance check for a clean release, independent of normal development tests.
import {readFile, lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const calculator=new URL('../calculator/',import.meta.url);
const lock=JSON.parse(await readFile(new URL('../calculator-release.json',import.meta.url)));
const names=Object.keys(lock.files);
for(const name of ['source/core/cpu.cpp','source/browser/bridge.cpp','web/runtime/firebird.wasm','firmware/calculator.c','web/runtime/calculator.bin','LICENSE'])
  assert.ok(Object.hasOwn(lock.files,name),name);
for(const name of names) {
  assert.ok(/^[a-z\d_+./ -]+$/i.test(name)&&!name.split('/').some(s=>['','..','.'].includes(s)),name);
  const file=new URL(name,calculator);
  assert.ok((await lstat(file)).isFile(),name);
  assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'),lock.files[name],name);
}
assert.equal(lock.version,JSON.parse(await readFile(new URL('package.json',calculator))).version);
console.log('Verified '+names.length+' files from '+lock.name+' '+lock.version);
