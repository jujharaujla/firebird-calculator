import {$,dialog,close,escape} from './ui.js';
import {clamp,format,pretty,complete,graphColors,tableRows,askedValues} from './workspace.js';
import {mathHTML} from './math-layout.js';

const buttons='<div class="row"><button class="primary" type="submit">OK</button><button type="button" data-action="cancel">Cancel</button></div>';
const field=(label,name,value)=>`<label>${label}<input name="${name}" maxlength="240" value="${escape(value)}" required></label>`;
const method=(label,name,ask)=>`<label>${label}<select name="${name}"><option value="0">Auto</option><option value="1" ${ask?'selected':''}>Ask</option></select></label>`;
const enter=k=>['Enter','Return','select'].includes(k);
const name=i=>'f'+(i+1)+'(x)';
const slot=(start,step,n)=>{
  const value=start+n*step;
  return Math.abs(value)<=Number.EPSILON*Math.abs(start)?0:Number(value.toPrecision(15));
};

// The small table alongside Graphs is a separate focus target. Keep
// per-graph options and user-entered x values, never derived y values.
export class FunctionTable {
  seen=new WeakMap();
  constructor(calc) {this.calc=calc;}
  get graph() {return this.calc.doc.graph;}
  get state() {return this.graph.values;}
  get active() {return this.graph.split&&!this.calc.graphs.equations.active;}
  get focused() {return this.active&&this.state.focus;}
  get plots() {return this.graph.functions.flatMap((q,i)=>q?[i]:[]);}
  get columns() {return this.plots.filter(i=>!this.state.hidden.includes(i));}
  get fn() {
    const columns=this.columns;
    return columns.includes(this.state.fn)?this.state.fn:columns[0];
  }
  get pos() {return this.state.offset+this.state.row;}
  get shown() {
    if (!this.seen.has(this.state)) this.seen.set(this.state,new Set());
    return this.seen.get(this.state);
  }
  setFocus(on) {
    this.state.focus=on;
    if (!on) return;
    const {calc,graph}=this;
    graph.entry=false;
    calc.trace=calc.marker=calc.graphs.selection=calc.anchor=null;
  }
  refresh() {this.calc.touch();this.calc.render();}
  menu(kind) {
    if (!this.focused) return;
    if (kind==='menu') return {title:'Lists & Spreadsheet',rows:[
      ['Actions','menu:valueActions'],['Table','menu:valueTable'],['Graphs','values:plot','ctrl tab'],
    ]};
    if (kind==='valueActions') return {title:'Actions',rows:[
      ['Go to Start','values:first'],['Previous Values','values:prev'],['More Values','values:more'],
      ['Clear X Values…','values:clear',null,!this.state.independent||!this.state.ask.some(Number.isFinite)],
    ]};
    if (kind==='valueTable') return {title:'Table',rows:[
      ['Remove Table','plot:remove-table','ctrl T'],['Delete Column','values:remove',null,this.fn===undefined],
      ['Choose…','values:choose',null,!this.plots.length],['Edit Expression…','values:edit',null,this.fn===undefined],
      ['Edit Table Settings…','values:settings'],
    ]};
  }
  move(d,page=false) {
    const t=this.state,last=t.independent?askedValues-tableRows:1e6,first=t.independent?0:-1e6;
    if (page) t.offset=clamp(t.offset+d*tableRows,first,last);
    else if (t.row+d>=0&&t.row+d<tableRows) t.row+=d;
    else t.offset=clamp(t.offset+d,first,last);
  }
  column(d) {
    const list=this.columns;
    const t=this.state;
    if (!list.length) return;
    const next=t.column?list.indexOf(this.fn)+d:d>0?list.indexOf(this.fn):-1;
    t.column=next>=0&&next<list.length;
    if (t.column) t.fn=list[next];
  }
  key(k,ctrl,shift) {
    if (!this.active) return false;
    const t=this.state;
    if (ctrl&&k==='Tab') this.setFocus(!this.focused);
    else if (!this.focused||ctrl) return false;
    else if (k==='ArrowUp'||k==='ArrowDown') this.move(k==='ArrowUp'?-1:1,shift);
    else if (k==='ArrowLeft'||k==='ArrowRight'||k==='Tab') this.column(k==='ArrowLeft'||shift?-1:1);
    else if (k==='Escape') this.setFocus(false);
    else if (enter(k)) this.select();
    else if (t.independent&&k==='Backspace'&&!t.column) this.setX(null);
    else if (t.independent&&(/^[a-z0-9.−(-]$/.test(k)||k==='neg')) this.input(k==='neg'?'-':k);
    else return false;
    if (!$('dialog').open) this.refresh();
    return true;
  }
  setX(x) {
    const t=this.state;
    t.ask[this.pos]=x;
    for (const id of this.shown) if (id.startsWith(this.pos+':')) this.shown.delete(id);
    t.column=false;
    if (x!==null) this.move(1);
  }
  async number(q) {
    const result=await this.calc.mathResult(complete(q.trim()),false,this.calc.settings,undefined,false);
    if (!result||result.unit||!Number.isFinite(result.v)) throw Error('Enter a numeric value.');
    return result.v;
  }
  input(initial) {
    const typed=initial!==undefined;
    const host=dialog('Independent Value',`<form data-panel="table-x" class="panel-form">
      ${field('x =','x',initial??this.state.ask[this.pos]??'')}${buttons}</form>`,async data=>{
      const x=await this.number(data.get('x'));
      this.setX(x);close();this.refresh();
    });
    if (typed) {
      const input=host.querySelector('input');
      input.focus();input.setSelectionRange(1,1);
    }
  }
  select() {
    const t=this.state;
    if (!t.column&&t.independent) return this.input();
    if (this.fn===undefined) return this.choose();
    if (t.dependent) {
      if (t.independent&&!Number.isFinite(t.ask[this.pos])) return this.input();
      this.shown.add(this.pos+':'+this.fn);
      t.column=true;
    } else if (t.column) this.edit();
    else this.settings();
  }
  settings() {
    const t=this.state;
    dialog('Table',`<form data-panel="table-settings" class="panel-form">
      ${field('Table Start','start',t.start)}${field('Table Step','step',t.step)}
      ${method('Independent','independent',t.independent)}${method('Dependent','dependent',t.dependent)}
      ${buttons}</form>`,async data=>{
      const start=await this.number(data.get('start')),step=await this.number(data.get('step'));
      if (Math.abs(start)>1e12) throw Error('Table start is out of range.');
      if (Math.abs(step)<1e-9||Math.abs(step)>1e9) throw Error('Use a nonzero step between 10⁻⁹ and 10⁹ in magnitude.');
      Object.assign(t,{start,step,independent:data.get('independent')==='1',dependent:data.get('dependent')==='1',offset:0,row:0,column:false});
      this.seen.delete(t);
      close();this.refresh();
    });
  }
  edit() {
    const i=this.fn;
    if (i===undefined) return;
    dialog('Edit Expression',`<form data-panel="table-expression" class="panel-form">
      ${field(name(i)+' =','expression',this.graph.functions[i])}${buttons}</form>`,async data=>{
      const text=data.get('expression').trim();
      if (!text) throw Error('Enter a function of x.');
      await this.calc.acceptGraph(i,text);
      this.seen.delete(this.state);
      close();this.refresh();
    });
  }
  choose() {
    if (!this.plots.length) return;
    const options=this.plots.map(i=>`<option value="${i}" ${i===this.fn?'selected':''}>${name(i)} = ${escape(this.graph.functions[i])}</option>`);
    dialog('Choose Function',`<form data-panel="table-choose" class="panel-form">
      <label>Function<select name="function">${options.join('')}</select></label>${buttons}</form>`,data=>{
      const t=this.state;
      t.fn=Number(data.get('function'));t.column=true;
      t.hidden=t.hidden.filter(i=>i!==t.fn);
      close();this.refresh();
    });
  }
  command(text) {
    const [cmd,a,b]=text.split(':'),t=this.state;
    this.setFocus(true);
    if (cmd==='cell') {
      const again=t.row===+a&&t.column===!!+b;
      t.row=+a;t.column=!!+b;
      if (t.independent&&!t.column||t.dependent&&t.column||again&&this.fn===undefined) this.select();
    } else if (cmd==='first') t.row=t.offset=0;
    else if (cmd==='prev'||cmd==='more') this.move(cmd==='prev'?-1:1,true);
    else if (cmd==='up'||cmd==='down') this.move(cmd==='up'?-1:1);
    else if (cmd==='left'||cmd==='right') this.column(cmd==='left'?-1:1);
    else if (cmd==='remove'&&this.fn!==undefined) {
      t.hidden.push(this.fn);
      t.column=false;
    } else if (cmd==='plot') this.setFocus(false);
    this.refresh();
    if (cmd==='settings') this.settings();
    if (cmd==='choose') this.choose();
    if (cmd==='edit') this.edit();
    if (cmd==='clear') dialog('Clear X Values',`<form><p>Remove the x values you entered? Your graphs stay in place.</p>${buttons}</form>`,()=>{
      t.ask=[];t.row=t.offset=0;this.seen.delete(t);
      close();this.refresh();
    });
  }
  html() {
    const nav=(cmd,title,glyph)=>`<button data-cmd="values:${cmd}" aria-label="${title}">${glyph}</button>`;
    const t=this.state;
    return `<div class="linked-table function-table${t.focus?' focused':''}" role="group" aria-label="Function table">
      <div class="value-grid" id="values"></div>
      <div class="value-rail">${nav('up','Previous row','▴')}${nav('prev','Previous values','')}<i style="top:${48+Math.atan(t.offset/10)*22}%"></i>${nav('more','More values','')}${nav('down','Next row','▾')}</div>
      <div class="value-footer"><button data-cmd="values:settings" aria-label="Edit Table Settings"></button>${nav('left','Previous column','◂')}${nav('right','Next column','▸')}</div>
      </div>`;
  }
  async draw(node) {
    const {calc,state:t,graph:g,fn}=this;
    const x=Array.from({length:tableRows},(_,r)=>t.independent?t.ask[t.offset+r]:slot(t.start,t.step,t.offset+r));
    const y=Array(tableRows).fill(null);
    const show=r=>!t.dependent||this.shown.has((t.offset+r)+':'+fn);
    let issue='';
    if (fn!==undefined) {
      const sample=async(start,step,n)=>(await calc.plotData(g,start,step,n,[g.functions[fn]]))[0];
      try {
        if (!t.independent&&!t.dependent) {
          y.splice(0,tableRows,...await sample(x[0],t.step,tableRows));
          // Evaluate the displayed coordinate where a floating-point step
          // crosses zero, so 1/x is undefined there even with fractional steps.
          const zero=x.indexOf(0);
          if (zero>=0&&x[0]+t.step*zero!==0) y[zero]=(await sample(0,0,1))[0];
        }
        else for (let r=0;r<tableRows;r++) {
          if (!node.isConnected) return;
          if (Number.isFinite(x[r])&&show(r)) y[r]=(await sample(x[r],0,1))[0];
        }
      } catch (error) {issue=error.message;}
    }
    if (!node.isConnected) return;
    const cell=(v,row,col)=>{
      const selected=t.row===row&&t.column===!!col;
      const label=v==null?'':Number.isFinite(v)?format(v,calc.settings):'undef';
      return `<td data-cmd="values:cell:${row}:${col}" aria-selected="${selected}" title="${label}" class="${/^−?\d+$/.test(label)?'integer':''}">${label}</td>`;
    };
    const head=fn===undefined?'Choose…':name(fn)+':=';
    const raw=fn===undefined?'':g.functions[fn];
    const math=mathHTML(raw);
    // The header has room for a single line. Show a compact identifier
    // for a tall template and keep the entire editable formula on tap.
    const tall=/class="(?:math-system|math-matrix|ratio|bounded|diff)/.test(math);
    const formula=tall?escape(/^piecewise\(/i.test(raw)?'piecewise(…)':pretty(raw)):math;
    node.innerHTML=`<table><thead><tr><th data-cmd="values:settings">x</th>
      <th style="color:${graphColors[fn]??'#202020'}"><div data-cmd="values:choose">${head} <small>▾</small></div>
      <div class="value-formula" title="${escape(raw)}" data-cmd="values:${fn===undefined?'choose':'edit'}">${formula}</div></th></tr></thead>
      <tbody>${x.map((v,r)=>`<tr>${cell(v,r,0)}${cell(y[r],r,1)}</tr>`).join('')}</tbody></table>`;
    const selected=(t.column?y:x)[t.row];
    const status=node.parentElement.querySelector('.value-footer button');
    status.textContent=issue||(selected==null?'':Number.isFinite(selected)?format(selected,calc.settings):'undef');
    status.classList.toggle('integer',/^−?\d+$/.test(status.textContent));
    node.onwheel=e=>{
      if (!e.deltaY) return;
      e.preventDefault();this.command(e.deltaY>0?'down':'up');
    };
  }
}
