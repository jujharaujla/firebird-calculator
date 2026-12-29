// Geometric constructions keep references to earlier points. Resolve them in
// order on every edit. No executable expressions or SVG enter a workspace.
import {curved,curveMeasure,curveModel} from './geometry-curves.js';
export const maxPoints=100,maxObjects=60;
export const blankGeometry=()=>({type:0,input:'',canvas:true,scale:32,showScale:true,labels:false,grid:false,points:[],objects:[]});
export const tools={
  point:['Point',1],line:['Line',2],segment:['Segment',2],ray:['Ray',2],vector:['Vector',2],
  circle:['Circle',2],triangle:['Triangle',3],rectangle:['Rectangle',3],polygon:['Polygon',0],regular:['Regular Polygon',2],
  ellipse:['Ellipse',3],parabola:['Parabola',2],hyperbola:['Hyperbola',3],conic:['Conic by Five Points',5],
  arc:['Circle Arc',3],on:['Point On',1],tangent:['Tangent',1],directed:['Directed Angle',3],
  symmetry:['Symmetry',2],compass:['Compass',3],label:['Text',1],hide:['Hide/Show',1],attributes:['Attributes',1],
  locus:['Locus',2],transfer:['Measurement Transfer',4],
  midpoint:['Midpoint',2],intersect:['Intersection',4],parallel:['Parallel',3],perpendicular:['Perpendicular',3],
  bisector:['Perpendicular Bisector',2],angleBisector:['Angle Bisector',3],angle:['Angle',3],
  reflect:['Reflection',3],rotate:['Rotation',2],translate:['Translation',3],dilate:['Dilation',2],
  distance:['Length',0],area:['Area',0],slope:['Slope',0],radius:['Radius',0],trace:['Geometry Trace',1],
};
const dependencies={midpoint:2,intersect:4,parallel:3,perpendicular:3,angleBisector:3,on:2,
  reflect:3,rotate:2,translate:3,dilate:2,corner:2,vertex:3,symmetry:2,transfer:4};
const validTypes=new Set(['line','segment','ray','vector','circle','triangle','rectangle','polygon','regular',
  'angle','directed','arc','ellipse','parabola','hyperbola','conic','locus']);
const measures=new Set(['distance','area','slope','angle','directed','radius']);
const constraintTypes=new Set(['line','segment','vector','ray','circle']);
export const colors=['#082acd','#121212','#ac1523','#147233','#711491','#ad5701'];
export const closed=type=>['circle','triangle','polygon','rectangle','regular'].includes(type);
export const straight=type=>['line','segment','ray','vector'].includes(type);
export const bounded=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
const validRefs=(ids,n)=>Array.isArray(ids)&&ids.length<=24&&ids.every(i=>Number.isInteger(i)&&i>=0&&i<n);
export function readGeometry(raw) {
  const g=blankGeometry();
  if (!raw) return g;
  if (typeof raw.input==='string') g.input=raw.input.slice(0,240);
  g.type=Number.isInteger(raw.type)&&bounded(raw.type,0,4)?raw.type:0;
  g.canvas=typeof raw.canvas==='boolean'?raw.canvas:!g.input;
  if (bounded(raw.scale,8,96)) g.scale=raw.scale;
  g.showScale=raw.showScale!==false;
  g.labels=raw.labels===true;
  g.grid=raw.grid===true;
  if (!Array.isArray(raw.points)||!Array.isArray(raw.objects)) return g;
  for (const p of raw.points.slice(0,maxPoints)) {
    // Do not shift a later reference onto a different point.
    if (!p||typeof p!=='object') break;
    const name=typeof p.name==='string'&&/^[A-Za-z][A-Za-z0-9]{0,5}$/.test(p.name)?p.name:'';
    if (p.kind==='free'&&bounded(p.x,-5000,5000)&&bounded(p.y,-5000,5000)) {
      g.points.push({kind:'free',x:p.x,y:p.y,name});
    } else if (typeof p.kind==='string'&&Object.hasOwn(dependencies,p.kind)&&validRefs(p.ids,g.points.length)
        && p.ids.length===dependencies[p.kind] && bounded(p.amount,-5000,5000)) {
      const point={kind:p.kind,ids:p.ids.slice(),amount:p.amount,name};
      if (p.kind==='on'||p.kind==='intersect') point.first=constraintTypes.has(p.first)?p.first:'line';
      if (p.kind==='intersect') point.second=constraintTypes.has(p.second)?p.second:'line';
      g.points.push(point);
    } else break;
    readStyle(p,g.points.at(-1));
  }
  for (const item of raw.objects.slice(0,maxObjects)) {
    if (!item||!validTypes.has(item.type)||!validRefs(item.ids,g.points.length)) continue;
    const {type,ids}=item,count=type==='rectangle'?4:tools[type][1];
    if (count?ids.length!==count:ids.length<3) continue;
    if (type==='locus'&&(g.points[ids[1]].kind!=='on'||g.objects.filter(o=>o.type==='locus').length>=4)) continue;
    const values=Array.isArray(item.measures)?[...new Set(item.measures.filter(key=>measures.has(key)))]:[];
    const shape={type,ids:ids.slice(),measures:values};
    readStyle(item,shape);
    if (type==='regular') shape.n=Number.isInteger(item.n)&&bounded(item.n,3,24)?item.n:5;
    g.objects.push(shape);
  }
  return g;
}

