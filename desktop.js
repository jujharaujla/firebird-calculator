// Optional display import from the user's own Mac desktop installation.
// Read two drawings, one stylesheet and (optionally) the reference tables.
// Never run the JAR, mount an installer, fetch a resource or retain classes.
import {readBinary} from './binary.js';
import {resourceFile, matches, referenceTables, decodeCatalog} from './resources.js';

const MiB=1024*1024;
const archives=[
  [29,'bf8781e1e569f2beca54e0c8c841e68a14691ed8b9c2d2ee884cd56b2c97c156'],
  [28,'f4215854de5073641470dc2879355ab40ed3792cf564b62861739fff38686399'],
];
const references=[
  [29,'5c9af47dd98bd5783948e984cc27acb134762aaecac806e98372ce5839cc631b'],
  [28,'9a6afdaa134b53836238196e89a6aba23bdce24bf7dae982d9b6903259dc07a2'],
  [30,'000098c268da1fe97d4396499ee14519fa8632cbf0aa72c22e652e455ecbe2bc'],
];
const display=['TINSPIRE_DISPLAY.svg',121985,'18a93184dc2cd20687ab2a58f3cbf23848351a1a5b64d1345033bb2c1ccb4daa'];
const keypad=['TINSPIRE_KEYBOARD.svg',124326,'ddd0214b00514ec9ae9c762413308d74a296b54bff699270d7390f727f538191'];
const styles={
  28:['TINspire_CAS.css',10092,'777fe76a44c0b7ed67495f81ab37f6296707513e4c41ab4fec542f5ae2b9e3be'],
  29:['TINspire.css',10418,'963895452508c525991b8ef093338d0d5762c42f135b2b0b3574224243dda9c9'],
  30:['TINspire_exact.css',10080,'cd461880da2b5fcc544d446d58eeacd2f0b2dcd6b2a25dcd7beb9a915e99a129'],
};
const iconPath='phoenix/syst/locales/en/iconsColor.res';
const iconsSize=707968;
const iconsHash='2fc995a6a0646107ff806470418a0712985f77b5e77ffdca79b5d99c3c077324';
export const macThemes=['','ti_theme_light','ti_theme_outline'];
const marker=0x4d;
const reject=()=>{throw Error('Unsupported Mac artwork. Select the original files from version 6.4.0.74.');};

async function readArchive(file,jar) {
  const kind=jar?'docfw.jar':'res.zip';
  const error=()=>{throw Error('Choose '+kind+' from TI-Nspire CX Premium Teacher 6.4.0.74 for Mac.');};
  if (!file?.size || file.size>(jar?12:4)*MiB) error();
  const data=new Uint8Array(await readBinary(file));
  for (const [family,hash] of jar?archives:references) {
    if (await matches(data,hash)) return {family,data};
  }
  error();
}

export async function importMac(jar,zip,theme=0) {
  if (!Number.isInteger(theme) || theme<0 || theme>=macThemes.length) reject();
  const pkg=await readArchive(jar,true);
  const native=zip?.size?await readArchive(zip,false):null;
  const family=native?.family??pkg.family;
  if ((family===28)!==(pkg.family===28)) throw Error('Choose both files from the same Mac application.');
  const parts=[Uint8Array.of(1,marker,family,theme,native?1:0)];
  for (const [file,limit] of [display,keypad,styles[family]]) {
    parts.push(await resourceFile(pkg.data,'emulatorSkins/'+file,limit,true));
  }
  if (native) {
    const resources=native.data;
    parts.push(await resourceFile(resources,iconPath,iconsSize));
    parts.push(await referenceTables({family,resources,embedded:resources}));
  }
  const record=new Uint8Array(parts.reduce((n,b)=>n+b.length,0));
  let offset=0;
  for (const b of parts) {
    record.set(b,offset);
    offset+=b.length;
  }
  return record.buffer;
}

export function isMacRecord(buffer) {
  return buffer instanceof ArrayBuffer && buffer.byteLength>=5 && new Uint8Array(buffer)[1]===marker;
}

// Recheck all persisted bytes before allowing a browser to parse any XML or
// CSS. Only a numeric choice can change the original drawing's theme class.
export async function macResources(buffer) {
  if (!isMacRecord(buffer) || buffer.byteLength>1.1*MiB) reject();
  const data=new Uint8Array(buffer);
  const [enabled,,family,theme,include]=data;
  if (![1,2].includes(enabled) || !styles[family] || theme>=macThemes.length || include>1) reject();
  let pos=5;
  const take=async(size,hash)=>{
    const section=data.subarray(pos,pos+=size);
    if (section.length!==size || !await matches(section,hash)) reject();
    return section;
  };
  const text=async ([,size,hash])=>new TextDecoder('utf-8',{fatal:true}).decode(await take(size,hash));
  const skin=await text(display),keyboard=await text(keypad),style=await text(styles[family]);
  const icons=include?await take(iconsSize,iconsHash):null;
  if (!include && pos!==data.length) reject();
  const catalog=include?await decodeCatalog(data.subarray(pos),family):null;
  return {desktop:true,skin,keyboard,style,theme,family,icons,catalog,enabled:enabled===1};
}
