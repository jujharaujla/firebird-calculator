import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparePixels,importScreen} from '../compare.js';

test('difference map counts pixels once and uses the complete 320 × 240 frame',()=>{
  const size=320*240*4;
  const a=new Uint8ClampedArray(size),b=a.slice();
  assert.equal(comparePixels(a,b).changed,0);
  b.set([10,20,30,255],0);
  b[size-2]=1;
  const {changed,diff}=comparePixels(a,b);
  assert.equal(changed,2);
  assert.equal(diff.length,size);
  assert.deepEqual([...diff.slice(0,4)],[124,62,49,255]);
  assert.deepEqual([...diff.slice(size-4)],[66,33,49,255]);
  assert.equal(comparePixels(a,b.fill(255)).changed,76800);
  assert.throws(()=>comparePixels(a,b.slice(1)),/dimensions/);
});

test('reject oversized files, disguised images and excessive PNG dimensions before decoding',async()=>{
  await assert.rejects(importScreen({size:8388609}),/PNG/);
  const header=new DataView(new ArrayBuffer(33));
  await assert.rejects(importScreen(new Blob([header])),/PNG/);
  for(const [i,n] of [0x89504e47,0x0d0a1a0a,13,0x49484452,40960,30720].entries()) header.setUint32(4*i,n);
  await assert.rejects(importScreen(new Blob([header])),/PNG/);
  header.setUint32(16,320);header.setUint32(20,239);
  await assert.rejects(importScreen(new Blob([header])),/PNG/);
});
