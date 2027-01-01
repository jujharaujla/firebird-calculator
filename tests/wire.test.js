import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeFrame,decodeFrame,acknowledge,packet,unpack,dataSum,decodeScreen,imageSize,readInfo} from '../wire.js';
import {Handheld,WebPort} from '../handheld.js';

test('check framing against the documented CX II address response and NavNet checksums',()=>{
  const response=encodeFrame(1,0,[128]);
  assert.equal(Buffer.from(response).toString('hex'),'0001fe010000000d000081ef80');
  assert.equal(dataSum(Buffer.from('123456789')),0x507f);
  assert.equal(dataSum([5,0,0]),0x57ad);
  const inner=packet(0x8000,0x4024,[0]);
  assert.deepEqual([...unpack(inner).body],[0]);
  inner[16]^=1;
  assert.throws(()=>unpack(inner));
  response[12]^=1;
  assert.throws(()=>decodeFrame(response));
});
test('the transport acknowledges duplicate frames and accepts a device padding byte',()=>{
  const original=encodeFrame(4,35,new Uint8Array(1460),{from:1,to:254,request:9});
  const padded=new Uint8Array(original.length+1);
  padded.set(original);padded[1472]=191;
  const frame=decodeFrame(padded);
  assert.equal(frame.body.length,1460);
  const reply=decodeFrame(acknowledge(frame));
  assert.equal(reply.service,132);
  assert.equal(reply.request,8);
  assert.equal(reply.from,254);
  assert.equal(reply.seq,35);
  assert.throws(()=>decodeFrame(original.subarray(0,50)));
  assert.throws(()=>decodeFrame(new Uint8Array(2000)));
});
test('strictly size colour frames, expand repeated RGB565 pairs and reject missing pixels',()=>{
  const raw=new Uint8Array(1500);
  for (let i=0;i<300;i++) raw.set([127,0,248,31,0],i*5);
  const header=Uint8Array.of(1,0,0,5,220,0,0,0,0,1,64,0,240,16,0);
  assert.equal(imageSize(header),1500);
  const decoded=decodeScreen(raw);
  assert.deepEqual([...decoded.slice(-8)],[255,0,0,255,0,0,255,255]);
  raw[0]=126;
  assert.throws(()=>decodeScreen(raw));
  header[2]=255;
  assert.throws(()=>imageSize(header));
  header[2]=0;header[13]=8;
  assert.throws(()=>imageSize(header));
  assert.throws(()=>readInfo(new Uint8Array(6)));
});
test('never claim an unsupported device and never send a key before completing setup',async()=>{
  const target={vendorId:0x451,productId:0xe012,opened:true};
  const port=new WebPort(target);
  await assert.rejects(port.start(),/CX II/);
  const session=new Handheld(port);
  await assert.rejects(session.press('Home'),/Unsupported/);
  await assert.rejects(session.capture(),/normal CX II/);
});
test('device info drops the unique ID, keeps full storage values and separates OS components',()=>{
  const raw=new Uint8Array(111),d=new DataView(raw.buffer);
  raw[0]=1;raw.set([6,40,0,74],37);raw[54]=4;
  d.setBigUint64(1,1000n);d.setBigUint64(9,10_000_000_000n);
  raw.fill(97,66);
  const info=readInfo(raw);
  assert.equal(info.os,'6.4.0.74');
  assert.equal(info.total,10_000_000_000);
  assert.equal(info.running,true);
  assert.ok(!JSON.stringify(info).includes('aaaaa'));
});
