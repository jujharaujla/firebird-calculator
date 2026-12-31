import {real} from './answer-data.js';
import {complex,complexOp,modulus} from './complex.js';
import {cellOp,exactValue} from './rational.js';
import {zero} from './matrices.js';
import {coefficients,variables} from './algebra.js';

const fail=()=>{throw Error('Could not resolve the roots. Check the polynomial or rescale its coefficients.');};
const negate=a=>cellOp(zero,'-',a);
function quadratic([c,b,a],all) {
  const d=cellOp(cellOp(b,'*',b),'-',cellOp('4/1','*',cellOp(a,'*',c)));
  const twice=cellOp('2/1','*',a);
  const mid=cellOp(negate(b),'/',twice);
  if (real(d)<0) {
    if (!all) return [];
    const y=Math.sqrt(-real(d))/Math.abs(real(twice));
    return [complex(real(mid),-y),complex(real(mid),y)];
  }
  if (!real(d)) return [mid,mid];
  const exact=typeof d==='string'&&exactValue('sqrt(a)',{a:d});
  if (exact) return ['-','+'].map(op=>cellOp(cellOp(negate(b),op,exact),'/',twice));
  // Avoid cancellation when one root is much smaller than the other.
  const q=-.5*(real(b)+(real(b)<0?-1:1)*Math.sqrt(real(d)));
  return [q/real(a),real(c)/q];
}
function evaluate(p,x) {
  return p.reduceRight((y,a)=>y*x+a,0);
}
function nearRoot(p,x) {
  const scale=p.reduceRight((s,a)=>s*Math.abs(x)+Math.abs(a),0);
  return Number.isFinite(scale)&&Math.abs(evaluate(p,x))<=scale*64*Number.EPSILON;
}
// Isolate real roots on the monotone intervals formed by the derivative.
// A critical point can itself be a repeated root with no sign change.
function realCandidates(p) {
  const n=p.length-1;
  if (n===1) return [-p[0]/p[1]];
  const bound=1+Math.max(...p.slice(0,n).map(x=>Math.abs(x/p[n])));
  if (!Number.isFinite(bound)) fail();
  const critical=realCandidates(p.slice(1).map((a,i)=>(i+1)*a)).filter(x=>x>-bound&&x<bound);
  const points=[-bound,...critical,bound],result=[];
  for (let i=1;i<points.length;++i) {
    let low=points[i-1],high=points[i];
    if (nearRoot(p,low)) {result.push(low);continue;}
    if (nearRoot(p,high)||Math.sign(evaluate(p,low))===Math.sign(evaluate(p,high))) continue;
    const sign=Math.sign(evaluate(p,low));
    for (let j=0;j<120;j++) {
      const mid=low/2+high/2;
      if (mid===low||mid===high) break;
      const y=evaluate(p,mid);
      if (!y) {low=high=mid;break;}
      if (Math.sign(y)===sign)low=mid;
      else high=mid;
    }
    const x=low/2+high/2;
    if (nearRoot(p,x)) result.push(x);
    else fail();
  }
  return result;
}
function deflate(p,x) {
  const out=[p.at(-1)];
  for(let k=p.length-2;k>=1;k--)out.unshift(p[k]+x*out[0]);
  return out;
}
const mul=(a,b)=>complexOp(a,'*',b);
const sub=(a,b)=>complexOp(a,'-',b);
function remaining(p) {
  const n=p.length-1;
  if (!n) return [];
  if (n===2) return quadratic(p,true);
  const normalized=p.map(x=>x/p[n]);
  const radius=2*Math.max(...normalized.slice(0,n).map((x,i)=>Math.abs(x)**(1/(n-i))));
  let roots=Array.from({length:n},(_,i)=>{
    const angle=(i+.37)*2*Math.PI/n;
    return complex(radius*Math.cos(angle),radius*Math.sin(angle));
  });
  // Durand–Kerner iteration on the non-real factor. Bound work and verify
  // the residual against the original scale before presenting an answer.
  for(let step=0;step<200;step++){
    let changed=false;
    const next=roots.map((z,i)=>{
      let d=complex(1);
      for (let j=0;j<n;++j) if (i!==j) d=mul(d,sub(z,roots[j]));
      const value=normalized.reduceRight((y,a)=>complexOp(mul(y,z),'+',complex(a)),complex(0));
      if (!modulus(value)) return z;
      if (!modulus(d)) fail();
      const delta=complexOp(value,'/',d);
      if (modulus(delta)>2e-13*Math.max(1,modulus(z))) changed=true;
      return sub(z,delta);
    });
    roots=next;
    if (!changed) break;
  }
  for(const z of roots){
    const y=normalized.reduceRight((v,a)=>complexOp(mul(v,z),'+',complex(a)),complex(0));
    if (modulus(y)>1e-9*normalized.reduceRight((v,a)=>v*modulus(z)+Math.abs(a),0))fail();
  }
  return roots.map(z=>complex(Math.abs(z.re)<1e-14*modulus(z)?0:z.re,z.im));
}
export function roots(p,all=false) {
  p=p.slice();
  while(p.length>1&&!real(p.at(-1)))p.pop();
  if (p.length<2||p.length>11) throw Error('Use a polynomial of degree 1 to 10.');
  const values=[];
  while(p.length>1&&!real(p[0])) {values.push(zero);p.shift();}
  if (p.length===2)values.push(cellOp(negate(p[0]),'/',p[1]));
  else if (p.length===3)values.push(...quadratic(p,all));
  else if (p.length>3) {
    p=p.map(real);
    for(const candidate of realCandidates(p)) {
      const whole=Math.round(candidate);
      const x=nearRoot(p,whole)?whole:candidate;
      while (p.length>1&&nearRoot(p,x)){
        values.push(x);p=deflate(p,x);
      }
    }
    if (all)values.push(...remaining(p));
  }
  const x=z=>z?.re??real(z);
  return values.sort((a,b)=>x(a)-x(b)||(a?.im??0)-(b?.im??0));
}
export function polynomial(args,constants,all) {
  if(args.length!==2||variables(args[1]).length!==1)throw Error('Use polyRoots(polynomial, variable).');
  return roots(coefficients(args[0],variables(args[1]),constants,true),all);
}
