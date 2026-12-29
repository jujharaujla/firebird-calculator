import { $, dialog, close } from './ui.js';
import {clamp} from './workspace.js';
import {tools,resolve,construct,removeItem,dragPoint,distance,measurement,closed,straight,vertices} from './constructions.js';
import {curveModel} from './geometry-curves.js';
import {geometrySVG,scene} from './geometry-view.js';

const menu=(title,rows)=>({title,rows});
const choices=(...names)=>names.map(key=>[tools[key][0],'geo:tool:'+key]);
const isEnter=key=>['Enter','Return','select'].includes(key);
const lineTools=['parallel','perpendicular','intersect'];
const measures=['distance','area','radius','slope'];
const inputs={
  ellipse:['First focus','Second focus','Point on ellipse'],hyperbola:['First focus','Second focus','Point on curve'],
  parabola:['Focus','Vertex or directrix'],conic:['First point','Second point','Third point','Fourth point','Fifth point'],
  arc:['Start','Intermediate point','End'],on:['Select a line or circle'],tangent:['Select a circle'],
  directed:['First ray','Vertex','Second ray'],symmetry:['Point','Center'],compass:['First point','Second point','Center'],
  transfer:['First point','Second point','Start','Direction'],locus:['Traced point','Point on object'],
  hide:['Select object'],attributes:['Select object'],label:['Choose a point'],
  circle:['Center','Point on circle'],rectangle:['First corner','Second corner','Height'],
  intersect:['First object','Point on line','Second object','Point on line'],
  regular:['Center','First vertex'],rotate:['Point','Center'],dilate:['Point','Center'],
  reflect:['Point','First point on mirror','Second point on mirror'],
  angle:['First ray','Vertex','Second ray'],angleBisector:['First ray','Vertex','Second ray'],
  translate:['Point','Vector tail','Vector tip'],parallel:['First point','Second point','Through point'],
  perpendicular:['First point','Second point','Through point'],
};
const buttons=`<div class="row"><button type="submit" class="primary">OK</button>
  <button type="button" data-action="cancel">Cancel</button></div>`;
