// Numeric graph tools. Every function value comes from the running ARM
// calculator, including degree mode, variables, and the current answer.
import { mathOptions } from './workspace.js';

export const tools = {
  zero:'Zero', min:'Minimum', max:'Maximum', intersection:'Intersection',
  slope:'Derivative at x', area:'Definite integral',
};

function finite(x) {
  if (!Number.isFinite(x)) throw Error('The function is undefined here. Try different bounds.');
  return x;
}

export async function analyze(request, doc, settings, {kind,curve,other,from,to}) {
  const f = doc.graph.functions[curve], g = doc.graph.functions[other];
  if (!Object.hasOwn(tools,kind) || !f) throw Error('Plot a function first.');
  if (!Number.isFinite(from) || (kind !== 'slope' && !Number.isFinite(to))) throw Error('Enter numeric bounds.');
  if (kind !== 'slope' && !(to>from && Number.isFinite(to-from))) throw Error('The upper bound must be greater than the lower bound.');
  const options = {...mathOptions(doc,settings),plot:true};
  const read = (expr,start,step=0,count=1)=>request(expr,{...options,start,step,count});
  const value = async x=>finite((await read(f,x))[0]);
  const intersection = kind === 'intersection';
  if (intersection && (!g || curve === other)) throw Error('Choose two different plotted functions.');
  const sample = async (start,step,count) => {
    const a = await read(f,start,step,count);
    if (!intersection) return a;
    const b = await read(g,start,step,count);
    return a.map((y,i)=>y-b[i]);
  };
  // A sample grid may end a few bits short of, or beyond, its closed
  // interval. Use the actual bound at the last point in those cases.
  const grid = async (a,b,n) => {
    const step=(b-a)/n;
    const values=await sample(a,step,n+1);
    if (a+n*step!==b) values[n]=(await sample(b,0,1))[0];
    return values;
  };
  const result = (x,y,amount) => ({kind,curve,from,to,x:finite(x),y:finite(y),
    amount:amount === undefined ? undefined : finite(amount)});
  if (kind === 'slope') {
    const x = from;
    const slope = async h => {
      const [a,b,c,d,e] = (await read(f,x-2*h,h,5)).map(finite);
      const left = (3*c-4*b+a)/(2*h), right = (-3*c+4*d-e)/(2*h);
      const estimate = (a-8*b+8*d-e)/(12*h);
      return {estimate, gap:Math.abs(left-right),c};
    };
    const h = Math.max(0.0002,Math.abs(x)*1e-9);
    const first = await slope(h);
    const next = await slope(h/2);
    const tol = 2e-5*Math.max(1,Math.abs(next.estimate));
    if (next.gap>tol || Math.abs(first.estimate-next.estimate)>tol) {
      throw Error('No stable derivative here. Try a smooth point.');
    }
    return result(x,next.c,next.estimate);
  }

  if (kind === 'area') {
    // Compare composite Simpson rules on successively finer grids. A second
    // grid with a different number of steps catches common aliasing cases.
    let prev;
    const coarse = (await grid(from,to,30)).map(finite);
    const coarseStep = Math.max(...coarse.slice(1).map((v,i)=>Math.abs(v-coarse[i])));
    for (const n of [32,64,128,256,512]) {
      const h = (to-from)/n;
      const y = (await grid(from,to,n)).map(finite);
      let sum = y[0]+y[n];
      for (let i=1;i<n;i++) sum += (i%2 ? 4 : 2)*y[i];
      const estimate = finite(h*sum/3);
      const maxStep = Math.max(...y.slice(1).map((v,i)=>Math.abs(v-y[i])));
      if (n>=128 && maxStep <= Math.max(1e-10,.65*coarseStep) && Math.abs(estimate-prev) < 1e-6*Math.max(1,Math.abs(estimate))) {
        return result(from+(to-from)/2,y[n/2],estimate);
      }
      prev = estimate;
    }
    throw Error('Integral did not converge. Check for discontinuities or try a shorter interval.');
  }

  // Bracket candidate extrema and then shrink the window in sample batches.
  // Each pass uses one trip to the emulator per plotted function.
  const narrow = async (lo,hi,score) => {
    let best;
    for (let pass=0;pass<9;pass++) {
      const n = pass===0 ? 160 : 32;
      const step = (hi-lo)/n;
      const values = await grid(lo,hi,n);
      let i = 0;
      for (let j=0;j<=n;j++) {
        finite(values[j]);
        if (score(values[j]) < score(values[i])) i = j;
      }
      const x = i===n ? hi : lo+i*step;
      if (!best || score(values[i]) < score(best.y)) best = {x,y:values[i]};
      if (step < 1e-10 * Math.max(1,Math.abs(x))) break;
      hi = Math.min(hi,x+step);
      lo = Math.max(lo,x-step);
    }
    return best;
  };
  if (kind === 'min' || kind === 'max') {
    const point = await narrow(from,to,kind === 'min' ? y=>y : y=>-y);
    return result(point.x,point.y);
  }

  const n = 128, h = (to-from)/n;
  const ys = await grid(from,to,n);
  // Search left to right. A sign change alone is insufficient at a pole.
  for (let i=0;i<=n;i++) {
    const x = i===n ? to : from+i*h;
    if (!Number.isFinite(ys[i])) continue;
    if (ys[i] === 0) return result(x,await value(x));
    if (i>0 && Number.isFinite(ys[i-1]) && Math.sign(ys[i]) !== Math.sign(ys[i-1])) {
      let lo = from+(i-1)*h, hi = x;
      const reference = Math.max(Math.abs(ys[i-1]),Math.abs(ys[i]));
      for (let pass=0;pass<55;pass++) {
        const mid = lo+(hi-lo)/2;
        const y = (await sample(mid,0,1))[0];
        if (!Number.isFinite(y)) break;
        if (y===0 || Math.abs(y) <= reference*1e-10) return result(mid,await value(mid));
        if (mid === lo || mid === hi) break;
        if (Math.sign(y) === Math.sign(ys[i])) hi = mid;
        else lo = mid;
      }
    }
    // A tangent zero very close to a bound can make the first or last
    // sample the nearest one. Check inside that interval as well. Require
    // improvement over the endpoint so a tiny nonzero bound cannot pass.
    if (i===0 || i===n) {
      const j=i===0?1:n-1,near=Math.abs(ys[i]);
      if (Number.isFinite(ys[j]) && Math.sign(ys[j])===Math.sign(ys[i]) && near<Math.abs(ys[j])) {
        const p=await narrow(i===0?from:to-h,i===0?from+h:to,Math.abs);
        if (p.x>from && p.x<to && Math.abs(p.y)<=Math.min(near*1e-6,Math.abs(ys[j])*1e-12))
          return result(p.x,await value(p.x));
      }
    }
    // A double root touches the axis without changing sign.
    if (i>0 && i<n && Math.abs(ys[i]) < Math.abs(ys[i-1]) && Math.abs(ys[i]) <= Math.abs(ys[i+1])
        && Math.sign(ys[i-1]) === Math.sign(ys[i+1])) {
      const p = await narrow(x-h,x+h,Math.abs);
      if (Math.abs(p.y) <= 1e-12*Math.max(Math.abs(ys[i-1]),Math.abs(ys[i+1]))) {
        return result(p.x,await value(p.x));
      }
    }
  }
  throw Error(intersection ? 'No intersection found in this interval.' : 'No zero found in this interval.');
}
