// Read the original CX II update in memory. No files are extracted to disk.
// Only the stored ZIP packaging used by the CX II updater is supported.
// Checksums detect truncated or damaged downloads. The guest remains responsible
// for authenticating and installing its updates.
import createFirebird from './runtime/firebird.js';
import { wasmOptions } from './ports.js';
import { readBinary } from './binary.js';
import { MiB } from './engine.js';

const families = {tcc2:28, tco2:29, tct2:30};
const crcTable = Uint32Array.from({length:256},(_,n)=>{
  for (let i=0;i<8;i++) n=(n>>>1) ^ ((n&1)?0xedb88320:0);
  return n;
});
export function checksum(data) {
  let value = 0xffffffff;
  for (let i=0;i<data.length;i++) value=crcTable[(value^data[i])&255] ^ (value>>>8);
  return (value ^ 0xffffffff)>>>0;
}

function entries(bytes) {
  const invalid = ()=>{ throw Error('Incomplete or unsupported CX II update. Select the original file.'); };
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u32 = i=>view.getUint32(i,true);
  const u16 = i=>view.getUint16(i,true);
  const text = (start,length)=>new TextDecoder().decode(bytes.subarray(start,start+length));
  const end=bytes.length-22;
  if (end<0 || u32(end)!==0x06054b50 || u32(end+4)!==0 || u16(end+20)) invalid();
  const count=u16(end+10), first=u32(end+16);
  if (count!==u16(end+8) || count<1 || count>128 || first+u32(end+12)!==end) invalid();
  let entry=first;
  const files = new Map(), ranges=[];
  for (let n=0;n<count;n++) {
    if (entry+46>end || u32(entry)!==0x02014b50) invalid();
    const nameSize=u16(entry+28), length=u32(entry+24), local=u32(entry+42);
    const next=entry+46+nameSize+u16(entry+30)+u16(entry+32);
    if (next>end || nameSize>255 || local+30>first || u32(local)!==0x04034b50) invalid();
    const name=text(entry+46,nameSize);
    const from=local+30+u16(local+26)+u16(local+28), to=from+length;
    if (!name || files.has(name) || to>first || length!==u32(entry+20) || u16(entry+10) ||
        u16(entry+8)&~0x800 || u16(local+6)!==u16(entry+8) || u16(local+8) ||
        length!==u32(local+18) || length!==u32(local+22) || u16(local+26)!==nameSize ||
        name!==text(local+30,nameSize) || ranges.some(([a,b])=>a<to && local<b)) invalid();
    const data=bytes.subarray(from,to);
    if (u32(local+14)!==u32(entry+16) || checksum(data)!==u32(entry+16)) {
      throw Error('The update is damaged. Get a fresh copy and try again.');
    }
    files.set(name,data);
    ranges.push([local,to]);
    entry=next;
  }
  if (entry!==end) invalid();
  for (const name of ['manifest.txt','manifest.sig','manifest.cer','TI-Nspire.img']) {
    if (!files.get(name)?.length) invalid();
  }
  if (files.get('manifest.txt').length>65536) invalid();
  return files;
}

export async function readUpdate(file,product) {
  const ext=file?.name?.match(/\.(tcc2|tco2|tct2)$/i)?.[1].toLowerCase();
  if (!ext || !file.size || file.size>64*MiB) throw Error('Select a CX II .tco2, .tcc2 or .tct2 update up to 64 MiB.');
  const family=families[ext];
  if (product!==undefined && (product>>4)!==family) throw Error('This update is for a different calculator model.');
  const bytes=new Uint8Array(await readBinary(file));
  const files=entries(bytes);
  const [model,version,base] = new TextDecoder().decode(files.get('manifest.txt')).split(/\r?\n/).map(s=>s.trim());
  if (model.toLowerCase()!=='# ti-nspire.'+ext) throw Error('The model in the update does not match its filename.');
  if (![version,base].every(v=>/^\d{1,4}(\.\d{1,6}){2,3}$/.test(v))) throw Error('Unrecognized update version.');
  return {bytes,ext,version,base,family,bootloader:files.get('bootloader.img'),installer:files.get('installer.img'),
    resources:files.get('resources.zip'),embedded:files.get('embedresources.zip')};
}

// This runs in its own short-lived worker. Keep every part within the block
// range the Firebird CX II builder assigns to it (128 KiB data per block).
export async function prepareFlash({file,manuf,diags}) {
  if (!manuf?.size || manuf.size>128*1024) throw Error('Choose the matching manufacturer image up to 128 KiB.');
  if (diags?.size>4*MiB) throw Error('The diagnostic image is too large.');
  const {family,bootloader,installer}=await readUpdate(file);
  if (!bootloader?.length || bootloader.length>10*128*1024 || !installer?.length || installer.length>16*128*1024) {
    throw Error('This package lacks a compatible bootloader or installer.');
  }
  const f=await createFirebird({...wasmOptions,printErr:()=>{}});
  f.FS.writeFile('/manuf',new Uint8Array(await manuf.arrayBuffer()));
  f.FS.writeFile('/bootloader',bootloader);
  f.FS.writeFile('/installer',installer);
  if (diags?.size) f.FS.writeFile('/diags',new Uint8Array(await diags.arrayBuffer()));
  const result=f._fb_prepare(family,diags?.size?1:0);
  if (result===-2) throw Error('Manufacturer image and OS update are for different models.');
  if (result===-1) throw Error('Choose the manufacturer image from a compatible CX II setup.');
  if (result!==1) throw Error('Firebird could not create the flash image.');
  return {flash:f.FS.readFile('/prepared').buffer};
}
