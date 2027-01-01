import {escape} from './ui.js';
import {format,clamp} from './workspace.js';
import {tools,closed,resolve,distance,vertices,measurement,sub,add,colors,locus} from './constructions.js';
import {curved,curveModel,curvePath} from './geometry-curves.js';

const round=x=>+x.toFixed(2);
const coords=p=>p.map(round).join(' ');
const blue='#082acd',red='#b71822';
const nameOf=i=>String.fromCharCode(65+i%26)+(i>=26?Math.floor(i/26):'');
const path=(d,fill='none')=>`<path d="${d}" fill="${fill}"/>`;
const label=(x,y,s,color='#111',anchor='middle')=>`<text x="${round(x)}" y="${round(y)}" fill="${color}" text-anchor="${anchor}" stroke="#fff" stroke-width="2.4" paint-order="stroke" font-size="12.6">${escape(s)}</text>`;
const poly=(points,close=false)=>'M'+points.map(coords).join('L')+(close?'Z':'');
const unit=(a,b)=>{
  const length=distance(a,b)||1;
  return sub(b,a).map(v=>v/length);
};
const along=(a,u,d)=>add(a,u.map(v=>v*d));
const left=([x,y])=>[-y,x];
const arrow=(a,u)=>path(poly([along(along(a,u,-7),left(u),3),a,along(along(a,u,-7),left(u),-3)]));

