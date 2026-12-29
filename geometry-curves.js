// Plane curves are reconstructed from their defining points on every redraw.
// Axes u and v are unit vectors in screen coordinates. All distances below
// use screen units and are converted to centimetres only when displayed.
const sub=([x,y],[s,t])=>[x-s,y-t];
const length=([x,y])=>Math.hypot(x,y);
const unit=([x,y])=>[x/Math.hypot(x,y),y/Math.hypot(x,y)];
const normal=([x,y])=>[-y,x];
const offset=([x,y],[a,b],s)=>[x+a*s,y+b*s];
const tau=2*Math.PI;
const mod=a=>(a%tau+tau)%tau;
const epsilon=1e-8;
export const curved=type=>['arc','ellipse','hyperbola','parabola','conic'].includes(type);

function model(kind,center,u,a,b=a) {
  if (![...center,...u,a,b].every(x=>Number.isFinite(x)&&Math.abs(x)<1e7)||Math.min(a,b)<epsilon) return null;
  return {kind,center,u,v:normal(u),a,b};
}

// Solve the homogeneous five-point system in normalized coordinates. A
// free column may occur anywhere, e.g. a conic passing through the origin.
function implicit(points) {
  const rows=points.map(([X,Y])=>{
    const x=(X-160)/128,y=(Y-106)/128;
    return [x*x,x*y,y*y,x,y,1];
  });
  const pivots=[];
  for (let j=0;j<6&&pivots.length<5;j++) {
    const i=pivots.length;
    let pivot=i;
    for (let k=i+1;k<5;k++) if (Math.abs(rows[k][j])>Math.abs(rows[pivot][j])) pivot=k;
    if (Math.abs(rows[pivot][j])<1e-10) continue;
    [rows[pivot],rows[i]]=[rows[i],rows[pivot]];
    const divisor=rows[i][j];
    rows[i]=rows[i].map(n=>n/divisor);
    for (let k=0;k<5;k++) if (k!==i) {
      const s=rows[k][j];
      rows[k]=rows[k].map((n,m)=>n-s*rows[i][m]);
    }
    pivots.push(j);
  }
  if (pivots.length!==5) return null;
  const result=Array(6).fill(0);
  const free=result.findIndex((_,i)=>!pivots.includes(i));
  result[free]=1;
  pivots.forEach((c,i)=>result[c]=-rows[i][free]);
  const size=Math.max(...result.map(Math.abs));
  return result.map(c=>c/size);
}

function throughFive(points) {
  const coefficients=implicit(points);
  if (!coefficients) return null;
  const [A,B,C,D,E,F]=coefficients;
  // Diagonalize the symmetric quadratic part before completing squares.
  const theta=Math.atan2(B,A-C)/2,cos=Math.cos(theta),sin=Math.sin(theta);
  const u=[cos,sin],v=normal(u);
  const diff=Math.hypot(A-C,B),x2=(A+C+diff)/2,y2=(A+C-diff)/2;
  const x1=D*cos+E*sin,y1=E*cos-D*sin;
  const physical=(x,y)=>[160+128*(x*cos-y*sin),106+128*(x*sin+y*cos)];
  if (Math.abs(x2)<epsilon||Math.abs(y2)<epsilon) {
    const xFlat=Math.abs(x2)<epsilon;
    const [square,linear,axis]=xFlat?[y2,y1,x1]:[x2,x1,y1];
    if (Math.abs(square)<epsilon||Math.abs(axis)<epsilon) return null;
    const h=-linear/(2*square),k=-(F+linear*h/2)/axis,focus=-32*axis/square;
    return model('parabola',xFlat?physical(k,h):physical(h,k),
      (xFlat?u:v).map(n=>n*Math.sign(focus)),Math.abs(focus));
  }
  const h=-x1/(2*x2),k=-y1/(2*y2),value=-F-(x1*h+y1*k)/2;
  const a2=value/x2,b2=value/y2;
  if (Math.abs(a2)<epsilon||Math.abs(b2)<epsilon||a2<0&&b2<0) return null;
  const a=128*Math.sqrt(Math.abs(a2)),b=128*Math.sqrt(Math.abs(b2));
  if (a2>0&&b2>0) return model('ellipse',physical(h,k),u,a,b);
  return a2>0?model('hyperbola',physical(h,k),u,a,b):model('hyperbola',physical(h,k),v,b,a);
}

