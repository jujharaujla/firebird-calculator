import {test,expect} from '@playwright/test';

async function mock(p,cancel=false) {
  await p.addInitScript(cancel=>{
    const bus=new EventTarget(),calls=[];
    const device={
      vendorId:0x0451,productId:0xe022,usbVersionMajor:2,usbVersionMinor:0,
      configurations:[{}],opened:false,
      async open(){this.opened=true;calls.push('open');},
      async close(){this.opened=false;calls.push('close');},
      async transferOut(){calls.push('write');},async claimInterface(){calls.push('claim');}
    };
    bus.requestDevice=async ({filters})=>{
      calls.push(filters);
      if (cancel) throw new DOMException('No device','NotFoundError');
      return device;
    };
    window.calls=calls;
    window.unplug=()=>bus.dispatchEvent(Object.assign(new Event('disconnect'),{device}));
    Object.defineProperty(navigator,'usb',{value:bus,configurable:true});
  },cancel);
}
test('USB is opt-in and filtered, handles unplugging and releases the device on view change',async({page:p})=>{
  await mock(p);
  await p.goto('./#usb');
  await expect(p.locator('#connect')).toBeVisible();
  await expect(p.locator('iframe')).toHaveCount(0);
  expect(await p.evaluate(()=>window.calls)).toEqual([]);
  await p.locator('#connect').click();
  await expect(p.locator('#usb-status')).toContainText('CX II family connected');
  const filters=[{vendorId:0x451,productId:0xe022},{vendorId:0x451,productId:0xe012}];
  expect(await p.evaluate(()=>window.calls)).toEqual([filters,'open']);
  await p.evaluate(()=>window.unplug());
  await expect(p.locator('#usb-status')).toContainText('unplugged');
  await p.locator('#connect').click();
  await p.locator('#disconnect').click();
  await expect(p.locator('#usb-status')).toContainText('No handheld');
  await p.locator('#connect').click();
  await p.locator('.brand').click();
  await expect.poll(()=>p.evaluate(()=>window.calls)).toEqual([
    filters,'open','close', // unplug also releases any outstanding handle
    filters,'open','close',
    filters,'open','close',
  ]);
});
test('USB cancellation returns control to the visitor',async({page:p})=>{
  await mock(p,true);
  await p.goto('./#usb');
  await p.locator('#connect').click();
  await expect(p.locator('#usb-status')).toContainText('No handheld selected');
  await expect(p.locator('#connect')).toBeEnabled();
});
test('unsupported browsers keep a link to the TI app',async({page:p})=>{
  await p.addInitScript(()=>Object.defineProperty(navigator,'usb',{value:undefined,configurable:true}));
  await p.goto('./#usb');
  await expect(p.locator('#connect')).toBeDisabled();
  await expect(p.locator('#physical a')).toHaveAttribute('href',/^https:\/\/nspireconnect\.ti\.com\//);
});
