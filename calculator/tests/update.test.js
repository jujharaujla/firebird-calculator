import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { checksum, prepareFlash, readUpdate } from '../web/updates.js';
import { boot, MiB } from '../web/engine.js';
import { verifyTransport } from './transport.js';
import { flash, rom, sampleModel, samplePackage } from './fixtures.js';

const pkg=(ext='tco2',bytes=samplePackage(ext))=>new File([bytes],'test.'+ext);
const model=family=>new File([sampleModel(family)],'manuf.img');
test('the CX II guest sees the touchpad indicated by big-endian hardware flags',async()=>{
  const probe=await readFile(new URL('fixtures/touchpad.bin',import.meta.url));
  for (const [flags,expected] of [[1,[0,255,0,255]],[0x01000000,[0,0,255,255]]]) {
    const image=flash(132);
    image.writeUInt32BE(flags,8);
    const {f}=await boot({rom:probe,flash:image});
    assert.ok(f._fb_run(150)>=0);
    const base=f._fb_frame();
    assert.deepEqual([...f.HEAPU8.slice(base,base+4)],expected);
  }
});

test('CX II, CAS and T variants are checked against the manifest and the guest hardware',async()=>{
  assert.equal(checksum(Buffer.from('123456789')),0xcbf43926);
  for (const [ext,family] of [['tco2',29],['tcc2',28],['tct2',30]]) {
    const result=await readUpdate(pkg(ext),family<<4);
    assert.equal(result.family,family);
    assert.equal(result.version,'6.40.74');
    assert.equal(result.base,'5.00.0');
    assert.deepEqual(Buffer.from(result.bytes),samplePackage(ext));
  }
  await assert.rejects(readUpdate(pkg('tcc2'),0x1d0),/different calculator/);
  await assert.rejects(readUpdate(pkg('tco2',samplePackage('tcc2'))),/filename/);
  await assert.rejects(readUpdate(pkg('tns')),/CX II/);
});

test('damaged packages cannot start a transfer or produce a flash image',async()=>{
  const data=samplePackage();
  for (const n of [1,20,22,222,data.length-1]) {
    await assert.rejects(readUpdate(pkg('tco2',data.subarray(0,n))),/unsupported/);
  }
  data[2400]^=1;
  await assert.rejects(readUpdate(pkg('tco2',data)),/damaged/);
  await assert.rejects(prepareFlash({file:pkg(),manuf:model(28)}),/different models/);
  await assert.rejects(prepareFlash({file:pkg(),manuf:new File(['bad'],'bad.img')}),/manufacturer image/);
});

test('the Firebird CX II flash builder places unaltered components in NAND and boots the test guest',async()=>{
  const {flash}=await prepareFlash({file:pkg(),manuf:model(29),diags:new File([Buffer.alloc(128,0xcf)],'diags.img')});
  assert.equal(flash.byteLength,132*MiB);
  const pixels=new Uint8Array(flash);
  assert.deepEqual(Buffer.from(pixels.slice(0,12)),sampleModel());
  for (const [block,length,value] of [[1,3000,0x4d],[11,5000,0x62],[29,128,0xcf]]) {
    for (let j=0;j<length;j++) {
      const byte=(block*64+Math.floor(j/2048))*2112+j%2048;
      assert.equal(pixels[byte],value);
    }
  }
  const machine=await boot({rom,flash});
  assert.equal(machine.product,0x1d0);
  machine.f._fb_run(85);
  const base=machine.f._fb_frame();
  assert.deepEqual([...machine.f.HEAPU8.slice(base,base+4)],[0,0,255,255]);
});

test('OS and document deliveries arrive byte for byte through Firebird USB',async()=>{
  const os=samplePackage('tcc2');
  assert.equal(await verifyTransport(os,{ext:'tcc2',family:28}),os.length);
  const tns=Buffer.from('Firebird document transfer test'.repeat(400));
  assert.equal(await verifyTransport(tns),tns.length);
});

test('an upstream incomplete Boot1 warning prevents replacing a working kit',async()=>{
  const partial=Buffer.alloc(512*1024);
  rom.copy(partial);
  await assert.rejects(boot({rom:partial,flash:flash(132)}),/incomplete Boot1/);
});
