// Read only display and reference tables needed for local personalization.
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
export async function matches(bytes,hash) {
  if (!globalThis.crypto?.subtle) throw Error('Use HTTPS, localhost or the offline calculator to load artwork.');
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')===hash;
}

// A bounded reader for one deflated record in a nested archive. Read both
// headers, cap stream output, and stop on any truncation or checksum error.
export async function resourceFile(archive,path,limit,jar=false) {
  if (!(archive instanceof Uint8Array) || archive.length<22 || archive.length>(jar?12:8)*1024*1024 ||
      !Number.isInteger(limit) || limit<1 || limit>1024*1024) invalid();
  const view=new DataView(archive.buffer,archive.byteOffset,archive.byteLength);
  const u32=i=>view.getUint32(i,true),u16=i=>view.getUint16(i,true);
  const text=(at,n)=>new TextDecoder().decode(archive.subarray(at,at+n));
  const end=archive.length-22,dir=u32(end+16),count=u16(end+10);
  if (u32(end)!==0x06054b50 || u32(end+4)!==0 || u16(end+20)!==0 ||
      dir+u32(end+12)!==end || count!==u16(end+8) || !count || count>(jar?5000:1024)) invalid();
  let pos=dir,found;
  for(let i=0;i<count;i++) {
    if (pos+46>end || u32(pos)!==0x02014b50) invalid();
    const n=u16(pos+28), next=pos+46+n+u16(pos+30)+u16(pos+32);
    if (next>end) invalid();
    if (n===path.length && text(pos+46,n)===path) {
      const at=u32(pos+42), length=u32(pos+24), packed=u32(pos+20), method=u16(pos+10), crc=u32(pos+16);
      const flags=u16(pos+8);
      if (found || !length || length>limit || !packed || packed>limit+4096 ||
          ![0,8].includes(method) || at+30+n>dir || u32(at)!==0x04034b50 ||
          flags&~(jar?0x80e:0x806) || u16(at+6)!==flags || u16(at+8)!==method ||
          u16(at+26)!==n || text(at+30,n)!==path) invalid();
      const start=at+30+n+u16(at+28);
      if (start+packed>dir) invalid();
      // JAR writers can put sizes and CRC in a descriptor after the data.
      let metadata=at+14;
      if (flags&8) {
        const after=start+packed;
        if (method!==8 || after+16>dir || u32(after)!==0x08074b50 ||
            u32(metadata)||u32(metadata+4)||u32(metadata+8)) invalid();
        metadata=after+4;
      }
      if (u32(metadata)!==crc || u32(metadata+4)!==packed || u32(metadata+8)!==length) invalid();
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

const catalogs={
  28:{lengths:[5370,5466,1962,390,56394,26652],hash:'a9ed00d07ecda726299a2d74f3bc973079e61328281023ad91baa97ced4a1f2d'},
  29:{lengths:[4866,4914,366,354,55590,26728],hash:'f4b9cb6a7e0fd595857e43e6c3577f56453daaf2f5970c998419dd58ac1aaed5'},
};
catalogs[30]=catalogs[29];
const sizeOf=spec=>spec.lengths.reduce((sum,n)=>sum+n,0);
const directory=['all','math','units','2dtemplates'];
export async function referenceTables({resources,embedded,family}) {
  const spec=catalogs[family], out=new Uint8Array(sizeOf(spec));
  let pos=0;
  for (const [i,length] of spec.lengths.entries()) {
    const module=i===5?'math':'ctlg';
    const path='phoenix/'+module+'/locales/en/'+(directory[i]??'strings')+'.res';
    const section=await resourceFile(i<4?resources:embedded,path,length);
    if (section.length!==length) invalid();
    out.set(section,pos);
    pos+=length;
  }
  return out;
}

// The update's string resources store UTF-8 fields prefixed by byte counts.
// The second header word describes character storage, not a byte offset.
export function readStrings(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length<8 || bytes.length>65536) invalid();
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const count=d.getUint32(0,true);
  if (!count || count>2048 || 8+4*count>bytes.length) invalid();
  const decoder=new TextDecoder('utf-8',{fatal:true}), result=[];
  let offset=8;
  for (let i=0;i<count;i++) {
    if (offset+4>bytes.length) invalid();
    const n=d.getUint32(offset,true);
    offset+=4;
    if (n>8192 || offset+n>bytes.length) invalid();
    result.push(decoder.decode(bytes.subarray(offset,offset+n)));
    offset+=n;
  }
  if (offset!==bytes.length) invalid();
  return result;
}

export function readDirectory(bytes,tokens,text,kind) {
  if (!(bytes instanceof Uint8Array) || bytes.length<54 || bytes.length>8192 ||
      !directory.includes(kind)) invalid();
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const count=d.getUint32(0,true);
  // The first word is followed by the 26 alphabetical jump offsets.
  if (!count || 54+count*12!==bytes.length) invalid();
  return Array.from({length:count},(_,i)=>{
    const get=field=>d.getUint16(54+i*12+field*2,true);
    const token=tokens[get(0)], id=get(1), help=text[get(2)];
    const category=(kind==='math'||kind==='units')?text[get(3)]:'';
    const label=kind==='2dtemplates'?help?.split('\n')[0]:id?text[id]:token;
    if ([token,help,label,category].some(v=>typeof v!=='string') || get(4)>2 || get(5)>1) invalid();
    return {id,token,label,help,category,wizard:get(5)===1};
  });
}

export async function decodeCatalog(bytes,family) {
  const spec=catalogs[family];
  if (!spec) invalid();
  if (bytes.length!==sizeOf(spec) || !await matches(bytes,spec.hash)) invalid();
  let start=0;
  const sections=spec.lengths.map(length=>bytes.subarray(start,start+=length));
  const text=readStrings(sections[4]), tokens=readStrings(sections[5]);
  const tables=directory.map((kind,i)=>readDirectory(sections[i],tokens,text,kind));
  return {all:tables[0],math:tables[1],units:tables[2],templates:tables[3]};
}

export async function importArtwork(update,skin,catalog=true) {
  const {family,embedded,resources}=update;
  if (!cases[family]) invalid();
  const icons=await resourceFile(embedded,iconPath,iconSize);
  if (icons.length!==iconSize) invalid();
  const face=skin?await resourceFile(resources,casePath,150000):new Uint8Array();
  const tables=catalog?await referenceTables(update):new Uint8Array();
  const record=new Uint8Array(2+icons.length+tables.length+face.length);
  // The high bit marks a record with the extra tables. Earlier profiles
  // remain usable, including those with the original skin toggled off.
  record[0]=1; record[1]=family|(catalog?128:0);
  record.set(icons,2);
  record.set(tables,2+iconSize);
  record.set(face,2+iconSize+tables.length);
  return record.buffer;
}

// Always verify again after loading a profile, including Guest.
export async function validatedResources(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength<2+iconSize || buffer.byteLength>2+iconSize+250000) invalid();
  const bytes=new Uint8Array(buffer),family=bytes[1]&127;
  if (![1,2].includes(bytes[0]) || !cases[family]) invalid();
  const start=2+iconSize, end=start+(bytes[1]&128?sizeOf(catalogs[family]):0);
  const icons=bytes.subarray(2,start),skin=bytes.subarray(end);
  if (!await matches(icons,iconHash) || skin.length && !await matches(skin,cases[family])) invalid();
  const catalog=end>start?await decodeCatalog(bytes.subarray(start,end),family):null;
  return {family,icons,catalog,enabled:bytes[0]===1,skin:skin.length?new TextDecoder().decode(skin):null};
}

// A little-endian offset table points to RGB565 pixels and an 8-bit alpha
// plane on the handheld. Mac desktop resources store 32-bit RGBA instead.
export function readIcon(bytes,id,desktop=false) {
  if (!(bytes instanceof Uint8Array) || bytes.length<12) invalid();
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const get=i=>d.getUint32(i,true);
  const n=get(0), start=8+n*4;
  if (n>1024 || start+get(4)!==bytes.length || !Number.isInteger(id) || id<0 || id>=n) invalid();
  const at=start+get(8+id*4), end=id+1<n?start+get(12+id*4):bytes.length;
  if (at+20>end || end>bytes.length) invalid();
  const width=get(at),height=get(at+4),count=width*height;
  if (!count || width>128 || height>128 || get(at+8)!==0) invalid();
  if (desktop) {
    if (get(at+12)!==4*width || get(at+16)!==0x10020 || at+20+count*4!==end) invalid();
    return {width,height,rgba:new Uint8ClampedArray(bytes.buffer,bytes.byteOffset+at+20,count*4)};
  }
  if (get(at+12)!==2*width || get(at+16)!==0x10010 || at+20+count*3>end || at+23+count*3<end) invalid();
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
