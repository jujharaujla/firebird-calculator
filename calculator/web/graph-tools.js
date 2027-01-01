import { saveFunction } from './functions.js';
import {operationIcon} from './menu-symbols.js';
import { escape, dialog, close, notice } from './ui.js';
import { format, pretty, clamp, maxCurves } from './workspace.js';
import { analyze, tools } from './analysis.js';
import { coord, graphHeight } from './plot.js';
import { Equations } from './graph-equations.js';
import { relationPoints } from './relations.js';

const number = value=>Number(value.toPrecision(10));
const curves = g=>g.functions.map((fn,i)=>fn?i:-1).filter(i=>i>=0);
const press = key=>['Enter','Return','select'].includes(key);
const menu=(title,rows)=>({title,rows});

// Navigation and analysis run against the same window and stored expressions
// as the graph. The numeric evaluator is always the emulated ARM calculator.
export class GraphTools {
  selection=null;
  constructor(calc) { this.calc=calc; this.equations=new Equations(calc); }
  get g() { return this.calc.doc.graph; }
  menu(kind) {
    const g=this.g;
    const values=this.calc.values.menu(kind);
    if (values) return values;
    const equationMenu=this.equations.menu(kind);
    if (equationMenu) return equationMenu;
    if (kind==='menu') return menu('Graphs',[
      ['Actions','menu:graphActions'],['View','menu:graphView'],['Graph Entry/Edit','menu:relations'],
      ['Window/Zoom','menu:window'],['Trace','menu:tracing'],['Analyze Graph','menu:analyze'],
      ['Table','menu:graphTable'],['Settings…','settings'],
    ]);
    if (kind==='graphActions') return menu('Actions',[
      [this.equations.active?'Edit equation':'Edit function',this.equations.active?'plot:eqedit:'+g.relation:'plot:edit'],
      [this.equations.active?'Delete equation…':'Delete function…',this.equations.active?'plot:eqdelete:'+g.relation:'plot:delete'],
      ['Next function','next'],['Variables','menu:var'],['Equations','menu:equations',null,!g.relations.length],
    ]);
    if (kind==='graphView') return menu('View',[
      [g.axes?'Hide Axes':'Show Axes','plot:axes'],[g.grid?'Hide Grid':'Show Grid','plot:grid'],
      [g.entry?'Hide Entry Line':'Show Entry Line','plot:entry'],[g.labels?'Hide Labels':'Show Labels','plot:labels'],
    ]);
    if (kind==='relations') return menu('Graph Entry/Edit',[
      ['Function','plot:new'],['Equation','menu:equation'],['Parametric','plot:eq:parametric'],
      ['Polar','plot:eq:polar'],['Edit functions','menu:list'],['Edit equations','menu:equations',null,!g.relations.length],
    ]);
    if (kind==='list') return menu('Functions',[
      ...curves(g).map(i=>['f'+(i+1)+'(x) = '+pretty(g.functions[i]).slice(0,22),'plot:edit:'+i]),
      ['New function','plot:new'],
    ]);
    if (kind==='window') return menu('Window/Zoom',[
      ['Window Settings…','plot:window'],['Zoom In','zoom-in'],['Zoom Out','zoom-out'],
      ['Zoom Standard','origin'],['Zoom Fit','plot:fit'],['Zoom Square','plot:square'],
      ['Pan left','pan-left'],['Pan right','pan-right'],['Pan up','pan-up'],['Pan down','pan-down'],
    ]);
    if (kind==='tracing') return menu('Trace',[
      ['Graph Trace','trace'],['Exit Trace','dismiss'],['Trace Step…','plot:step'],
      ['Clear Trace Points…','plot:clear-points',null,!g.points.length],
    ]);
    if (kind==='analyze') return menu('Analyze Graph',[
      ...Object.entries(tools).map(([key,name])=>[name,'plot:analyze:'+key]),
      ['Enter bounds…','analysis'],
    ]);
    if (kind==='graphTable') return menu('Table',[
      ['Split-screen Table','plot:show-table'],['Remove Table','plot:remove-table'],['Full-screen Table','table'],
    ]);
  }
  edit(index) {
    const g=this.g;
    this.calc.values.setFocus(false);
    if (index<0 || index>=maxCurves) return notice('There are 99 function slots.',true);
    while (index>=g.functions.length) {g.functions.push('');g.drafts.push('');}
    g.index=index;
    g.relation=-1;
    g.entry=true;
    this.selection=this.calc.trace=this.calc.marker=null;
    this.calc.cursor=this.calc.input.length;
  }
  next(direction=1) {
    let i=this.g.index+direction;
    if (i<0) i=Math.max(0,curves(this.g).at(-1)??0);
    if (i===maxCurves) i=0;
    this.edit(i);
  }
  newFunction() {
    const index=this.g.drafts.findIndex((s,i)=>!s&&!this.g.functions[i]);
    return this.edit(index<0?this.g.functions.length:index);
  }
  change() { this.calc.touch();this.calc.render(); }
  cycleTrace(direction) {
    const {g}=this;
    const list=[...curves(g),...g.relations.map((_,i)=>-1-i)];
    if (list.length<2) return;
    const index=list.indexOf(g.relation>=0?-1-g.relation:g.index);
    const next=list[(index+direction+list.length)%list.length];
    if (next<0) {
      g.relation=-1-next;
      g.relationStart=0;
      g.relationStep=1;
    } else {
      g.index=next;
      g.relation=-1;
    }
    this.change();
  }
  async command(text) {
    const [cmd,arg]=text.split(':'), {calc,g}=this;
    this.selection=null;
    calc.probe.reset();
    if (cmd==='point'||cmd==='clear-points') {
      calc.render();
      return calc.probe.remove(cmd==='point'?+arg:undefined);
    }
    if (cmd==='cancel') return this.change();
    if (cmd==='eq') return this.equations.edit(arg);
    if (cmd==='eqedit') return this.equations.edit(null,+arg);
    if (cmd==='eqdelete') return this.equations.remove(+arg);
    if (cmd==='window' || cmd==='step') return this.windowForm(cmd==='step');
    if (cmd==='delete') {
      calc.render();
      const index=g.index;
      return dialog('Delete Function',`<form><p>Delete f${index+1}(x) from this problem?</p>
        <div class="row"><button type="button" data-action="cancel">Cancel</button><button type="submit" class="primary">Delete</button></div></form>`,()=>{
        g.functions[index]=g.drafts[index]='';
        saveFunction(calc.scope,'f'+(index+1),null,g);
        this.edit(index); close(); this.change();
      });
    }
    if (cmd==='analyze') {
      const list=curves(g);
      if (!list.length) throw Error('Plot a function first.');
      if (arg==='intersection' && list.length<2) throw Error('Plot a second function first.');
      const curve=list.includes(g.index)?g.index:list[0];
      const other=list.find(i=>i!==curve);
      if (list.length>2 && arg==='intersection') {
        calc.render();
        return calc.action('analysis:intersection');
      }
      this.selection={kind:arg,curve,other,position:arg==='slope'?160:80,from:null};
      g.entry=false;
      calc.trace=calc.marker=null;
    }
    if (cmd==='new') this.newFunction();
    if (cmd==='edit') this.edit(arg===undefined?g.index:+arg);
    if (cmd==='entry') {
      if (g.entry) g.entry=false;
      else if (this.equations.active) return this.equations.edit(null,g.relation);
      else this.edit(g.index);
    }
    if (['axes','grid','labels'].includes(cmd)) g[cmd]=!g[cmd];
    if (cmd==='square') g.height=0;
    if (cmd==='fit') {
      const values=(await calc.plotData(g,coord(g,0),g.width/320,321)).flatMap(x=>Array.from(x).filter(Number.isFinite));
      const frame={...g,height:graphHeight(g)};
      for (const row of await this.equations.data()) {
        if (!row.error) for (const point of relationPoints(row,frame)) if (point) values.push(point[1]);
      }
      if (!values.length) throw Error('No values in this window.');
      const low=Math.min(...values),high=Math.max(...values);
      g.cy=clamp((low+high)/2,-1e10,1e10);
      g.height=clamp((high-low)*1.2||2,1e-5,1e9);
    }
    if (['show-table','remove-table','toggle-table'].includes(cmd)) {
      g.split=cmd==='toggle-table'?!g.split:cmd==='show-table';
      if (g.split) g.entry=false;
      if (g.split&&g.functions[g.index]&&!g.values.hidden.includes(g.index)) g.values.fn=g.index;
      calc.values.setFocus(calc.values.active);
    }
    this.change();
  }
  windowForm(stepOnly) {
    const {calc,g}=this, h=graphHeight(g);
    calc.render();
    const field=(key,label,value)=>`<label>${label}<input name="${key}" required type="number" step="any" value="${number(value)}"></label>`;
    const fields=stepOnly?field('step','Trace Step',g.traceStep||g.width/64):
      [['xMin','XMin',g.cx-g.width/2],['xMax','XMax',g.cx+g.width/2],['xs','XScale',g.stepX],
        ['yMin','YMin',g.cy-h/2],['yMax','YMax',g.cy+h/2],['ys','YScale',g.stepY]].map(a=>field(...a)).join('');
    dialog(stepOnly?'Trace Step':'Window Settings',`<form data-panel="window" class="panel-form">
      <div class="window-values">${fields}</div><p>${stepOnly?'Use 0 for automatic steps.':'Use 0 for automatic tick spacing.'}</p>
      <div class="row"><button type="submit" class="primary">OK</button><button type="button" class="secondary" data-action="cancel">Cancel</button></div>
      </form>`,data=>{
        const val=key=>Number(data.get(key));
        if (stepOnly) {
          if (!(val('step')>=0 && val('step')<=g.width)) throw Error('Choose a step between 0 and the window width.');
          g.traceStep=val('step');
        } else {
          const [a,b,x,c,d,y]=['xMin','xMax','xs','yMin','yMax','ys'].map(val);
          if (![a,b,c,d].every(i=>Math.abs(i)<=1e10) || ![b-a,d-c].every(i=>i>=1e-5 && i<=1e9)) throw Error('Check the minimum and maximum on each axis.');
          if (![x,y].every(i=>i>=0 && i<=1e9)) throw Error('Use a non-negative scale.');
          Object.assign(g,{cx:(a+b)/2,cy:(c+d)/2,width:b-a,height:d-c,stepX:x,stepY:y});
        }
        calc.trace=calc.marker=null;
        close();this.change();
      });
  }
  overlay() {
    const s=this.selection;
    if (!s) return '';
    const prompt=s.kind==='slope'?'x?':s.from===null?'lower bound?':'upper bound?';
    const value=escape(format(s.entered??coord(this.g,s.position),7));
    const bar=(position,fixed='')=>`<i class="bound-line ${fixed}" style="left:${position/3.2}%"></i>`;
    const range=s.from===null?'':`<i class="bound-range" style="left:${Math.min(s.position,s.from)/3.2}%;width:${Math.abs(s.position-s.from)/3.2}%"></i>`;
    const ico=operationIcon({kind:'analyze'},Object.keys(tools).indexOf(s.kind));
    return `<div class="bounds-overlay">${range}${bar(s.position)}${s.from===null?'':bar(s.from,'fixed')}
      <button class="graph-mode" title="${tools[s.kind]}" aria-label="Exit ${tools[s.kind]}" data-cmd="plot:cancel">${ico}</button>
      <span>${prompt} ${value}</span></div>`;
  }
  async pick(position,entered) {
    const s=this.selection;
    if (position!==undefined) {
      s.position=clamp(position,0,320);
      s.entered=entered;
    }
    // Preserve typed coordinates separately from the LCD cursor. Turning
    // 2 into a pixel and back can exclude the root at the upper bound.
    const to=s.entered??coord(this.g,s.position);
    if (s.kind!=='slope' && s.from===null) {
      s.from=s.position;
      s.lower=to;
      s.entered=undefined;
      s.position=Math.min(320,s.position+160);
      return this.calc.render();
    }
    const {calc}=this;
    const result=await analyze(calc.request,{...calc.doc,vars:calc.scope.vars},calc.settings,{...s,from:s.lower??to,to});
    this.selection=null;
    calc.mark(result);
  }
  key(k,shift) {
    const s=this.selection;
    if (k==='Escape') { this.selection=null; return this.calc.render(); }
    if (press(k)) return this.pick();
    if (k==='ArrowLeft'||k==='ArrowRight') {
      s.entered=undefined;
      s.position=clamp(s.position+(shift?1:5)*(k==='ArrowRight'?1:-1),0,320);
    }
    if (k==='ArrowUp'||k==='ArrowDown') {
      const list=curves(this.g);
      if (list.length>1) {
        s.curve=list[(list.indexOf(s.curve)+1)%list.length];
        s.other=list.find(i=>i!==s.curve);
      }
    }
    this.calc.render();
  }
}
