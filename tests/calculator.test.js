import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {boot} from '../calculator/web/engine.js';
import {exactValue} from '../calculator/web/rational.js';

const calculator=new URL('../calculator/',import.meta.url);
const bytes=file=>readFile(new URL(file,calculator));
test('the single checkout includes calculator sources, license and local runtime',async()=>{
  for(const name of ['source/core/cpu.cpp','source/browser/bridge.cpp','web/runtime/firebird.wasm','firmware/calculator.c','web/runtime/calculator.bin','LICENSE'])
    assert.ok((await bytes(name)).length,name);
});
test('the bundled guest executes arithmetic locally and the rational path keeps a fraction exact',async()=>{
  const {calculate}=await boot({rom:await bytes('web/runtime/calculator.bin')});
  assert.equal(calculate('2(3+4)')[0],14);
  assert.equal(calculate('2^3^2')[0],512);
  assert.equal(exactValue('1/2+1/3'),'5/6');
});
