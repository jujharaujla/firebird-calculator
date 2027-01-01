import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleArchive,samplePackage} from './fixtures.js';
import {readIcon,resourceFile,importArtwork,validatedResources,readStrings,readDirectory} from '../web/resources.js';
import {readUpdate} from '../web/updates.js';
import {importMac,isMacRecord,macResources} from '../web/desktop.js';

test('nested display resources are capped, named and byte-checked',async()=>{
  for (const compressed of [false,true]) {
    const image=Buffer.from('artwork'.repeat(200));
    const bundle=sampleArchive({'readme':Buffer.from('Ignore'),'images/drawing':image},compressed);
    const read=(bytes,max=1400)=>resourceFile(bytes,'images/drawing',max);
    assert.deepEqual(Buffer.from(await read(bundle)),image);
    await assert.rejects(read(bundle,1399),/Unsupported/);
    await assert.rejects(read(bundle.slice(4)),/Unsupported/);
    await assert.rejects(resourceFile(bundle,'drawing',1400),/Unsupported/);
    const bad=Buffer.from(bundle);
    bad[bad.indexOf('images/drawing')+16]^=4;
    await assert.rejects(read(bad),/Unsupported/);
  }
});

test('Java archive descriptors must agree with the central directory and the bytes',async()=>{
  const path='example/figure',input=Buffer.from('test'.repeat(400));
  const source=sampleArchive({[path]:input},true);
  const dir=source.readUInt32LE(source.length-6);
  const descriptor=Buffer.alloc(16);
  descriptor.writeUInt32LE(0x08074b50);
  source.copy(descriptor,4,14,26);
  source.fill(0,14,26);
  source.writeUInt16LE(0x808,6);
  source.writeUInt16LE(0x808,dir+8);
  const jar=Buffer.concat([source.subarray(0,dir),descriptor,source.subarray(dir)]);
  jar.writeUInt32LE(dir+16,jar.length-6);
  assert.deepEqual(Buffer.from(await resourceFile(jar,path,1600,true)),input);
  await assert.rejects(resourceFile(jar,path,1600),/Unsupported/);
  for (const offset of [6,14,dir,dir+4,dir+8,dir+12,dir+24]) {
    const bad=Buffer.from(jar);
    bad[offset]^=1;
    await assert.rejects(resourceFile(bad,path,1600,true),/Unsupported/);
  }
});

test('the Mac reader rejects unknown JARs, themes and saved data before rendering',async()=>{
  const fake=sampleArchive({'emulatorSkins/TINSPIRE_DISPLAY.svg':Buffer.from('<svg/>')},true);
  await assert.rejects(importMac(new File([fake],'docfw.jar')),/Choose docfw/);
  await assert.rejects(importMac({size:16*1024*1024}),/Choose docfw/);
  await assert.rejects(importMac(null,null,3),/Unsupported Mac/);
  assert.equal(isMacRecord(null),false);
  assert.equal(isMacRecord(new ArrayBuffer(2)),false);
  const record=new Uint8Array(256729);
  record.set([1,0x4d,29,0,0]);
  assert.equal(isMacRecord(record.buffer),true);
  await assert.rejects(macResources(record.buffer),/Unsupported Mac/);
  await assert.rejects(macResources(new ArrayBuffer(128)),/Unsupported Mac/);
});

test('desktop icons keep the exact RGBA pixels, including alpha',()=>{
  const data=Buffer.alloc(40);
  [1,28,0,2,1,0,8,0x10020].forEach((n,i)=>data.writeUInt32LE(n,i*4));
  data.set([10,20,30,175,240,50,60,0],32);
  const icon=readIcon(data,0,true);
  assert.deepEqual([...icon.rgba],[10,20,30,175,240,50,60,0]);
  assert.throws(()=>readIcon(data,0),/Unsupported/);
  data.writeUInt32LE(12,24);
  assert.throws(()=>readIcon(data,0,true),/Unsupported/);
});

test('images with unknown content cannot be rendered by the skin loader',async()=>{
  const art=sampleArchive({'phoenix/syst/locales/en/iconsColor.res':Buffer.alloc(533800)},true);
  const drawings=sampleArchive({'phoenix/syst/skins/skin04.svg':Buffer.from('<svg/>')},true);
  const fake=samplePackage('tco2',{'resources.zip':drawings,'embedresources.zip':art});
  const update=await readUpdate(new File([fake],'original.tco2'));
  await assert.rejects(validatedResources(await importArtwork(update,true,false)),/Unsupported/);
  await assert.rejects(validatedResources(await importArtwork(update,false,false)),/Unsupported/);
  await assert.rejects(importArtwork(update,true),/Unsupported/);
  await assert.rejects(validatedResources(new ArrayBuffer(1)),/Unsupported/);
  await assert.rejects(importArtwork({family:29,resources:drawings},true),/Unsupported/);
});

test('decode a synthetic RGB565 table and mask without any manufacturer artwork',()=>{
  const table=Buffer.alloc(44);
  [1,32,0,2,2,0,4,0x10010].forEach((n,i)=>table.writeUInt32LE(n,i*4));
  [0xf800,0x7e0,0x1f,0xffff].forEach((n,i)=>table.writeUInt16LE(n,32+i*2));
  table.set([255,128,63,0],40);
  const icon=readIcon(table,0);
  assert.deepEqual([icon.width,icon.height],[2,2]);
  assert.deepEqual([...icon.rgba],[255,0,0,255,0,255,0,128,0,0,255,63,255,255,255,0]);
  assert.throws(()=>readIcon(table,1),/Unsupported/);
  for (const offset of [0,4,8,12,16,20,24,28]) {
    const bad=Buffer.from(table);
    bad.writeUInt32LE(0x7fffffff,offset);
    assert.throws(()=>readIcon(bad,0),/Unsupported/);
  }
});

test('catalog references use UTF-8 byte counts, bounded rows and existing strings',()=>{
  const texts=['Test','Test(π, 1)','Category'];
  const data=Buffer.alloc(8+texts.length*4+Buffer.byteLength(texts.join('')));
  data.writeUInt32LE(texts.length,0);
  let offset=8;
  for(const s of texts) {
    data.writeUInt32LE(Buffer.byteLength(s),offset);
    offset+=4;
    offset+=data.write(s,offset);
  }
  assert.deepEqual(readStrings(data),texts);
  assert.throws(()=>readStrings(data.subarray(0,-1)),/Unsupported/);
  assert.throws(()=>readStrings(Buffer.concat([data,Buffer.from([0])])),/Unsupported/);
  const tab=Buffer.alloc(66);
  tab.writeUInt32LE(1,0);
  [1,0,1,2,0,1].forEach((v,i)=>tab.writeUInt16LE(v,54+i*2));
  const decode=()=>readDirectory(tab,['','abc('],texts,'math');
  assert.deepEqual(decode(),[{id:0,label:'abc(',token:'abc(',help:texts[1],category:'Category',wizard:true}]);
  for(const offset of [0,54,56,58,60,62,64]) {
    const original=tab.readUInt16LE(offset);
    tab.writeUInt16LE(501,offset);
    assert.throws(decode,/Unsupported/);
    tab.writeUInt16LE(original,offset);
  }
});
