import {linearFit,parseList} from './regression.js';
import {escape} from './ui.js';
import {format,clamp} from './workspace.js';

export const plotTypes=['dot','box','histogram','scatter','line'];
const blue='#082ddd',red='#bb1424';
const fmt=x=>format(x,5);
const median=a=>(a[Math.floor((a.length-1)/2)]/2+a[Math.floor(a.length/2)]/2);
export function boxSummary(values) {
  const x=values.slice().sort((a,b)=>a-b),n=x.length;
  const q1=n>1?median(x.slice(0,n>>1)):x[0],q3=n>1?median(x.slice(Math.ceil(n/2))):x[0];
  const span=(q3-q1)*1.5;
  const low=x.find(v=>v>=q1-span),high=x.findLast(v=>v<=q3+span);
  return {low,q1,median:median(x),q3,high,outliers:x.filter(v=>v<low||v>high)};
}
export function histogram(values,count) {
  const min=Math.min(...values),max=Math.max(...values);
  const bins=min===max?1:count||Math.min(14,Math.ceil(Math.log2(values.length)+1));
  if (!Number.isInteger(bins)||bins<1||bins>30) throw Error('Choose 1 to 30 bins.');
  const lo=min===max?min-.5:min;
  const width=min===max?1:(max-min)/bins;
  if (!(width>0&&Number.isFinite(width))) throw Error('Values outside the plotting range.');
  const counts=new Array(bins).fill(0);
  for (const v of values) counts[clamp(Math.floor((v-lo)/width),0,bins-1)]++;
  return {lo,width,counts};
}
function scale(values,from,to,pad=true) {
  const min=Math.min(...values),max=Math.max(...values);
  const span=max-min;
  const margin=span?(pad?span*.08:0):Math.max(1,Math.abs(min)*.1);
  const lo=min-margin,hi=max+margin;
  if (![lo,hi,hi-lo].every(Number.isFinite)||hi<=lo) throw Error('Values outside the plotting range.');
  const project=v=>from+(v-lo)/(hi-lo)*(to-from);
  const size=(hi-lo)/5,base=10**Math.floor(Math.log10(size));
  const step=base*[1,2,2.5,5,10].find(v=>base*v>=size);
  const ticks=[];
  const start=Math.ceil(lo/step);
  for (let i=0;i<=6;i++) {
    const v=(start+i)*step;
    if (Number.isFinite(v)&&v<=hi) ticks.push(v);
  }
  return {lo,hi,project,ticks};
}
const round=x=>+x.toFixed(2);
const text=(x,y,s,anchor='middle',fill='#111',size=10.7)=>
  `<text x="${round(x)}" y="${round(y)}" text-anchor="${anchor}" fill="${fill}" font-size="${size}" stroke="white" stroke-width="1.75" paint-order="stroke">${escape(s)}</text>`;
const segment=(d,color='#222',width=1)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const mean=values=>values.reduce((s,v)=>s+v/values.length,0);

