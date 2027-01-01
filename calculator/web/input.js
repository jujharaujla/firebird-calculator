import { $, showError } from './ui.js';
import { mountKeypad } from './keypad.js';
import { panelKey, panelKeyboard } from './device-ui.js';
import { DisplayPointer } from './touchpad.js';

let sound;
function clickSound() {
  try {
    sound ??= new AudioContext();
    const osc = sound.createOscillator();
    const volume = sound.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640,sound.currentTime);
    osc.frequency.exponentialRampToValueAtTime(220,sound.currentTime + .025);
    volume.gain.setValueAtTime(.055,sound.currentTime);
    volume.gain.exponentialRampToValueAtTime(.0001,sound.currentTime + .032);
    osc.connect(volume).connect(sound.destination);
    osc.start();
    osc.stop(sound.currentTime + .04);
  } catch { /* Audio feedback is optional. */ }
}

export function connectInput(emu) {
  const pointer=new DisplayPointer(emu);
  const latch = {Control:false,Shift:false};
  const held={Control:false,Shift:false};
  function report() {
    if (emu.personal || !emu.on) return;
    emu.calc.updateModifiers([latch.Control||held.Control?'CTRL':'',
      latch.Shift||held.Shift?'⇧':'',emu.calc.caps?'CAPS':''].filter(Boolean).join(' '));
  }
  let pending = [];
  let heldSelect;
  function setModifier(k, value) {
    latch[k] = value;
    pad.latch(k,value);
    report();
    if (emu.personal) emu.machine?.send('key',{id:k==='Control'?86:85,down:value});
  }
  function clear() {
    if (heldSelect) clearTimeout(heldSelect.timer);
    heldSelect=null;
    for (const key of Object.keys(latch)) if (latch[key]) setModifier(key,false);
    pending.forEach(clearTimeout);
    pending = [];
  }
  const pad = mountKeypad({
    pointer,
    personal: () => emu.personal && emu.on && !$('dialog').open,
    move(x,y,contact,down) {
      if (emu.on && emu.personal) emu.machine.send('touch',{x,y,contact,down});
    },
    press(k,id,event,desktopMouse) {
      if (pointer.key(k)) return;
      if ($('dialog').open) {
        if (k === 'Shift' || k === 'Control') {
          latch[k] = !latch[k];
          pad.latch(k,latch[k]);
        } else {
          panelKey(k,latch.Shift,latch.Control);
          clear();
        }
        return;
      }
      if (!emu.on) {
        if (k === 'Home') emu.action('power');
        return;
      }
      if (emu.busy) return;
      if (emu.work.settings.sound) clickSound();
      if (k === 'Control' || k === 'Shift') {
        if (!emu.personal && k==='Shift' && latch.Control && event.type!=='keydown') {
          emu.calc.padKey(k,true,false);
          clear();
          report();
        } else if (desktopMouse) {
          if (latch[k]) setModifier(k,false);
          emu.machine.send('key',{id,down:true});
        } else if (event.type!=='keydown') setModifier(k,!latch[k]);
        else if (emu.personal) emu.machine.send('key',{id,down:true});
        else {held[k]=true;report();}
        return;
      }
      if (emu.personal) {
        if (id !== undefined) emu.machine.send('key',{id,down:true});
        if (latch.Control || latch.Shift) pending.push(setTimeout(clear,140));
      } else {
        if (k==='select' && event.type==='pointerdown' && !latch.Control && !event.ctrlKey &&
            !emu.calc.sample && emu.calc.page==='sorter' && !emu.calc.popup && !emu.calc.documents.sorting.grabbing) {
          const current=emu.calc;
          heldSelect={current,timer:setTimeout(()=>{
            clear();
            if (current===emu.calc && current.page==='sorter' && !$('dialog').open) current.key('select',true,false);
          },470)};
          return;
        }
        const ctrl=latch.Control||event.ctrlKey, shift=latch.Shift||event.shiftKey;
        emu.calc.padKey(k,ctrl,shift,latch.Shift);
        clear();
      }
    },
    release(k,id) {
      if (held[k]) {held[k]=false;report();}
      if (k==='select' && heldSelect) {
        const {current}=heldSelect;
        clear();
        if (current===emu.calc && current.page==='sorter' && !$('dialog').open) current.key('select',false,false);
      }
      if (emu.personal && emu.on && id !== undefined && !latch[k]) emu.machine.send('key',{id,down:false});
    },
  });
  // A locked desktop key must not cross a firmware picker, a profile
  // dialog or a change of view. Cancel the touchpad hold timer as well.
  function releaseGuest() {
    if (!emu.personal) return;
    clear();
    pad.clear();
  }
  const guard=new MutationObserver(changes=>{
    if ($('dialog').open || changes.some(change=>change.target===document.body)) releaseGuest();
  });
  guard.observe($('dialog'),{attributes:true,attributeFilter:['open']});
  guard.observe(document.body,{attributes:true,attributeFilter:['data-pane']});
  document.addEventListener('keydown',panelKeyboard,true);
  $('display').addEventListener('click',event=>{
    if (!emu.personal && emu.on && !emu.busy && !event.target.closest('[data-action]')) {
      // A pointer-selected LCD cell must not keep keyboard focus while its
      // save is pending. Otherwise a quick Enter re-clicks the old cell.
      const button=event.target.closest('button');
      if (event.detail && button===document.activeElement) button.blur();
      emu.calc.click(event);
    }
  });
  for (const command of ['copy','cut']) document.addEventListener(command,event=>{
    if (!emu.on || emu.personal || $('dialog').open || event.target.matches('input,textarea,[contenteditable]') || !event.clipboardData) return;
    const text=emu.calc.copy(command==='cut');
    if (text) {
      event.clipboardData.setData('text/plain',text);
      event.preventDefault();
    }
  });
  document.addEventListener('paste',event=>{
    if (!emu.on || emu.personal || $('dialog').open || event.target.matches('input,textarea,[contenteditable]')) return;
    const raw = event.clipboardData?.getData('text/plain')?.trim();
    if (raw) {
      event.preventDefault();
      emu.calc.enqueue(()=>emu.calc.insert(raw));
    }
  });
  document.addEventListener('keydown',event=>{
    if ($('dialog').open) return;
    if (event.metaKey && event.key.toLowerCase()==='z' && event.target.id!=='notes' && !event.target.matches('[contenteditable]') && emu.on && !emu.personal) {
      event.preventDefault();
      emu.calc.key(event.shiftKey?'y':'z',true,false);
    }
    if (event.metaKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      emu.action(!emu.personal && emu.calc.book.draft?'name-draft':'save');
    }
    if (event.target.id === 'notes' && event.key === 'Escape') {
      event.preventDefault();
      emu.calc.show('home');
    }
    if (event.key === 'Escape' && !emu.on && document.body.classList.contains('wide')) emu.action('expand');
  });
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',()=>{
    if (!emu.on) return;
    if (document.hidden) releaseGuest();
    if (emu.personal) emu.machine.send('visibility',!document.hidden);
    if (document.hidden && !emu.busy && !emu.importing) emu.save().catch(showError);
  });
  return () => { pointer.hide();clear();pad.clear(); };
}
