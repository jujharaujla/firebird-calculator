// Read only the two display resources needed for local personalization.
// No OS program code, installer, fonts or documents enter the artwork record.
import {checksum} from './updates.js';

const iconPath='phoenix/syst/locales/en/iconsColor.res';
const casePath='phoenix/syst/skins/skin04.svg';
const iconSize=533800;
// Identify the specific data layouts measured in original 6.4.0.74 packages.
// A file selected by a visitor must never be allowed to supply arbitrary SVG.
const iconHash='07bfd02e716033419668ef0263872376414cdd102787fb1981a9a363665e6e20';
const cases={
  28:'2544e5a8fc6b5b0fca4a439fb9111fd39be7b3299a2470b96c386f3006400f9e',
  29:'e7d7e02eeaebcbd9591e1ba47e4dd268ef6defd1c3de59803e12e383a07e2652',
};
cases[30]=cases[29];
const invalid=()=>{throw Error('Unsupported artwork. Choose an original CX II 6.4.0.74 update.');};
async function matches(bytes,hash) {
  if (!globalThis.crypto?.subtle) throw Error('Use HTTPS, localhost or the offline calculator to load artwork.');
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')===hash;
}

// A bounded reader for one deflated record in a nested archive. Read both
// headers, cap stream output, and stop on any truncation or checksum error.
export async function resourceFile(archive,path,limit) {
  if (!(archive instanceof Uint8Array) || archive.length<22 || archive.length>8*1024*1024 ||
      !Number.isInteger(limit) || limit<1 || limit>1024*1024) invalid();
  const view=new DataView(archive.buffer,archive.byteOffset,archive.byteLength);
  const u32=i=>view.getUint32(i,true),u16=i=>view.getUint16(i,true);
  const text=(at,n)=>new TextDecoder().decode(archive.subarray(at,at+n));
  const end=archive.length-22,dir=u32(end+16),count=u16(end+10);
  if (u32(end)!==0x06054b50 || u32(end+4)!==0 || u16(end+20)!==0 ||
      dir+u32(end+12)!==end || count!==u16(end+8) || !count || count>1024) invalid();
  let pos=dir,found;
  for(let i=0;i<count;i++) {
    if (pos+46>end || u32(pos)!==0x02014b50) invalid();
    const n=u16(pos+28), next=pos+46+n+u16(pos+30)+u16(pos+32);
    if (next>end) invalid();
    if (n===path.length && text(pos+46,n)===path) {
      const at=u32(pos+42), length=u32(pos+24), packed=u32(pos+20), method=u16(pos+10), crc=u32(pos+16);
      if (found || !length || length>limit || !packed || packed>limit+4096 ||
          ![0,8].includes(method) || at+30+n>dir || u32(at)!==0x04034b50 ||
          u16(pos+8)&~0x806 || u16(at+6)!==u16(pos+8) || u16(at+8)!==method ||
          u32(at+14)!==crc || u32(at+18)!==packed || u32(at+22)!==length ||
          u16(at+26)!==n || text(at+30,n)!==path) invalid();
      const start=at+30+n+u16(at+28);
      if (start+packed>dir) invalid();
      found={bytes:archive.subarray(start,start+packed),method,length,crc};
    }
    pos=next;
  }
  if (!found || pos!==end) invalid();
  const {bytes,method,length,crc}=found;
  let result=bytes;
  if (method===8) {
    if (!globalThis.DecompressionStream) throw Error('This browser cannot read compressed artwork.');
    let reader;
    try {
      reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      result=new Uint8Array(length);
      let total=0;
      for (;;) {
        const {done,value}=await reader.read();
        if (done) break;
        if (total+value.length>length) invalid();
        result.set(value,total);
        total+=value.length;
      }
      if (total!==length) invalid();
    } catch {
      await reader?.cancel().catch(()=>{});
      invalid();
    }
  }
  if (result.length!==length || checksum(result)!==crc) invalid();
  return result;
}

export async function importArtwork(update,skin) {
  const {family,embedded,resources}=update;
  if (!cases[family]) invalid();
  const icons=await resourceFile(embedded,iconPath,iconSize);
  if (icons.length!==iconSize) invalid();
  const face=skin?await resourceFile(resources,casePath,150000):new Uint8Array();
  const record=new Uint8Array(2+icons.length+face.length);
  record[0]=1; record[1]=family;
  record.set(icons,2);
  record.set(face,2+iconSize);
  return record.buffer;
}

// Always verify again after loading a profile, including Guest.
export async function validatedResources(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength<2+iconSize || buffer.byteLength>2+iconSize+150000) invalid();
  const bytes=new Uint8Array(buffer),family=bytes[1];
  const icons=bytes.subarray(2,2+iconSize), skin=bytes.subarray(2+iconSize);
  if (![1,2].includes(bytes[0]) || !cases[family] || !await matches(icons,iconHash) ||
      skin.length && !await matches(skin,cases[family])) invalid();
  return {family,icons,enabled:bytes[0]===1,skin:skin.length?new TextDecoder().decode(skin):null};
}

// A little-endian offset table points to RGB565 pixels and an 8-bit alpha
// plane. Keep these exact sizes for the native 320 × 240 calculator display.
export function readIcon(bytes,id) {
  if (!(bytes instanceof Uint8Array) || bytes.length<12) invalid();
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const get=i=>d.getUint32(i,true);
  const n=get(0), start=8+n*4;
  if (n>1024 || start+get(4)!==bytes.length || !Number.isInteger(id) || id<0 || id>=n) invalid();
  const at=start+get(8+id*4), end=id+1<n?start+get(12+id*4):bytes.length;
  if (at+20>end || end>bytes.length) invalid();
  const width=get(at),height=get(at+4),count=width*height;
  if (!count || width>128 || height>128 || get(at+8)!==0 || get(at+12)!==2*width ||
      get(at+16)!==0x10010 || at+20+count*3>end || at+23+count*3<end) invalid();
  const rgba=new Uint8ClampedArray(4*count);
  for (let i=0;i<count;i++) {
    const pixel=d.getUint16(at+20+i*2,true);
    rgba[i*4]=(pixel>>11)*255/31;
    rgba[i*4+1]=((pixel>>5)&63)*255/63;
    rgba[i*4+2]=(pixel&31)*255/31;
    rgba[i*4+3]=bytes[at+20+2*count+i];
  }
  return {width,height,rgba};
}