const logical=n=>Math.round(n*100)/100;
const at=(event,svg)=>{
  const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  // The hardware cursor addresses one logical LCD pixel at a time. Keep
  // those units when CSS scales the display or moves it beside the keypad.
  return [Math.round(clamp(p.x,1,319)),Math.round(clamp(p.y,1,211))];
};
const closest=(points,p,g)=>{
  let best=7,index=-1;
  points.forEach((q,i)=>{
    if (!q||g.points[i].hidden) return;
    const d=distance(p,q);
    if (d<best) {best=d;index=i;}
  });
  return index;
};
const pointFor=(pick,points)=>Number.isInteger(pick)?points[pick]:pick;
const objectsAt=(target,p,g)=>{
  const id=target.closest('[data-point]')?.dataset.point;
  const object=target.closest('[data-object]')?.dataset.object;
  if (id!=null) return {point:+id};
  if (object!=null) return {object:+object};
  const resolved=resolve(g);
  const i=closest(resolved,p,g);
  if (i>=0) return {point:i};
  // A transparent polygon can still be selected by tapping its interior.
  for (let id=g.objects.length-1;id>=0;id--) {
    const obj=g.objects[id],v=vertices(obj,resolved);
    if (!v.length||obj.hidden) continue;
    if (obj.type==='ellipse'||obj.type==='conic') {
      const m=curveModel(obj.type,v);
      if (m?.kind==='ellipse') {
        const x=p[0]-m.center[0],y=p[1]-m.center[1];
        if (((x*m.u[0]+y*m.u[1])/m.a)**2+((x*m.v[0]+y*m.v[1])/m.b)**2<=1) return {object:id};
      }
    }
    if (!closed(obj.type)) continue;
    if (obj.type==='circle') {
      if (distance(v[0],p)<=distance(...v)) return {object:id};
      continue;
    }
    let inside=false;
    for (let j=0,k=v.length-1;j<v.length;k=j++) {
      const a=v[j],b=v[k];
      if ((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
    }
    if (inside) return {object:id};
  }
  return null;
};

export class Geometry {
  constructor(calc) { this.calc=calc;this.reset(); }
  get g() {return this.calc.doc.geometry;}
  reset() {
    this.tool=null;this.picks=[];this.amount=0;this.options={};
    this.selected=null;this.tracePoint=null;this.trace=[];
    this.cursor=[160,106];this.showCursor=false;
    this.history=[];this.grab=false;
  }
  menu(kind) {
    const {g}=this;
    if (kind==='menu'&&!g.canvas) return menu('Measurements',[
      ['Geometry View','geo:canvas'],['Shapes','menu:type'],['Clear measurements','clear-entry'],['Document Settings…','settings'],
    ]);
    if (kind==='menu') return menu('Graphs & Geometry',[
      ['Actions','menu:geoActions'],['View','menu:geoView'],['Trace','menu:geoTrace'],
      ['Points & Lines','menu:geoPoints'],['Shapes','menu:geoShapes'],['Measurement','menu:geoMeasure'],
      ['Construction','menu:geoBuild'],['Transformation','menu:geoTransform'],['Settings…','settings'],
    ]);
    if (kind==='geoActions') return menu('Actions',[
      ['Pointer','geo:stop'],['Select','geo:select'],...choices('hide','attributes'),
      ['Undo','geo:undo',null,!this.history.length],['Delete All…','geo:clear'],...choices('label'),
      ['Measurements','geo:formulas'],['Delete','geo:delete',null,!this.selected],
    ]);
    if (kind==='geoView') return menu('View',[
      [g.grid?'Hide Grid':'Show Grid','geo:grid'],[g.labels?'Hide Labels':'Show Labels','geo:labels'],
      ['Scale…','geo:scale'],['Measurements','geo:formulas'],[g.showScale?'Hide Scale':'Show Scale','geo:showScale'],
    ]);
    if (kind==='geoTrace') return menu('Trace',[
      ['Geometry Trace','geo:tool:trace'],['Erase Trace','geo:erase'],['Stop Trace','geo:endTrace'],
    ]);
    if (kind==='geoPoints') return menu('Points & Lines',[
      ...choices('point','on'),['Intersection Point(s)','geo:tool:intersect'],...choices('line','segment','ray','tangent','vector','arc'),
    ]);
    if (kind==='geoShapes') return menu('Shapes',choices('circle','triangle','rectangle','polygon','regular','ellipse','parabola','hyperbola','conic'));
    if (kind==='geoMeasure') return menu('Measurement',[
      ...choices('distance','area','slope','angle','directed','radius'),['Measurements…','geo:formulas'],
    ]);
    if (kind==='geoBuild') return menu('Construction',choices('perpendicular','parallel','bisector','angleBisector','midpoint','locus','compass','transfer'));
    if (kind==='geoTransform') return menu('Transformation',choices('symmetry','reflect','translate','rotate','dilate'));
  }
  remember() {
    this.history.push(structuredClone(this.g));
    if (this.history.length>25) this.history.shift();
  }
  save() {this.calc.touch();this.calc.render();}
  stop() {this.tool=null;this.picks=[];this.options={};this.showCursor=false;this.grab=false;}
  undo() {
    this.stop();
    const previous=this.history.pop();
    if (previous) this.calc.doc.geometry=previous;
    this.selected=null;
    this.tracePoint=null;this.trace=[];
    this.save();
  }
  changeMode(canvas) {
    this.stop();this.selected=null;
    this.g.canvas=canvas;
    this.calc.cursor=this.g.input.length;
    this.save();
  }
  clear() {
    this.calc.render();
    dialog('Clear All',`<form><p>Clear all constructions on this page?</p>${buttons}</form>`,()=>{
      this.remember();
      this.g.points=[];this.g.objects=[];
      this.stop();this.selected=null;this.tracePoint=null;this.trace=[];
      close();this.save();
    });
  }
  remove() {
    if (!this.selected) return;
    this.remember();
    this.calc.doc.geometry=removeItem(this.g,this.selected);
    this.stop();this.selected=null;
    this.tracePoint=null;this.trace=[];this.save();
  }
  number(tool) {
    const s=this.calc.settings;
    const angle=s.degrees?90:s.gradians?100:Math.PI/2;
    const [title,label,min,max,initial]={
      regular:['Regular Polygon','Sides',3,24,5],scale:['Geometry Scale','Pixels per cm',8,96,this.g.scale],
      rotate:['Rotation',s.degrees?'Degrees':s.gradians?'Gradians':'Radians',-3600,3600,angle],dilate:['Dilation','Scale factor',-100,100,2],
    }[tool];
    this.calc.render();
    dialog(title,`<form class="panel-form" data-panel="geo-value">
      <label>${label}<input name="amount" required type="number" min="${min}" max="${max}" step="${tool==='regular'?'1':'any'}" value="${initial}"></label>${buttons}</form>`,
    data=>{
      const n=+data.get('amount');
      if (!Number.isFinite(n)||n<min||n>max||tool==='regular'&&!Number.isInteger(n)||tool==='dilate'&&!n) throw Error('Check this value.');
      close();
      if (tool==='scale') {this.remember();this.g.scale=n;return this.save();}
      this.start(tool,tool==='rotate'?n*(Math.PI/2)/angle:n);
    });
  }
  attributes(item,point) {
    const list=(key,title,names,active)=>`<label>${title}<select name="${key}">${names.map((name,i)=>
      `<option value="${i}" ${i===active?'selected':''}>${name}</option>`).join('')}</select></label>`;
    this.calc.render();
    dialog('Attributes',`<form class="panel-form" data-panel="geo-attributes">
      ${list('color','Color',['Blue','Black','Red','Green','Purple','Orange'],item.color??(point?1:0))}
      ${list('width',point?'Point size':'Line weight',['Thin','Medium','Thick'],(item.width??2)-1)}
      ${point?'':list('dashed','Line style',['Solid','Dashed'],+!!item.dashed)}
      ${buttons}</form>`,data=>{
        this.remember();
        item.color=+data.get('color');item.width=+data.get('width')+1;
        if (!point) item.dashed=data.get('dashed')==='1';
        this.selected=null;close();this.save();
      });
  }
  label() {
    const point=this.g.points[this.selected?.point];
    if (!point) return;
    this.calc.render();
    dialog('Label Point',`<form class="panel-form"><label>Label<input name="name" value="${point.name}" maxlength="6" autocomplete="off"></label>${buttons}</form>`,
      data=>{
        const name=data.get('name').trim();
        if (name&&!/^[a-z][a-z0-9]{0,5}$/i.test(name)) throw Error('Begin with a letter. Use up to six letters or digits.');
        this.remember();point.name=name;close();this.save();
      });
  }
  command(text) {
    const [cmd,arg]=text.split(':');
    if (cmd==='canvas'||cmd==='formulas') return this.changeMode(cmd==='canvas');
    if (cmd==='scale') return this.number('scale');
    if (cmd==='label') return this.label();
    if (cmd==='tool') {
      if (['rotate','dilate','regular'].includes(arg)) return this.number(arg);
      return this.start(arg);
    }
    if (cmd==='clear') return this.clear();
    if (cmd==='undo') return this.undo();
    if (cmd==='delete') return this.remove();
    if (cmd==='select') {this.stop();this.showCursor=true;}
    if (cmd==='stop') {this.stop();this.selected=null;}
    if (cmd==='erase') this.trace=[];
    if (cmd==='endTrace') this.tracePoint=null;
    if (['labels','grid','showScale'].includes(cmd)) {this.remember();this.g[cmd]=!this.g[cmd];}
    this.save();
  }
  start(tool,amount=0) {
    this.stop();this.tool=tool;this.amount=amount;
    this.selected=null;this.showCursor=true;this.calc.render();
  }
  html() {
    if (!this.g.canvas) return this.calc.toolHTML();
    const {tool,picks}=this;
    const step=inputs[tool]?.[picks.length]??(tool==='polygon'&&picks.length>=3?'Click first point to close':
      tool==='distance'&&picks.length?'Second point':measures.includes(tool)?'Select object':'');
    const label=tool?tools[tool][0]+(step?' · '+step:''):this.grab?'Grab':this.tracePoint!=null?'Geometry Trace':'';
    return `<div class="geo-view"><div id="geometry">${geometrySVG(this.g,this.calc.settings,this)}</div>
      ${label?`<button class="geo-tool" data-cmd="geo:${!tool&&this.tracePoint!=null?'endTrace':'stop'}">${label} ×</button>`:''}
      </div>`;
  }
  measure(index,kind) {
    const obj=this.g.objects[index];
    if (!obj||kind==='slope'&&!straight(obj.type)||
        kind!=='slope'&&!Number.isFinite(measurement(obj,resolve(this.g),kind,this.g.scale)))
      throw Error('Choose a compatible object.');
    this.remember();
    obj.measures=obj.measures.includes(kind)?obj.measures.filter(k=>k!==kind):[...obj.measures,kind];
    this.stop();this.selected={object:index};this.save();
  }
  finish(tool=this.tool,added=1) {
    const count=this.g.objects.length;
    let next;
    try { next=construct(this.g,tool,this.picks,this.amount,this.options); }
    catch (e) {this.picks.splice(-added);throw e;}
    if (this.tool==='distance') next.objects[count].measures=['distance'];
    this.remember();
    this.calc.doc.geometry=next;
    this.selected=next.objects.length>count?{object:count}:{point:next.points.length-1};
    this.stop();this.save();
  }
  pick(p,selected) {
    const {tool,g,picks}=this;
    this.cursor=p;
    if (!tool) {
      this.selected=selected;this.grab=false;return this.calc.render();
    }
    const index=selected?.object;
    const obj=g.objects[index];
    if (tool==='label'||tool==='hide'||tool==='attributes') {
      const item=obj||g.points[selected?.point];
      if (!item||tool==='label'&&obj) throw Error(tool==='label'?'Choose a point.':'Choose a point or object.');
      this.selected=selected;this.stop();
      if (tool==='label') return this.label();
      if (tool==='attributes') return this.attributes(item,!obj);
      this.remember();item.hidden=!item.hidden;this.selected=null;
      return this.save();
    }
    if (tool==='on'||tool==='tangent') {
      const source=obj||g.objects.find(o=>o.type==='circle'&&o.ids[1]===selected?.point);
      this.options={source};this.picks=[p];
      return this.finish();
    }
    if (tool==='parabola'&&picks.length===1&&obj&&straight(obj.type)) {
      this.options.source=obj;picks.push(obj.ids[0]);
      try {return this.finish();} finally {delete this.options.source;}
    }
    if (tool==='locus') {
      if (selected?.point==null) throw Error('Choose a point.');
      picks.push(selected.point);
      if (picks.length===2) return this.finish();
      return this.calc.render();
    }
    if (tool==='trace') {
      if (selected?.point==null) throw Error('Choose a point to trace.');
      this.tracePoint=selected.point;
      this.trace=[resolve(g)[selected.point]];
      this.stop();return this.calc.render();
    }
    if (measures.includes(tool)) {
      if (obj) return this.measure(index,tool);
      if (tool==='distance'&&selected?.point!=null) {
        if (!picks.length) {this.picks=[selected.point];return this.calc.render();}
        this.picks.push(selected.point);
        return this.finish('segment');
      }
      throw Error('Select a figure or segment.');
    }
    if ((tool==='midpoint'||tool==='bisector')&&obj?.type==='segment'&&!picks.length) {
      this.picks=obj.ids.slice();return this.finish(tool,2);
    }
    if (['compass','transfer'].includes(tool)&&obj?.type==='segment'&&!picks.length) {
      this.picks=obj.ids.slice();return this.calc.render();
    }
    if (lineTools.includes(tool)&&obj&&(straight(obj.type)||tool==='intersect'&&obj.type==='circle')&&(!picks.length||tool==='intersect'&&picks.length===2)) {
      this.options[picks.length?'second':'first']=obj.type;
      this.picks.push(...obj.ids);
      if (tools[tool][1]===picks.length) return this.finish(tool,2);
    } else {
      const points=resolve(g),id=selected?.point??closest(points,p,g);
      const value=id>=0?id:p;
      const duplicate=picks.findIndex(pick=>distance(pointFor(pick,points),pointFor(value,points))<6);
      if (duplicate>=0) {
        if (tool==='polygon' && !duplicate && picks.length>=3) return this.finish();
        throw Error('Choose a different point.');
      }
      if (picks.length>=24) throw Error('Close the polygon at its first point.');
      picks.push(value);
    }
    if (tools[tool][1]===picks.length) return this.finish();
    this.calc.render();
  }
  click(event,board) {
    if (!board.isConnected) return;
    if (event.target.closest('[data-scale]')) return this.number('scale');
    const p=at(event,board.querySelector('svg'));
    this.showCursor=false;
    // Capture keeps a drag on the board, but retargets some browsers'
    // tap events. Recover the precise SVG path for a stationary tap.
    const node=event.target===board?document.elementFromPoint(event.clientX,event.clientY):event.target;
    return this.pick(p,objectsAt(board.contains(node)?node:board,p,this.g));
  }
  updateTrace() {
    if (this.tracePoint==null) return;
    const p=resolve(this.g)[this.tracePoint];
    if (p&&(!this.trace.length||distance(this.trace.at(-1),p)>1)) this.trace.push(p);
    if (this.trace.length>500) this.trace.shift();
  }
  key(k,ctrl,shift) {
    if (!this.g.canvas) {
      if (k==='Escape') {this.changeMode(true);return true;}
      return false;
    }
    if (ctrl&&['z','Escape'].includes(k)) {this.undo();return true;}
    if (ctrl&&k==='Backspace') {this.clear();return true;}
    if (ctrl&&isEnter(k)&&this.selected) {
      const id=this.selected.point;
      if (id==null || !['free','corner','on'].includes(this.g.points[id].kind)) return true;
      if (!this.grab) this.remember();
      this.grab=!this.grab;
      this.calc.render();return true;
    }
    if (ctrl) return false;
    if (k==='Escape'&&(this.tool||this.selected||this.showCursor||this.tracePoint!=null)) {
      if (!this.tool) this.tracePoint=null;
      this.stop();this.selected=null;this.calc.render();return true;
    }
    if (k==='Backspace') {
      if (this.tool) {
        if (this.tool==='intersect'&&this.picks.length===2&&this.options.first) this.picks.length=0;
        else this.picks.pop();
        if (!this.picks.length) this.options={};
        this.calc.render();
      }
      else this.remove();
      return true;
    }
    if (k==='Tab') {
      const n=this.g.points.length,m=this.g.objects.length;
      if (!n) return true;
      this.grab=false;
      const i=this.selected?.point??(this.selected?.object!=null?n+this.selected.object:shift?0:-1);
      const next=(i+(shift?-1:1)+n+m)%(n+m);
      this.selected=next<n?{point:next}:{object:next-n};
      if (next<n) this.cursor=resolve(this.g)[next]??this.cursor;
      this.showCursor=false;this.calc.render();return true;
    }
    if (k.startsWith('Arrow')) {
      const inc=shift?1:4;
      const at=this.grab?resolve(this.g)[this.selected.point]:this.cursor;
      if (!at) return true;
      const x=at[0]+(k==='ArrowLeft'?-inc:k==='ArrowRight'?inc:0);
      const y=at[1]+(k==='ArrowUp'?-inc:k==='ArrowDown'?inc:0);
      this.cursor=[clamp(x,1,319),clamp(y,1,211)];
      if (this.grab) {
        dragPoint(this.g,this.selected.point,this.cursor);this.updateTrace();this.calc.touch();
      } else {
        const id=closest(resolve(this.g),this.cursor,this.g);
        this.selected=id>=0?{point:id}:null;
        this.showCursor=true;
      }
      this.calc.render();return true;
    }
    if (isEnter(k)) {
      if (this.grab) {this.grab=false;this.save();return true;}
      if (!this.tool && !this.selected && !this.showCursor) {this.calc.openMenu('menu');return true;}
      this.pick(this.cursor,this.selected);return true;
    }
    if (k.length===1&&/^[a-z]$/i.test(k)&&this.selected?.point!=null) {
      this.remember();this.g.points[this.selected.point].name=shift?k.toUpperCase():k;this.save();return true;
    }
    return false;
  }
  attach() {
    const board=$('geometry'),{calc,g}=this;
    if (!board||calc.popup) return;
    const svg=board.querySelector('svg');
    const paint=()=>{svg.innerHTML=scene(g,calc.settings,this);};
    let drag=null;
    board.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0 || this.tool || e.target.closest('[data-scale]')) return;
      const p=at(e,svg),hit=objectsAt(e.target,p,g);
      if (!hit) return;
      const ids=hit.point!=null?[hit.point]:g.objects[hit.object].ids.filter(i=>g.points[i].kind==='free');
      if (!ids.length || hit.point!=null&&!['free','corner','on'].includes(g.points[hit.point].kind)) return;
      const points=resolve(g);
      drag={p,hit,id:e.pointerId,origins:ids.map(i=>[i,points[i]]),started:false};
      board.setPointerCapture(e.pointerId);
    };
    board.onpointermove=e=>{
      if (!drag) {
        if (this.tool&&(this.picks.length||this.showCursor)) {
          this.cursor=at(e,svg);this.showCursor=false;paint();
        }
        return;
      }
      if (drag.id!==e.pointerId) return;
      const p=at(e,svg);
      if (!drag.started) {
        if (distance(p,drag.p)<2) return;
        this.remember();drag.started=true;this.selected=drag.hit;
        this.grab=false;this.showCursor=false;
      }
      for (const [i,origin] of drag.origins) {
        dragPoint(g,i,origin.map((v,k)=>logical(clamp(v+p[k]-drag.p[k],-5000,5000))));
      }
      this.updateTrace();paint();
    };
    const end=event=>{
      if (!drag||event.pointerId!==drag.id) return;
      const moved=drag.started;
      drag=null;
      if (!moved) return;
      if (event.type==='pointercancel') {this.undo();return;}
      board.addEventListener('click',event=>event.stopPropagation(),{capture:true,once:true});
      this.save();
    };
    board.onpointerup=end;board.onpointercancel=end;board.onlostpointercapture=end;
  }
}
