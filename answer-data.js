import {validRatio,numeric} from './rational.js';
import {validUnit} from './units.js';

// A non-numeric result never becomes a zero on the next calculation. Keep
// variable values and saved answers in the same bounded, data-only format.
export const maxSide=10,maxList=100;
export const real=x=>typeof x==='string'?numeric(x):x;
export const isCell=x=>Number.isFinite(x)||validRatio(x);
export const isMatrix=m=>Array.isArray(m)&&m.length>0&&m.length<=maxSide&&
  m.every(row=>Array.isArray(row)&&row.length===m[0].length&&row.length>0&&row.length<=maxSide&&row.every(isCell));
export const isList=l=>Array.isArray(l)&&l.length<=maxList&&l.every(isCell);
export function readAnswer(row) {
  if (!row||typeof row!=='object') return;
  if (Number.isFinite(row.v)) {
    const a={v:row.v};
    if (validUnit(row.unit)) a.unit=row.unit;
    else if (validRatio(row.exact)&&numeric(row.exact)===row.v) a.exact=row.exact;
    else if (row.decimal===true) a.decimal=true;
    return a;
  }
  if (row.v!==null) return;
  if (row.noSolution===true) return {v:null,noSolution:true};
  if (isList(row.list)) return {v:null,list:row.list.slice()};
  if (isMatrix(row.matrix)) return {v:null,matrix:row.matrix.map(r=>r.slice())};
}
export const scalarAnswer=row=>row?row.v??NaN:0;
export const cellText=(x,show=String)=>typeof x==='string'?x.replace(/\/1$/,''):show(x);
export function answerText(row,show=String) {
  if (row.noSolution) return '"No solution found"';
  const join=r=>r.map(c=>cellText(c,show)).join(',');
  if (row.list) return '{'+join(row.list)+'}';
  if (row.matrix) return '['+row.matrix.map(r=>'['+join(r)+']').join('')+']';
  const value=cellText(row.exact??row.v,show);
  return row.unit?value+row.unit:value;
}
