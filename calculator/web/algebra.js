import {equation,splitTop} from './solve.js';
import {real,maxSide} from './answer-data.js';
import {cellOp,exactValue} from './rational.js';
import {simultaneous,zero,one} from './matrices.js';

export function variables(names) {
  const list=names.toLowerCase().split(',').map(n=>n.trim());
  if (!list.length||list.length>maxSide||list.some(n=>!/^[a-df-z]$/.test(n))||new Set(list).size!==list.length)
    throw Error('Use different single letters separated by commas. The letter e is a constant.');
  return list;
}
const add=(a,b)=>cellOp(a,'+',b);
const mul=(a,b)=>cellOp(a,'*',b);
function trim(a) {
  while (a.length>1&&!real(a.at(-1))) a.pop();
  return a;
}
// In linear mode index j+1 holds the coefficient of variable j. Polynomial
// mode has a single variable and index n holds the coefficient of x^n.
// A constant is the same in either representation.
export function coefficients(expression,names,constants={},poly=false) {
  const text=equation(expression).toLowerCase().replace(/[·×]/g,'*').replaceAll('÷','/').replaceAll('−','-').replaceAll('²','^2');
  if (text.length>280) throw Error('The equation is too long.');
  const tokens=text.match(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z]+|[^\s]/g)??[];
  const invalid=()=>{throw Error(poly?'Enter a polynomial in one variable.':'Enter linear equations in the selected variables.');};
  const combine=(a,s,b)=>trim(Array.from({length:Math.max(a.length,b.length)},(_,i)=>cellOp(a[i]??zero,s,b[i]??zero)));
  function times(a,b) {
    if (a.length===1) return trim(b.map(x=>mul(x,a[0])));
    if (b.length===1) return trim(a.map(x=>mul(x,b[0])));
    if (!poly) invalid();
    if (a.length+b.length-2>maxSide) throw Error('Use a polynomial of degree 10 or less.');
    const v=Array(a.length+b.length-1).fill(zero);
    a.forEach((x,i)=>b.forEach((y,j)=>v[i+j]=add(v[i+j],mul(x,y))));
    return trim(v);
  }
  function value(t) {
    if (names.includes(t)) return [...Array(names.indexOf(t)+1).fill(zero),one];
    if (t==='pi'||t==='π') return [Math.PI];
    if (t==='e') return [Math.E];
    if (Object.hasOwn(constants,t)&&Number.isFinite(real(constants[t]))) return [constants[t]];
    invalid();
  }
  let index=0;
  const next=()=>tokens[index];
  function parse(min=0,depth=0) {
    if (depth>32||index>=tokens.length) invalid();
    const t=tokens[index++];
    let a;
    if (t==='+'||t==='-') {
      a=parse(3,depth+1);
      if (t==='-') a=a.map(x=>cellOp(zero,'-',x));
    } else if (t==='(') {
      a=parse(0,depth+1);
      if (tokens[index++]!==')') invalid();
    } else if (/^[\d.]/.test(t)&&Number.isFinite(Number(t))) a=[exactValue(t)??Number(t)];
    else if ((t==='sqrt'||t==='√'||t==='abs')&&next()==='(') {
      index++;
      const v=parse(0,depth+1);
      if (tokens[index++]!==')'||v.length!==1) invalid();
      if (t==='abs') a=[real(v[0])<0?cellOp(zero,'-',v[0]):v[0]];
      else if (real(v[0])<0) invalid();
      else a=[typeof v[0]==='string'?exactValue('sqrt(a)',{a:v[0]})??Math.sqrt(real(v[0])):Math.sqrt(v[0])];
    } else if (/^[a-z]{2,}$/.test(t)&&!['ans','pi'].includes(t)) {
      if (next()==='(') invalid();
      a=[one];for(const v of t)a=times(a,value(v));
    } else a=value(t);
    while (index<tokens.length) {
      const implicit=/^[a-z(π√]/.test(next());
      const s=implicit?'*':next();
      const prec=s==='+'||s==='-'?1:s==='*'||s==='/'?2:s==='^'?4:0;
      if (!prec||prec<min) break;
      if(!implicit)index++;
      const b=parse(prec+(s==='^'?0:1),depth+1);
      if(s==='*') a=times(a,b);
      else if(s==='/') {
        if(b.length!==1)invalid();
        a=a.map(x=>cellOp(x,'/',b[0]));
      } else if(s==='^') {
        if (b.length!==1) invalid();
        if(a.length===1) a=[cellOp(a[0],'^',b[0])];
        else {
          const n=real(b[0]),base=a;
          if (!Number.isInteger(n)||n<0||n>maxSide) invalid();
          a=[one];for(let i=0;i<n;i++)a=times(a,base);
        }
      } else a=combine(a,s,b);
    }
    return a;
  }
  const result=parse();
  if(index!==tokens.length) invalid();
  return result;
}
export function linearSolution(equations,names,constants) {
  if (!equations.length||equations.length>maxSide) throw Error('Use 1 to 10 equations.');
  const rows=equations.map(s=>coefficients(s,names,constants));
  const a=rows.map(row=>names.map((_,i)=>row[i+1]??zero));
  const b=rows.map(row=>[cellOp(zero,'-',row[0])]);
  return simultaneous(a,b).map(row=>row[0]);
}
export function linSolve(args,constants) {
  const unpack=s=>s.startsWith('{')&&s.endsWith('}')?s.slice(1,-1):/^system\s*\((.*)\)$/i.exec(s)?.[1]??s;
  if (args.length<2) throw Error('Use linSolve({equations},{variables}).');
  const rows=splitTop(unpack(args[0])).flatMap(line=>line.split(/\s+and\s+/i));
  return linearSolution(rows,variables(unpack(args.slice(1).join(','))),constants);
}
