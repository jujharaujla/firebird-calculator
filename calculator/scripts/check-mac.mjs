// Local, read-only validation with a user-supplied Mac package. No installer,
// Java code, signed TI executable, or operating system is started.
import {openAsBlob} from 'node:fs';
import {macPackage} from '../web/mac-package.js';
import {importMac,macResources} from '../web/desktop.js';
import {readIcon} from '../web/resources.js';
import {readUpdate} from '../web/updates.js';
import {modelName} from '../web/emulator.js';

async function inspect(input) {
  if (!input) throw Error('Give a Mac 6.4.0.74 .dmg or .pkg file.');
  const file=await openAsBlob(input);
  for (const family of [29,28,30]) {
    const {zip,jar}=await macPackage(file,family);
    const record=await importMac(jar,zip,1);
    const {icons,catalog,skin,keyboard,style,family:actual}=await macResources(record);
    if (!skin || !keyboard || !style || family!==actual) throw Error('Wrong display variant.');
    const count=new DataView(icons.buffer,icons.byteOffset).getUint32(0,true);
    for(let i=0;i<count;i++) readIcon(icons,i,true);
    const {update}=await macPackage(file,family,true);
    const info=await readUpdate(update);
    if (family!==info.family) throw Error('Wrong update model.');
    console.log(modelName(family<<4),count,'icons,',catalog.all.length,'Catalog entries,',
      update.name,update.size,'bytes.');
  }
  console.log('All checked resources and original update packages matched. No OS boot was attempted.');
}
inspect(process.argv[2]).catch(error=>{
  console.error(error.code?'Could not read the selected installer.':error.message);
  process.exitCode=1;
});
