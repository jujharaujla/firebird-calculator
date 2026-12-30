import {expandFunctions} from './functions.js';
import { $, escape, dialog, close, notice } from './ui.js';
import { mathOptions, format, clamp } from './workspace.js';
import { evaluateRelation, relationPoint, relationPoints, relationTypes, maxRelations, translateRelation,
  coordinateRows, nearestPosition } from './relations.js';

const menu=(title,rows)=>({title,rows});
const types={Line:['line','vertical','standard'],Parabola:['parabola','sideways'],Circle:['circle'],
  Ellipse:['ellipse'],Hyperbola:['hyperbola','upright']};
const defaults={
  a:'3',b:'2',c:'6',m:'1',h:'0',k:'0',r:'3',xt:'cos(t)',yt:'sin(t)',radius:'2*cos(3*θ)',from:'0',
};

function fields(kind,args,settings) {
  const full=settings.degrees?'360':settings.gradians?'400':'2*π';
  const initial={...defaults,to:full,step:full+'/180',...args};
  const input=(key,label=key)=>`<input aria-label="${label}" name="${key}" value="${escape(initial[key])}" maxlength="80" autocapitalize="off" spellcheck="false" autocomplete="off" required>`;
  if (kind==='polar'||kind==='parametric') {
    const variable=kind==='polar'?'θ':'t';
    const expression=kind==='polar'?`<label>r(θ) = ${input('radius','Radius')}</label>`:
      `<label>x(t) = ${input('xt','x(t)')}</label><label>y(t) = ${input('yt','y(t)')}</label>`;
    return `<div class="eq-parameters">${expression}<div>${input('from','Minimum')} ≤ ${variable} ≤ ${input('to','Maximum')}   ${variable}step = ${input('step','Step')}</div></div>`;
  }
  const x=`(<var>x</var>−${input('h')})²`,y=`(<var>y</var>−${input('k')})²`;
  const frac=(s,v)=>`<span class="eq-ratio"><span>${s}</span><span>${input(v)}²</span></span>`;
  const dx=frac(x,'a'),dy=frac(y,'b');
  const markup={
    line:`<var>y</var> = ${input('m')}·<var>x</var> + ${input('b')}`,
    vertical:`<var>x</var> = ${input('a')}`,
    standard:`${input('a')}·<var>x</var> + ${input('b')}·<var>y</var> = ${input('c')}`,
    parabola:`<var>y</var> = ${input('a')}${x} + ${input('k')}`,
    sideways:`<var>x</var> = ${input('a')}${y} + ${input('h')}`,
    circle:`${x} + ${y} = ${input('r')}²`,
    ellipse:`${dx} + ${dy} = 1`,hyperbola:`${dx} − ${dy} = 1`,upright:`${dy} − ${dx} = 1`,
  };
  return `<div class="eq-expression">${markup[kind]}</div>`;
}

