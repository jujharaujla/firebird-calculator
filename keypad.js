const arrows={ArrowLeft:'←',ArrowRight:'→',ArrowDown:'↓',ArrowUp:'↑'};
const labels={...arrows,Home:'Home',Escape:'esc',Backspace:'del',scratch:'Scratch',menu:'menu',doc:'doc',
  Enter:'enter',select:'OK','*':'×','/':'÷','-':'−',square:'x²',pi:'π',neg:'(−)',template:'▢/▢',
  Control:'ctrl',Shift:'shift',trig:'trig',Tab:'tab',catalog:'book',var:'var',' ':'space',
  exp:'eˣ',ten:'10ˣ',symbols:'?!',flag:'∞β°',Return:'↵'};
const groups=[
  ['nav',['Home','ArrowUp','scratch','Escape','doc','ArrowLeft','select','ArrowRight','Tab','menu','Control','ArrowDown','Shift','var','Backspace']],
  ['num',['trig','square','^','template','catalog','7','8','9','(',')','4','5','6','*','/','1','2','3','+','-','0','.','neg','pi','Enter']],
  ['letters',['x','y','z','t','=','alphabet']],
  ['alpha',['exp','ten','EE','symbols','flag','Return',...'abcdefghijklmnopqrsuvw',',',' ']]
];
const aliases={F1:'Home',F2:'scratch',F3:'doc',F4:'menu',F5:'catalog',F6:'var',Delete:'Backspace','×':'*','÷':'/','−':'-','π':'pi'};
const match=/^[a-z0-9 +*/().,=\-:^_!?<>%\[\]{}|°π√²×÷−·ⅈ≤≥≠▶'′″]$/i;
export function keypad({send,feedback,dialogOpen}) {
  const $=id=>document.getElementById(id);
  const pad=$('pad'),buttons=new Map(),keys=$('keys'),tape=$('key-tape');
  let trail=[],ctrl=false,shift=false,draft=0;
  const formula=$('formula');
  formula.addEventListener('input',()=>draft++);
  function clear() {
    ctrl=shift=false;
    for (const k of ['Control','Shift']) buttons.get(k)?.setAttribute('aria-pressed','false');
  }
  function reset() { clear();trail=[];tape.textContent='No keys yet';formula.value='';draft++; }
  function log(label) {
    trail=trail.slice(-23).concat(label);
    tape.textContent=trail.join('  ');
    tape.scrollLeft=tape.scrollWidth;
  }
  function blocked() {
    if (!dialogOpen()) return false;
    clear();
    feedback('Finish the dialog on the calculator screen.','dialog');
    return true;
  }
  async function key(k,control=ctrl,upper=shift) {
    if (k==='alphabet') {
      $('alpha').hidden=!$('alpha').hidden;
      buttons.get(k).setAttribute('aria-expanded',String(!$('alpha').hidden));return;
    }
    if (blocked()) return;
    // On the handheld, tapping Ctrl then Shift toggles the calculator's
    // shared caps state. The opposite order remains a two-key modifier.
    if (k==='Control'||(k==='Shift'&&!control)) {
      if (k==='Control') ctrl=!ctrl;else shift=!shift;
      buttons.get(k).setAttribute('aria-pressed',String(k==='Control'?ctrl:shift));return;
    }
    clear();
    const button=buttons.get(k);
    if (button) {
      button.classList.add('depressed');
      setTimeout(()=>button.classList.remove('depressed'),130);
    }
    const ok=await send({type:'key',key:k,ctrl:control,shift:upper});
    if (ok) log((control?'ctrl+':'')+(upper?'⇧':'')+(labels[k]||k));
  }
  for (const [name,list] of groups) {
    const row=document.createElement('div');
    row.id=name;
    if (name==='alpha') row.hidden=true;
    for (const k of list) {
      const b=document.createElement('button');
      b.type='button'; b.dataset.key=k;
      b.textContent=k==='alphabet'?'ABC':labels[k]||k;
      if (k==='alphabet') {
        b.setAttribute('aria-expanded','false');
        b.setAttribute('aria-controls','alpha');
        b.title='Letters and more math keys';
      }
      if (k==='flag') b.setAttribute('aria-label','Constants and symbols');
      if (k==='symbols') b.setAttribute('aria-label','Punctuation');
      if (k==='Return') b.setAttribute('aria-label','Return');
      if (arrows[k]) b.setAttribute('aria-label',k.replace('Arrow','Move '));
      if (/^\d$/.test(k)) b.className='number';
      b.onclick=e=>{if(e.detail>0)b.blur();key(k);};
      buttons.set(k,b);
      row.append(b);
    }
    keys.append(row);
  }
  clear();
  $('clear-tape').onclick=reset;
  $('formula').addEventListener('keydown',e=>{
    if (e.key==='Enter'&&!e.isComposing) {
      e.preventDefault();
      $('expression').requestSubmit($('evaluate'));
    }
  });
  $('expression').onsubmit=async e=>{
    e.preventDefault();
    if (blocked()) return;
    const original=formula.value,text=original.trim();
    if (!text) return feedback('Type an expression first.','input');
    const submit=e.submitter!==$('expression').querySelector('button:first-of-type');
    // Send an evaluation as one ordered command. A later message must
    // never land between insertion and Enter, even on a detached keypad.
    const control=submit&&ctrl,upper=submit&&shift,revision=++draft;
    if (submit) clear();
    formula.value='';
    if (await send({type:submit?'evaluate':'insert',text,ctrl:control,shift:upper})) {
      if (pad.hidden) return;
      log('Insert');
      if (submit) log((control?'ctrl+':'')+(upper?'⇧':'')+labels.Enter);
    } else if (draft===revision && !formula.value) {
      // A slow failure should not overwrite what the student typed next.
      formula.value=original;
    }
  };
  addEventListener('keydown',e=>{
    if (pad.hidden || $('workspace').hidden ||
        e.defaultPrevented || e.altKey || e.metaKey || e.isComposing ||
        e.target.closest('input,textarea,select,[contenteditable]') ||
        (e.target.closest('button,a') && ['Enter',' '].includes(e.key))) return;
    const k=aliases[e.key]??e.key;
    if (['Control','Shift','Tab'].includes(k) || (!buttons.has(k)&&!match.test(k))) return;
    if (e.ctrlKey && !['Enter','a','t','Escape','k','g','catalog','^','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','z','y','Backspace','=','(',')','/'].includes(k)) return;
    e.preventDefault();
    // Typing + on a computer often requires Shift. Reserve the calculus
    // shortcut for a tap on the handheld Shift key.
    key(k,ctrl||e.ctrlKey,shift||(e.shiftKey && !['+','-'].includes(k)));
  });
  return {reset,clear};
}
