// Firebird browser adapter. The same API is exercised by the Node boot tests.
import createFirebird from './runtime/firebird.js';
import { localROM, wasmOptions } from './ports.js';

export const MiB = 1024 * 1024;
const errors = [
  '', 'Check the expression.', 'Check the parentheses.', 'Unknown function.',
  'Variable has no value.', 'Outside the real domain.', 'Expression too long.',
  'Cannot divide by zero.', 'Result out of range.',
  'Calculation limit reached. Reduce the range or simplify the expression.',
  'Derivative unavailable at this point.', 'Integral did not converge.',
  'No matching condition. Add a default value.',
];

export function validatePair(boot, flash) {
  if (!boot || !flash) throw Error('Select both a Boot1 ROM and a prepared flash image.');
  if (/^(?:bootloader|boot2|installer|osloader|manuf|diags)\.(?:img|bin)(?:\.tns)?$/i.test(boot.name??'')) {
    throw Error('This is a flash component. Choose the separate Boot1 ROM.');
  }
  if (!boot.size || boot.size > 512 * 1024) throw Error('Boot1 must be a nonempty ROM up to 512 KiB.');
  if (![33 * MiB, 132 * MiB].includes(flash.size)) {
    throw Error('Choose a prepared 33 or 132 MiB Firebird flash image. An OS update alone cannot boot.');
  }
}

function validateContents(rom, flash) {
  validatePair({size:rom.byteLength}, {size:flash.byteLength});
  const bytes = new Uint8Array(rom.buffer ?? rom, rom.byteOffset ?? 0, rom.byteLength);
  if (bytes.every(b=>b===0) || bytes.every(b=>b===255)) throw Error('This Boot1 ROM is empty.');
  const nand = new Uint8Array(flash.buffer ?? flash, flash.byteOffset ?? 0, flash.byteLength);
  if (nand[0] === 0 || nand[0] === 255) {
    // Old CAS+ machines can have a blank manufacturer page. Only reject
    // completely blank images, not blank individual blocks.
    const probe = new DataView(nand.buffer,nand.byteOffset,nand.byteLength);
    const fill = nand[0] ? 0xffffffff : 0;
    let i = 0;
    for (;i<nand.length && probe.getUint32(i) === fill;i+=4) {}
    if (i === nand.length) throw Error('The flash image is empty. Choose a prepared Firebird flash.');
  }
}

export function validateDocument(file) {
  if (!/^[^/\\:\u0000-\u001f\u007f]+\.tns$/i.test(file.name) ||
      new TextEncoder().encode(file.name).length > 220 || !file.size || file.size > 32 * MiB) {
    throw Error('Choose a nonempty .tns file up to 32 MiB with a shorter, simple filename.');
  }
}

