import {openLink} from './link.js';
import {usbController} from './usb.js';
import {keypad} from './keypad.js';
import {studio} from './studio.js';

const $=id=>document.getElementById(id);
const first=location.hash.slice(1),remote=first==='remote';
const routes=['calculator','studio','controller','usb'];
let page,view,presenting=false,timer,focusPending=false;
function focusCalculator() {
  if(!focusPending||!link.state?.on||link.state.dialog)return;
  focusPending=false;
  if(['calculator','studio'].includes(page)&&!document.activeElement?.closest('input,textarea,select,dialog'))link.focus();
}
const nav=document.querySelector('.links');
const sizing=document.querySelector('.scale-tools');
const slider=sizing.querySelector('input');
function sizeUI(size) {
  slider.value=String(size);
  sizing.querySelector('.fit').textContent=size+'%';
  sizing.querySelector('[data-size=smaller]').disabled=size<=60;
  sizing.querySelector('[data-size=larger]').disabled=size>=180;
}
function displaySize() {sizing.hidden=page!=='studio'||presenting;}
function resize(size) {
  const percent=Math.max(60,Math.min(180,size));
  sizeUI(percent);
  link.send({type:'size',percent});
}
sizing.addEventListener('click',e=>{
  const action=e.target.closest('[data-size]')?.dataset.size;
  if (!action)return;
  resize(action==='fit'?100:Number(slider.value)+(action==='larger'?10:-10));
  if (e.detail) {e.target.blur();link.focus();}
});
slider.addEventListener('input',()=>resize(Number(slider.value)));
// A successful key or a closed prompt should dismiss its own warning,
// without erasing a newer capture, file or connection notice.
let feedbackKind='';
function feedback(message,kind='notice') {
  if(!message && kind!==feedbackKind)return;
  feedbackKind=message?kind:'';
  clearTimeout(timer);
  $('feedback').textContent=message;
  $('feedback').hidden=!message;
  if(message) timer=setTimeout(()=>feedback('',kind),5500);
}
function syncView() {
  if (!link.state || remote || page==='usb') return;
  const desired=page==='calculator'?'device':page==='studio'&&!presenting?'desk':'lcd';
  if (desired===view) return;
  view=desired;
  link.send({type:'view',view});
}
function change(state) {
  const ready=state?.on && !state.personal && !state.dialog;
  $('pair-state').textContent=!state?'Disconnected':!state.on?'Calculator off':state.personal?'Personal firmware':
    state.dialog?'Finish the LCD dialog':'Connected';
  $('pad').dataset.state=ready?'ready':'wait';
  if(!ready)keyboard.clear();
  if(!state?.dialog)feedback('','dialog');
  $('detach').disabled=!state || state.personal;
  if (state?.view==='desk' && typeof state.size==='number') sizeUI(state.size);
  if (!state) view=undefined;
  else {syncView();focusCalculator();}
}
const send=data=>link.send(data);
const album=studio(send,feedback);
const link=openLink({remote,feedback,change,capture:album.capture,detach:$('detach'),openStudio(){
  if(page==='calculator'){
    history.pushState(null,'','#studio');
    route();
  }
}});
const keyboard=keypad({send,feedback,dialogOpen:()=>!!link.state?.dialog});
const usb=usbController(navigator.usb,(image)=>{
  if (album.capture(image,'Handheld')) feedback('Handheld screen pinned. Open Studio to compare it.');
});
const labels={calculator:'Calculator',studio:'Studio',controller:'Keypad',usb:'USB',remote:'Keypad'};
function route() {
  // Keep direct links into the classic views working. Old desktop links
  // fall back to the calculator, without touching saved data.
  const choice=location.hash.slice(1).replace(/^desktop\//,'');
  if (remote!==(choice==='remote')) { location.reload();return; }
  const next=remote?'remote':routes.includes(choice)?choice:'calculator';
  if (page===next) {focusPending=true;focusCalculator();return;}
  if (page==='usb') usb.release();
  if (next==='usb') link.disconnect();
  if (page==='controller'||page==='remote') {
    keyboard.reset();
    feedback('','input');
    feedback('','dialog');
  }
  page=next;
  presenting=false;
  document.body.classList.remove('presenting');
  $('present').textContent='Present';
  document.body.dataset.page=page;
  document.title='Firebird · '+labels[page];
  document.querySelector('meta[name=theme-color]').content=page==='calculator'?'#f5f7fb':'#13171e';
  displaySize();
  const control=['controller','usb','remote'].includes(page);
  nav.hidden=remote;
  $('workspace').hidden=false;
  $('desk').hidden=$('album').hidden=page!=='studio';
  $('viewport').hidden=page==='usb'||remote;
  $('controls').hidden=!control;
  $('pad').hidden=!control||page==='usb';
  $('physical').hidden=page!=='usb';
  $('detach').hidden=$('targets').hidden=remote;
  const current=control?'studio':page;
  for (const anchor of nav.querySelectorAll('a')) {
    if (anchor.hash==='#'+current) anchor.setAttribute('aria-current','page');
    else anchor.removeAttribute('aria-current');
  }
  if (page!=='usb' && !remote) {
    link.load();
    syncView();
  }
  if (document.activeElement?.closest('[hidden]')) document.activeElement.blur();
  focusPending=['calculator','studio'].includes(page);
  focusCalculator();
}
$('present').onclick=async()=>{
  presenting=!presenting;
  displaySize();
  document.body.classList.toggle('presenting',presenting);
  $('present').textContent=presenting?'Exit presentation':'Present';
  syncView();
  if (presenting) {
    try { await document.documentElement.requestFullscreen?.(); } catch { /* Large LCD is still usable. */ }
  } else if (document.fullscreenElement) await document.exitFullscreen();
};
document.addEventListener('fullscreenchange',()=>{
  if (presenting && !document.fullscreenElement) $('present').click();
});
for (const b of document.querySelectorAll('button[data-tool]')) b.onclick=()=>send(
  b.dataset.tool==='save'?{type:'key',key:'s',ctrl:true}:{type:'tool',tool:b.dataset.tool});
document.querySelector('[data-special=new]').onclick=()=>send({type:'key',key:'n',ctrl:true});
$('controller-tool').onclick=()=>{
  history.pushState(null,'','#controller');
  route();
};
// Change panes before the next keystroke.
for (const anchor of document.querySelectorAll('a[href^="#"]')) anchor.addEventListener('click',e=>{
  if (e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.defaultPrevented) return;
  e.preventDefault();
  if (location.hash!==anchor.hash) history.pushState(null,'',anchor.hash);
  anchor.blur();
  route();
});
addEventListener('hashchange',route);
route();
function network() {
  document.body.classList.toggle('offline',!navigator.onLine);
  $('network').textContent=navigator.onLine?'Online':'Offline';
}
network();
addEventListener('offline',network);
addEventListener('online',network);
if ('serviceWorker' in navigator && document.documentElement.dataset.release)
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
