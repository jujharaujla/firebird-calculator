import {escape} from './ui.js';
import {format, pretty, clamp, graphColors} from './workspace.js';
import {relationPoints,relationPoint} from './relations.js';

// Preserve equal units on both axes. Sample at screen resolution and break
// the polyline at domain holes and large jumps across an asymptote.
const W = 320;
export const sampleCount = W + 1;
// The LCD reserves 27 rows for the header. Keep graph and trace coordinates
// independent of CSS zoom, the table split and rounded browser pixel sizes.
export const plotHeight=213;
// The edge pixels are both visible. A 320 × 213 window spans 319
// horizontal and 212 vertical intervals between their centers. Using
// these extents gives ±6.65 on the default scale, even with a table open.
export const graphHeight=(g,rows=plotHeight)=>g.height||g.width*(rows-1)/(W-1);
const label = (x,y,t,anchor='start') => `<text x="${x}" y="${y}" fill="#101010" text-anchor="${anchor}" font-family="Handheld,Arial,sans-serif" font-size="9.4" stroke="white" stroke-width="2" paint-order="stroke">${t}</text>`;
export const coord = (graph,i) => graph.cx + graph.width * (i-W/2)/W;

export function graphSVG(graph, curves, trace, marker=null, height=181, relations=[],width=320,annotations={}) {
  // Splitting the page compresses the horizontal axis. Keep screen fonts,
  // window bounds, trace indices and the ARM sample grid unchanged.
  const N=sampleCount-1,W=width,dx=W/N;
  // SVG textLength sets the advance width. Firefox also includes glyph
  // overhang and the white halo in the clickable bounds at small scales.
  const inset=10;
  const H=clamp(height,42,1180);
  const scale=W/graph.width;
  const h=graphHeight(graph,H), vscale=H/h;
  const x0=W/2-graph.cx*scale, y0=H/2+graph.cy*vscale;
  const tick=(span,step)=>{
    if (step>0) return Math.max(span/120,step);
    const base=10**Math.floor(Math.log10(span/20));
    return [1,2,5,10].find(n=>n*base>=span/20)*base;
  };
  let grid='',axes='',labels='',paths='';
  const xVisible=x0>=0&&x0<=W,yVisible=y0>=0&&y0<=H;
  const stepX=tick(graph.width,graph.stepX),stepY=tick(h,graph.stepY);
  const tickLabels=graph.axes!==false && graph.labels!==false;
  if (graph.axes!==false) {
    if (xVisible) axes+=`M${x0} 0V${H}M${x0-3} 5l3-4 3 4`;
    if (yVisible) axes+=`M0 ${y0}H${W}M${W-5} ${y0-3}l4 3-4 3`;
  }
  for (let i=0;i<=Math.ceil(Math.max(graph.width/stepX,h/stepY));++i) {
    const vx=(Math.ceil((graph.cx-graph.width/2)/stepX)+i)*stepX;
    const vy=(Math.ceil((graph.cy-h/2)/stepY)+i)*stepY;
    const x=+(x0+vx*scale).toFixed(1),y=+(y0-vy*vscale).toFixed(1);
    if (x>=0&&x<=W&&vx!==0) {
      if (graph.grid) grid+=`M${x} 0V${H}`;
      if (yVisible && graph.axes!==false) axes+=`M${x} ${y0-1.55}v3.1`;
      if (tickLabels && yVisible && vx===stepX && x<W-17) labels+=label(x,clamp(y0+12,10,H-2),format(vx,4),'middle');
    }
    if (y>=0&&y<=H&&vy!==0) {
      if (graph.grid) grid+=`M0 ${y}H${W}`;
      if (xVisible && graph.axes!==false) axes+=`M${x0-1.55} ${y}h3.1`;
      if (tickLabels && xVisible && vy===stepY && y>12 && y<H-14) labels+=label(clamp(x0-5,20,W-4),y+3,format(vy,4),'end');
    }
  }
  if (tickLabels && yVisible) {
    const y=clamp(y0+13,10,H-2);
    labels+=label(2,y,format(graph.cx-graph.width/2,4))+label(W-3,y,format(graph.cx+graph.width/2,4),'end');
    labels+=label(W-8,clamp(y0-5,8,H-3),'x');
  }
  if (tickLabels && xVisible) {
    const x=clamp(x0-6,27,W-5);
    labels+=label(x,10,format(graph.cy+h/2,3),'end')+label(x,H-3,format(graph.cy-h/2,3),'end');
    labels+=label(clamp(x0+5,2,W-10),10,'y');
  }
  if (marker?.kind === 'area') {
    const values = curves[marker.curve];
    let shape = '';
    for (let i=0;i<N;i++) {
      const left = Math.max(i*dx,x0+marker.from*scale), right = Math.min((i+1)*dx,x0+marker.to*scale);
      const a = values[i], b = values[i+1];
      if (left>=right || !Number.isFinite(a) || !Number.isFinite(b)) continue;
      const py = x=>clamp(y0-(a+(b-a)*(x/dx-i))*vscale,-H,H*2).toFixed(2);
      shape += `M${left} ${y0} V${py(left)} L${right} ${py(right)} V${y0}Z`;
    }
    paths += `<path fill="${graphColors[marker.curve]}" fill-opacity=".2" d="${shape}"/>`;
  }
  const occupied=[],boxes=[];
  // Use the same samples as the polylines. A steep line can cross the
  // entire label between two samples, even if neither endpoint is inside.
  const clear=(lo,hi,top,bottom)=>{
    for (const curve of curves) {
      if (!curve.length)continue;
      let last=NaN;
      for (let m=lo;m<=hi;m++) {
        const next=y0-curve[m]*vscale;
        if (next>=top && next<=bottom)return false;
        if ((last<top&&next>bottom || last>bottom&&next<top) &&
            Math.abs(last-next)<=H)return false;
        last=next;
      }
    }
    return true;
  };
  const avoid=(annotations.points??[]).map(p=>[x0+p.x*scale,y0-p.y*vscale]);
  if (trace!==null&&Number.isFinite(annotations.traceY)) avoid.push([trace*dx,y0-annotations.traceY*vscale]);
  if (marker&&Number.isFinite(marker.y)) avoid.push([x0+marker.x*scale,y0-marker.y*vscale]);
  curves.forEach((values,j) => {
    let segments = '', previous;
    for (let i = 0; i < values.length; ++i) {
      const y = y0 - values[i]*vscale;
      if (!Number.isFinite(y)) { previous = undefined; continue; }
      const jump = previous === undefined ||
        (Math.abs(previous-y) > H && (y-H/2)*(previous-H/2) < 0);
      if (jump || y >= -H && y < 2*H || previous >= -H && previous < 2*H) {
        segments += `${jump?'M':'L'}${i*dx} ${clamp(y,-2*H,3*H).toFixed(2)}`;
      } else segments += `M${i*dx} ${clamp(y,-2*H,3*H).toFixed(2)}`;
      previous = y;
    }
    if (segments) paths += `<path stroke="${graphColors[j]}" stroke-width="${trace!==null&&j===graph.index?2.8:1.36}" d="${segments}"/>`;
    if (!graph.functions[j] || !segments || graph.labels===false || occupied.length>=7) return;
    const prefix='f'+(j+1)+'(x)=';
    const formula=pretty(graph.functions[j]).replace(/\^([0-9]+)(?![\d.])/g,(_,power)=>
      power.replace(/\d/g,n=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[+n])).replaceAll('<=','≤').replaceAll('>=','≥').replaceAll('!=','≠');
    const name=prefix+formula;
    // Keep the complete expression available to a screen reader and on
    // click. A long definition gets a compact, bounded label in the plot.
    const limit=W<240?12:26;
    const compact=/^(piecewise|when)\(/i.exec(formula)?.[1];
    const title=name.length<=limit?name:W<240?prefix.slice(0,-1):
      compact?prefix+compact+'(…)':name.slice(0,limit-1)+'…';
    const em=Array.from(title).reduce((s,c)=>s+(/[ilft()²³.]/.test(c)?.33:/[mwWMπ…]/.test(c)?.84:.52),0);
    // In a split graph the formula still needs room on one side of the
    // vertical axis. Reserve the inset and part of that half for the curve.
    const width=Math.min(W<240?Math.floor(W*.34):W-2*inset,Math.ceil(em*14.5));
    let fallback,placed;
    // Search near each visible point first. If the long formula would
    // cover the plot, fall back to a short, still editable function name.
    const positions=W<240?[16,-7,-14,24]:[-7,16,-14,24];
    search: for (const short of [false,true]) {
      const text=short?prefix.slice(0,-1):title;
      const w=short?Math.min(width,37):width;
      if (short&&text===title)continue;
      for (const offset of positions) {
        for (const side of [j%2?-1:1,j%2?1:-1]) {
          for (let k=0;k<=320;k+=2) {
            const d=(k+(W<240?40:28))%321;
            const i=160+side*(d<=160?d:160-d),ordinate=y0-values[i]*vscale;
            if (!Number.isFinite(ordinate)||ordinate<1||ordinate>H-1)continue;
            const x=clamp(i*dx+(side<0?-w-8:8),inset,W-w-inset);
            const y=ordinate+offset;
            if(y<16 || y>H-8 || (y<34&&x<70))continue;
            if (graph.axes!==false && (Math.abs(y-y0)<17 || x<x0+3&&x+w>x0-3))continue;
            if (boxes.some(b=>Math.abs(b.y-y)<18&&b.x<x+w+4&&b.x+b.w+4>x))continue;
            if (avoid.some(([u,v])=>u>=x-13&&u<=x+w+13&&v>=y-22&&v<=y+13))continue;
            const lo=Math.max(0,Math.floor((x-2)/dx)),hi=Math.min(N,Math.ceil((x+w+2)/dx));
            const candidate={x,y,w,text};
            fallback??=candidate;
            if (!clear(lo,hi,y-14,y+4))continue;
            placed=candidate;
            break search;
          }
        }
      }
    }
    if (!placed&&occupied.length<3) placed=fallback;
    if (placed) {
      const {x,y,w,text}=placed;
      labels+=`<text aria-label="Edit ${escape(name)}" textLength="${w}" lengthAdjust="spacingAndGlyphs" data-cmd="plot:edit:${j}" x="${x}" y="${y.toFixed(2)}" font-family="TI-Nspire,Times New Roman,serif" font-size="14.5" fill="${graphColors[j]}" stroke="white" stroke-width="2.2" paint-order="stroke">${escape(text)}</text>`;
      occupied.push(y);
      boxes.push(placed);
    }
  });
  const view={...graph,height:h};
  const base=graph.functions.filter(Boolean).length;
  relations.forEach((row,i)=>{
    if (row.error) return;
    const color=graphColors[(base+i)%graphColors.length];
    const points=relationPoints(row,view);
    const project=([x,y])=>[x0+x*scale,y0-y*vscale];
    const path=[];
    const candidates=[];
    let last=null;
    for (const point of points) {
      if (!point) { last=null; continue; }
      const [x,y]=project(point);
      if (!Number.isFinite(x) || !Number.isFinite(y)) { last=null; continue; }
      const jump=row.points&&last&&(Math.abs(y-last[1])>H*2 || Math.abs(x-last[0])>W*2);
      path.push((!last||jump?'M':'L')+clamp(x,-W*100,W*100).toFixed(2)+' '+clamp(y,-H*100,H*100).toFixed(2));
      if (x>4 && x<W-4 && y>4 && y<H-4) candidates.push([x,y]);
      last=[x,y];
    }
    if (!path.length) return;
    const cmd='plot:eqedit:'+i, title=escape(row.text);
    paths+=`<g data-equation="${i}" data-shape="${row.kind}" stroke="${color}" aria-label="${title}">
      <path d="${path.join('')}" stroke-width="2" data-cmd="${cmd}"/>
      <path d="${path.join('')}" stroke="transparent" stroke-width="9" data-cmd="${cmd}"/>
    </g>`;
    if (graph.labels!==false && candidates.length && occupied.length<7) {
      const labelText=row.text.length>33?row.text.slice(0,32)+'…':row.text;
      // Pick an outlying point where the caption clears the axes, controls
      // and previous captions. When the pane fills up, keep the graph readable.
      const width=Math.min(W-2*inset,Math.ceil(labelText.length*6.6));
      let best=null;
      for (const [px,py] of candidates) {
        for (const side of [1,-1]) {
          const x=side>0?px+5:px-5-width;
          const y=py+(py<y0?-4:13);
          if (x<inset || x+width>W-inset || y<16 || y>H-7 || (x<68&&y<33)) continue;
          if (Math.abs(y-y0-4)<15 || occupied.some(top=>Math.abs(y-top)<16)) continue;
          const crosses=x<x0+3&&x+width>x0-3;
          const score=Math.abs(px-W/2)*.64+Math.abs(py-H/2)+(side===1?px-W/2:W/2-px)*.5
            -(crosses?130:0)+(side===(i%2?-1:1)?20:0);
          if (!best||score>best.score) best={x,y,score,side};
        }
      }
      if (best) {
        const {x,y,side}=best;
        labels+=`<text data-cmd="${cmd}" aria-label="Edit ${title}" textLength="${width}" lengthAdjust="spacingAndGlyphs" x="${(side===1?x:x+width).toFixed(2)}" y="${y.toFixed(2)}" text-anchor="${side===1?'start':'end'}" font-family="TI-Nspire Sans,Arial,sans-serif" font-size="12" fill="${color}" stroke="white" stroke-width="2" paint-order="stroke">${escape(labelText)}</text>`;
        occupied.push(y);
      }
    }
    if (trace!=null && i===graph.relation) {
      const {point}=relationPoint(points,trace);
      if (point) {
        const [x,y]=project(point);
        if (Number.isFinite(x)&&Number.isFinite(y)) paths+=`<circle data-trace="equation" cx="${x}" cy="${y}" r="3.5" stroke="white" fill="${color}"/>`;
      }
    }
  });
  for (const p of annotations.points??[]) {
    const x=x0+p.x*scale,y=y0-p.y*vscale;
    if (x<0||x>W||y<0||y>H) continue;
    const color=graphColors[p.curve]||'#252525';
    const text='('+format(p.x,6)+', '+format(p.y,6)+')';
    const width=text.length*6.15;
    const left=x+width>W-8;
    const a=clamp(x+(left?-7:7),left?width+2:3,left?W-2:W-width-2);
    let top=[-6,17,-23,34,-40].map(n=>y+n).find(n=>n>15&&n<H-5&&Math.abs(n-y0)>13&&!occupied.some(t=>Math.abs(n-t)<14))??clamp(y-7,16,H-5);
    occupied.push(top);
    labels+=`<g data-point="${p.index}" data-cmd="plot:point:${p.index}" role="button" aria-label="Remove point ${text}" style="cursor:pointer">
      <circle cx="${x}" cy="${y}" r="3.3" fill="${color}" stroke="white"/>
      <text x="${a}" y="${top}" font-family="TI-Nspire,Times New Roman,serif" font-size="13"
      fill="${color}" stroke="white" paint-order="stroke" stroke-width="2.1" text-anchor="${left?'end':'start'}">${text}</text></g>`;
  }
  if (marker && marker.kind !== 'area') {
    const x = x0 + marker.x*scale, y = y0 - marker.y*vscale;
    const color = graphColors[marker.curve];
    if (marker.kind === 'slope') {
      paths += `<path d="M0 ${y+marker.amount*x*vscale/scale} L${W} ${y-marker.amount*(W-x)*vscale/scale}" stroke="#ca6234" stroke-width="1.35" stroke-dasharray="4 2"/>`;
    }
    paths += `<circle cx="${x}" cy="${y}" r="3.6" fill="${color}" stroke="white" stroke-width="1"/>`;
  } else if (trace !== null && !relations[graph.relation]) {
    const series=curves[graph.index];
    const value=annotations.traceY??series?.[trace];
    const y=y0-value*vscale;
    const x=trace*dx;
    if (Number.isFinite(y)) paths += `<g data-trace="function" stroke="${graphColors[graph.index]}" transform="translate(${x},${y})"><circle r="5.2"/><path d="M-9 -9L9 9M-9 9L9 -9"/></g>`;
    else paths+=`<path d="M${x} 0V${H}" stroke="#555" stroke-dasharray="3 2"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Graph of the active functions">
    <rect width="${W}" height="${H}" fill="#fefefe"/>
    <g fill="none" stroke-linejoin="round" stroke-linecap="round">
      <path stroke="#dbe0e5" stroke-width=".8" d="${grid}"/>
      <path stroke="#080808" stroke-width=".92" d="${axes}"/>${paths}
    </g>${labels}</svg>`;
}
