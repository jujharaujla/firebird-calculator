import {exactValue,cellOp} from './rational.js';
import {real} from './answer-data.js';

const absolute=x=>x<0n?-x:x;
// This is an explicit display conversion, never used to infer exactness
// for ordinary decimal input, stored answers or numerical calculus.
export function asFraction(x,tolerance=5e-14) {
  if(!Number.isFinite(x)||!(tolerance>0&&tolerance<1))throw Error('Use a finite number and a tolerance between 0 and 1.');
  const target=Math.abs(x);
  let p=0n,q=1n,r=1n,s=0n,value=target;
  for(let step=0;step<42 && Number.isFinite(value);++step) {
    const k=Math.floor(value);
    [p,r]=[r,p+BigInt(k)*r];[q,s]=[s,q+BigInt(k)*s];
    if (s>1000000000n||r>=10n**96n) break;
    const v=Number(r)/Number(s);
    if (Math.abs(v-target)<=tolerance*Math.max(1,target)) return (x<0?-r:r)+'/'+s;
    value=1/(value-k);
  }
  throw Error('Could not approximate within this tolerance.');
}
export function fractionParts(x) {
  const [n,d]=(typeof x==='string'?x:asFraction(x)).split('/').map(BigInt);
  return {numerator:n,denominator:d,whole:n/d,remainder:absolute(n)%d};
}
export function factorText(n) {
  // Small signed classroom integers only.
  if(!Number.isInteger(n)||Math.abs(n)>10000000)throw Error('Use a whole number between −10000000 and 10000000.');
  if(Math.abs(n)<2)return String(n);
  const terms=n<0?['-1']:[];
  n=Math.abs(n);
  for(let i=2;i*i<=n;i+=i===2?1:2) {
    let count=0;
    while(n%i===0){n/=i;count++;}
    if(count)terms.push(String(i)+(count===1?'':'^'+count));
  }
  if(n>1)terms.push(String(n));
  return terms.join('*');
}
export const integer=value=>{
  const v=real(value);
  if (!Number.isInteger(v))throw Error('Use an integer.');
  return v;
};
export const cellInt=n=>{
  if(!Number.isSafeInteger(n))throw Error('Use a smaller integer.');
  return n+'/1';
};
export function sumCells(values) {return values.reduce((s,v)=>cellOp(s,'+',v),'0/1');}
export function aggregate(name,values) {
  const n=values.length;
  if (!n||values.some(x=>!Number.isFinite(real(x))))throw Error('Enter a non-empty list of real numbers.');
  if (name==='sum')return sumCells(values);
  if (name==='product')return values.reduce((s,v)=>cellOp(s,'*',v),'1/1');
  if (name==='min'||name==='max'||name==='median'||name==='sorta'||name==='sortd') {
    const v=values.slice().sort((a,b)=>real(a)-real(b));
    if(name==='sorta')return v;
    if(name==='sortd')return v.reverse();
    if(name==='min')return v[0];
    if(name==='max')return v[n-1];
    return n%2?v[(n-1)/2]:cellOp(cellOp(v[n/2-1],'+',v[n/2]),'/','2/1');
  }
  if(name==='mean')return cellOp(sumCells(values),'/',cellInt(n));
  const sample=!name.endsWith('pop');
  if(sample&&n<2)throw Error('A sample needs at least two values.');
  // Center before forming the mean. Repeated decimal readings then have
  // exactly zero spread, and small differences survive a large offset.
  const deltas=values.map(x=>cellOp(x,'-',values[0]));
  const center=cellOp(sumCells(deltas),'/',cellInt(n));
  const squares=deltas.map(x=>{const d=cellOp(x,'-',center);return cellOp(d,'*',d);});
  const variance=cellOp(sumCells(squares),'/',cellInt(sample?n-1:n));
  if (name.startsWith('stddev')) {
    const exact=typeof variance==='string'&&exactValue('sqrt(x)',{x:variance});
    return exact||Math.sqrt(real(variance));
  }
  if (name.startsWith('var'))return variance;
  throw Error('Unknown statistics command.');
}