function readStyle(raw,item) {
  if (raw.hidden===true) item.hidden=true;
  if (raw.dashed===true) item.dashed=true;
  if (Number.isInteger(raw.color)&&colors[raw.color]) item.color=raw.color;
  if (Number.isInteger(raw.width)&&bounded(raw.width,1,3)) item.width=raw.width;
}

export const add=([x,y],[a,b])=>[x+a,y+b];
export const sub=([x,y],[a,b])=>[x-a,y-b];
const mul=([x,y],t)=>[t*x,t*y];
export const distance=(p,q)=>Math.hypot(...sub(p,q));
const size=v=>Math.hypot(...v);
const unit=v=>size(v)<1e-8?[0,0]:mul(v,1/size(v));
const normal=([x,y])=>[-y,x];
const dot=([x,y],[u,v])=>x*u+y*v;
const cross=([x,y],[u,v])=>x*v-y*u;
const rotate=([x,y],a)=>[x*Math.cos(a)+y*Math.sin(a),y*Math.cos(a)-x*Math.sin(a)];
const validPoint=p=>p?.length===2&&p.every(v=>bounded(v,-1e7,1e7));

const limited=(type,t)=>type==='line'||t>=-1e-8&&(type==='ray'||t<=1+1e-8);
function crossing(a,b,c,d,first='line',second='line',side=1) {
  if (first==='circle'&&second!=='circle') return crossing(c,d,a,b,second,first,side);
  const v=sub(b,a),delta=sub(c,a),other=sub(d,c),r=size(other);
  if (size(v)<1e-7||r<1e-7) return null;
  if (first==='circle') {
    const dist=size(delta),radius=size(v);
    if (dist<1e-7) return null;
    const at=(dist*dist+radius*radius-r*r)/(2*dist),height=radius*radius-at*at;
    if (height<-1e-7) return null;
    const u=unit(delta);
    return add(add(a,mul(u,at)),mul(normal(u),Math.sqrt(Math.max(0,height))*side));
  }
  if (second==='circle') {
    const at=dot(delta,v)/dot(v,v),nearest=add(a,mul(v,at));
    const h2=r*r-distance(c,nearest)**2;
    if (h2<-1e-7) return null;
    const t=at+side*Math.sqrt(Math.max(h2,0))/size(v);
    return limited(first,t)?add(a,mul(v,t)):null;
  }
  const det=cross(v,other);
  if (Math.abs(det)<1e-7) return null;
  const t=cross(delta,other)/det,s=cross(delta,v)/det;
  return limited(first,t)&&limited(second,s)?add(a,mul(v,t)):null;
}
function projection(type,a,b,p) {
  const dir=sub(b,a),d=sub(p,a);
  if (size(dir)<1e-7) return NaN;
  if (type==='circle') return Math.atan2(d[1],d[0])-Math.atan2(dir[1],dir[0]);
  const t=dot(dir,d)/dot(dir,dir);
  return type==='line'?t:Math.max(0,type==='ray'?t:Math.min(1,t));
}
function derived({kind,amount,first,second},[a,b,c,d]) {
  const dir=sub(b,a);
  switch (kind) {
    case 'midpoint':return mul(add(a,b),.5);
    case 'intersect':return crossing(a,b,c,d,first,second,amount);
    case 'on':return size(dir)?add(a,first==='circle'?rotate(dir,-amount):mul(dir,amount)):null;
    case 'vertex': {
      const u=unit(sub(c,b));
      if (!size(u)) return null;
      return mul(add(a,add(b,mul(u,dot(sub(a,b),u)))),.5);
    }
    case 'symmetry':return sub(mul(b,2),a);
    case 'transfer':return distance(c,d)>1e-7?add(c,mul(unit(sub(d,c)),size(dir))):null;
    case 'translate':return add(a,sub(c,b));
    case 'rotate':return add(b,rotate(sub(a,b),amount));
    case 'dilate':return add(b,mul(sub(a,b),amount));
    case 'reflect': {
      const axis=unit(sub(c,b));
      if (!size(axis)) return null;
      return add(a,mul(sub(add(b,mul(axis,dot(sub(a,b),axis))),a),2));
    }
    case 'angleBisector': {
      const axis=unit(add(unit(sub(a,b)),unit(sub(c,b))));
      return size(axis)?add(b,mul(axis,38)):null;
    }
    case 'parallel':return size(dir)?add(c,mul(unit(dir),38)):null;
    case 'perpendicular':return size(dir)?add(c,mul(unit(normal(dir)),38)):null;
    case 'corner':return size(dir)?add(b,mul(unit(normal(dir)),amount)):null;
  }
}
export function resolve(g,moving=-1,amount=0) {
  const points=[];
  for (const point of g.points) {
    const inputs=point.ids?.map(i=>points[i]);
    const p=point.kind==='free'?[point.x,point.y]:inputs.every(Boolean)?
      derived(points.length===moving?{...point,amount}:point,inputs):null;
    points.push(validPoint(p)?p:null);
  }
  return points;
}
export function locus(g,[target,moving]) {
  const driver=g.points[moving];
  if (driver?.kind!=='on') return [];
  const [a,b]=driver.ids.map(id=>resolve(g)[id]);
  if (!a||!b) return [];
  const type=driver.first,limit=600/Math.max(1,distance(a,b));
  const lo=type==='line'?-limit:0,hi=type==='circle'?Math.PI*2:type==='segment'||type==='vector'?1:limit;
  return Array.from({length:97},(_,i)=>resolve(g,moving,lo+(hi-lo)*i/96)[target]);
}

