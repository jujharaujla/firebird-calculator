// Assembled from fixtures/display.S. This guest contains no TI code.
import { checksum } from '../web/updates.js';
import { MiB } from '../web/engine.js';
import { deflateRawSync } from 'node:zlib';
export const rom = Buffer.from(
  '0301a0e3ef10a0e3041080e560109fe5081080e55c109fe5101080e55810'+
  '9fe5181080e554409fe554109fe5041084e550109fe5001084e54c309fe5'+
  '060000eb100094e5020510e3fcffff0a3c309fe5010000eb900f07eefdff'+
  'ffea14209fe5961ca0e3043082e4011051e2fcffff1a1eff2fe101003f01'+
  '000001102d09000000000e90080b0000030100081f001f00e007e007','hex');

// Assembled from fixtures/panel.S. Reads all 70 buttons and the touchpad.
export const panelROM = Buffer.from(
  '0301a0e3ef10a0e3041080e5f0109fe5081080e5ec909fe5109080e5e8109fe5'+
  '181080e5e4409fe5e4109fe5041084e5e0109fe5001084e5dca09fe53e6ba0e3'+
  '7e7ea0e31f80a0e3d0c09fe5ff00a0e310008ce50400a0e310008ce50950a0e1'+
  '10b084e20410a0e304009be4040051e30200001a00209ae5010c12e3020c8003'+
  '180000eba002a0e1160000eb011051e2f4ffff1ab280c5e00000a0e338008ce5'+
  '10008ce5010ca0e310008ce510008ce510008ce510109ce510209ce510309ce5'+
  '010051e3b270c500b260c510640052e3b270c500b260c510050053e3b070c521'+
  'b060c531dcffffea0b20a0e3a000b0e1b270c520b260c530012052e2faffff1a'+
  '1eff2fe101003f01000001102d09000000000e90080b00000301000810081490'+
  '00000590','hex');

export function flash(size=33,family=29) {
  const buffer = Buffer.alloc(size * MiB, 255);
  if (size === 33) {
    buffer.set([0x3c,0xb0,0x6e,0x79]);
    buffer.set([0x10,0,0,0],0x844);
  } else {
    buffer.set(sampleModel(family));
  }
  return buffer;
}

// A tiny, wholly artificial stored ZIP tests the update reader without using a
// manufacturer credential, a real certificate or any TI firmware.
export function samplePackage(ext='tco2',extra={}) {
  const parts={
    'manifest.txt':Buffer.from('# TI-Nspire.'+ext+'\r\n6.40.74 \r\n5.00.0 \r\n'),
    'manifest.cer':Buffer.from('test'), 'manifest.sig':Buffer.from('test'),
    'TI-Nspire.img':Buffer.alloc(512,0xab),'bootloader.img':Buffer.alloc(3000,0x4d),
    'installer.img':Buffer.alloc(5000,0x62),...extra
  };
  return sampleArchive(parts);
}
export function sampleArchive(parts,deflate=false) {
  const files=[], directory=[];
  let offset=0;
  for (const [name,bytes] of Object.entries(parts)) {
    const data=deflate?deflateRawSync(bytes):bytes;
    const local = Buffer.alloc(30), central = Buffer.alloc(46), key=Buffer.from(name);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(10,4);
    if (deflate) local.writeUInt16LE(8,8);
    local.writeUInt32LE(checksum(bytes),14);
    local.writeUInt32LE(data.length,18);
    local.writeUInt32LE(bytes.length,22);
    local.writeUInt16LE(key.length,26);
    central.writeUInt32LE(0x02014b50);
    local.copy(central,6,4);
    central.writeUInt32LE(offset,42);
    files.push(local,key,data);
    directory.push(central,key);
    offset+=local.length+key.length+data.length;
  }
  const index=Buffer.concat(directory), end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(Object.keys(parts).length,8);
  end.writeUInt16LE(Object.keys(parts).length,10);
  end.writeUInt32LE(index.length,12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...files,index,end]);
}

export function sampleModel(family=29) {
  return Buffer.from([0x50,0x0a,0x51,0x02,0,family,0x54,0x04,0,0,0,0]);
}
