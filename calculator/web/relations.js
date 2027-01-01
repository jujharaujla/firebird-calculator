// Graph Entry/Edit templates. Store editable coefficients, not sampled
// geometry or SVG. Re-evaluate with the current problem's variable values.
export const relationTypes={
  line:['Line','m b','y = m·x + b'],
  vertical:['Vertical line','a','x = a'],
  standard:['Line','a b c','a·x + b·y = c'],
  parabola:['Parabola','a h k','y = a·(x−h)² + k'],
  sideways:['Parabola','a k h','x = a·(y−k)² + h'],
  circle:['Circle','h k r','(x−h)² + (y−k)² = r²'],
  ellipse:['Ellipse','h a k b','(x−h)²/a² + (y−k)²/b² = 1'],
  hyperbola:['Hyperbola','h a k b','(x−h)²/a² − (y−k)²/b² = 1'],
  upright:['Hyperbola','k b h a','(y−k)²/b² − (x−h)²/a² = 1'],
  parametric:['Parametric','xt yt from to step','x(t), y(t)'],
  polar:['Polar','radius from to step','r(θ)'],
};
export const maxRelations=12;
export function readRelations(data) {
  if (!Array.isArray(data)) return [];
  const result=[];
  for (const row of data.slice(0,maxRelations)) {
    if (!row || typeof row.kind!=='string'||!Object.hasOwn(relationTypes,row.kind)) continue;
    const keys=relationTypes[row.kind][1].split(' ');
    if (!keys.every(k=>typeof row.args?.[k]==='string' && row.args[k].length<=80 && row.args[k].trim())) continue;
    result.push({kind:row.kind,args:Object.fromEntries(keys.map(k=>[k,row.args[k]]))});
  }
  return result;
}

const round=n=>String(+n.toPrecision(8)).replaceAll('-','−');
const diff=(axis,value)=>!value?axis:'('+axis+(value<0?'+':'−')+round(Math.abs(value))+')';
const signed=n=>n?(n>0?'+':'')+round(n):'';
function caption(kind,{m,b,a,c,h,k,r}) {
  const x=diff('x',h)+'²',y=diff('y',k)+'²';
  switch (kind) {
    case 'circle':return x+'+'+y+'='+round(r*r);
    case 'ellipse':return x+'/'+round(a*a)+'+'+y+'/'+round(b*b)+'=1';
    case 'hyperbola':return x+'/'+round(a*a)+'−'+y+'/'+round(b*b)+'=1';
    case 'upright':return y+'/'+round(b*b)+'−'+x+'/'+round(a*a)+'=1';
    case 'parabola':return 'y='+round(a)+x+signed(k);
    case 'sideways':return 'x='+round(a)+y+signed(h);
    case 'vertical':return 'x='+round(a);
    case 'line':return 'y='+round(m)+'x'+signed(b);
    case 'standard':return round(a)+'x'+(b<0?'':'+')+round(b)+'y='+round(c);
    default:return relationTypes[kind][0];
  }
}

export async function evaluateRelation(row,request,options) {
  const {kind,args}=row;
  const values={};
  for (const key of relationTypes[kind][1].split(' ')) {
    if (['radius','xt','yt'].includes(key)) continue;
    const [n]=await request(args[key],options);
    if (!Number.isFinite(n)||Math.abs(n)>1e10) throw Error('Coefficient outside the graph range.');
    values[key]=n;
  }
  const {a,b,r,from,to,step}=values;
  const result={kind,values,text:caption(kind,values)};
  if (kind==='standard' && !(a||b)) throw Error('Either a or b must be nonzero.');
  if (kind==='circle' && !(r>0)) throw Error('Radius must be positive.');
  if (['parabola','sideways'].includes(kind) && !a) throw Error('Use a nonzero value for a.');
  if (['ellipse','hyperbola','upright'].includes(kind) && !(a>0&&b>0)) throw Error('Use positive values for a and b.');
  if (!['parametric','polar'].includes(kind)) return result;
  const count=Math.floor((to-from)/step+1e-10)+1;
  if (!(step>0 && count>=2 && count<=640)) throw Error('Choose increasing bounds and a step yielding 2 to 640 points.');
  const samples={...options,plot:true,count,start:from,step};
  const read=expr=>request('at('+expr.replaceAll('θ','t')+',t,x)',samples);
  const polar=kind==='polar';
  const first=await read(polar?args.radius:args.xt);
  const second=polar?null:await read(args.yt);
  const scale=options.gradians?Math.PI/200:options.degrees?Math.PI/180:1;
  result.points=first.map((v,i)=>{
    const angle=scale*(from+i*step);
    const [x,y]=polar?[v*Math.cos(angle),v*Math.sin(angle)]:[v,second[i]];
    return Number.isFinite(x)&&Number.isFinite(y)?[x,y]:null;
  });
  if (!result.points.some(Boolean)) throw Error('This trace has no real points in the selected interval.');
  return result;
}

