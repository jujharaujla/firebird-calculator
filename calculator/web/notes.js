import { $, dialog, close, escape, download } from './ui.js';
import {answerText} from './answer-data.js';
import { numericAnswer, mathHTML } from './math-layout.js';
import { clamp, complete } from './workspace.js';
import { maxBoxes, emptyBox, part, changePart, noteText } from './note-data.js';

const menu=(title,rows)=>({title,rows});
function displayed(b,settings,active=false,cursor=null) {
  const showInput=active||b.paused||b.view!=='output'||!b.result||b.error;
  const showOutput=b.result&&!b.error&&b.view!=='input'&&!b.paused;
  const input=showInput?mathHTML(b.q,cursor):'';
  const mark=showInput?(b.approximate||settings.mode==='approximate'?' ≈ ':' = '):'';
  const result=showOutput?`<output>${mark}${numericAnswer(b.result,settings)}</output>`:'';
  return input+result+(b.error?'<strong class="box-warning">!</strong>':'');
}

export function notePreview(doc,settings) {
  const hidden=doc.noteStyle?.template==='qa'&&doc.noteStyle.hidden;
  const limit=hidden?Math.min(250,doc.notes.indexOf('\n')):250;
  let html='',start=0;
  for (const b of (doc.boxes||[]).slice(0,8)) {
    if (b.at>limit) break;
    html+=escape(doc.notes.slice(start,b.at))+`<span class="small-equation">${displayed(b,settings)}</span>`;
    start=b.at;
  }
  return html+escape(doc.notes.slice(start,limit));
}

function boxSettings(b,settings) {
  return b.angle==='document'?settings:{...settings,degrees:b.angle==='degrees',gradians:b.angle==='gradians'};
}
function caretOffset(el) {
  const sel=getSelection();
  if (!sel.rangeCount||!el.contains(sel.anchorNode)||!el.contains(sel.focusNode)) return null;
  const r=sel.getRangeAt(0),before=r.cloneRange();
  before.selectNodeContents(el);before.setEnd(r.startContainer,r.startOffset);
  return [before.toString().length,before.toString().length+r.toString().length];
}
function focusText(el,n) {
  el.focus({preventScroll:true});
  const selection=getSelection(),first=el.firstChild;
  if (first?.nodeType===Node.TEXT_NODE) selection.collapse(first,clamp(n,0,first.length));
  else selection.collapse(el,0);
}

