// Optional offline diagnostic. Run locally with an update you may use.
import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { readUpdate } from '../web/updates.js';
import { importArtwork, validatedResources, readIcon } from '../web/resources.js';
import { modelName } from '../web/emulator.js';
import { verifyTransport } from '../tests/transport.js';

async function check(path) {
  const info=await stat(path);
  if (!info.isFile() || info.size>64*1024*1024) throw Error('Select a CX II update up to 64 MiB.');
  const file=new File([await readFile(path)],basename(path));
  const update=await readUpdate(file);
  const {family,version,ext,bytes}=update;
  console.log('TI-Nspire '+modelName(family<<4)+' · .'+ext+' · manifest '+version);
  if (update.embedded && update.resources) {
    try {
      const {icons,skin,catalog}=await validatedResources(await importArtwork(update,true));
      const n=new DataView(icons.buffer,icons.byteOffset).getUint32(0,true);
      for (let i=0;i<n;i++) readIcon(icons,i);
      console.log(n+' icon records decoded. Recognized display and keypad: '+!!skin);
      console.log('Catalog record counts',Object.fromEntries(Object.entries(catalog).map(([kind,rows])=>[kind,rows.length])));
    } catch (error) {
      console.log('Optional artwork unavailable. '+error.message);
    }
  }
  const count=await verifyTransport(bytes,{family,ext});
  console.log(count+' bytes matched in the ARM test receiver. This verifies USB delivery only.');
}
if (!process.argv[2]) {
  console.error('Usage: npm run check:update -- <path to .tco2, .tcc2 or .tct2>');
  process.exitCode=2;
}
for (const path of process.argv.slice(2)) {
  try { await check(path); }
  catch (error) { console.error(error.message); process.exitCode=1; }
}
