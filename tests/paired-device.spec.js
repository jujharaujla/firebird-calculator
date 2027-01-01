import {test,expect} from '@playwright/test';
import {simulator} from './handheld-sim/simulator.mjs';

// Full device-end simulation is intentionally local. Never expose a native
// test binding to a hosted web page, and never touch a physical device.
test('browser to simulated CX II transport, permission, pixels, keys and comparison',async({page:p,baseURL},info)=>{
  test.setTimeout(90000);
  test.skip(process.env.FIREBIRD_SIM!=='1'||new URL(baseURL).hostname!=='127.0.0.1','Run the local Rust simulator test.');
  const sim=simulator('tcas');
  try {
    await p.exposeFunction('startTestLink',sim.start);
    await p.exposeFunction('readTestFrame',async()=>[...await sim.read()]);
    await p.exposeFunction('writeTestFrame',async input=>sim.write(Uint8Array.from(input)));
    await p.addInitScript(()=>{
      const iface={interfaceNumber:0,alternate:{endpoints:[
        {direction:'in',type:'bulk',endpointNumber:1},{direction:'out',type:'bulk',endpointNumber:1}
      ]}};
      const calls=window.deviceLog=[];
      const device={
        opened:false,vendorId:0x451,productId:0xe022,usbVersionMajor:2,usbVersionMinor:0,
        configurations:[{interfaces:[iface],configurationValue:1}],
        async open(){calls.push('open');this.opened=true;},
        async selectConfiguration(value){calls.push('config '+value);this.configuration=this.configurations[0];},
        async claimInterface(num){calls.push('claim '+num);},
        async reset(){calls.push('usb reset');await window.startTestLink();},
        async transferIn(ep,size){
          if (ep!==1||size<1473) throw Error('bad endpoint');
          const data=Uint8Array.from(await window.readTestFrame());
          return {data:new DataView(data.buffer),status:'ok'};
        },
        async transferOut(ep,data){
          if(ep!==1) throw Error('bad endpoint');
          await window.writeTestFrame([...data]);
          return {status:'ok',bytesWritten:data.byteLength};
        },
        async close(){calls.push('close');this.opened=false;}
      };
      const bus=new EventTarget();
      bus.requestDevice=async()=>device;
      Object.defineProperty(navigator,'usb',{value:bus,configurable:true});
    });
    await p.goto('./#usb');
    await p.locator('#connect').click();
    expect(await p.evaluate(()=>window.deviceLog)).toEqual(['open']);
    await expect(p.locator('#real-pad')).toBeHidden();
    await p.locator('#usb-start').click();
    await expect(p.locator('#device-details')).toContainText('6.4.0.74');
    expect(await p.evaluate(()=>window.deviceLog)).toEqual(['open','config 1','usb reset','claim 0']);
    await p.locator('#usb-screen').click();
    await expect(p.locator('#real-screen')).toBeVisible();
    const rgb=await sim.screen();
    const pixels=await p.locator('#real-screen').evaluate(node=>{
      const rgba=node.getContext('2d').getImageData(0,0,320,240).data;
      let result='';
      for (let i=0;i<rgba.length;i+=4) result+=String.fromCharCode(rgba[i],rgba[i+1],rgba[i+2]);
      return btoa(result);
    });
    expect(Buffer.from(pixels,'base64').equals(rgb)).toBe(true);
    expect(await sim.keys()).toBe('');
    await p.locator('#enable-keys').check();
    await p.locator('#refresh-screen').check();
    const esc=p.getByRole('button',{name:'Send Esc to handheld'});
    await esc.evaluate(b=>b.click());
    expect(await sim.keys()).toBe('');
    await esc.click();
    await expect(p.locator('#usb-status')).toContainText('Esc sent');
    expect(await sim.keys()).toBe('1b9600');
    const viewport=await p.locator('#real-screen').boundingBox();
    expect(Math.abs(viewport.width/viewport.height-4/3)).toBeLessThan(.01);
    await p.screenshot({path:info.outputPath('usb.png')});
    const download=p.waitForEvent('download');
    await p.locator('#usb-save').click();
    expect((await download).suggestedFilename()).toBe('CX-II-screen.png');
    await p.locator('#usb-pin').click();
    await expect(p.locator('#feedback')).toContainText('pinned');
    await p.setViewportSize({width:375,height:812});
    await p.locator('#refresh-screen').uncheck();
    await p.locator('#more-real-keys summary').click();
    await p.getByRole('button',{name:'Send Z to handheld',exact:true}).click();
    await expect(p.locator('#usb-status')).toContainText('Z sent');
    expect(await sim.keys()).toBe('1b96007a4000');
    expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(376);
    await p.locator('.links a[href="#studio"]').click();
    await expect(p.locator('.thumb')).toHaveCount(1);
    await expect(p.locator('#album')).toContainText('USB 1');
    expect((await p.evaluate(()=>window.deviceLog)).at(-1)).toEqual('close');
    await p.locator('#controller-tool').click();
    await p.locator('#targets a[href="#usb"]').click();
    await expect(p.locator('#enable-keys')).not.toBeChecked();
    await expect(p.locator('#real-screen')).toBeHidden();
  } finally {
    await sim.close();
  }
});