function shape(type,p) {
  const [a,b,c]=p;
  if (curved(type)) {
    const model=curveModel(type,p);
    return model?path(curvePath(model)):'';
  }
  if (type==='circle') return `<circle cx="${a[0]}" cy="${a[1]}" r="${round(distance(a,b))}"/>`;
  if (type==='angle'||type==='directed') {
    const start=along(b,unit(b,a),16),end=along(b,unit(b,c),16);
    const rotation=(a[0]-b[0])*(c[1]-b[1])-(a[1]-b[1])*(c[0]-b[0])>0?1:0;
    const directed=type==='directed';
    return path(poly([a,b,c]))+path(`M${coords(start)}A16 16 0 ${directed?rotation:0} ${directed?0:rotation} ${coords(end)}`)+
      (directed?arrow(end,left(unit(c,b))):'');
  }
  if (closed(type)) return path(poly(p,true));
  const u=unit(a,b);
  const extension=2*(Math.hypot(...a)+Math.hypot(...b)+400);
  const start=type==='line'?along(a,u,-extension):a;
  const end=['line','ray'].includes(type)?along(b,u,extension):b;
  return path(poly([start,end]))+(['vector','ray'].includes(type)?arrow(b,u):'');
}
function locusPath(g,ids) {
  let d='',previous=null;
  for (const p of locus(g,ids)) {
    if (p) d+=(previous&&distance(p,previous)<200?'L':'M')+coords(p);
    previous=p;
  }
  return d?path(d):'';
}
function caption(obj,key,points,g,settings) {
  const n=measurement(obj,points,key,g.scale);
  if (!Number.isFinite(n)) return 'undef';
  if (key==='angle'||key==='directed') {
    const val=settings.gradians?n*200/Math.PI:settings.degrees?n*180/Math.PI:n;
    return format(val,6)+(settings.gradians?'ᵍ':settings.degrees?'°':' rad');
  }
  if (key==='slope') return 'm = '+format(n,6);
  if (key==='area') return format(n,6)+' cm²';
  return (key==='radius'?'r = ':'')+format(n,6)+' cm';
}
function center(p,obj) {
  const [a,b,c]=p;
  if (obj.type==='angle'||obj.type==='directed') return add(b,unit(b,a).map((v,i)=>(v+unit(b,c)[i])*23));
  if (curved(obj.type)) return curveModel(obj.type,p)?.center??a;
  if (obj.type==='circle') return [a[0],a[1]+distance(a,b)*.45];
  const average=p.reduce((acc,q)=>add(acc,q),[0,0]).map(x=>x/p.length);
  return p.length===2?along(average,left(unit(a,b)),-11):average;
}
// A point and every measurement can move together. Lay out the labels in
// logical screen pixels on each redraw, including in Page Sorter previews.
function captions(points,g) {
  const {scale}=g;
  const edges=[];
  for (const obj of g.objects) {
    if (obj.hidden||obj.type==='locus'||curved(obj.type)) continue;
    const p=vertices(obj,points);
    if (!p.length) continue;
    if (obj.type==='circle') {
      const r=distance(...p),[x,y]=p[0];
      edges.push((a,b,w,h)=>{
        const dx=Math.abs(a-x),dy=Math.abs(b-y);
        return Math.hypot(dx+w,dy+h)>=r&&Math.hypot(Math.max(0,dx-w),Math.max(0,dy-h))<=r;
      });
      continue;
    }
    // A segment and a rectangle can be separated by a horizontal or
    // vertical axis or by an axis normal to the segment.
    for (let i=closed(obj.type)?0:1;i<p.length;i++) {
      const [x,y]=p.at(i-1),[s,t]=p[i];
      const dx=s-x,dy=t-y;
      edges.push((a,b,w,h)=>{
        if (obj.type!=='line'&&obj.type!=='ray'&&
          (a+w<Math.min(x,s)||a-w>Math.max(x,s)||b+h<Math.min(y,t)||b-h>Math.max(y,t))) return false;
        return Math.abs((a-x)*dy-(b-y)*dx)<=w*Math.abs(dy)+h*Math.abs(dx);
      });
    }
  }
  const occupied=g.showScale?[[305-scale,0,319,26]]:[];
  for (const p of points) if (p) occupied.push([p[0]-5,p[1]-5,p[0]+5,p[1]+5]);
  return (x,y,lines,point=false)=>{
    const width=Math.max(...lines.map(s=>[...s].reduce((w,c)=>w+(' .⁻²il'.includes(c)?4:'MWmw'.includes(c)?11:7.6),4)));
    const w=Math.ceil(width/2),h=7*lines.length+1;
    const dx=(x<160?-1:1)*(w+6),dy=y<106?-10:10;
    const offsets=point?[[dx,dy],[-dx,dy],[dx,-dy],[-dx,-dy],[0,14],[0,-14],[dx*1.4,0],[-dx*1.4,0]]:
      [[0,0],[-9,0],[9,0],[0,-h-6],[0,h+6],[-w-6,0],[w+6,0],[0,-h*2],[0,h*2],[0,h*3],[0,-h*3],[w*2+8,0],[-w*2-8,0],
        [0,h*4],[0,-h*4],[w*2+8,h*2],[-w*2-8,h*2],[w*2+8,-h*2],[-w*2-8,-h*2]];
    let best=Infinity,box;
    for (const [u,v] of offsets) {
      const a=clamp(x+u,w+1,319-w),b=clamp(y+v,h+1,211-h);
      let overlap=0;
      for (const [l,t,r,bottom] of occupied)
        overlap+=Math.max(0,Math.min(a+w,r)-Math.max(a-w,l))*Math.max(0,Math.min(b+h,bottom)-Math.max(b-h,t));
      if (overlap<best&&edges.some(crosses=>crosses(a,b,w-1,h-1))) overlap+=2;
      if (overlap<best) {best=overlap;box=[a-w,b-h,a+w,b+h];}
      if (!overlap) break;
    }
    occupied.push(box);
    return lines.map((s,i)=>label(box[0]+w,box[1]+12+i*14,s)).join('');
  };
}
export function scene(g,settings,{selected,picks=[],cursor,tool,trace=[],showCursor=false}={}) {
  const points=resolve(g);
  const place=captions(points,g);
  const used=new Set(g.points.map(point=>point.name).filter(Boolean));
  let nextName=0;
  let grid='',objects='',marks='',names='',values='',ghost='';
  if (g.grid) {
    for (let x=160%g.scale;x<320;x+=g.scale) grid+=`M${x} 0V212`;
    for (let y=106%g.scale;y<212;y+=g.scale) grid+=`M0 ${y}H320`;
    grid=`<path stroke="#d8d8d8" stroke-width=".6" d="${grid}"/>`;
  }
  if (trace.length>1) grid+=`<path stroke="#a82988" stroke-width="1.7" fill="none" d="${poly(trace)}"/>`;
  g.objects.forEach((obj,index)=>{
    const p=vertices(obj,points);
    if (p.length<2||obj.hidden&&tool!=='hide') return;
    const html=obj.type==='locus'?locusPath(g,obj.ids):shape(obj.type,p),chosen=selected?.object===index;
    if (!html) return;
    objects+=`<g data-object="${index}" data-figure="${obj.type}" aria-label="${tools[obj.type][0]}" stroke="${chosen?red:colors[obj.color]||blue}" stroke-width="${(obj.width||1.45)+(chosen ? .75 : 0)}" opacity="${obj.hidden ? .3 : 1}">
      <g stroke="transparent" stroke-width="10">${html}</g><g${obj.dashed?' stroke-dasharray="5 3"':''}>${html}</g></g>`;
    if (obj.measures.length) {
      const lines=obj.measures.map(key=>caption(obj,key,points,g,settings));
      values+=`<g data-object="${index}" class="geometry-values">${place(...center(p,obj),lines)}</g>`;
    }
  });
  points.forEach((p,i)=>{
    if (!p||g.points[i].hidden&&tool!=='hide') return;
    const [x,y]=p,chosen=selected?.point===i||picks.includes(i);
    while (used.has(nameOf(nextName))) nextName++;
    const point=g.points[i],name=point.name||nameOf(nextName++),free=['free','corner'].includes(point.kind);
    marks+=`<g data-point="${i}" aria-label="Point ${escape(name)}" opacity="${point.hidden ? .35 : 1}" fill="${chosen?red:colors[point.color]||(free?'#111':blue)}">
      <circle cx="${x}" cy="${y}" r="${(point.width||1.65)+(chosen?2.35:1)}"/><circle cx="${x}" cy="${y}" r="6.5" fill="transparent"/></g>`;
    if ((g.labels||g.points[i].name)&&x>=0&&x<=320&&y>=0&&y<=212) names+=place(x,y,[name],true);
  });
  const picked=picks.map(p=>Number.isInteger(p)?points[p]:p).filter(Boolean);
  if (picked.length) {
    ghost=`<g fill="${red}">${picked.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="3"/>`).join('')}</g>`;
    if (cursor&&tool!=='trace') {
      const outline=tool==='circle'||curved(tool)&&tools[tool][1]===picked.length+1?shape(tool,[...picked,cursor]):path(poly([...picked,cursor],tool==='triangle'&&picked.length===2));
      ghost+=`<g stroke="${blue}" stroke-width="1.3" stroke-dasharray="4 3">${outline}</g>`;
    }
  }
  if (showCursor&&cursor) {
    const [x,y]=cursor;
    ghost+=`<path data-crosshair="" d="M${x-6} ${y}h12M${x} ${y-6}v12" stroke="#121212" stroke-width="1.45"/>`;
  }
  const scale=g.showScale?`<g data-scale=""><rect x="${311-g.scale-6}" y="1" width="${g.scale+13}" height="25" fill="#fff" opacity=".92"/>
    ${label(311-g.scale/2,13,'1 cm')}<path stroke="#111" d="M${311-g.scale} 16v6m0-3h${g.scale}m0-3v6"/></g>`:'';
  return grid+`<g fill="none" stroke-linejoin="round" stroke-linecap="round">${objects}</g>${values}${marks}<g pointer-events="none">${names}${ghost}</g>${scale}`;
}

export function geometrySVG(g,settings,options) {
  return `<svg viewBox="0 0 320 212" role="img" aria-label="Geometry work area" font-family="TI-Nspire Sans,Arial,sans-serif">${scene(g,settings,options)}</svg>`;
}
