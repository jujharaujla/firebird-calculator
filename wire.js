// CX II configuration 1. See NOTICE.txt and the protocol report linked in
// the README. No login, file service, OS installation or exam commands.
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
function check(ok) {
  if (!ok) throw Error('Unexpected calculator response. Reconnect and try again.');
}
function onesComplement(data) {
  let sum=0;
  for (let i=0;i<data.length;i+=2) sum+=(data[i]<<8)|(data[i+1]??0);
  while (sum>0xffff) sum=(sum>>>16)+(sum&0xffff);
  return 0xffff-sum;
}
export function encodeFrame(service,seq,body,{from=0xfe,to=1,request=0,misc=0,extra=0}={}) {
  check(body.length<=1460);
  const b=new Uint8Array(body.length+12),d=view(b);
  b.set([misc,service,from,to,extra,request]);
  d.setUint16(6,b.length);d.setUint16(8,seq);
  b.set(body,12);
  d.setUint16(10,onesComplement(b));
  return b;
}
export function decodeFrame(b) {
  check(b.length>=12);
  const d=view(b),n=d.getUint16(6);
  check(n>=12 && n<=1472 && (n===b.length || (n%64===0 && b.length===n+1)));
  check(onesComplement(b.subarray(0,n))===0);
  const [misc,service,from,to,extra,request]=b;
  return {service,seq:d.getUint16(8),body:b.subarray(12,n),from,to,request,misc,extra};
}
export function acknowledge({service,seq,from,to,request,misc,extra}) {
  return encodeFrame(service|128,seq,[],{from:to,to:from,request:request&~1,misc,extra});
}
export function dataSum(bytes) {
  let sum=0;
  for (const b of bytes) {
    const mix=((sum<<8)^(sum<<12))&65535;
    sum=((b<<8)|(sum>>>8))^mix^(mix>>>5)^(mix>>>12);
  }
  return sum;
}
const headerSum=b=>b.subarray(0,15).reduce((a,c)=>a+c,0)&255;
export function packet(src,dst,bytes) {
  // The only host messages we send are short.
  check(bytes.length<255);
  const b=new Uint8Array(16+bytes.length),d=view(b);
  [0x54fd,0x6400,src,0x6401,dst,dataSum(bytes)].forEach((v,i)=>d.setUint16(i*2,v));
  b[12]=bytes.length;
  b[15]=headerSum(b);
  b.set(bytes,16);
  return b;
}
export function unpack(b) {
  check(b.length>=16 && b.length<=1460);
  const d=view(b);
  check(d.getUint16(0)===0x54fd && headerSum(b)===b[15] && dataSum(b.subarray(16))===d.getUint16(10));
  const extended=b[12]===255;
  const body=b.subarray(extended?20:16);
  check(!extended || b.length>=20);
  const expected=extended?d.getUint32(16):b[12];
  check(body.length===expected && body.length<=1440);
  return {src:d.getUint16(4),dst:d.getUint16(8),body};
}

export function readInfo(raw) {
  check(raw.length>=66 && raw[0]===1);
  // Deliberately ignore device identifiers and the device name.
  const b=raw.subarray(1,66),d=view(b);
  const free=d.getBigUint64(0),total=d.getBigUint64(8);
  const version=i=>[b[i],Math.floor(b[i+1]/10),b[i+1]%10,d.getUint16(i+2)].join('.');
  check(free<=total && total<=BigInt(Number.MAX_SAFE_INTEGER));
  return {os:version(36),boot1:version(40),boot2:version(44),
    width:d.getUint16(58),height:d.getUint16(60),depth:b[62],
    free:Number(free),total:Number(total),running:d.getUint16(52)===4};
}
export function imageSize(header) {
  check(header.length===15 && header[0]===1);
  const d=view(header);
  const length=d.getUint32(1);
  check(d.getUint32(5)===0 && d.getUint16(9)===320 && d.getUint16(11)===240 &&
    header[13]===16 && header[14]===0 && length>=1500 && length<=192000);
  return length;
}
export function decodeScreen(data) {
  // The RLE unit for a colour LCD is a pair of little-endian RGB565 pixels.
  check(data.length>=1500 && data.length<=192000);
  const d=view(data),rgba=new Uint8ClampedArray(320*240*4);
  let out=0,i=0;
  function pixel(word) {
    const r=word>>>11,g=(word>>>5)&63,b=word&31;
    rgba[out++]=(r<<3)|(r>>>2);
    rgba[out++]=(g<<2)|(g>>>4);
    rgba[out++]=(b<<3)|(b>>>2);
    rgba[out++]=255;
  }
  while (i<data.length) {
    const code=d.getInt8(i++),count=Math.abs(code)+1;
    const size=code<0?count*4:4;
    check(i+size<=data.length && out+count*8<=rgba.length);
    for (let j=0;j<count;j++) {
      const start=i+(code<0?j*4:0);
      pixel(d.getUint16(start,true));pixel(d.getUint16(start+2,true));
    }
    i+=size;
  }
  check(out===rgba.length);
  return rgba;
}
