import { readFile } from 'node:fs/promises';
import { boot } from '../web/engine.js';
import { flash } from './fixtures.js';

// Never execute an input package. Boot only our USB receiver on synthetic
// hardware. Verify the bytes in the guest's SDRAM after the final receipt.
export async function verifyTransport(bytes,{family=29,ext='tns'}={}) {
  const rom=await readFile(new URL('fixtures/receiver.bin',import.meta.url));
  const {f,product}=await boot({rom,flash:flash(132,family)});
  if (product!==family<<4 || f._fb_run(25)<0) throw Error('The test receiver did not boot.');
  const file='/test.'+ext;
  f.FS.writeFile(file,bytes);
  if (!f.ccall(ext==='tns'?'fb_import':'fb_send_os','number',['string'],[file])) throw Error('Transfer did not start.');
  const deadline=performance.now()+120000;
  while (f._fb_progress()!==100) {
    if (f._fb_run(20)<0 || f._fb_progress()<0) throw Error('The receiver stopped.');
    if (performance.now()>deadline) throw Error('USB diagnostic timed out.');
  }
  const ram=Buffer.from(f.HEAPU8.buffer);
  const tag=Buffer.from('FirebirdUSB/recv');
  const marker=Buffer.concat([tag,bytes.subarray(0,32)]);
  const offset=ram.indexOf(marker);
  if (offset<0 || !ram.subarray(offset+tag.length,offset+tag.length+bytes.length).equals(bytes)) {
    throw Error('The received bytes do not match the original.');
  }
  return bytes.byteLength;
}