function arc([first,via,last]) {
  const [x,y]=sub(via,first),[s,t]=sub(last,first);
  const det=2*(x*t-y*s);
  if (Math.abs(det)<epsilon) return null;
  const a=x*x+y*y,b=s*s+t*t;
  const center=[first[0]+(a*t-b*y)/det,first[1]+(x*b-s*a)/det];
  const start=sub(first,center);
  const m=model('arc',center,unit(start),length(start));
  if (!m) return null;
  const angle=point=>Math.atan2(point[1]-center[1],point[0]-center[0]);
  const end=mod(angle(last)-angle(first));
  m.sweep=mod(angle(via)-angle(first))<end?end:end-tau;
  return m;
}

export function curveModel(type,points) {
  if (type==='arc') return arc(points);
  if (type==='conic') return throughFive(points);
  const [p,q,r]=points;
  const axis=sub(p,q),separation=length(axis);
  if (separation<epsilon) return null;
  if (type==='parabola') return model('parabola',q,unit(axis),separation);
  const c=separation/2,center=offset(q,axis,.5);
  const d=length(sub(r,p)),e=length(sub(r,q));
  const a=type==='ellipse'?(d+e)/2:Math.abs(d-e)/2;
  return model(type,center,unit(axis),a,Math.sqrt(Math.abs(a*a-c*c)));
}
export function localPoint(m,x,y) {
  return offset(offset(m.center,m.u,x),m.v,y);
}
const coord=p=>p.map(n=>+n.toFixed(3)).join(' ');
export function curvePath(m) {
  const {a,b,u,center,kind}=m;
  const at=(x,y)=>coord(localPoint(m,x,y));
  if (kind==='arc') {
    const t=m.sweep;
    return `M${at(a,0)}A${a} ${a} 0 ${Math.abs(t)>Math.PI?1:0} ${t>0?1:0} ${at(a*Math.cos(t),a*Math.sin(t))}`;
  }
  if (kind==='ellipse') {
    const rotation=Math.atan2(u[1],u[0])*180/Math.PI;
    const arc=`A${a} ${b} ${rotation} 0 1 `;
    return 'M'+at(a,0)+arc+at(-a,0)+arc+at(a,0)+'Z';
  }
  const bound=Math.hypot(...center)+400;
  if (kind==='parabola') {
    const t=Math.min(bound,2*Math.sqrt(a*bound));
    const d=t*t/(4*a);
    return 'M'+at(d,-t)+'Q'+at(-d,0)+' '+at(d,t);
  }
  const limit=Math.min(Math.acosh(Math.max(1,bound/a)),Math.asinh(bound/b));
  if (!limit) return '';
  let path='';
  for (const branch of [-1,1]) {
    for (let i=-48;i<=48;i++) {
      const t=limit*i/48;
      path+=(i===-48?'M':'L')+at(branch*a*Math.cosh(t),b*Math.sinh(t));
    }
  }
  return path;
}
export function curveMeasure(m,key,scale) {
  if (!m) return NaN;
  const {a,b,kind}=m;
  if (kind==='arc') return key==='distance'?Math.abs(m.sweep)*a/scale:key==='radius'?a/scale:NaN;
  if (kind!=='ellipse') return NaN;
  if (key==='area') return Math.PI*a*b/(scale*scale);
  if (key!=='distance') return NaN;
  // Integrate arc length over one quadrant with Simpson's rule.
  const n=128,h=Math.PI/(2*n);
  let sum=a+b;
  for (let i=1;i<n;i++) sum+=(i%2?4:2)*Math.hypot(a*Math.sin(i*h),b*Math.cos(i*h));
  return sum*4*h/(3*scale);
}
