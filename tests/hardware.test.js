import {test} from 'node:test';
import assert from 'node:assert/strict';
import {supported} from '../usb.js';
test('the chooser and the application both filter calculator hardware',()=>{
  const d=(productId,vendorId=0x451)=>({vendorId,productId});
  assert.equal(supported(d(0xe022)),true);
  assert.equal(supported(d(0xe012)),true);
  assert.equal(supported(d(0xe022,0x11)),false);
  assert.equal(supported(d(0x1234)),false);
});
