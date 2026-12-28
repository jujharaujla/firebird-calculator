// Read-only support for one specific, unencrypted Mac 6.4.0.74 installer.
// Only user-selected files are read. No filesystem mount, extracted install,
// executable code, general path resolution or network access is involved.
import {matches} from './resources.js';

const MiB=1024*1024;
const dmg=470947743,pkg=471105011;
const tocSize=75203;
const tocHash='babae389f1aa4bcc567f6a787842d933d337422d9fecae01d4af5f5089f199e8';
const error=()=>{throw Error('Choose the original Mac Premium Teacher 6.4.0.74 disk image or installer package.');};
// Runs in the read-only UDIF block table covering the portion of the HFS
// package needed below. Each compressed run represents exactly one MiB.
// Other disk blocks, signatures and installer scripts are never executed.
const runs=[
  [2264,7340032],[7347278,1009722,true],[8357000,6291456],
  [14648742,26214400],[40863142,983008,true],[41846150,16777216],
  [58628203,8388608],[67021420,144703488],[211724908,1003993,true],
  [212728901,33554432],[246283333,998799,true],[247282132,32505856],
  [279787988,986234,true],[280774222,182452224],
];

// Uncompressed CPIO offsets and lengths. Each consumer checks the exact
// selected bytes by SHA-256 before using them. No other entry is retained.
const apps={
  28:[[184350872,2286964],[282705534,9503625]],
  29:[[549143263,2253248],[649682410,9501704]],
  30:[[551396680,2254947],[649682410,9501704]],
};
const updates={
  28:[232874900,14544630,'tcc2','7a7fea033432820d204d0daeec73fdbf64dfaed9e1d56bf55d47381e0d0d39a0'],
  29:[204099759,14283403,'tco2','4ea892106c884a5dc2e4f6ab8f4cfdfe9477a275c64088570edec6e77d141b9e'],
  30:[218383364,14491334,'tct2','35d6723f52f0c3d62d2835ceb86dfbd3118780b09722f87513560cab800f2dfc'],
};

async function inflateBlock(blob) {
  const reader=blob.stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const out=new Uint8Array(MiB);
  try {
    let pos=0;
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      if (pos+value.length>MiB) error();
      out.set(value,pos);
      pos+=value.length;
    }
    if (pos!==MiB) error();
    return out;
  } finally {await reader.cancel().catch(()=>{});}
}

async function payload(file) {
  const offset=file.size===dmg?runs[0][0]:0;
  if (file.size!==dmg && file.size!==pkg) error();
  if (!await matches(await file.slice(offset,offset+tocSize).arrayBuffer(),tocHash)) error();
  if (file.size===pkg) return file.slice(tocSize,tocSize+470615296);
  const parts=[];
  for (const [from,length,compressed] of runs) {
    const part=file.slice(from,from+length);
    parts.push(compressed?await inflateBlock(part):part);
  }
  return new Blob(parts).slice(tocSize);
}

// Keep memory proportional to the requested records. Stop once the final
// range has arrived. The exact input records are verified separately even
// if the archive is truncated or tampered with beyond those ranges.
export async function readRanges(stream,entries,progress=()=>{}) {
  const reader=stream.getReader();
  const results=entries.map(([,length])=>new Uint8Array(length));
  const end=Math.max(...entries.map(([start,length])=>start+length));
  let total=0,percent=-1;
  try {
    while (total<end) {
      const {done,value}=await reader.read();
      if (done) error();
      const next=total+value.length;
      for (let i=0;i<entries.length;i++) {
        const [start,length]=entries[i];
        const a=Math.max(total,start),b=Math.min(next,start+length);
        if (b>a) results[i].set(value.subarray(a-total,b-total),a-start);
      }
      total=next;
      const now=Math.min(100,Math.floor(100*total/end));
      if (percent!==now) {percent=now;progress(percent);}
    }
    return results;
  } finally {await reader.cancel().catch(()=>{});}
}

export async function macPackage(file,family,os=false,progress) {
  if (![28,29,30].includes(family) || !file?.size) error();
  if (!globalThis.DecompressionStream) throw Error('This browser cannot read a Mac installer.');
  const update=updates[family];
  const ranges=os?[update]:apps[family];
  let values;
  try {
    const compressed=await payload(file);
    values=await readRanges(compressed.stream().pipeThrough(new DecompressionStream('gzip')),ranges,progress);
  } catch (e) {
    if (e.name==='AbortError') throw e;
    error();
  }
  if (os) {
    if (!await matches(values[0],update[3])) error();
    return {update:new File(values,'TI-Nspire-6.4.0.74.'+update[2])};
  }
  return {zip:new File([values[0]],'res.zip'),jar:new File([values[1]],'docfw.jar')};
}