export class Notes {
  index=-1;
  region=0;
  remembered=null;
  scroll=0;
  versions=new WeakMap();
  constructor(calc) {this.calc=calc;}
  get doc() {return this.calc.doc;}
  get boxes() {return this.doc.boxes;}
  get current() {return this.index>=0?this.boxes?.[this.index]:null;}
  get rich() {return this.boxes.length>0||this.doc.noteStyle.template!=='plain';}
  get selection() {
    if (!this.rich) {
      const field=$('notes');
      return [field?.selectionStart??this.calc.cursor,field?.selectionEnd??this.calc.cursor];
    }
    const cursor=this.calc.cursor;
    const el=document.activeElement?.matches(`[data-part="${this.region}"]`)?document.activeElement:null;
    const pair=el&&caretOffset(el);
    if (!pair) return this.remembered??[cursor,cursor];
    const start=+el.dataset.start;
    return pair.map(i=>start+i);
  }
  reset() {
    this.recheck=null;
    this.index=-1;this.region=this.boxes.length;
    this.scroll=0;this.remembered=null;
  }
  setExpression(q) {
    const b=this.current;
    b.q=q;b.evaluated=false;
    delete b.result;delete b.error;
  }
  menu(kind) {
    const b=this.current;
    if (kind==='menu') return menu('Notes',[
      ['Actions','menu:noteActions'],['Templates','menu:noteTemplates'],['Insert','menu:noteInsert'],
      ['Format','menu:noteFormat'],['Math Box Options','menu:noteOptions'],['Export Text','note:export'],['Clear Note…','clear-text'],
    ]);
    if (kind==='noteActions') return menu('Actions',[
      ['Evaluate','note:evaluate','enter',!b],['Approximate','note:approx','ctrl enter',!b],
      ['Evaluate and Replace','note:replace',null,!b],['Deactivate','note:pause',null,!b||b.paused],
      ['Deactivate All','note:pauseAll',null,!this.rich],['Activate','note:activate',null,!b||!b.paused],
      ['Activate All','note:activateAll',null,!this.rich],['Refresh Results','note:refresh',null,!this.rich],
    ]);
    if (kind==='noteTemplates') return menu('Templates',[
      ['Q & A','note:qa'],['Proof','note:proof'],['Default','note:plain'],
    ]);
    if (kind==='noteInsert') return menu('Insert',[
      ['Math Box','note:insert','ctrl M'],['Math Template','menu:template'],['Symbol','menu:flag'],
      ['Date','note:date'],['Time','note:time'],
    ]);
    if (kind==='noteFormat') return menu('Format',[
      [this.doc.noteStyle.bold?'Remove Bold':'Bold','note:bold'],[this.doc.noteStyle.italic?'Remove Italic':'Italic','note:italic'],
      ['Larger Text','note:larger'],['Smaller Text','note:smaller'],['Default Text','note:normal'],
    ]);
    if (kind==='noteOptions') return menu('Math Box Options',[
      ['Math Box Attributes…','note:settings',null,!b],['Show Error','note:error',null,!b?.error],
      ['Delete Math Box','note:remove',null,!b],['Next Math Box','note:next',null,!this.rich],
    ]);
  }
  save() {this.calc.touch();this.calc.render();}
  edit(i,cursor) {
    const box=this.boxes[i];
    if (!box) return;
    this.index=i;this.remembered=null;
    this.calc.anchor=null;this.calc.cursor=cursor??box.q.length;
    this.calc.render();
  }
  leave(region=this.index+1,at=this.current?.at??this.calc.cursor,remove=false) {
    const b=this.current;
    if (b&&(remove||!b.q.trim())) {
      this.boxes.splice(this.index,1);
      if (region>this.index) region--;
      this.calc.touch();
    }
    this.index=-1;this.region=clamp(region,0,this.boxes.length);
    this.remembered=null;this.calc.cursor=at;this.calc.anchor=null;
    this.calc.render();
  }
  insertBox() {
    if (this.current) return this.leave();
    if (this.boxes.length>=maxBoxes) throw Error('Insert a new Notes page for more math boxes.');
    const [start,end]=this.selection;
    const source=this.doc.notes.slice(start,end);
    if (source.length>240) throw Error('Select a shorter expression.');
    if (end!==start) {
      const region=part(this.doc,this.region);
      changePart(this.doc,this.region,this.doc.notes.slice(region.start,start)+this.doc.notes.slice(end,region.end));
    }
    this.boxes.splice(this.region,0,emptyBox(start,source));
    this.calc.touch();this.edit(this.region);
  }
  selectPart() {
    const node=document.querySelector(`#note-page [data-part="${this.region}"]`);
    if (!node) return;
    node.focus({preventScroll:true});
    getSelection().selectAllChildren(node);
    this.remembered=[+node.dataset.start,+node.dataset.end];
    this.calc.cursor=+node.dataset.end;
  }
  insertText(s) {
    const {doc,region}=this;
    const {start,end}=part(doc,region);
    let [a,b]=this.selection;
    a=clamp(a,start,end);b=clamp(b,a,end);
    if (s==='\b') {
      if (a===b&&a===start) return this.edit(region-1);
      if (a===b) a--;
      s='';
    }
    if (doc.notes.length+s.length-(b-a)>12000) throw Error('Notes page is full.');
    changePart(doc,region,doc.notes.slice(start,a)+s+doc.notes.slice(b,end));
    this.calc.cursor=a+s.length;this.remembered=null;
    this.save();
  }
  previous(i) {
    for (let j=i-1;j>=0;j--) {
      const b=this.boxes[j];
      if (b.result&&!b.paused&&!b.error) return b.result;
    }
    return null;
  }
  signature(b,i) {
    const {scope,settings}=this.calc;
    return JSON.stringify([b.q,b.approximate,b.angle,settings.mode,settings.degrees,settings.gradians,
      scope.vars,scope.ratios,scope.collections,scope.tvm,scope.locks,scope.summary,scope.models,scope.stat,scope.functions,this.previous(i)]);
  }
  async evaluate(approximate=false,replace=false) {
    const b=this.current;
    if (!b?.q.trim()) return this.leave();
    const q=complete(b.q.trim());
    const settings=boxSettings(b,this.calc.settings);
    const result=await this.calc.mathResult(q,approximate,settings,this.previous(this.index));
    if (this.current!==b) return;
    b.paused=false;b.q=q;b.evaluated=true;b.approximate=approximate;
    b.result=result;delete b.error;
    this.versions.set(b,this.signature(b,this.index));
    if (replace && !result.noSolution && answerText(result).length<=240) {
      this.setExpression(answerText(result));
      this.calc.cursor=b.q.length;
    }
    await this.calc.touch();
    if (replace) this.calc.render();
    else this.leave();
  }
  // Never hold the keypad queue while rechecking a saved result. A page
  // switch must take effect before the next keystroke reaches contenteditable.
  // Commit only while this page, box and its dependencies still match.
  async refresh(doc) {
    if (this.recheck) return;
    const token=this.recheck={},versions=this.versions;
    const active=()=>this.recheck===token&&this.calc.page==='notes'&&this.doc===doc&&versions===this.versions;
    let changed=false;
    try {
      for (let i=0;i<doc.boxes.length&&active();i++) {
        const b=doc.boxes[i];
        if (!b.evaluated||b.paused||b===this.current) continue;
        const key=this.signature(b,i);
        if (key===versions.get(b)) continue;
        const valid=()=>active()&&doc.boxes[i]===b&&b!==this.current&&b.evaluated&&!b.paused&&
          this.signature(b,i)===key;
        try {
          const result=await this.calc.mathResult(b.q,b.approximate,boxSettings(b,this.calc.settings),this.previous(i),false);
          if (!valid()) continue;
          versions.set(b,key);
          if (!result) continue;
          changed||=!!b.error||JSON.stringify(result)!==JSON.stringify(b.result);
          b.result=result;delete b.error;
        } catch (error) {
          if (!valid()) continue;
          versions.set(b,key);
          b.error=error.message;delete b.result;changed=true;
        }
      }
    } finally {
      if (active()) {
        this.recheck=null;
        if (changed) this.save();
        else this.checkResults(doc);
      }
    }
  }
  checkResults(doc) {
    if (!this.current&&!this.calc.popup&&this.boxes.some((b,i)=>b.evaluated&&!b.paused&&this.versions.get(b)!==this.signature(b,i)))
      void this.refresh(doc);
  }
  attributes() {
    const b=this.current;
    if (!b) return this.calc.render();
    const row=(label,key,values)=>`<label>${label}<select name="${key}">${values.map(([value,text])=>
      `<option value="${value}" ${b[key]===value?'selected':''}>${text}</option>`).join('')}</select></label>`;
    this.calc.render();
    dialog('Math Box Attributes',`<form class="panel-form" data-panel="note-box">
      ${row('Display','view',[['both','Input and Output'],['input','Input Only'],['output','Output Only']])}
      ${row('Angle','angle',[['document','Document'],['degrees','Degree'],['radians','Radian'],['gradians','Gradian']])}
      <label>Calculation<select name="calc"><option value="on">On</option><option value="off" ${b.paused?'selected':''}>Off</option></select></label>
      <div class="row"><button class="primary" type="submit">OK</button><button type="button" data-action="cancel">Cancel</button></div>
    </form>`,data=>{
      b.view=data.get('view');b.angle=data.get('angle');b.paused=data.get('calc')==='off';
      this.versions.delete(b);close();
      this.calc.touch();this.leave();
    });
  }
  template(key) {
    const style=this.doc.noteStyle;
    style.template=key;
    style.hidden=false;
    if (key!=='plain'&&!this.doc.notes.includes('\n')) {
      if (this.doc.notes.length>=12000) {style.template='plain';throw Error('Make room for a second line.');}
      this.doc.notes+='\n';
    }
    this.region=0;this.index=-1;this.remembered=null;
    this.calc.cursor=0;this.calc.anchor=null;this.save();
  }
  command(text) {
    const [cmd,arg]=text.split(':');
    const b=this.current,style=this.doc.noteStyle;
    if (cmd==='insert') return this.insertBox();
    if (cmd==='edit') return this.edit(+arg);
    if (cmd==='next') return this.edit((this.index+1)%this.boxes.length);
    if (cmd==='remove') return this.leave(this.index,undefined,true);
    if (cmd==='settings') return this.attributes();
    if (cmd==='error') throw Error(b.error);
    if (cmd==='evaluate'||cmd==='approx'||cmd==='replace') return this.evaluate(cmd==='approx',cmd==='replace');
    if (cmd==='export') {download(noteText(this.doc),'Notes.txt','text/plain');return this.calc.render();}
    if (cmd==='refresh') {
      this.recheck=null;
      this.versions=new WeakMap();
      if (b) return this.leave();
    }
    if (cmd==='date'||cmd==='time') return this.calc.insert(cmd==='date'?new Date().toLocaleDateString():new Date().toLocaleTimeString());
    if (cmd==='qa'||cmd==='proof'||cmd==='plain') return this.template(cmd);
    if (cmd==='toggle') {
      style.hidden=!style.hidden;
      if (style.hidden) {
        this.index=-1;this.region=0;this.calc.cursor=0;this.remembered=null;
      }
    }
    if (cmd==='bold'||cmd==='italic') style[cmd]=!style[cmd];
    if (cmd==='larger'||cmd==='smaller') style.size=clamp(style.size+(cmd==='larger'?1:-1),-1,2);
    if (cmd==='normal') Object.assign(style,{size:0,bold:false,italic:false});
    if (cmd==='pause'||cmd==='activate') {
      b.paused=cmd==='pause';this.versions.delete(b);
      this.calc.touch();return this.leave();
    }
    if (cmd==='pauseAll'||cmd==='activateAll') {
      this.recheck=null;
      for (const box of this.boxes) box.paused=cmd==='pauseAll';
      this.versions=new WeakMap();
      if (b) {this.calc.touch();return this.leave();}
    }
    this.save();
  }
  // Return true only for keys consumed here. All other math editing,
  // templates and cursor motion pass through the normal equation editor.
  key(k,ctrl,shift) {
    const box=this.current;
    if (ctrl&&k==='m') {this.insertBox();return true;}
    if (box) {
      if (k==='Escape'||!ctrl&&k==='ArrowRight'&&this.calc.cursor===box.q.length&&!shift) {
        this.leave();return true;
      }
      if (k==='Backspace'&&ctrl||k==='Backspace'&&!box.q) {this.leave(this.index,undefined,true);return true;}
      if (k==='ArrowLeft'&&!ctrl&&!shift&&!this.calc.cursor) {this.leave(this.index);return true;}
      return false;
    }
    if (k==='Tab'&&!ctrl&&this.doc.noteStyle.template!=='plain') {
      const split=this.doc.notes.indexOf('\n');
      if (split>=0) {
        this.doc.noteStyle.hidden=false;
        this.calc.cursor=this.calc.cursor<=split?split+1:0;
        this.region=this.boxes.filter(b=>b.at<this.calc.cursor).length;
        this.remembered=null;this.save();return true;
      }
    }
    if (!this.rich||ctrl) return false;
    if (k==='ArrowLeft'||k==='ArrowRight') {
      const {start,end}=part(this.doc,this.region);
      const left=k==='ArrowLeft',pos=this.selection[left?0:1];
      if (left&&pos===start&&this.region) this.edit(this.region-1);
      else if (!left&&pos===end&&this.region<this.boxes.length) this.edit(this.region,0);
      else {
        this.calc.cursor=clamp(pos+(left?-1:1),start,end);
        this.remembered=null;this.calc.render();
      }
      return true;
    }
    return false;
  }
  style() {
    const s=this.doc.noteStyle;
    return `font-size:${5.15+.64*s.size}cqw;font-weight:${s.bold?700:400};font-style:${s.italic?'italic':'normal'}`;
  }
  html() {
    const {doc,calc}=this;
    const style=doc.noteStyle;
    if (!this.rich&&style.template==='plain')
      return `<textarea id="notes" aria-label="Notes" maxlength="12000" style="${this.style()}" spellcheck="false"></textarea>`;
    const qa=style.template==='qa';
    const template=style.template!=='plain';
    const split=template?doc.notes.indexOf('\n'):-1;
    // An end-of-line BR lets WebKit and Chromium place a caret after a
    // terminal newline. It is never part of the stored or copied string.
    const chunk=(i,start,end)=>`<span data-part="${i}" data-start="${start}" data-end="${end}" contenteditable="plaintext-only" role="textbox" aria-label="Text ${i+1}" spellcheck="false">${escape(doc.notes.slice(start,end))}${end>start&&doc.notes[end-1]==='\n'?'<br>':''}</span>`;
    let html=template?`<div class="note-prompt">${qa?'Question':'Statement'}</div>`:'';
    for (let i=0;i<=this.boxes.length;i++) {
      const {start,end}=part(doc,i);
      if (split>=start&&split<end) {
        html+=chunk(i,start,split)+`<div class="note-prompt">${qa?'Answer':'Reason'}${qa?`<button data-cmd="note:toggle">${style.hidden?'Show':'Hide'}</button>`:''}</div>`;
        if (qa&&style.hidden) break;
        html+=chunk(i,split+1,end);
      } else html+=chunk(i,start,end);
      const b=this.boxes[i];
      if (!b) break;
      const active=i===this.index;
      const cmd=active?'cursor:'+b.q.length:'note:edit:'+i;
      const label=`Math box ${i+1}${b.paused?', inactive':''}`;
      const math=displayed(b,calc.settings,active,active?calc.cursor:null);
      html+=`<span data-box="${i}" data-cmd="${cmd}" role="button" aria-label="${label}" class="note-math entry-text${active?' editing':''}${b.paused?' paused':''}">
        ${math||'<span class="math-field placeholder"></span>'}</span>`.replace('>\n        ','>');
    }
    return `<div id="note-page" role="group" aria-label="Notes" style="${this.style()}">${html}</div>`;
  }
  attach() {
    const page=$('note-page');
    if (!page) return;
    const {calc,doc}=this;
    page.scrollTop=this.scroll;
    page.onscroll=()=>{if (page.isConnected) this.scroll=page.scrollTop;};
    const parts=[...page.querySelectorAll('[data-part]')];
    const position=el=>{
      const selection=caretOffset(el);
      if (!selection) return;
      this.region=+el.dataset.part;
      this.remembered=selection.map(at=>at+(+el.dataset.start));
      calc.cursor=this.remembered[1];
    };
    for (const el of parts) {
      const index=+el.dataset.part;
      // Replacing the old LCD fires blur before the new caret exists.
      // Remember selections on user input, never during that teardown.
      el.onkeyup=el.onmouseup=el.onselect=()=>{if (!this.current&&page.isConnected) position(el);};
      el.onclick=()=>{
        const active=this.current;
        position(el);
        if (active) this.leave(index,calc.cursor);
      };
      el.onfocus=()=>{if (!this.current) {this.region=index;position(el);}};
      el.onkeydown=event=>{
        if (event.isComposing) return;
        const k=event.key;
        position(el);
        if ((k==='Home'||k==='End')&&!event.shiftKey&&!event.ctrlKey) {
          event.preventDefault();event.stopPropagation();
          focusText(el,k==='Home'?0:el.textContent.length);position(el);return;
        }
        if (k==='Escape') {event.preventDefault();event.stopPropagation();calc.show('home');return;}
        const sel=caretOffset(el);
        if (!sel) return;
        if (k==='Tab'&&!event.ctrlKey&&doc.noteStyle.template!=='plain'||
            (k==='ArrowLeft'||k==='Backspace')&&!sel[0]&&!sel[1]&&index&&+el.dataset.start===part(doc,index).start||
            k==='ArrowRight'&&sel[0]===el.textContent.length&&index<this.boxes.length&&+el.dataset.end===part(doc,index).end||
            k==='Enter') {
          event.preventDefault();event.stopPropagation();calc.key(k,event.ctrlKey,event.shiftKey);
        }
      };
      el.onpaste=e=>{
        e.preventDefault();e.stopPropagation();position(el);
        const text=e.clipboardData.getData('text/plain');
        calc.enqueue(()=>this.insertText(text));
      };
      el.oninput=()=>{
        const start=+el.dataset.start,end=+el.dataset.end,range=part(doc,index);
        const raw=el.textContent;
        const newText=doc.notes.slice(range.start,start)+raw+doc.notes.slice(end,range.end);
        const diff=changePart(doc,index,newText).length-range.text.length;
        let after=false;
        for (const other of parts) {
          if (after) other.dataset.start=+other.dataset.start+diff;
          if (el===other) after=true;
          if (after) other.dataset.end=+other.dataset.end+diff;
        }
        position(el);calc.touch();
        if (diff!==raw.length-end+start||(doc.noteStyle.template!=='plain'&&raw.includes('\n'))) calc.render();
      };
    }
    page.onclick=e=>{
      if (e.target!==page) return;
      const el=parts.at(-1);
      this.leave(+el.dataset.part,+el.dataset.end);
    };
    if (!calc.popup&&!$('dialog').open) {
      let target=page.querySelector('.editing');
      if (target) {
        const caret=target.querySelector('.caret');
        if (caret) target.scrollLeft=Math.max(0,caret.getBoundingClientRect().right-target.getBoundingClientRect().right+12);
      } else {
        const regions=parts.filter(el=>+el.dataset.part===this.region);
        target=regions.find(el=>+el.dataset.end>=calc.cursor)??regions.at(-1)??parts[0];
        focusText(target,calc.cursor-(+target.dataset.start));
        position(target);
      }
      const view=page.getBoundingClientRect(),pos=target.getBoundingClientRect();
      if (pos.top<view.top) page.scrollTop+=pos.top-view.top;
      else if (pos.bottom>view.bottom) page.scrollTop+=pos.bottom-view.bottom+2;
    }
    this.checkResults(doc);
  }
}