export function vertices(object,points) {
  const p=object.ids.map(i=>points[i]);
  if (!p.every(Boolean)) return [];
  if (object.type!=='regular') return p;
  const v=sub(p[1],p[0]);
  return Array.from({length:object.n},(_,i)=>add(p[0],rotate(v,2*Math.PI*i/object.n)));
}
export function measurement(obj,points,key,scale=32) {
  const v=vertices(obj,points);
  if (v.length<2) return NaN;
  const [a,b,c]=v,d=distance(a,b)/scale;
  if (key==='slope'&&straight(obj.type)) return (a[1]-b[1])/(b[0]-a[0]);
  if ((key==='angle'||key==='directed')&&c) {
    const p=sub(a,b),q=sub(c,b);
    if (!size(p)||!size(q)) return NaN;
    return key==='directed'?(2*Math.PI+Math.atan2(-cross(p,q),dot(p,q)))%(2*Math.PI):
      Math.atan2(Math.abs(cross(p,q)),dot(p,q));
  }
  if (curved(obj.type)) return curveMeasure(curveModel(obj.type,v),key,scale);
  if (obj.type==='circle') return key==='area'?Math.PI*d*d:key==='radius'?d:key==='distance'?2*Math.PI*d:NaN;
  if (!closed(obj.type)) return key==='distance'&&['segment','vector'].includes(obj.type)?d:NaN;
  if (key==='area') return Math.abs(v.reduce((s,x,i)=>s+cross(x,v[(i+1)%v.length]),0))/(2*scale*scale);
  if (key==='distance') return v.reduce((s,x,i)=>s+distance(x,v[(i+1)%v.length]),0)/scale;
  return NaN;
}
export function dragPoint(g,id,location) {
  const point=g.points[id];
  if (point.kind==='free') {
    point.x=location[0];point.y=location[1];return true;
  }
  if (point.kind==='on'||point.kind==='corner') {
    const points=resolve(g),[a,b]=point.ids.map(i=>points[i]);
    if (point.kind==='on') {
      if (!a||!b) return false;
      const t=projection(point.first,a,b,location);
      if (!bounded(t,-5000,5000)) return false;
      point.amount=t;return true;
    }
    if (a&&b) {point.amount=dot(sub(location,b),unit(normal(sub(b,a))));return true;}
  }
  return false;
}

