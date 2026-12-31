// Scratchpad history and selection stay local to each calculator instance.
import {answerText} from './answer-data.js';
import { escape } from './ui.js';
import { pretty } from './workspace.js';

// When only part of an expression is selected, show its editable text so
// structural characters (such as the slash in a fraction) are unambiguous.
export function selectionHTML(text,anchor,cursor,live=false) {
  const a=Math.min(anchor,cursor),b=Math.max(anchor,cursor);
  const draw=(start,end)=>escape(pretty(text.slice(start,end)));
  const caret=live?'<i class="caret"></i>':'';
  return draw(0,a)+(a===cursor?caret:'')+'<mark>'+draw(a,b)+'</mark>'+
    (b===cursor?caret:'')+draw(b);
}

function answer(row) {
  return row.done||row.noSolution?row.q:answerText(row);
}
function grouped(value,calc) {
  if (!calc.input || !/^-|\//.test(value)) return value;
  return '('+value+')';
}

export class History {
  index=-1;
  result=false;
  saved=null;
  anchor=null;
  observer=null;
  constructor(calc) { this.calc=calc; }
  get active() { return this.index>=0; }
  get text() {
    const row=this.calc.doc.history[this.index];
    return row?(this.result?answer(row):row.q):'';
  }
  get selected() {
    if (this.anchor==null) return this.text;
    return this.text.slice(Math.min(this.anchor,this.edge),Math.max(this.anchor,this.edge));
  }
  reset() {
    this.saved=null;
    this.index=-1;
    this.anchor=null;
    this.result=false;
  }
  cancel() {
    const {saved,calc}=this;
    if (saved) {
      calc.input=saved.text;
      calc.cursor=saved.cursor;
    }
    this.reset();
  }
  pageStep() {
    const tape=document.querySelector('#display .tape');
    if (!tape) return 1;
    const bounds=tape.getBoundingClientRect();
    return Math.max(1,[...tape.querySelectorAll('.history')].filter(row=>{
      const rect=row.getBoundingClientRect();
      return rect.top>=bounds.top-1 && rect.bottom<=bounds.bottom+1;
    }).length);
  }
  move(step) {
    const calc=this.calc,n=calc.doc.history.length;
    if (!n || !this.active && step>0) return;
    if (!this.saved) this.saved={text:calc.input,cursor:calc.cursor};
    this.index=Math.max(0,(this.active?this.index:n)+step);
    this.anchor=null;
    if (this.index>=n) this.cancel();
    this.preview();
  }
  horizontal(right,shift) {
    if (!shift) {
      const active=document.querySelector('#display .tape .recalled');
      if (active&&active.scrollWidth>active.clientWidth+1) {
        const end=active.scrollWidth-active.clientWidth;
        if ((right&&active.scrollLeft<end-1)||(!right&&active.scrollLeft>1)) {
          active.scrollLeft+=Math.max(22,active.clientWidth*.68)*(right?1:-1);
          return;
        }
      }
      this.result=right;
      this.anchor=null;
    } else {
      if (this.anchor==null) this.anchor=this.edge=right?0:this.text.length;
      this.edge=Math.max(0,Math.min(this.text.length,this.edge+(right?1:-1)));
      if (this.edge===this.anchor) this.anchor=null;
    }
    this.preview();
  }
  preview() {
    const {calc,saved}=this;
    // Preserve an existing draft. On an empty entry show a reusable preview,
    // including when saving immediately after recalling an expression.
    if (saved && !saved.text && this.selected.length<=240) {
      calc.input=this.selected;
      calc.cursor=calc.input.length;
    }
    calc.touch();
    calc.render();
  }
  accept() {
    const value=this.selected;
    const wholeAnswer=this.result && this.anchor==null;
    this.cancel();
    this.calc.insert(wholeAnswer?grouped(value,this.calc):value);
  }
  copyResult(i) {
    this.cancel();
    const row=this.calc.doc.history[i];
    if (row) this.calc.insert(grouped(answer(row),this.calc));
  }
  part(i,result,html) {
    const selected=this.index===i && this.result===result;
    if (selected && this.anchor!=null) html=selectionHTML(this.text,this.anchor,this.edge);
    const tag=result?'output':'span';
    return `<${tag} data-cmd="${result?'result':'recall'}:${i}"${selected?' class="recalled'+(this.anchor==null?' whole':'')+'"':''}>${html}</${tag}>`;
  }
  rail() {
    return '<div class="history-rail"><button aria-label="Earlier calculations">▲</button><div><i></i></div><button aria-label="Later calculations">▼</button></div>';
  }
  detach() { this.observer?.disconnect(); this.observer=null; }
  attach(tape) {
    if (!tape) return;
    const paper=tape.parentElement, rail=paper.querySelector('.history-rail');
    const track=rail.children[1], thumb=track.firstElementChild;
    const longRows=tape.querySelectorAll('.history > :is(output,span):has(.math-grid)');
    const position=()=>{
      const max=tape.scrollHeight-tape.clientHeight;
      if (max<=0) {
        rail.firstElementChild.disabled=rail.lastElementChild.disabled=true;
        return;
      }
      const h=Math.max(12,track.clientHeight*tape.clientHeight/tape.scrollHeight);
      thumb.style.height=h+'px';
      thumb.style.top=(track.clientHeight-h)*tape.scrollTop/max+'px';
      rail.firstElementChild.disabled=tape.scrollTop<.5;
      rail.lastElementChild.disabled=tape.scrollTop>=max-1;
    };
    const fit=()=>{
      paper.classList.toggle('scrolling',tape.scrollHeight>tape.clientHeight);
      for (const cell of longRows) {
        const update=()=>{
          const edge=cell.scrollWidth-cell.clientWidth;
          cell.classList.toggle('more-right',cell.scrollLeft<edge-1);
          cell.classList.toggle('more-left',cell.scrollLeft>1);
        };
        cell.onscroll=update;
        update();
      }
      const active=tape.querySelector('.recalled');
      if (active) {
        const row=active.getBoundingClientRect(), box=tape.getBoundingClientRect();
        if (row.top<box.top) tape.scrollTop-=box.top-row.top+2;
        else if (row.bottom>box.bottom) tape.scrollTop+=row.bottom-box.bottom+2;
      } else tape.scrollTop=tape.scrollHeight;
      position();
    };
    const step=direction=>tape.scrollBy(0,direction*Math.max(12,tape.clientWidth*.115));
    rail.firstElementChild.onclick=()=>step(-1);
    rail.lastElementChild.onclick=()=>step(1);
    track.onpointerdown=e=>{
      e.preventDefault();
      track.setPointerCapture(e.pointerId);
      const grab=e.target===thumb?e.clientY-thumb.getBoundingClientRect().top:thumb.offsetHeight/2;
      const drag=event=>{
        const y=event.clientY-track.getBoundingClientRect().top-grab;
        tape.scrollTop=y*(tape.scrollHeight-tape.clientHeight)/Math.max(1,track.clientHeight-thumb.offsetHeight);
      };
      track.onpointermove=drag;
      track.onlostpointercapture=()=>{track.onpointermove=null;};
      drag(e);
    };
    tape.addEventListener('scroll',position,{passive:true});
    fit();
    this.observer=new ResizeObserver(fit);
    this.observer.observe(tape);
  }
}