// A degree mark fixes the unit of the angle, even in RAD or GRAD.
// The calculator program applies the current angle scale once, at runtime.
function degreeInput(source) {
  return source.replace(/(\d+\.?\d*|\.\d+)\s*°(?:\s*(\d+\.?\d*|\.\d+)\s*['′](?:\s*(\d+\.?\d*|\.\d+)\s*(?:''|″))?)?/g,
    (_,d,m,s)=>m?'dms('+d+','+m+','+(s??0)+')':'degree('+d+')');
}
export function normalizeExpression(raw) {
  let expr = raw.trim().replace(/[∑Σ]/g,'sumseq').replace(/[∏Π]/g,'prodseq').replaceAll('∫','nint')
    .replaceAll('\uf008','nderivative').toLowerCase().replaceAll('π', 'pi').replaceAll('²', '^2')
    .replaceAll('√', 'sqrt').replaceAll('×', '*').replaceAll('·', '*')
    .replaceAll('÷', '/').replaceAll('−', '-').replaceAll('**', '^')
    .replace(/\barc(sin|cos|tan|sec|csc|cot)(h?)\b/g,'a$1$2')
    .replaceAll('≤','<=').replaceAll('≥','>=').replaceAll('≠','!=')
    .replace(/\band\b|∧/g,'&').replace(/\bor\b|∨/g,'?');
  if (expr.includes('°'))expr=degreeInput(expr);
  // The TI substitution bar binds a variable for one calculation, without
  // changing its stored value. The ROM parses both sides as expressions.
  const sub=expr.match(/^([^|]+)\|\s*([a-z])\s*=\s*([^|]+)$/);
  if (sub) expr=`at(${sub[1]},${sub[2]},${sub[3]})`;
  if (!expr || expr.length > 255 || !/^[a-z0-9+\-*/^().,%!=<>&? \t]+$/.test(expr)) {
    throw Error(expr.length > 255 ? errors[6] : errors[1]);
  }
  return expr;
}

export async function boot({ rom, flash, snapshot } = {}) {
  if (flash) {
    if (!rom) throw Error('A Boot1 ROM is required with a flash image.');
    validateContents(rom,flash);
  }
  if (!rom && localROM) rom=localROM;
  if (!rom) {
    const response = await fetch(new URL('./runtime/calculator.bin', import.meta.url));
    if (!response.ok) throw Error('Could not download the calculator ROM. Reload to retry.');
    rom = new Uint8Array(await response.arrayBuffer());
  }
  let incomplete=false;
  const f = await createFirebird({ ...wasmOptions, printErr: msg => {
    // Surface the upstream compatibility warning without retaining logs
    // from a personal calculator or replacing a working profile.
    if (String(msg).includes('Incomplete bootrom dump detected')) incomplete=true;
  } });
  f.FS.writeFile('/boot', new Uint8Array(rom), { canOwn: true });
  if (flash) f.FS.writeFile('/flash', new Uint8Array(flash), { canOwn: true });
  if (snapshot) f.FS.writeFile('/session', new Uint8Array(snapshot), { canOwn: true });
  const product = f._fb_boot(flash ? 0 : 1, snapshot ? 1 : 0);
  if (incomplete) throw Error('Firebird detected an incomplete Boot1 ROM. Choose a complete matching image.');
  if (!product) throw Error(snapshot ? 'Saved session is incompatible. Try a cold boot.' :
    'Firebird could not boot. Check that the ROM and prepared flash match.');
  const family = product >> 4;
  if (!((family >= 12 && family <= 18) || (family >= 28 && family <= 30))) {
    throw Error('Unrecognized calculator model in the flash image.');
  }
  if (snapshot) {
    f.FS.unlink('/session');
    // A native snapshot includes the keypad matrix and touchpad contacts.
    // The new browser session has no corresponding held input to release.
    for (let id=0;id<8*11;id++) f._fb_key(id,false);
    f._fb_touch(.5,.5,false,false);
  }
  if (flash) return { f, product };

  const offset = f._fb_mailbox();
  const memory = new DataView(f.HEAPU8.buffer, offset, 512 + 640 * 8);
  if (!offset || f._fb_run(1500) !== 1 || memory.getUint32(0, true) !== 0x46424332) {
    throw Error('The built-in ARM firmware did not finish booting.');
  }
  function calculate(raw, { degrees = false, gradians = false, ans = 0, vars = {}, start = 0, step = 0,
                            count = 1, plot = false, variable } = {}) {
    // Bind longer variable names only at token boundaries. The guest has
    // 26 scalar registers. Reuse unreferenced letters for this call only
    // so scientific notation, plots and local variables keep their values.
    let expr = normalizeExpression(raw);
    if (Object.keys(vars).some(key=>key.length>1)) {
      const token=/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z][a-z0-9]*/g;
      const used=new Set(expr.match(token));
      used.add(variable??'x');
      const bindings=new Map(),locals={...vars};
      expr=expr.replace(token,name=>{
        if(name.length===1||!/^[a-z]/.test(name)||!Object.hasOwn(vars,name)||!Number.isFinite(vars[name]))return name;
        if (!bindings.has(name)) {
          const slot=[...'zyxwvutsrqponmlkjihgfdcba'].find(c=>!used.has(c));
          if (!slot)throw Error('Too many different variables in this expression.');
          bindings.set(name,slot);
          used.add(slot);
          locals[slot]=vars[name];
        }
        return bindings.get(name);
      });
      vars=locals;
    }
    if (!Number.isInteger(count) || count < 1 || count > 640) throw Error('Invalid sample count.');
    memory.setUint32(8, count, true);
    memory.setUint32(12, gradians ? 2 : +degrees, true);
    memory.setFloat64(16, start, true);
    memory.setFloat64(24, step, true);
    memory.setFloat64(32, ans, true);
    for (let i = 0; i < 26; ++i) {
      memory.setFloat64(40 + i * 8, vars[String.fromCharCode(97 + i)] ?? NaN, true);
    }
    f.HEAPU8.set(new TextEncoder().encode(expr + '\0'), offset + 248);
    if (variable!==undefined && (!plot || typeof variable!=='string' || !/^[a-df-z]$/.test(variable)))
      throw Error('Choose a variable from a to z other than e.');
    memory.setUint32(504,variable===undefined?Number(Boolean(plot)):2+variable.charCodeAt(0)-97,true);
    const serial = memory.getUint32(508, true);
    if (!f._fb_wake() || f._fb_run(6000) !== 1 || memory.getUint32(508, true) === serial) {
      throw Error('Calculation timed out. Restart the calculator and try a simpler expression.');
    }
    const error = memory.getUint32(4, true);
    if (error) throw Error(errors[error] ?? errors[1]);
    return Array.from({length: count}, (_, i) => memory.getFloat64(512 + 8 * i, true));
  }
  function game(title,key) {
    if (![1,2].includes(title)||!Number.isInteger(key)||!(key>=0&&key<=8||key>=100&&key<135))
      throw Error('Choose a game and a valid key.');
    memory.setUint32(8,0,true);
    memory.setUint32(12,title,true);
    memory.setUint32(504,key,true);
    const serial=memory.getUint32(508,true);
    if(!f._fb_wake() || f._fb_run(1500)!==1 || memory.getUint32(508,true)===serial || memory.getUint32(4,true))
      throw Error('The sample program did not respond.');
    const ptr=memory.getFloat64(512,true),status=memory.getFloat64(520,true);
    const count=320*240;
    if (!Number.isInteger(ptr)||ptr<65536||ptr+count*2>0x310000||ptr%2||!Number.isSafeInteger(status))
      throw Error('No picture from the sample program.');
    const color=new Uint16Array(f.HEAPU8.buffer,offset+ptr,count);
    const rgba=new Uint8ClampedArray(count*4);
    for(let i=0;i<count;i++) {
      const value=color[i],red=value>>11,green=(value>>5)&63,blue=value&31;
      rgba[i*4]=(red<<3)|(red>>2);
      rgba[i*4+1]=(green<<2)|(green>>4);
      rgba[i*4+2]=(blue<<3)|(blue>>2);
      rgba[i*4+3]=255;
    }
    return {rgba,level:(status&255)+1,won:!!(status&256),moves:status>>>16};
  }
  return { f, product, calculate, game };
}
