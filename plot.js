import {format, clamp, graphColors} from './workspace.js';

// Preserve equal units on both axes. Sample at screen resolution and break
// the polyline at domain holes and large jumps across an asymptote.
const W = 320, H = 181;
export const sampleCount = W + 1;
const label = (x,y,t) => `<text x="${x}" y="${y}" fill="#454d56" font-family="Arial,sans-serif" font-size="10" stroke="white" stroke-width="2.5" paint-order="stroke">${t}</text>`;
export const coord = (graph,i) => graph.cx + graph.width * (i/W - .5);

export function graphSVG(graph, curves, trace, marker=null) {
  const scale = W/graph.width, x0 = W/2 - graph.cx*scale, y0 = H/2 + graph.cy*scale;
  const base = 10**Math.floor(Math.log10(graph.width/7));
  const step = [1,2,5,10].find(f=>f*base >= graph.width/8)*base;
  let grid = '', axes = '', labels = '', paths = '';
  const min = (center,size) => Math.ceil((center - size/scale/2)/step);
  for (let i = 0; i < 12; ++i) {
    const vx = (min(graph.cx,W)+i)*step;
    const vy = (min(graph.cy,H)+i)*step;
    const x = +(x0 + vx*scale).toFixed(1), y = +(y0 - vy*scale).toFixed(1);
    if (x >= 0 && x <= W) {
      if (vx === 0) axes += `M${x} 0V${H}`;
      else grid += `M${x} 0V${H}`;
      if (x > 9 && x < W-16 && vx !== 0) {
        labels += label(x-5,clamp(y0+13,12,H-4),format(vx,4));
      }
    }
    if (y >= 0 && y <= H) {
      if (vy === 0) axes += `M0 ${y}H${W}`;
      else grid += `M0 ${y}H${W}`;
      if (y > 10 && y < H-7 && vy !== 0) labels += label(clamp(x0+4,4,W-26),y+3,format(vy,4));
    }
  }
  if (marker?.kind === 'area') {
    const values = curves[marker.curve];
    let shape = '';
    for (let i=0;i<W;i++) {
      const left = Math.max(i,x0+marker.from*scale), right = Math.min(i+1,x0+marker.to*scale);
      const a = values[i], b = values[i+1];
      if (left>=right || !Number.isFinite(a) || !Number.isFinite(b)) continue;
      const py = x=>clamp(y0-(a+(b-a)*(x-i))*scale,-H,H*2).toFixed(2);
      shape += `M${left} ${y0} V${py(left)} L${right} ${py(right)} V${y0}Z`;
    }
    paths += `<path fill="${graphColors[marker.curve]}" fill-opacity=".2" d="${shape}"/>`;
  }
  curves.forEach((values,j) => {
    let segments = '', previous;
    for (let i = 0; i < values.length; ++i) {
      const y = y0 - values[i]*scale;
      if (!Number.isFinite(y)) { previous = undefined; continue; }
      const jump = previous === undefined ||
        (Math.abs(previous-y) > H && (y-H/2)*(previous-H/2) < 0);
      if (jump || y >= -H && y < 2*H || previous >= -H && previous < 2*H) {
        segments += `${jump?'M':'L'}${i} ${clamp(y,-2*H,3*H).toFixed(2)}`;
      } else segments += `M${i} ${clamp(y,-2*H,3*H).toFixed(2)}`;
      previous = y;
    }
    if (segments) paths += `<path stroke="${graphColors[j]}" stroke-width="1.9" d="${segments}"/>`;
  });
  if (marker && marker.kind !== 'area') {
    const x = x0 + marker.x*scale, y = y0 - marker.y*scale;
    const color = graphColors[marker.curve];
    if (marker.kind === 'slope') {
      paths += `<path d="M0 ${y+marker.amount*x} L${W} ${y-marker.amount*(W-x)}" stroke="#ca6234" stroke-width="1.35" stroke-dasharray="4 2"/>`;
    }
    paths += `<circle cx="${x}" cy="${y}" r="3.6" fill="${color}" stroke="white" stroke-width="1"/>`;
  } else if (trace !== null) {
    const y = y0 - curves[graph.index]?.[trace]*scale;
    paths += `<path stroke="#434d58" stroke-width="1" stroke-dasharray="3 2" d="M${trace} 0V${H}"/>`;
    if (Number.isFinite(y)) paths += `<circle cx="${trace}" cy="${y}" r="3" stroke="white" fill="${graphColors[graph.index]}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Graph of the active functions">
    <rect width="320" height="181" fill="white"/>
    <g fill="none" stroke-linejoin="round" stroke-linecap="round">
      <path stroke="#dbe0e5" stroke-width=".8" d="${grid}"/>
      <path stroke="#3c424c" stroke-width="1.1" d="${axes}"/>${paths}
    </g>${labels}</svg>`;
}
