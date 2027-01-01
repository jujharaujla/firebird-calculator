// Personal display resources. Only a recognized, user-selected skin ever
// reaches the renderer. Public builds contain the mapping and no TI images.
import { validatedResources, readIcon } from './resources.js';
import { isMacRecord, macResources, macThemes } from './desktop.js';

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
  zoom:15,axis:1,undo:164,curve:137,trace:129,analyze:124,text:117,angle:119,angleBisector:118,
  directed:118,area:121,circle:123,erase:127,translate:128,grid:130,hyperbola:131,
  length:133,line:134,slope:138,midpoint:139,parallel:140,bisector:141,perpendicular:142,point:143,
  pointer:144,intersect:145,onPoint:146,polygon:148,ray:149,rectangle:150,reflect:152,
  symmetry:153,regular:154,rotate:155,scatter:156,segment:157,dilate:159,table:160,
  tangent:161,triangle:163,vector:165,radius:167,variable:173,integral:174,histogram:354,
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
const keyName=name=>/^LC[A-Z]$/.test(name)?name.at(-1).toLowerCase():keys[name];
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
      const button=keyName(name);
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

// Both Mac views have native coordinates and highlight paths. Keep their
// style rules in separate shadow trees, away from the calculator and dialogs.
function macDrawing(data,wide) {
  const source=wide?data.keyboard:data.skin;
  const xml=new DOMParser().parseFromString(source,'image/svg+xml');
  const svg=document.importNode(xml.documentElement,true);
  if (svg.localName!=='svg') throw Error('Unreadable Mac drawing.');
  const style=document.createElementNS(svg.namespaceURI,'style');
  style.textContent=data.style;
  svg.prepend(style);
  const setTheme=theme=>{
    macThemes.forEach((name,i)=>{if (name) svg.classList.toggle(name,theme===i);});
  };
  setTheme(data.theme);
  const host=document.createElement('div');
  host.className='desktop-drawing '+(wide?'keypad-only':'full-case');
  host.setAttribute('aria-hidden','true');
  host.style.cssText='position:fixed;top:0;left:-5000px;width:252px;visibility:hidden';
  host.attachShadow({mode:'closed'}).append(svg);
  svg.style.cssText='display:block;width:100%;height:auto';
  document.body.append(host);
  try {
    const {width:w,height:h}=svg.viewBox.baseVal;
    const positions=new Map(), highlights=new Map();
    const pad={UP:'ArrowUp',DOWN:'ArrowDown',LEFT:'ArrowLeft',RIGHT:'ArrowRight',CENTERCLICK:'select'};
    for (const group of svg.querySelectorAll('[id^="NSPIRE_KEY_"]')) {
      const name=group.id.split('_')[2];
      const id=name==='BORDER'?'pad':pad[name]??keyName(name);
      if (!id) continue;
      const touch=group.querySelector('.ti_key_background_padding')??group;
      const rect=touch.getBBox();
      positions.set(id,[100*rect.x/w,100*rect.y/h,100*rect.width/w,100*rect.height/h]);
      highlights.set(id,touch);
    }
    for (const element of targets()) {
      const box=positions.get(keyFor(element));
      if (!box || !box[2] || !box[3]) throw Error('The Mac keypad is incomplete.');
    }
    const screen=svg.querySelector('#NSPIRE_CALCSCREEN_FRAME')?.getBBox();
    const lcd=screen?[100*screen.x/w,100*screen.y/w,100*screen.width/w]:null;
    if (!wide && !lcd) throw Error('The Mac screen is missing.');
    return {host,positions,highlights,lcd,height:100*h/w,setTheme};
  } finally {
    host.remove();
    host.removeAttribute('style');
  }
}

