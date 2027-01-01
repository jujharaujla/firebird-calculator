// Small, real classroom matrices. All size checks run before allocation.
import {cellOp} from './rational.js';
import {real,isMatrix,maxSide} from './answer-data.js';

export const zero='0/1',one='1/1';
const sum=(a,b)=>cellOp(a,'+',b);
const diff=(a,b)=>cellOp(a,'-',b);
const mul=(a,b)=>cellOp(a,'*',b);
const div=(a,b)=>cellOp(a,'/',b);
const invalid=()=>{throw Error('Check the matrix dimensions.');};
function size(n) {
  if (!Number.isInteger(n)||n<=0||n>maxSide) throw Error('Use 1 to '+maxSide+' rows and columns.');
  return n;
}
export const grid=(rows,cols,fn=()=>zero)=>Array.from({length:size(rows)},(_,r)=>
  Array.from({length:size(cols)},(_,c)=>fn(r,c)));
export const identity=n=>grid(n,n,(r,c)=>r===c?one:zero);
export const transpose=m=>grid(m[0].length,m.length,(r,c)=>m[c][r]);
export function square(m) {
  if (m.length!==m[0].length) throw Error('Use a square matrix.');
  return m.length;
}
export function joinColumns(a,b) {
  if (a.length!==b.length) invalid();
  return grid(a.length,a[0].length+b[0].length,(r,c)=>c<a[0].length?a[r][c]:b[r][c-a[0].length]);
}
export function dot(a,b) {
  if (!a.length || a.length!==b.length) invalid();
  return a.reduce((s,x,i)=>sum(s,mul(x,b[i])),zero);
}
export function cross(a,b) {
  if (a.length!==b.length || ![2,3].includes(a.length))
    throw Error('Use two vectors of the same length, 2 or 3.');
  if (a.length===2)return [zero,zero,diff(mul(a[0],b[1]),mul(a[1],b[0]))];
  return a.map((_,i)=>{
    const j=(i+1)%3,k=(i+2)%3;
    return diff(mul(a[j],b[k]),mul(a[k],b[j]));
  });
}
export function product(a,b) {
  if (!isMatrix(a)||!isMatrix(b)||a[0].length!==b.length) invalid();
  const cols=transpose(b);
  return grid(a.length,cols.length,(r,c)=>dot(a[r],cols[c]));
}
export function matrixPower(m,n) {
  const order=square(m);
  if (!Number.isInteger(n)||Math.abs(n)>32) throw Error('Use an integer power from −32 to 32.');
  if (n<0) m=inverse(m);
  let result=identity(order);
  for (let i=0;i<Math.abs(n);i++) result=product(result,m);
  return result;
}
function cancelled(value,x,y) {
  // Only remove roundoff on near-cancelling floating-point products.
  // A very small exact pivot must remain a pivot.
  return typeof value==='number'&&Math.abs(value)<=
    Number.EPSILON*12*(Math.abs(real(x))+Math.abs(real(y)))?0:value;
}
export function eliminate(matrix,reduced=false,rhs=null) {
  if (!isMatrix(matrix)||rhs&&(!isMatrix(rhs)||rhs.length!==matrix.length)) invalid();
  const m=matrix.map((row,i)=>row.concat(rhs?.[i]??[]));
  const cols=matrix[0].length,width=m[0].length;
  let rank=0,det=one;
  for (let c=0;c<cols && rank<m.length;c++) {
    let best=rank;
    for(let r=rank+1;r<m.length;r++)
      if (Math.abs(real(m[r][c]))>Math.abs(real(m[best][c]))) best=r;
    if (!real(m[best][c])) continue;
    if (best!==rank) {
      [m[best],m[rank]]=[m[rank],m[best]];
      det=diff(zero,det);
    }
    const row=m[rank],pivot=row[c];
    det=mul(det,pivot);
    for(let j=c+1;j<width;j++) row[j]=div(row[j],pivot);
    row[c]=one;
    for(let i=reduced?0:rank+1;i<m.length;i++) {
      if(i===rank||!real(m[i][c])) continue;
      const f=m[i][c];
      for(let j=c+1;j<width;j++) {
        const term=mul(row[j],f),old=m[i][j];
        m[i][j]=cancelled(diff(old,term),old,term);
      }
      m[i][c]=zero;
    }
    rank++;
  }
  return {matrix:m.map(row=>row.slice(0,cols)),rhs:rhs?m.map(row=>row.slice(cols)):null,rank,
    det:rank===m.length&&rank===cols?det:zero};
}
export function simultaneous(a,b) {
  const {rhs,rank}=eliminate(a,true,b);
  if (rhs.slice(rank).some(row=>row.some(x=>real(x)!==0)))
    throw Error('No solution. The equations are inconsistent.');
  if (rank<a[0].length) throw Error('No unique solution. Check the equations.');
  return rhs.slice(0,rank);
}
export function inverse(m) {
  const n=square(m),{rhs,rank}=eliminate(m,true,identity(n));
  if (rank<n) throw Error('A singular matrix has no inverse.');
  return rhs;
}
export function determinant(m) {
  square(m);
  return eliminate(m).det;
}
