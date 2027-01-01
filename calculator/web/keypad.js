import { $, icon } from './ui.js';

// Matrix IDs match source/keymap.h and the Firebird QML keypad.
const letters = [50,49,48,46,45,44,39,38,37,35,34,33,28,27,26,24,23,22,17,16,15,13,12,11,6,5];
const keys = new Map();
function key(id, code, label, upper = '', name = code, style = '') {
  keys.set(code, id);
  return `<button class="key ${style}" data-key="${code}" data-matrix="${id}" aria-label="${name}" type="button">
    ${upper ? `<small>${upper}</small>` : ''}<span>${label}</span></button>`;
}
const pair = (left, right) => `<div class="pair">${left}${right}</div>`;
const number = (id, value, upper, name) => key(id, value, value, upper, name, 'number');
function alpha(seq) {
  return [...seq].map(c => key(letters[c.charCodeAt(0)-65], c.toLowerCase(), c, '', c,
    'XYZ'.includes(c) ? 'variable' : '')).join('');
}

function renderKeypad() {
  return `<div class="navigation">
    <div class="nav-stack">${key(73,'Escape','esc','','Escape')}
      ${key(65,'scratch',icon('scratch'),'save','Scratchpad') }
      ${key(75,'Tab','tab','','Tab')}</div>
    <div class="pad-outer">
      <span>${icon('sorter')}</span><small>${icon('prevPage')}</small><small>${icon('nextPage')}</small><span>${icon('pageReturn')}</span>
      <div class="pad" role="group" aria-label="Touchpad">
        ${['Up','Right','Down','Left'].map(dir => `<button aria-label="Move ${dir.toLowerCase()}" data-key="Arrow${dir}" class="dir ${dir}"></button>`).join('')}
        <button class="select" data-key="select" aria-label="Select">${icon('grab')}${icon('pointer')}</button>
      </div>
    </div>
    <div class="nav-stack">${key(9,'Home',icon('home')+'on','off','Home / On')}
      ${key(69,'doc','doc <b>▾</b>','+ page','Document menu')}
      ${key(71,'menu','menu',icon('context'),'Menu')}</div>
  </div>
  <div class="math">
    <div class="modifiers">
      ${key(86,'Control','ctrl','','Control','control')}
      ${key(85,'Shift','⇧shift','CAPS','Shift')}
      ${key(56,'var','var','sto ➞','Variables')}
      ${key(64,'Backspace','del<i>←</i>','clear','Delete')}
    </div>
    <div class="math-grid">
      ${pair(key(51,'=','=','| ≠ ≥ ▸','Equals'),key(20,'trig','trig<b>▸</b>','?','Trigonometry'))}
      ${number(40,'7')}${number(72,'8')}${number(36,'9')}
      ${pair(key(63,'template',icon('template'),':=','Math templates'),key(62,'catalog',icon('book'),'∞β°','Catalog'))}
      ${pair(key(53,'^','^','ⁿ√x','Power'),key(31,'square','x<sup>2</sup>','√','Square'))}
      ${number(29,'4')}${number(61,'5')}${number(25,'6')}
      ${pair(key(52,'*','×','“ ▫ ”','Multiply'),key(41,'/','÷',icon('fraction'),'Divide'))}
      ${pair(key(42,'exp','e<sup>x</sup>','ln','Exponential'),key(21,'ten','10<sup>x</sup>','log','Power of ten'))}
      ${number(18,'1')}${number(70,'2')}${number(14,'3')}
      ${pair(key(68,'+','+','◐▸','Plus'),key(57,'-','−','◂◑','Minus'))}
      ${pair(key(60,'(','(','[ ]','Open parenthesis'),key(58,')',')','{ }','Close parenthesis'))}
      ${number(7,'0')}${number(59,'.','capture','Decimal point')}${key(3,'neg','(−)','ans','Negative','number')}
      ${key(1,'Enter','enter','≈','Enter')}
    </div>
  </div>
  <div class="alphabet">
    <div>${key(30,'EE','EE','','Scientific notation')}${alpha('ABCDEFG')}${key(8,'symbols','?!<b>▸</b>','','Punctuation')}</div>
    <div>${key(19,'pi','π<b>▸</b>','','Pi')}${alpha('HIJKLMN')}${key(66,'flag',icon('flag')+'<b>▸</b>','','Symbols')}</div>
    <div>${key(87,',',',','','Comma')}${alpha('OPQRSTU')}${key(0,'Return','↵','','Return')}</div>
    <div><span></span>${alpha('VWXYZ')}${key(4,' ','⊔','','Space','space')}</div>
  </div>`;
}

const aliases = {Delete:'Backspace', F1:'Home', F2:'scratch', F3:'doc', F4:'menu', F5:'catalog',
  F6:'var', 'π':'pi', '×':'*', '÷':'/', '−':'-', '√':'sqrt'};