// The same coordinates drive plotting, tracing and the fit command.
export function relationPoints(row,{cx,cy,width,height}) {
  if (row.points) return row.points;
  const {kind,values:{a,b,c,m,h,k,r}}=row;
  const lin=(start,end,fn,n=320)=>Array.from({length:n+1},(_,i)=>fn(start+(end-start)*i/n));
  const horizontal=fn=>lin(cx-width/2,cx+width/2,x=>[x,fn(x)]);
  const vertical=fn=>lin(cy-height/2,cy+height/2,y=>[fn(y),y]);
  switch(kind) {
    case 'line': return horizontal(x=>m*x+b);
    case 'standard': return Math.abs(b)>=Math.abs(a)?horizontal(x=>(c-a*x)/b):vertical(y=>(c-b*y)/a);
    case 'vertical': return vertical(()=>a);
    case 'parabola':return horizontal(x=>a*(x-h)**2+k);
    case 'sideways':return vertical(y=>a*(y-k)**2+h);
    case 'circle':case 'ellipse':
      return lin(0,2*Math.PI,t=>[h+(r??a)*Math.cos(t),k+(r??b)*Math.sin(t)]);
    case 'hyperbola':case 'upright': {
      const branch=sign=>kind==='hyperbola'
        ?vertical(y=>h+sign*a*Math.hypot(1,(y-k)/b))
        :horizontal(x=>k+sign*b*Math.hypot(1,(x-h)/a));
      return [...branch(-1),null,...branch(1)];
    }
    default:return [];
  }
}

export function relationPoint(points,i) {
  const j=Math.max(0,Math.min(points.length-1,Math.round(i*(points.length-1)/320)));
  return {point:points[j],j};
}
// Parameter order is significant on loops, vertical lines and the separate
// branches of hyperbolas. An x pixel alone cannot identify the traced point.
export function nearestPosition(points,frame,x,y,aspect) {
  let chosen=0,distance=Infinity;
  points.forEach((p,i)=>{
    if (!p) return;
    const dx=(p[0]-frame.cx)/frame.width+.5-x;
    const dy=(.5-(p[1]-frame.cy)/frame.height-y)*aspect;
    const d=dx*dx+dy*dy;
    if (d<distance) { distance=d;chosen=i; }
  });
  return 320*chosen/Math.max(1,points.length-1);
}
export function coordinateRows(row,graph,frame) {
  const points=relationPoints(row,frame);
  const stride=Math.min(graph.relationStep,Math.max(1,points.length-1));
  const start=Math.max(0,Math.min(graph.relationStart,points.length-1));
  const rows=[];
  for (let j=start;j<points.length&&rows.length<6;j+=stride) {
    const parameter=row.points?row.values.from+j*row.values.step:j+1;
    rows.push([parameter,...(points[j]??[NaN,NaN])]);
  }
  return {rows,start,stride,count:points.length};
}
export function translateRelation(row,values,dx,dy) {
  const {kind}=row;
  const args={...row.args};
  const offsets=kind==='vertical'?{a:dx}:kind==='line'?{b:dy-values.m*dx}:
    kind==='standard'?{c:values.a*dx+values.b*dy}:{h:dx,k:dy};
  for (const [key,d] of Object.entries(offsets)) {
    if (!Object.hasOwn(args,key) || !Number.isFinite(d)) return null;
    // Dragging numeric coefficients may not erase a variable or formula.
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(args[key].trim())) return null;
    const next=+(values[key]+d).toPrecision(10);
    if (Math.abs(next)>1e10) return null;
    args[key]=String(next);
  }
  return {kind,args};
}
