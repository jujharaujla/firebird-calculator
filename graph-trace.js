import {clamp,format,complete,graphColors} from './workspace.js';
import {coord} from './plot.js';
import {relationPoints,relationPoint} from './relations.js';
import {dialog,close,escape} from './ui.js';

const isEnter=k=>k==='Enter'||k==='select'||k==='Return';
const cap=1e10;
const height=g=>g.height||g.width*213/320;
const frame=g=>({...g,height:height(g)});
const clean=x=>Number(x.toPrecision(14));
const visible=(center,span,v)=>Math.abs(v-center)<=span*.5;
const token=k=>k==='neg'?'-':k==='EE'?'e':k==='pi'?'π':k==='square'?'^2':k;

// Keep typed trace positions separate from the function editor. A trace at
// x=1/3 uses the actual ordinate from the ARM, not an interpolated sample.
export class GraphTrace {
  typed='';
  hoverFrame=0;
  constructor(calc) {this.calc=calc;}
  get graph() {return this.calc.doc.graph;}
  get tool() {return this.calc.graphs.selection;}
  get equations() {return this.calc.graphs.equations;}
  reset() {
    this.typed='';
    if (this.hoverFrame) cancelAnimationFrame(this.hoverFrame);
    this.hoverFrame=0;
  }
  get x() {return clean(coord(this.graph,this.calc.trace));}
  accepts(k) {
    if (!this.tool&&this.calc.trace===null) return false;
    if (this.typed&&(isEnter(k)||['Escape','Backspace'].includes(k))) return true;
    return /^(?:[0-9.π−(-])$/.test(token(k))||!!this.typed&&/^(?:[-+*/^()e]|\^2)$/.test(token(k));
  }
  async type(k) {
    if (isEnter(k)) {
      const result=await this.calc.mathResult(complete(this.typed),true,undefined,undefined,false);
      if (!result||!Number.isFinite(result.v)||Math.abs(result.v)>cap) throw Error('Enter a value between −10¹⁰ and 10¹⁰.');
      const x=result.v;
      if (this.tool) {
        const {cx,width}=this.graph;
        if (!visible(cx,width,x)) throw Error('Enter a value within the displayed window.');
        this.reset();
        this.tool.position=(.5+(x-cx)/width)*320;
        return this.calc.graphs.pick();
      }
      this.reset();
      if (this.equations.active) return this.relation(x);
      return this.go(x);
    }
    if (k==='Escape') this.reset();
    else if (k==='Backspace') this.typed=this.typed.slice(0,-1);
    else if (this.typed.length<48) this.typed+=token(k);
    this.calc.render();
  }
  overlay() {
    if (!this.typed||!this.tool&&this.calc.trace===null) return '';
    const k=this.tool?'x':this.equations.active?.kind==='polar'?'θ':this.equations.active?.kind==='parametric'?'t':'x';
    return `<div class="trace-entry" role="status">${k} = ${escape(this.typed)}<i class="caret"></i></div>`;
  }
  value(x,index=this.graph.index) {
    return this.calc.plotData(this.graph,x,0,1,[this.graph.functions[index]]).then(a=>a[0]?.[0]);
  }
  async go(x) {
    const {calc,graph:g}=this;
    if (Math.abs(x)>cap) throw Error('Trace position is out of range.');
    const y=await this.value(x);
    if (this.graph!==g) return;
    if (!visible(g.cx,g.width,x)) g.cx=clamp(x,-cap,cap);
    if (Number.isFinite(y)&&!visible(g.cy,height(g),y)&&Math.abs(y)<=cap) g.cy=y;
    return calc.plotCommand('at:'+((x-g.cx)/g.width+.5)*320);
  }
  async relation(input) {
    const g=this.graph;
    const row=await this.equations.evaluate(this.equations.active);
    const points=relationPoints(row,frame(g));
    const parameter=row.kind==='polar'||row.kind==='parametric';
    let dist=Infinity,position=0;
    points.forEach((p,j)=>{
      if (!p&&!parameter) return;
      const value=parameter?row.values.from+j*row.values.step:p[0];
      if (Math.abs(input-value)<dist) {dist=Math.abs(input-value);position=j;}
    });
    if (parameter&&points[position]) {
      const [x,y]=points[position];
      if (Number.isFinite(x)&&!visible(g.cx,g.width,x)&&Math.abs(x)<=cap) g.cx=x;
      if (Number.isFinite(y)&&!visible(g.cy,height(g),y)&&Math.abs(y)<=cap) g.cy=y;
    }
    return this.calc.plotCommand('at:'+position*320/(points.length-1));
  }
  async pin() {
    const {calc,graph:g}=this;
    let x=this.x,y,curve=g.index;
    if (this.equations.active) {
      const row=await this.equations.evaluate(this.equations.active);
      [x,y]=relationPoint(relationPoints(row,frame(g)),calc.trace).point??[];
      curve=-1;
    } else y=await this.value(x);
    if (!Number.isFinite(x)||!Number.isFinite(y)) throw Error('Cannot mark an undefined point.');
    if (g.points.some(p=>p.x===x&&p.curve===curve&&(curve!==-1||p.y===y))) return;
    if (g.points.length>=16) throw Error('Remove a trace point before adding another.');
    g.points.push(curve<0?{curve,x,y}:{curve,x});
    await calc.touch();calc.render();
  }
  remove(index) {
    const {calc,graph:g}=this;
    const all=index===undefined;
    const question=all?'Remove all marked points from this graph?':'Remove this marked point?';
    dialog('Trace Points',`<form><p>${question}</p><div class="row">
      <button type="button" data-action="cancel">Cancel</button><button type="submit" class="primary">Delete</button></div></form>`,async()=>{
      if (all) g.points=[];else g.points.splice(index,1);
      close();await calc.touch();calc.render();
    });
  }
  async data(node) {
    const g=this.graph,points=[];
    const traceY=this.calc.trace!==null&&!this.equations.active?await this.value(this.x):undefined;
    for (const [index,p] of g.points.entries()) {
      if (!node.isConnected||this.graph!==g) break;
      if (p.curve>=0&&!g.functions[p.curve]) continue;
      const y=p.curve<0?p.y:await this.value(p.x,p.curve);
      if (Number.isFinite(y)) points.push({x:p.x,y,index,curve:p.curve});
    }
    return {traceY,points};
  }
  attach(plot,y) {
    const {calc,graph:g}=this;
    plot.onpointermove=e=>{
      if (e.buttons||calc.trace===null||this.typed||calc.popup||this.equations.active) return;
      const rect=plot.getBoundingClientRect();
      const x=clamp(Math.round(320*(e.clientX-rect.left)/rect.width),0,320);
      if (x===calc.trace) return;
      if (this.hoverFrame) cancelAnimationFrame(this.hoverFrame);
      this.hoverFrame=requestAnimationFrame(()=>{
        this.hoverFrame=0;
        if (plot.isConnected&&!this.typed&&calc.trace!==null) calc.plotCommand('at:'+x);
      });
    };
    const readout=document.getElementById('trace');
    const xText=format(this.x,8),yText=Number.isFinite(y)?format(y,calc.settings):'undef';
    readout.style.color=graphColors[g.index];
    readout.ariaLabel='f'+(g.index+1)+', x = '+xText+', y = '+yText+'. Exit trace';
    readout.textContent='f'+(g.index+1)+': ( '+xText+' , '+yText+' )';
    readout.classList.add('tracing');
    if (Math.abs(y)<1e-12) readout.dataset.feature='zero';
  }
}
