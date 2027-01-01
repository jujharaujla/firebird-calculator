import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Handheld} from '../../handheld.js';
import {simulator} from './simulator.mjs';
for (const model of ['cx2','cas','t','tcas']) {
  test('nspire-sim '+model+' USB handshake, information, exact pixels and individual keys',async t=>{
    const port=simulator(model);
    const target=new Handheld(port);
    t.after(()=>target.close());
    const info=await target.connect();
    assert.equal(info.os,'6.4.0.74');
    assert.equal(info.width,320);
    assert.equal(info.height,240);
    assert.equal(info.depth,16);
    assert.ok(info.running);
    const rgba=await target.capture();
    const rgb=await port.screen();
    assert.equal(rgb.length,320*240*3);
    assert.equal(rgba.length,320*240*4);
    for(let i=0;i<320*240;i++) {
      assert.equal(rgba[i*4+3],255);
      for (let k=0;k<3;k++) assert.equal(rgba[i*4+k],rgb[i*3+k],'pixel '+i+' channel '+k);
    }
    assert.equal(await port.keys(),'');
    await assert.rejects(target.press('Reset'),/Unsupported/);
    const first=target.press('Esc');
    await assert.rejects(target.press('Home'),/Wait/);
    await first;
    assert.equal(await port.keys(),'1b9600');
    await target.press('Home');
    assert.equal(await port.keys(),'1b960000fd00');
    assert.deepEqual(port.sessions,[0x4003,0x4020,0x4020,0x4024,0x4024,0x4042,0x4042,0x4042,0x4042,0x4042,0x4042]);
    if (model==='cx2') {
      for (const k of ['Z','π','del','x','^','2','Enter']) await target.press(k);
      assert.equal(await port.keys(),'1b960000fd00'+'7a400000a3000815007880005e93003253000d1000');
    }
  });
}