export function plotStatistics(state,lists={},selected=-1,preview=false) {
  const mode=state.plot==='auto'?'dot':state.plot;
  const x=parseList(state.input,lists);
  const paired=mode==='scatter'||mode==='line';
  const y=paired?parseList(state.y,lists):null;
  if (paired&&x.length!==y.length) throw Error('Choose X and Y lists of equal length.');
  const model=paired&&state.regression?linearFit(x,y):null;
  const points=state.residual&&model?model.resid:y;
  const info=[];
  let shapes='',axis='',details='';
  const left=paired||mode==='histogram'?31:8,right=281,top=16,bottom=160;
  const bins=mode==='histogram'?histogram(x,state.bins):null;
  const horizontal=scale(bins?[bins.lo,bins.lo+bins.width*bins.counts.length]:x,left,right);
  const vertical=paired?scale([...points,...(state.residual?[0]:[])],bottom,top):
    bins?scale([0,Math.max(...bins.counts)*1.08],bottom,top,false):null;
  const px=v=>round(horizontal.project(v)),py=v=>round(vertical.project(v));
  axis+=segment(`M${left} ${bottom}H${right}`);
  for (const value of horizontal.ticks) {
    const p=px(value);
    axis+=segment(`M${p} ${bottom}v4`)+text(clamp(p,left+6,right-6),bottom+15,fmt(value));
  }
  if (vertical) {
    axis+=segment(`M${left} ${top}V${bottom}`);
    for (const value of vertical.ticks) {
      if (bins&&!Number.isInteger(value)) continue;
      const p=py(value);
      axis+=segment(`M${left-3} ${p}h3`)+text(left-5,p+3,fmt(value),'end');
    }
  }
  const item=(shape,label)=>{
    const i=info.push(label)-1;
    shapes+=`<g ${preview?'':`data-cmd="stat:point:${i}"`} aria-label="${escape(label)}" data-mark="${i}" fill="${i===selected?red:blue}">${shape}</g>`;
  };
  const dot=(a,b,label,radius=3.6)=>item(`<circle cx="${a}" cy="${b}" r="${radius}" stroke="#00195f" stroke-width=".6"/><circle cx="${a}" cy="${b}" r="6.5" fill="transparent"/>`,label);
  if (paired) {
    if (model && state.residual) shapes+=segment(`M${left} ${py(0)}H${right}`,'#444');
    else if (model) {
      const line=v=>model.slope*v+model.intercept;
      // Clip to the graph before drawing the fitted line.
      let a=horizontal.lo,b=horizontal.hi;
      if (model.slope) {
        const low=(vertical.lo-model.intercept)/model.slope,high=(vertical.hi-model.intercept)/model.slope;
        a=Math.max(a,Math.min(low,high)); b=Math.min(b,Math.max(low,high));
      }
      if (a<b) shapes+=`<g data-fit="linear">${segment(`M${px(a)} ${py(line(a))}L${px(b)} ${py(line(b))}`,red,1.8)}</g>`;
      const eq='y = '+fmt(model.slope)+'·x '+(model.intercept<0?'−':'+')+' '+fmt(Math.abs(model.intercept));
      details=text(155,11,eq+'    r² = '+fmt(model.r2),'middle',red,11.6);
    }
    if (mode==='line') shapes+=segment(x.map((v,i)=>(i?'L':'M')+px(v)+' '+py(points[i])).join(''),blue,1.3);
    x.forEach((v,i)=>dot(px(v),py(points[i]),'('+fmt(v)+', '+fmt(points[i])+')'));
  } else if (bins) {
    bins.counts.forEach((count,i)=>{
      const first=bins.lo+bins.width*i,last=first+bins.width;
      const label='['+fmt(first)+', '+fmt(last)+(i===bins.counts.length-1?']':')')+'   n = '+count;
      item(`<rect x="${px(first)}" y="${py(count)}" width="${round(px(last)-px(first))}" height="${round(bottom-py(count))}" fill-opacity=".68" stroke="#00195f" stroke-width=".9"/>`,label);
    });
  } else if (mode==='box') {
    const {low,q1,median:q2,q3,high,outliers}=boxSummary(x);
    shapes+=segment(`M${px(low)} 85H${px(q1)}M${px(q3)} 85H${px(high)}`,blue,1.6);
    shapes+=`<rect x="${px(q1)}" y="54" width="${round(px(q3)-px(q1))}" height="62" fill="#dce7ff" stroke="${blue}" stroke-width="1.5"/>`;
    for (const [tag,v] of [['Low',low],['Q₁',q1],['Median',q2],['Q₃',q3],['High',high]]) {
      const height=tag==='Low'||tag==='High'?28:62;
      item(`<rect x="${px(v)-1}" y="${85-height/2}" width="2" height="${height}"/><rect x="${px(v)-5}" y="54" width="10" height="62" fill="transparent"/>`,tag+' = '+fmt(v));
    }
    for (const v of outliers) dot(px(v),85,'Outlier = '+fmt(v),3);
  } else {
    const levels=[];
    for (const v of x.slice().sort((a,b)=>a-b)) {
      let level=0;
      while (levels[level]!=null&&px(v)-levels[level]<8) level++;
      levels[level]=px(v);
      info.push([v,level]);
    }
    const stack=info.splice(0),gap=Math.min(8.3,135/levels.length);
    stack.forEach(([v,n])=>dot(px(v),round(bottom-5-n*gap),fmt(v),Math.min(3.7,gap*.45)));
  }
  if (!paired&&state.mean) {
    const a=mean(x);
    shapes+=segment(`M${px(a)} 21V${bottom}`,red,1.35);
    details=text(clamp(px(a),39,249),16,'x̄ = '+fmt(a),'middle',red,12);
  }
  if (info[selected]) details=text(150,12,info[selected],'middle',red,12);
  const svg=`<svg role="img" viewBox="0 0 292 181" preserveAspectRatio="none" data-plot="${mode}" aria-label="${mode} plot" font-family="TI-Nspire Sans,Arial,sans-serif">${axis}${shapes}${details}</svg>`;
  return {svg,info,model};
}