export class Equations {
  #cache=new Map();
  constructor(calc) {this.calc=calc;}
  get g() {return this.calc.doc.graph;}
  get active() {return this.g.relations[this.g.relation];}
  menu(kind) {
    if (kind==='equation') return menu('Equation',Object.keys(types).map(key=>[key,'menu:conic-'+key]));
    if (kind.startsWith('conic-')) {
      const key=kind.slice(6);
      return menu(key,types[key].map(k=>[relationTypes[k][2],'plot:eq:'+k]));
    }
    if (kind==='equations') return menu('Equations',this.g.relations.map(({kind},i)=>
      [(i+1)+'  '+relationTypes[kind][0],'plot:eqedit:'+i]));
  }
  async evaluate(row,sheet=this.calc.doc,scope=this.calc.scope) {
    const options=mathOptions(sheet,this.calc.settings,scope);
    const key=JSON.stringify([row,options,scope.functions,scope.stat,scope.models]);
    if (!this.#cache.has(key)) {
      const result=await evaluateRelation(row,(expr,opts)=>this.calc.engine(expandFunctions(expr,scope),opts),options);
      if (this.#cache.size>=45) this.#cache.delete(this.#cache.keys().next().value);
      this.#cache.set(key,result);
    }
    return this.#cache.get(key);
  }
  async data(g=this.g,sheet=this.calc.doc,scope=this.calc.scope) {
    const result=[];
    for (const row of g.relations) {
      try { result.push(await this.evaluate(row,sheet,scope)); }
      catch (error) {result.push({error:error.message});}
    }
    return result;
  }
  edit(kind,index=-1) {
    const {calc,g}=this;
    const current=g.relations[index];
    if (current) kind=current.kind;
    else if (g.relations.length>=maxRelations) throw Error('This graph already has 12 equations.');
    const [name,keys]=relationTypes[kind];
    calc.trace=calc.marker=null;
    calc.render();
    const host=dialog(name,`<form data-panel="equation" data-kind="${kind}">
      ${fields(kind,current?.args,calc.settings)}
      <div class="row">${current?'<button type="button" class="link" id="eq-delete">Delete</button>':''}
        <button type="button" class="secondary" data-action="cancel">Cancel</button>
        <button type="submit" class="primary">Graph</button></div>
      </form>`,async(data,form)=>{
      const args=Object.fromEntries(keys.split(' ').map(key=>[key,data.get(key).trim()]));
      if (Object.values(args).some(value=>!value)) throw Error('Fill in each part of the equation.');
      const row={kind,args};
      await this.evaluate(row);
      if (!form.isConnected || g!==this.g) return;
      g.relation=current?index:g.relations.length;
      g.relationStart=0;
      g.relationStep=1;
      g.relations[g.relation]=row;
      g.entry=false;
      close();
      await calc.touch();
      calc.render();
    });
    const inputs=[...host.querySelectorAll('input')];
    const arrow=(key,el)=>{
      if (!['ArrowLeft','ArrowRight'].includes(key)||!inputs.includes(el)) return false;
      const dir=key==='ArrowRight'?1:-1;
      if (dir===1?el.selectionEnd<el.value.length:el.selectionStart>0) return false;
      const next=inputs[inputs.indexOf(el)+dir];
      if (!next) return false;
      next.focus();
      next.select();
      return true;
    };
    for (const el of inputs) {
      el.onkeydown=e=>{if (!e.shiftKey&&arrow(e.key,el)) e.preventDefault();};
    }
    $('dialog').panelKey=(key,shift,ctrl,el)=>!shift&&arrow(key,el);
    inputs[0].select();
    if (current) $('eq-delete').onclick=()=>this.remove(index);
  }
  remove(index) {
    const {calc,g}=this;
    dialog('Delete Equation',`<form><p>Delete this ${relationTypes[g.relations[index].kind][0].toLowerCase()}?</p>
      <div class="row"><button type="button" data-action="cancel">Cancel</button>
      <button type="submit" class="danger">Delete</button></div></form>`,async()=>{
      g.relations.splice(index,1);
      g.relation=g.relations.length-1;
      g.relationStart=0;
      g.relationStep=1;
      g.entry=!g.relations.length && !g.functions.some(Boolean);
      calc.trace=calc.marker=null;
      close();
      await calc.touch();
      calc.render();
    });
  }

  async table(node,cmd) {
    const {calc,g}=this;
    let row;
    try { row=await this.evaluate(this.active); }
    catch (error) { node.textContent=error.message;return; }
    if (!node.isConnected || g!==this.g) return;
    const plot=$('plot');
    const aspect=plot?.clientWidth ? plot.clientHeight/plot.clientWidth/(g.split?2:1) : 213/320;
    const frame={...g,height:g.height||g.width*aspect};
    const {rows,start,stride,count}=coordinateRows(row,g,frame);
    if (cmd) {
      if (cmd.startsWith('step-')) {
        g.relationStep=clamp(Math.floor(stride*(cmd==='step-up'?2:.5)),1,Math.min(512,count-1));
      } else {
        const next=cmd==='prev'?Math.max(0,start-5*stride):start+5*stride;
        if (next<count) g.relationStart=next;
      }
      calc.touch();
      calc.render();
      return;
    }
    const parameter=row.points?(row.kind==='polar'?'θ':'t'):'#';
    const digits=g.split&&plot?4:7;
    node.innerHTML=`<table class="coord-table"><thead><tr><th>${parameter}</th><th>x</th><th>y</th></tr></thead>
      <tbody>${rows.map(r=>`<tr>${r.map(v=>`<td title="${format(v,12)}">${format(v,digits)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  traceText(graph,row,position) {
    if (!row || row.error) return row?.error??'No equation selected.';
    const {j,point}=relationPoint(relationPoints(row,graph),position);
    const show=n=>format(n,6);
    const {kind,values}=row;
    const t=row.points?(kind==='polar'?'θ':'t')+' = '+show(values.from+j*values.step)+'   ':'';
    return t+(point?'x = '+show(point[0])+'   y = '+show(point[1]):'undef');
  }
  attach(plot,rows,graph) {
    const {calc,g}=this;
    plot.position=(index,x,y,aspect)=>{
      const row=rows[index];
      if (!row||row.error) return Math.round(320*x);
      return nearestPosition(relationPoints(row,graph),graph,x,y,aspect);
    };
    if (calc.graphs.selection || calc.trace!==null) return;
    const bounds=plot.getBoundingClientRect();
    if (!bounds.width||!bounds.height) return;
    plot.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0 || calc.popup || e.target.closest('text')) return;
      const group=e.target.closest('[data-equation]'),index=group?+group.dataset.equation:-1;
      const row=g.relations[index], evaluated=rows[index];
      if (row && evaluated?.points) return;
      const origin={x:e.clientX,y:e.clientY}, svg=plot.querySelector('svg');
      const selected=group??svg;
      let moving=false;
      function end() {
        plot.onpointermove=plot.onpointerup=plot.onlostpointercapture=null;
        selected.style.transform='';
      }
      plot.onpointermove=event=>{
        const dx=event.clientX-origin.x,dy=event.clientY-origin.y;
        if (!moving && Math.hypot(dx,dy)<4) return;
        if (!moving) {
          moving=true;
          plot.setPointerCapture(e.pointerId);
        }
        if (group) group.style.transform=`translate(${dx*svg.viewBox.baseVal.width/bounds.width}px,${dy*svg.viewBox.baseVal.height/bounds.height}px)`;
        else svg.style.transform=`translate(${dx}px,${dy}px)`;
      };
      plot.onlostpointercapture=end;
      plot.onpointerup=event=>{
        end();
        if (!moving || !plot.isConnected) return;
        // Consume the synthetic click that follows this pointer gesture.
        plot.addEventListener('click',e=>e.stopPropagation(),{once:true,capture:true});
        const dx=(event.clientX-origin.x)*graph.width/bounds.width;
        const dy=-(event.clientY-origin.y)*graph.height/bounds.height;
        if (row) {
          const updated=translateRelation(row,evaluated.values,dx,dy);
          if (!updated) {
            notice('Edit the equation to change a variable or formula.',true);
            return;
          }
          g.relations[index]=updated;
          g.relation=index;
        } else {
          g.cx=clamp(g.cx-dx,-1e10,1e10);
          g.cy=clamp(g.cy-dy,-1e10,1e10);
        }
        calc.marker=null;
        calc.touch();
        calc.render();
      };
    };
  }
}
