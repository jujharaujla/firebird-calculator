// A handheld panel is part of the 320 x 240 display. Keep the surrounding
// keypad live, and use the same focus and selection for clicks and keys.
const $ = id=>document.getElementById(id);
let picker = null;
const controls = () => [...$('dialog-body').querySelectorAll('input,select,button,a[href],textarea')]
  .filter(el=>!el.disabled && !el.dataset.partner && !el.closest('[hidden]') && el.getClientRects().length);

function focus(el) {
  if (!el) return;
  el.focus({preventScroll:true});
  const body = $('dialog-body');
  const view = body.getBoundingClientRect(), box = el.getBoundingClientRect();
  if (box.top < view.top) body.scrollTop += box.top-view.top-5;
  else if (box.bottom > view.bottom) body.scrollTop += box.bottom-view.bottom+5;
  if (el.matches('input[type=text],input:not([type]),input[type=password]')) el.select();
}
function dismissPicker(refocus=true) {
  if (!picker) return;
  const {field,list} = picker;
  picker = null;
  list.remove();
  field.setAttribute('aria-expanded','false');
  if (refocus) focus(field.dataset.partner?$(field.dataset.partner):field);
}
function choose(field,index) {
  if (field.options[index].disabled) return;
  field.selectedIndex = index;
  field.dispatchEvent(new Event('change',{bubbles:true}));
  dismissPicker();
}
function openPicker(field) {
  dismissPicker(false);
  const list = document.createElement('div');
  list.className = 'device-picker';
  list.setAttribute('role','listbox');
  list.setAttribute('aria-label',field.name);
  for (const option of field.options) {
    const item = document.createElement('button');
    item.type = 'button';
    item.setAttribute('role','option');
    item.disabled = option.disabled;
    item.textContent = option.text;
    item.setAttribute('aria-selected',String(option.selected));
    item.onclick = ()=>choose(field,option.index);
    list.append(item);
  }
  field.setAttribute('aria-expanded','true');
  $('dialog').append(list);
  picker = {field,list};
  const bounds = $('dialog').getBoundingClientRect(), box = field.getBoundingClientRect();
  const top = box.bottom-bounds.top;
  const height = list.offsetHeight;
  list.style.top = Math.max(0,Math.min(bounds.height-height-3,top+height > bounds.height ? box.top-bounds.top-height:top))+'px';
  list.style.right = Math.max(1,bounds.right-box.right-1)+'px';
  list.children[field.selectedIndex]?.focus({preventScroll:true});
  list.scrollTop = list.children[field.selectedIndex]?.offsetTop - list.clientHeight/2;
}
export function mountPanel(modal) {
  modal.panelKey=null;
  dismissPicker(false);
  $('notice').hidden = true;
  $('display').inert = $('lcd').inert = true;
  const body = $('dialog-body');
  body.scrollTop = 0;
  modal.dataset.type = body.querySelector('[data-panel]')?.dataset.panel ?? (body.textContent.length < 180 ? 'compact':'full');
  modal.onpointerdown = event=>{
    if (picker && !picker.list.contains(event.target)) {
      event.preventDefault();
      dismissPicker();
    }
  };
  for (const field of body.querySelectorAll('select')) {
    field.setAttribute('aria-haspopup','listbox');
    field.setAttribute('aria-expanded','false');
    field.onpointerdown = event=>{ event.preventDefault(); event.stopPropagation(); openPicker(field); };
    field.onmousedown = event=>event.preventDefault();
    field.onclick = event=>{ event.preventDefault(); if (!picker) openPicker(field); };
  }
  modal.onsubmit = e=>e.preventDefault();
  const form = body.querySelector('form');
  if (form) {
    form.noValidate = true;
    form.addEventListener('submit',event=>{
      const invalid = [...form.elements].find(el=>el.willValidate && !el.validity.valid);
      if (!invalid) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      const msg = modal.querySelector('.form-error');
      msg.textContent = invalid.validationMessage || 'Check the selected value.';
      msg.hidden = false;
      focus(invalid);
    },true);
  }
  const first = body.querySelector('[autofocus]') ?? controls()[0];
  if (first) first.focus({preventScroll:true});
  else $('close-dialog').focus({preventScroll:true});
}
export function releasePanel() {
  $('dialog').panelKey=null;
  dismissPicker(false);
  $('display').inert = $('lcd').inert = false;
  $('screen').focus({preventScroll:true});
}
function selectBy(field,n) {
  const choices = [...field.options].filter(opt=>!opt.disabled);
  if (!choices.length) return;
  const i = choices.indexOf(field.selectedOptions[0]);
  choose(field,choices[(i+n+choices.length)%choices.length].index);
}
function edit(field,key,shift,ctrl) {
  if (field.type==='number') {
    field.type='text';
    field.inputMode='decimal';
  }
  let start = field.selectionStart ?? field.value.length;
  let end = field.selectionEnd ?? start;
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const at = Math.min(field.value.length,Math.max(0,start+(key==='ArrowLeft'?-1:1)));
    field.setSelectionRange(at,at);
    return;
  }
  let value = key==='neg'?'-':key==='EE'?'E':key;
  if (field.closest('[data-panel=equation]') && ['pi','square','ten','exp'].includes(key)) {
    const token={pi:'π',square:'^2',ten:'10^',exp:'e^'}[key];
    if (field.value.length+token.length-(end-start)<=field.maxLength) {
      field.setRangeText(token,start,end,'end');
      field.dispatchEvent(new Event('input',{bubbles:true}));
    }
    return;
  }
  if (key === 'Backspace') {
    if (ctrl) { start=0; end=field.value.length; }
    if (start===end) start=Math.max(0,start-1);
    value = '';
  } else if (value.length!==1) return;
  if (field.maxLength>=0 && field.value.length+value.length-(end-start)>field.maxLength) return;
  field.setRangeText(shift?value.toUpperCase():value,start,end,'end');
  field.dispatchEvent(new Event('input',{bubbles:true}));
}
export function panelKey(k,shift=false,ctrl=false) {
  const modal = $('dialog');
  if (!modal.open) return;
  const enter = ['Enter','Return','select'].includes(k);
  const active = document.activeElement;
  if (picker) {
    const {list,field} = picker;
    if (k==='Escape') return dismissPicker();
    const buttons = [...list.querySelectorAll('button:not(:disabled)')];
    if (enter) return active?.click();
    let i = buttons.indexOf(active);
    if (/^[1-9]$/.test(k) && buttons[+k-1]) return buttons[+k-1].click();
    if (/^Arrow|^Tab$/.test(k)) i += k==='ArrowUp'||k==='ArrowLeft'||shift ? -1:1;
    else if (k.length===1) i = buttons.findIndex(x=>x.textContent.toLowerCase().startsWith(k));
    const option = buttons[(i+buttons.length)%buttons.length];
    if (option) {
      option.focus({preventScroll:true});
      if (option.offsetTop<list.scrollTop || option.offsetTop+option.offsetHeight>list.scrollTop+list.clientHeight) {
        list.scrollTop=option.offsetTop-list.clientHeight/2;
      }
    } else dismissPicker();
    return;
  }
  if (modal.panelKey?.(k,shift,ctrl,active)) return;
  if (k==='Escape') return $('close-dialog').click();
  if (modal.querySelector('form[aria-busy=true]')) return;
  const items = controls();
  const field = modal.contains(active) ? active : items[0];
  if (!field) return;
  if (k==='ArrowUp' || k==='ArrowDown' || k==='Tab') {
    const i=items.indexOf(field), direction = k==='ArrowUp' || shift ? -1:1;
    focus(items[(i+direction+items.length)%items.length]);
    return;
  }
  if (field.tagName==='SELECT') {
    if (enter || k===' ') return openPicker(field);
    if (k==='ArrowLeft' || k==='ArrowRight') return selectBy(field,k==='ArrowLeft'?-1:1);
  }
  if (field.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea')) {
    if (enter) field.form?.requestSubmit();
    else edit(field,k,shift,ctrl);
    return;
  }
  if (enter || k===' ') return field.click();
  if (/^[1-9]$/.test(k)) {
    const numbered = modal.querySelectorAll('[data-number]');
    if (numbered[+k-1]) numbered[+k-1].click();
  }
}
export function panelKeyboard(event) {
  if (!$('dialog').open || event.isComposing || event.metaKey || event.altKey) return;
  const key = ({F3:'doc',F4:'menu',Delete:'Backspace'})[event.key] ?? event.key;
  const native = event.target?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea');
  if (native && !['ArrowUp','ArrowDown','Tab','Escape','Enter'].includes(key)) return;
  if (['Escape','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter',' '].includes(key) || key.length===1 ||
      ($('dialog').panelKey && ['menu','doc','Backspace'].includes(key))) {
    event.preventDefault();
    event.stopPropagation();
    panelKey(key,event.shiftKey,event.ctrlKey);
  }
}