let observer=null;
function mountMac(element,layout) {
  const pair=[layout,layout.wide];
  element.prepend(...pair.map(part=>part.host));
  element.style.setProperty('--mac-keys',layout.wide.height+'cqw');
  const draw=key=>{
    if (!key.dataset.key) return;
    const pressed=key.classList.contains('pressed')||key.classList.contains('latched');
    for (const part of pair) part.highlights.get(key.dataset.key)?.classList.toggle('ti_highlight',pressed);
  };
  const panel=document.getElementById('keypad');
  panel.querySelectorAll('[data-key]').forEach(draw);
  observer=new MutationObserver(changes=>{for (const {target} of changes) draw(target);});
  observer.observe(panel,{attributes:true,subtree:true,attributeFilter:['class']});
}

export async function prepareArtwork(record) {
  if (!record) return null;
  const desktop=isMacRecord(record);
  const data=await (desktop?macResources(record):validatedResources(record));
  const {family,icons,skin,enabled,catalog}=data;
  const decode=n=>image(readIcon(icons,n,desktop));
  const layout=desktop?macDrawing(data,false):skin?measure(skin):null;
  if (desktop) layout.wide=macDrawing(data,true);
  if (layout?.src) {
    const probe=new Image();
    probe.src=layout.src;
    await probe.decode();
  }
  const drawing={family,desktop,layout,enabled,theme:data.theme};
  if (!icons) return {...drawing,home:[],menu:[],glyphs:{},layouts:[]};
  const glyphs=Object.fromEntries(Object.entries(symbols).map(([name,n])=>[name,decode(n)]));
  for (const entry of catalog?.templates??[]) glyphs['form'+entry.id]=decode(entry.id);
  return {...drawing,catalog,home:large.map(decode),menu:small.map(decode),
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
  observer?.disconnect();
  observer=null;
  el.querySelectorAll('.desktop-drawing').forEach(host=>host.remove());
  el.classList.toggle('personal-art',!!layout);
  el.classList.toggle('desktop-art',!!layout?.wide);
  el.removeAttribute('style');
  for (const target of targets()) {
    target.removeAttribute('style');
    if (!layout) continue;
    const [x,y,width,height]=layout.positions.get(keyFor(target));
    target.style.cssText=`left:${x}%;top:${y}%;width:${width}%;height:${height}%`;
    layout.wide?.positions.get(keyFor(target)).forEach((n,i)=>{
      target.style.setProperty('--wide-'+['x','y','w','h'][i],n+'%');
    });
  }
  if (layout) {
    if (layout.wide) mountMac(el,layout);
    else el.style.setProperty('--personal-case',`url("${layout.src}")`);
    el.style.setProperty('--case-height',layout.height+'cqw');
    ['left','top','width'].forEach((prop,i)=>el.style.setProperty('--lcd-'+prop,layout.lcd[i]+'cqw'));
  }
}
export function artworkLabel() {
  if (!active) return '';
  if (active.desktop) return 'Mac · '+({28:'CX II CAS',29:'CX II',30:'CX II-T'})[active.family];
  if (!active.layout) return 'Original icons';
  return active.family===28?'CX CAS artwork':'CX artwork';
}
export function artworkStatus() {
  return usingSkin()?artworkLabel():active?.home.length?'Original icons':active?'Skin off':'';
}
export function personalCatalog() {return active?.catalog;}
export function hasSkin() {return !!active?.layout;}
export function hasMacSkin() {return !!active?.desktop;}
export function macTheme() {return active?.theme;}
export function usingSkin() {return !qt && hasSkin() && active.enabled;}
export async function toggleSkin(storage,enabled,theme=macTheme()) {
  if (!hasSkin() || enabled===active.enabled && theme===macTheme()) return;
  if (hasMacSkin() && (!Number.isInteger(theme) || theme<0 || theme>=macThemes.length))
    throw Error('Choose an available Mac theme.');
  const current=active;
  const record=current.temporary?null:await storage.get('artwork');
  if (current!==active) return;
  if (record) {
    new Uint8Array(record)[0]=enabled?1:2;
    if (isMacRecord(record)) new Uint8Array(record)[3]=theme;
    await storage.save({artwork:record});
  }
  if (current!==active) return;
  if (current.desktop) {
    current.layout.setTheme(theme);
    current.layout.wide.setTheme(theme);
  }
  useArtwork({...active,enabled,theme});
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
