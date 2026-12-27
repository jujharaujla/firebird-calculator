// Personal display resources. Only a recognized, user-selected skin ever
// reaches the renderer. Public builds contain the mapping and no TI images.
import { validatedResources, readIcon } from './resources.js';

const large=[336,340,338,344,342,346,348];
const small=[356,351,350,353,354,352,355,357,358];
// Indices in the verified resource table. Only render entries
// that have an action in this application.
const symbols={
  home:335,battery:310,batteryDark:311,close:362,closeDark:363,
  scratch:360,graph:361,folder:237,expanded:235,paper:233,
  newFolder:240,upFolder:248,doc:64,edit:58,view:59,insert:81,
  layout:67,refresh:61,settings:62,login:63,save:83,saveAs:87,
  rename:53,trash:65,pencil:58,book:176,math:175,units:199,
  toolbox:184,symbols:244,templates:245,copy:125,dictionary:177,wizard:202,
};
const keys={
  SPACE:' ',RETURN:'Return',COMMA:',',FLAGPOPUP:'flag',PUNCTUATIONPOPUP:'symbols',
  PIPOPUP:'pi',EE:'EE',NEGATIVE:'neg',DECIMAL:'.',ZERO:'0',ONE:'1',TWO:'2',THREE:'3',
  FOUR:'4',FIVE:'5',SIX:'6',SEVEN:'7',EIGHT:'8',NINE:'9',EQUAL:'=',MINUS:'-',PLUS:'+',
  XSQUARED:'square',ETOTHEX:'exp',CARET:'^',MULTIPLY:'*',DIVIDE:'/',PARENLEFT:'(',PARENRIGHT:')',
  TEMPLATE:'template',CATALOG:'catalog',TRIGPOPUP:'trig',TENTOTHEX:'ten',ENTER:'Enter',DOC:'doc',
  ESC:'Escape',SCRATCHPAD:'scratch',TAB:'Tab',HOME:'Home',MENU:'menu',SHIFT:'Shift',VAR:'var',
  BACKSPACE:'Backspace',CTRL:'Control',BORDER_TOUCHPAD:'pad',
};
const image=({width,height,rgba})=>{
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  canvas.getContext('2d').putImageData(new ImageData(rgba,width,height),0,0);
  return canvas.toDataURL('image/png');
};
let active=null,qt=false;
const face=()=>document.querySelector('.device .face');
const targets=()=>[...document.querySelectorAll('#keypad .key, #keypad .pad')];
const keyFor=element=>element.dataset.key??'pad';
function measure(source) {
  const root=new DOMParser().parseFromString(source,'image/svg+xml').documentElement;
  if (root.localName!=='svg') throw Error('Could not read the keypad.');
  // These assets include their original artboard margin. Measure the drawing,
  // not that margin, so the right edge and lower case stay fully visible.
  const host=document.createElement('div');
  host.style.cssText='position:fixed;left:-5000px;top:0;pointer-events:none;visibility:hidden';
  const svg=document.importNode(root,true);
  host.attachShadow({mode:'closed'}).append(svg);
  document.body.append(host);
  try {
    const bounds=svg.getBBox();
    const x=bounds.x,y=bounds.y,w=bounds.width,h=Math.ceil(bounds.height)+1;
    if (!(w>245 && w<255 && h>540 && h<555)) throw Error('The browser could not measure the keypad.');
    svg.setAttribute('viewBox',[x,y,w,h].join(' '));
    svg.setAttribute('width',w);
    svg.setAttribute('height',h);
    const positions=new Map();
    const rect=({x:left,y:top,width,height})=>[
      100*(left-x)/w,100*(top-y)/h,100*width/w,100*height/h];
    for (const group of svg.querySelectorAll('[id^="KEY-"]')) {
      const name=group.id.split('-')[1];
      const button=/^LC[A-Z]$/.test(name)?name.at(-1).toLowerCase():keys[name];
      if (button) positions.set(button,rect(group.getBBox()));
    }
    if (targets().some(element=>!positions.has(keyFor(element)))) throw Error('The keypad is incomplete.');
    const screen=svg.querySelector('#Display_Active_Area_Rectangle').getBBox();
    const xml=new XMLSerializer().serializeToString(svg);
    const src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml);
    return {src,positions,height:100*h/w,lcd:[100*(screen.x-x)/w,
      100*(screen.y+(screen.height-.75*screen.width)/2-y)/w,100*screen.width/w]};
  } finally {host.remove();}
}

export async function prepareArtwork(record) {
  if (!record) return null;
  const {family,icons,skin,enabled,catalog}=await validatedResources(record);
  const decode=n=>image(readIcon(icons,n));
  const layout=skin?measure(skin):null;
  if (layout) {
    const probe=new Image();
    probe.src=layout.src;
    await probe.decode();
  }
  const glyphs=Object.fromEntries(Object.entries(symbols).map(([name,n])=>[name,decode(n)]));
  for (const entry of catalog?.templates??[]) glyphs['form'+entry.id]=decode(entry.id);
  return {family,layout,enabled,catalog,home:large.map(decode),menu:small.map(decode),
    glyphs,
    layouts:[66,67,68,72,71,69,70,73].map(decode)};
}
export function showFirebird(enabled) {
  qt=!!enabled;
  face().classList.toggle('firebird',qt);
  useArtwork(active);
}
export function useArtwork(next) {
  active=next;
  const layout=!qt && active?.enabled && active.layout;
  const el=face();
  el.classList.toggle('personal-art',!!layout);
  el.removeAttribute('style');
  for (const target of targets()) {
    target.removeAttribute('style');
    if (!layout) continue;
    const [x,y,width,height]=layout.positions.get(keyFor(target));
    target.style.cssText=`left:${x}%;top:${y}%;width:${width}%;height:${height}%`;
  }
  if (layout) {
    el.style.setProperty('--personal-case',`url("${layout.src}")`);
    el.style.setProperty('--case-height',layout.height+'cqw');
    ['left','top','width'].forEach((prop,i)=>el.style.setProperty('--lcd-'+prop,layout.lcd[i]+'cqw'));
  }
}
export function artworkLabel() {
  if (!active) return '';
  if (!active.layout) return 'Original icons';
  return active.family===28?'CX CAS artwork':'CX artwork';
}
export function personalCatalog() {return active?.catalog;}
export function hasSkin() {return !!active?.layout;}
export function usingSkin() {return !qt && hasSkin() && active.enabled;}
export async function toggleSkin(storage,enabled) {
  if (!hasSkin() || enabled===active.enabled) return;
  const current=active;
  const record=await storage.get('artwork');
  if (current!==active) return;
  if (record) {
    new Uint8Array(record)[0]=enabled?1:2;
    await storage.save({artwork:record});
  }
  if (current===active) useArtwork({...active,enabled});
}
export function personalIcon(n,large) {
  return (large?active?.home:active?.menu)?.[n];
}
export function glyph(name,fallback='') {
  const src=typeof name==='number'?active?.layouts[name]:active?.glyphs[name];
  return src?`<img src="${src}" alt="" draggable="false" class="resource-icon">`:fallback;
}
export function battery(dark=false) {
  return glyph(dark?'batteryDark':'battery','<i class="battery"></i>');
}