const navigation = { ArrowUp:[.5,.05], ArrowDown:[.5,.95], ArrowLeft:[.05,.5], ArrowRight:[.95,.5], select:[.5,.5] };

export function mountKeypad({ press, release, move:sendTouch, personal, pointer }) {
  const panel = $('keypad');
  panel.innerHTML = renderKeypad();
  const elements = new Map([...panel.querySelectorAll('[data-key]')].map(b => [b.dataset.key, b]));
  const held = new Map();
  const releases = new Map();
  // Firebird's desktop NButton uses momentary left clicks and a right
  // button lock. The handheld, touch input and on-screen menus still let
  // a visitor tap Ctrl or Shift once before pressing the next key.
  const desktopMouse = event => personal() && event.pointerType==='mouse' && !!panel.closest('.firebird');
  const lockRef = k => 'fixed:'+k;
  const locked = k => held.has(lockRef(k));
  function highlight(k, active) { elements.get(k)?.classList.toggle('pressed', active); }
  function down(ref, k, event) {
    if (held.has(ref) || locked(k)) return;
    const item = {k, time: performance.now()};
    held.set(ref, item);
    clearTimeout(releases.get(k));
    releases.delete(k);
    highlight(k, true);
    if (navigation[k] && personal()) move(...navigation[k], true, true);
    else press(k, keys.get(k), event, desktopMouse(event));
    if (!personal() && ['Backspace','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k)) {
      item.timer = setTimeout(() => {
        item.repeat = setInterval(() => press(k, keys.get(k), event), 75);
      }, 380);
    }
  }
  function up(ref, immediate = false) {
    const item = held.get(ref);
    if (!item) return;
    held.delete(ref);
    const {k} = item;
    if (ref===lockRef(k)) elements.get(k).removeAttribute('aria-pressed');
    clearTimeout(item.timer);
    clearInterval(item.repeat);
    if ([...held.values()].some(other => other.k === k)) return;
    const end = () => {
      releases.delete(k);
      highlight(k, false);
      if (navigation[k] && personal()) move(...navigation[k], false, false);
      else release(k, keys.get(k));
    };
    const delay = (personal() ? 100 : 75) - (performance.now() - item.time);
    if (immediate || delay <= 0) end();
    else releases.set(k, setTimeout(end, delay));
  }
  function clear() {
    clearTimeout(releaseTouch);
    releaseTouch=null;
    if (drag) {
      clearTimeout(drag.timer);
      drag=null;
      pad.querySelectorAll('.pressed').forEach(el=>el.classList.remove('pressed'));
    }
    if (slide) {
      pad.querySelector('.select')?.classList.remove('pressed');
      slide=null;
    }
    for (const ref of held.keys()) up(ref, true);
    for (const [k, timeout] of releases) {
      clearTimeout(timeout);
      highlight(k, false);
      release(k, keys.get(k));
    }
    releases.clear();
    if (touching) move(.5, .5, false, false);
  }
  let drag,slide,releaseTouch,touching=false;
  const pad = panel.querySelector('.pad');
  function move(x,y,contact,down) {
    clearTimeout(releaseTouch);
    releaseTouch=null;
    touching=contact||down;
    if (touching && panel.closest('.firebird')) {
      pad.dataset.touch=down?'press':'contact';
      pad.style.setProperty('--touch-x',Math.max(0,Math.min(x,1))*100+'%');
      pad.style.setProperty('--touch-y',Math.max(0,Math.min(y,1))*100+'%');
    } else delete pad.dataset.touch;
    sendTouch(x,y,contact,down);
  }
  function point(event) {
    const bounds = pad.getBoundingClientRect();
    return [(event.clientX-bounds.left)/bounds.width, (event.clientY-bounds.top)/bounds.height];
  }
  panel.addEventListener('contextmenu', event => {
    if (personal() && panel.closest('.firebird') && event.target.closest('[data-matrix]')) event.preventDefault();
  });
  panel.addEventListener('pointerdown', event => {
    const btn = event.target.closest('button');
    if (event.button===2 && btn?.hasAttribute('data-matrix') && desktopMouse(event)) {
      event.preventDefault();
      const k=btn.dataset.key;
      if (locked(k)) up(lockRef(k),true);
      else {
        down(lockRef(k),k,event);
        btn.setAttribute('aria-pressed','true');
      }
      return;
    }
    if (event.button !== 0) return;
    if (!btn && !pad.contains(event.target)) return;
    event.preventDefault();
    panel.setPointerCapture(event.pointerId);
    if (pad.contains(event.target) && personal()) {
      if (drag) return;
      const [x,y] = point(event);
      drag = {ref:event.pointerId, x, y, startX:x, startY:y, moved:false, down:false};
      move(x,y,true,false);
      drag.timer = setTimeout(() => {
        if (!drag) return;
        drag.down=true;
        move(drag.x,drag.y,true,true);
      }, 200);
      btn?.classList.add('pressed');
      return;
    }
    // Defer a centre click until lift-off, so sliding over the pad cannot
    // activate the highlighted option. Keep press-and-hold in Page Sorter.
    if (pad.contains(event.target) && (!btn||btn.dataset.key==='select') && pointer?.enabled &&
        (!document.querySelector('.page-sorter') || pointer.visible || $('dialog').open)) {
      if (slide) return;
      const [x,y]=point(event);
      slide={id:event.pointerId,x,y,moved:false,event};
      pad.querySelector('.select').classList.add('pressed');
      return;
    }
    down(event.pointerId, btn?.dataset.key ?? 'select', event);
  });
  panel.addEventListener('pointermove', event => {
    if (slide?.id===event.pointerId) {
      const [x,y]=point(event);
      const dx=x-slide.x,dy=y-slide.y;
      if (slide.moved||Math.hypot(dx,dy)>.035) {
        slide.moved=true;
        slide.x=x;slide.y=y;
        pointer.move(dx*320,dy*240);
      }
      return;
    }
    if (drag?.ref !== event.pointerId) return;
    const [x,y] = point(event);
    // Firebird's Qt pad is 119 by 78 units with a five-unit dead zone.
    // Moving early cancels the click. Moving while held keeps it pressed.
    if (Math.abs(x-drag.startX)*119>5 || Math.abs(y-drag.startY)*78>5) {
      clearTimeout(drag.timer);
      drag.moved = true;
    }
    drag.x=x;
    drag.y=y;
    move(x,y,true,drag.down);
  });
  function pointerUp(event) {
    if (slide?.id===event.pointerId) {
      const {moved,event:start}=slide;
      slide=null;
      pad.querySelector('.select').classList.remove('pressed');
      if (!moved && event.type==='pointerup' && pointer.enabled && !personal())
        down(event.pointerId,'select',start);
    }
    up(event.pointerId);
    if (drag?.ref !== event.pointerId) return;
    const {x,y,moved,down:heldDown,timer} = drag;
    clearTimeout(timer);
    drag = null;
    pad.querySelectorAll('.pressed').forEach(el => el.classList.remove('pressed'));
    if (moved || heldDown || event.type !== 'pointerup') move(x,y,false,false);
    else {
      move(x,y,true,true);
      releaseTouch=setTimeout(() => move(x,y,false,false),100);
    }
  }
  panel.addEventListener('pointerup', pointerUp);
  panel.addEventListener('pointercancel', pointerUp);
  panel.addEventListener('lostpointercapture', pointerUp);
  panel.addEventListener('click', event => {
    // A click without a pointer is a keyboard or assistive technology activation.
    const k = event.target.closest('button')?.dataset.key;
    if (k && event.detail === 0 && !event.pointerType) {
      down('click',k,event);
      up('click');
    }
  });
  document.addEventListener('keydown', event => {
    if ($('dialog').open || event.defaultPrevented || event.isComposing || event.altKey || event.metaKey) return;
    const inNotes=event.target.id==='notes'||event.target.matches('[data-part]');
    const shortcut=inNotes && (event.ctrlKey && ['m','s','i','n','o','w','4','6','8','2','k','Tab','Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key) ||
      /^F[1-6]$/.test(event.key));
    if (!shortcut && event.target.matches('input,textarea,select,[contenteditable]')) return;
    if (event.key==='Tab' && !personal() && !event.ctrlKey && !document.querySelector('.lcd-popup,.catalog,.compact-catalog,#note-page,.math-field,#grid,#plot,#geometry,#stats-chart,.page-sorter')) return;
    if (event.target.matches('button,a') && (event.key === 'Enter' || event.key === ' ')) return;
    const k = aliases[event.key] ?? (event.key.length === 1 ? event.key.toLowerCase() : event.key);
    if (!elements.has(k) && !['!','%','_','<','>','?',':','"','[',']','{','}','ⅈ','▶','sqrt','°','≤','≥','≠','|',"'",'′','″'].includes(k)) return;
    const pageClipboard=event.ctrlKey && ['c','x','v'].includes(k) && document.querySelector('.page-sorter');
    const selectEntry=k==='a' && document.querySelector('.paper .entry,.graph-input .entry');
    if (event.ctrlKey && !personal() && !pageClipboard && !selectEntry && !['Control','m','s','Backspace','Home','Escape','z','y','Enter','doc','i','n','o','w','g','t','k','catalog','4','6','Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','/','='].includes(k)) return;
    event.preventDefault();
    if (!event.repeat) down(event.code || k,k,event);
  });
  document.addEventListener('keyup', event => up(event.code || event.key));
  window.addEventListener('blur', clear);
  return {
    clear,
    latch: (key, value) => {
      elements.get(key).classList.toggle('latched', value);
      elements.get(key).setAttribute('aria-pressed', String(!!value));
    },
  };
}