export function construct(state,tool,picks,amount=0,options={}) {
  if (!Object.hasOwn(tools,tool)||picks.length>24||
      (tool==='polygon'?picks.length<3:tools[tool][1]!==picks.length)) throw Error('Check the number of points.');
  const g=structuredClone(state);
  const point=(kind,ids,amount=0)=>g.points.push({kind,ids,amount,name:''})-1;
  const addObject=(type,ids,measures=[])=>{
    const obj={type,ids,measures};
    if (type==='regular') {
      if (!Number.isInteger(amount)||!bounded(amount,3,24)) throw Error('Choose 3 to 24 sides.');
      obj.n=amount;
    }
    g.objects.push(obj);
  };
  const positions=resolve(g);
  const start=g.points.length;
  const ids=picks.map((p,i)=>{
    if (Number.isInteger(p)&&positions[p]) return p;
    if (!validPoint(p)) throw Error('Choose a point in the work area.');
    if (tool==='rectangle'&&i===2) return null;
    return g.points.push({kind:'free',x:p[0],y:p[1],name:''})-1;
  });
  if (tool!=='intersect'&&new Set(ids).size!==ids.length) throw Error('Choose different points.');
  const [a,b,c]=ids;
  const p=resolve(g);
  if (b!=null && distance(p[a],p[b])<.01) throw Error('Choose different points.');
  if (tool==='on'||tool==='tangent') {
    const {source}=options;
    if (!source||!constraintTypes.has(source.type)||tool==='tangent'&&source.type!=='circle')
      throw Error(tool==='on'?'Choose a line or circle.':'Choose a circle.');
    const [center,edge]=source.ids;
    const t=projection(source.type,p[center],p[edge],p[a]);
    if (!bounded(t,-5000,5000)) throw Error('Choose a different location.');
    // A new coordinate is only the position request, not a free point.
    if (a===start) g.points.pop();
    const on=point('on',source.ids.slice(),t);
    g.points[on].first=source.type;
    if (tool==='tangent') addObject('line',[on,point('perpendicular',[center,on,on])]);
  } else if (tool==='intersect') {
    const {first='line',second='line'}=options;
    let previous;
    for (const side of (first==='circle'||second==='circle'?[-1,1]:[1])) {
      const q=crossing(...ids.map(i=>p[i]),first,second,side);
      if (!q||previous&&distance(q,previous)<1e-6) continue;
      g.points.push({kind:'intersect',ids:ids.slice(),amount:side,name:'',first,second});
      previous=q;
    }
    if (!previous) throw Error('No intersection found.');
  } else if (tool==='parabola'&&options.source) {
    const v=point('vertex',[a,...options.source.ids]);
    if (distance(p[a],resolve(g)[v]??p[a])<.01) throw Error('Choose a focus off the line.');
    addObject('parabola',[a,v]);
  } else if (tool==='locus') {
    if (g.objects.filter(o=>o.type==='locus').length>=4) throw Error('Use a new page for additional loci.');
    const samples=locus(g,ids).filter(Boolean);
    if (!samples.length||!samples.some(p=>distance(p,samples[0])>.02)) throw Error('Choose a dependent point, then its moving point.');
    addObject('locus',ids);
  } else if (tool==='compass') {
    addObject('circle',[c,point('translate',[c,a,b])]);
  } else if (tool==='rectangle') {
    const last=p[c]??picks[2];
    const height=dot(sub(last,p[b]),unit(normal(sub(p[b],p[a]))));
    if (Math.abs(height)<.01) throw Error('Choose a third point off the base.');
    const corner=point('corner',[a,b],height);
    const fourth=point('translate',[a,b,corner]);
    addObject('rectangle',[a,b,corner,fourth]);
  } else if (tool==='bisector') {
    const center=point('midpoint',ids);
    addObject('line',[center,point('perpendicular',[a,b,center])]);
  } else if (tool==='parallel'||tool==='perpendicular') addObject('line',[c,point(tool,ids)]);
  else if (tool==='angleBisector') addObject('ray',[b,point(tool,ids)]);
  else if (Object.hasOwn(dependencies,tool)) point(tool,ids,amount);
  else if (tool==='angle'||tool==='directed') addObject(tool,ids,[tool]);
  else if (validTypes.has(tool)) addObject(tool,ids);
  else if (tool!=='point') throw Error('Choose an object.');
  if (curved(tool)&&tool!=='parabola'&&!curveModel(tool,ids.map(i=>p[i]))) throw Error('This curve is undefined.');
  if (g.points.length>maxPoints||g.objects.length>maxObjects) throw Error('Use a new Geometry page for more objects.');
  if (!resolve(g).slice(start).every(Boolean)) throw Error('This construction is undefined.');
  return g;
}

// Remove dependencies transitively while preserving references to retained
// points. An unrelated construction may share a vertex with the removed one.
export function removeItem(state,selected) {
  const g=structuredClone(state);
  if (selected.object!=null) {g.objects.splice(selected.object,1);return g;}
  const deleted=new Set([selected.point]),map=new Map(),kept=[];
  g.points.forEach((point,i)=>{
    if (deleted.has(i)||point.ids?.some(id=>deleted.has(id))) {deleted.add(i);return;}
    map.set(i,kept.length);
    if (point.ids) point.ids=point.ids.map(id=>map.get(id));
    kept.push(point);
  });
  g.points=kept;
  g.objects=g.objects.filter(obj=>!obj.ids.some(id=>deleted.has(id))).map(obj=>({...obj,ids:obj.ids.map(id=>map.get(id))}));
  return g;
}
