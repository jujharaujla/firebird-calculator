import {complex,pair,complexText} from './complex.js';
import {validRatio,numeric} from './rational.js';
import {validUnit} from './units.js';

// A non-numeric result never becomes a zero on the next calculation. Keep
// variable values and saved answers in the same bounded, data-only format.
export const maxSide=10,maxList=100;
export const real=x=>typeof x==='string'?numeric(x):x;
export const isCell=x=>Number.isFinite(x)||validRatio(x);
export const isMatrix=m=>Array.isArray(m)&&m.length>0&&m.length<=maxSide&&
  m.every(row=>Array.isArray(row)&&row.length===m[0].length&&row.length>0&&row.length<=maxSide&&row.every(isCell));
export const isList=l=>Array.isArray(l)&&l.length<=maxList&&l.every(x=>isCell(x)||pair(x));
// An unevaluated linear system is stored as data so a later linSolve
// can use ans or a named system without parsing display HTML.
export const validSystem=rows=>Array.isArray(rows)&&rows.length>0&&rows.length<=maxSide&&
  rows.every(v=>typeof v==='string'&&v.length<=240&&/^[a-z0-9π×·÷−²()+*/^.\s-]+=[a-z0-9π×·÷−²()+*/^.\s-]+$/i.test(v)&&
    !/[\r\n\t]/.test(v)&&v.split('=').every(s=>s.trim()))&&rows.join(',').length<=240;
export function readAnswer(row) {
  if (!row||typeof row!=='object') return;
  if (Number.isFinite(row.v)) {
    const a={v:row.v};
    if(typeof row.logical==='boolean'&&Number(row.logical)===row.v)return {...a,logical:row.logical};
    if (validUnit(row.unit)) a.unit=row.unit;
    else if (validRatio(row.exact)&&numeric(row.exact)===row.v) a.exact=row.exact;
    else if (row.decimal===true) a.decimal=true;
    if (row.factor===true&&Number.isInteger(row.v)&&Math.abs(row.v)<=10000000) a.factor=true;
    if (row.mixed===true&&a.exact) a.mixed=true;
    return a;
  }
  if (row.v!==null) return;
  if (row.noSolution===true) return {v:null,noSolution:true};
  if (pair(row.complex)) return {v:null,complex:complex(row.complex.re,row.complex.im)};
  if (validSystem(row.system)) return {v:null,system:row.system.slice()};
  if (isList(row.list)) return {v:null,list:row.list.map(x=>pair(x)?complex(x.re,x.im):x)};
  if (isMatrix(row.matrix)) return {v:null,matrix:row.matrix.map(r=>r.slice())};
}
export const scalarAnswer=row=>row?row.v??NaN:0;
export const cellText=(x,show=String)=>pair(x)?complexText(x,show):typeof x==='string'?x.replace(/\/1$/,''):show(x);
export function answerText(row,show=String) {
  if (typeof row.logical==='boolean')return String(row.logical);
  if (row.noSolution) return '"No solution found"';
  if (row.complex) return complexText(row.complex,show);
  const join=r=>r.map(c=>cellText(c,show)).join(',');
  if (row.system) return 'system('+row.system.join(',')+')';
  if (row.list) return '{'+join(row.list)+'}';
  if (row.matrix) return '['+row.matrix.map(r=>'['+join(r)+']').join('')+']';
  const value=cellText(row.exact??row.v,show);
  return row.unit?value+row.unit:value;
}
