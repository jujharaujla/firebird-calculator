import {test} from 'node:test';
import assert from 'node:assert/strict';
import {macPackage, readRanges} from '../web/mac-package.js';

function stream(chunks,onCancel=()=>{}) {
  return new ReadableStream({
    pull(controller) {
      const chunk=chunks.shift();
      if (!chunk) controller.close();
      else controller.enqueue(Uint8Array.from(chunk));
    },
    cancel:onCancel,
  }, {highWaterMark:0});
}

test('read selected installer ranges across chunk boundaries without consuming the tail',async()=>{
  const chunks=[[1,2],[3,4,5],[6,7],[8,9,10,11],[12,13,14]];
  const progress=[];
  let cancelled=false;
  const [a,b]=await readRanges(stream(chunks,()=>cancelled=true),[[1,5],[7,3]],p=>progress.push(p));
  assert.deepEqual([...a],[2,3,4,5,6]);
  assert.deepEqual([...b],[8,9,10]);
  assert.deepEqual(progress,[20,50,70,100]);
  assert.equal(cancelled,true);
  assert.equal(chunks.length,1);
});

test('reject early EOF, abort a read promptly and require the recognized archive header',async()=>{
  await assert.rejects(readRanges(stream([[1,2,3]]),[[1,3]]),/Premium Teacher/);
  let cancelled=false;
  await assert.rejects(readRanges(stream([[1],[2,3]],()=>cancelled=true),[[0,3]],()=>{
    throw new DOMException('Stop','AbortError');
  }),{name:'AbortError'});
  assert.equal(cancelled,true);
  await assert.rejects(macPackage(new Blob(['wrong package']),29),/Premium Teacher/);
  let slice;
  const fake={size:470947743,slice:(a,b)=>{
    slice=[a,b];
    return new Blob([new Uint8Array(b-a)]);
  }};
  await assert.rejects(macPackage(fake,29),/Premium Teacher/);
  assert.deepEqual(slice,[2264,77467]);
  await assert.rejects(macPackage(fake,31),/Premium Teacher/);
});
