import {answerText} from './answer-data.js';
import { escape } from './ui.js';
import { pretty, format } from './workspace.js';

export function numericAnswer(row,digits) {
  if (row.noSolution) return '"No solution found"';
  if (row.list||row.matrix) return mathHTML(answerText(row,x=>format(x,digits)));
  if (row.decimal) {
    const value=format(row.v,digits);
    return /^−?\d+$/.test(value)?value+'.':value;
  }
  if (row.unit) return format(row.v,digits)+' '+escape(row.unit);
  if (!row.exact) return format(row.v,digits);
  const [num,den] = row.exact.split('/');
  if (den==='1') return pretty(num);
  return `<span class="ratio" aria-label="${num}/${den}"><span>${pretty(num)}</span><span class="sr-only">/</span><span>${den}</span></span>`;
}

// Templates are stored as ordinary expressions, so pasting, undo, old
// workspaces, the ARM engine and the exact arithmetic path use the same text.
export const templates = [
  ['Fraction','()/()',1],['Square root','sqrt()',5],['Nth root','root(,)',5],
  ['Power','^()',2],['Absolute value','abs()',4],['Logarithm with base','log(,)',4],
  ['Square','^2',2],['Cube root','cbrt()',5],['Exponential','e^()',3],
  ['Combinations','nCr(,)',4],['Permutations','nPr(,)',4],['Modulo','mod(,)',4],
  ['Sum','sumSeq(,,,)',7],['Product','prodSeq(,,,)',8],['Definite integral','nInt(,,,)',5],
  ['Derivative','nDerivative(,=)',12],['Second derivative','nDerivative(,=,2)',12],
  ['Derivative of order 1 or 2','nDerivative(,=,)',12],
];
// Separate the 11-column handheld palette from the existing numeric
// shortcuts. Both it and the full Catalog insert the same expressions.
export const palette=[0,3,1,2,8,5,6,7,11,10,4,9,12,13,15,16,17,14];
const bounded={sumseq:'sum',sum:'sum','∑':'sum','σ':'sum',prodseq:'product',product:'product',
  '∏':'product',nint:'integral',integral:'integral','∫':'integral'};

function groups(source) {
  const stack=[], result=new Map();
  for (let i=0;i<source.length;i++) {
    if (source[i]==='(') stack.push({start:i,commas:[]});
    else if (source[i]===',' && stack.length) stack.at(-1).commas.push(i);
    else if (source[i]==='=' && stack.length) stack.at(-1).equal=i;
    else if (source[i]===')' && stack.length) {
      const group=stack.pop();
      result.set(group.start,{...group,end:i+1});
    }
  }
  return result;
}

export function fields(source) {
  const pairs=groups(source), result=new Map();
  const add=(start,end,kind,slots,loose=false)=>result.set(start,{start,end,kind,slots,loose});
  const operators=['sqrt','√','cbrt','root','abs','log','ncr','npr','mod','^',
    ...Object.keys(bounded),'nderivative','derivative','\uf008'];
  for (const [open,{end,commas,equal}] of pairs) {
    const before=source.slice(0,open).toLowerCase();
    const tag=operators.find(k=>before.endsWith(k) && (k==='^' || !/[a-z]/.test(before.at(-k.length-1)??'')));
    if (tag) {
      if (bounded[tag]) {
        if (commas.length===3) {
          const delimiters=[open,...commas,end-1];
          add(open-tag.length,end,bounded[tag],delimiters.slice(1).map((to,i)=>[delimiters[i]+1,to]));
        }
        continue;
      }
      if (['nderivative','derivative','\uf008'].includes(tag)) {
        if (commas.length<1 || commas.length>2) continue;
        const [split,order=end-1]=commas;
        const hasValue=equal>split && equal<order;
        const slots=[[open+1,split],[split+1,hasValue?equal:order]];
        if (hasValue) slots.push([equal+1,order]);
        if (commas.length===2) slots.push([order+1,end-1]);
        add(open-tag.length,end,hasValue?'evaluated':'derivative',slots);
        continue;
      }
      if (commas.length>1 || (!commas.length && ['root','ncr','npr','mod'].includes(tag))) continue;
      if (commas.length && !['root','ncr','npr','mod','log'].includes(tag)) continue;
      const slots=commas.length ? [[open+1,commas[0]],[commas[0]+1,end-1]]:[[open+1,end-1]];
      add(open-tag.length,end,tag==='√'?'sqrt':tag,slots);
    } else if (!commas.length && source[end]==='/' && pairs.has(end+1) && !/[a-z]$/i.test(before)) {
      const bottom=pairs.get(end+1);
      add(open,bottom.end,'fraction',[[open+1,end-1],[end+2,bottom.end-1]]);
    }
  }
  // Also display simple typed numeric ratios in context. Leave ambiguous
  // products, powers, and chains of division in the order the user entered.
  for (const match of source.matchAll(/(?:^|[+\-=(,→])\s*(\d+(?:\.\d+)?)(\s*[÷/]\s*)(\d+(?:\.\d+)?)(?=\s*(?:$|[+\-),→]))/g)) {
    const [,a,sep,b]=match, end=match.index+match[0].length, start=end-a.length-sep.length-b.length;
    add(start,end,'fraction',[[start,start+a.length],[end-b.length,end]],true);
  }
  return result;
}

function innermost(source,cursor) {
  return [...fields(source).values()].filter(f=>!f.loose && f.start<cursor && cursor<f.end)
    .sort((a,b)=>b.start-a.start)[0];
}

export function moveField(source,cursor,key,shift=false) {
  const form=innermost(source,cursor);
  if (form) {
    const {start,end,slots}=form;
    const i=slots.findIndex(([from,to])=>cursor>=from && cursor<=to);
    if (i!==-1) {
      const [from,to]=slots[i];
      const forward=key==='Tab' && !shift || key==='ArrowRight' && cursor===to || key===')' && cursor===to;
      const back=key==='Tab' && shift || key==='ArrowLeft' && cursor===from;
      if (forward) return slots[i+1]?.[0] ?? end;
      if (back) return slots[i-1]?.[1] ?? start;
      if (key===',' && cursor===to && slots[i+1] && form.kind!=='fraction') return slots[i+1][0];
      if (key==='=' && cursor===to && i===1 && form.kind==='evaluated') return slots[2][0];
      if (['sum','product','integral'].includes(form.kind)) {
        if (key==='ArrowUp') return slots[3][0];
        if (key==='ArrowDown') return slots[i===1 && form.kind!=='integral'?1:2][0];
      }
      if (['evaluated','derivative'].includes(form.kind)) {
        if (key==='ArrowUp') return slots[slots.length>(form.kind==='evaluated'?3:2)?slots.length-1:0][0];
        if (key==='ArrowDown') return slots[form.kind==='evaluated' && i===1?2:1][0];
      }
      if (key==='ArrowDown' && form.kind==='fraction' && i===0) return slots[1][0];
      if (key==='ArrowUp' && form.kind==='fraction' && i===1) return slots[0][1];
      if (key==='ArrowDown' && form.kind==='^') return end;
      if (key==='ArrowUp' || key==='ArrowDown') return cursor;
    }
  }
  const all=[...fields(source).values()].filter(x=>!x.loose);
  if (key==='ArrowLeft' || key==='Tab' && shift) return all.find(f=>f.end===cursor)?.slots.at(-1)[1];
  if (key==='ArrowRight' || key==='Tab') return all.find(f=>f.start===cursor)?.slots[0][0];
}

export function insertTemplate(source,cursor,index) {
  const [,template,offset]=templates[index];
  let value=template, start=cursor, next=cursor+offset;
  if (index===0) {
    const before=source.slice(0,cursor);
    // Pull in a preceding number, variable, power or closed function.
    const tail=before.match(/(?:\d+(?:\.\d+)?|[a-z]+|π)(?:\^\d+)?$/i);
    let term=tail?.[0];
    if (before.endsWith(')')) {
      const full=[...fields(before).values()].find(f=>f.end===cursor && !f.loose);
      const open=[...groups(before).values()].find(pair=>pair.end===cursor)?.start;
      if (full && full.kind!=='^') term=before.slice(full.start);
      else if (open!==undefined) {
        const prefix=before.slice(0,open).match(/[a-z]+$/i)?.[0]??'';
        term=before.slice(open-prefix.length);
      }
    }
    if (term) {
      start-=term.length;
      value='('+term+')/()';
      next=start+value.length-1;
    }
  }
  return {input:source.slice(0,start)+value+source.slice(cursor),cursor:next};
}

export function removeField(source,cursor) {
  const form=innermost(source,cursor);
  if (!form) return;
  const {slots,start,end}=form;
  const i=slots.findIndex(([from])=>cursor===from);
  if (i===-1) return;
  const values=slots.map(([a,b])=>source.slice(a,b));
  // Backspace in a fresh denominator undoes the template and keeps the
  // numerator. Never discard an occupied sibling when crossing a boundary.
  const defaultOrder=form.kind==='evaluated' && values.length===4 && values[3]==='2' && values.slice(0,3).every(s=>!s);
  if (defaultOrder || values.every(s=>!s) || (i===1 && !values[1] && form.kind==='fraction')) {
    return {input:source.slice(0,start)+values[0]+source.slice(end),cursor:start+values[0].length};
  }
  return {input:source,cursor:i?slots[i-1][1]:start};
}

const caret='<i class="caret"></i>';
const symbols={ncr:'nCr',npr:'nPr',mod:'mod'};
// Once evaluated, group a single unambiguous top-level quotient, including
// product numerators like 2^8·43/12. Keep x/2·3 and x/2/3 in the typed order.
function quotient(source) {
  if (!/[/÷]/.test(source)) return;
  let split=-1,depth=0;
  for (let i=0;i<source.length;i++) {
    const ch=source[i];
    if (ch==='(') {
      if (!depth && split>=0) {
        const prefix=source.slice(split+1,i).trimEnd();
        if (/[\d.)πa-z]$/i.test(prefix) && !/[a-z]{2,}$/i.test(prefix)) return;
      }
      depth++;
    }
    else if (ch===')') {if (--depth<0) return;}
    else if (depth===0) {
      if (ch==='/'||ch==='÷') {
        if (split!==-1) return;
        split=i;
      } else if (/[=,|→]/.test(ch) || i && /[+−-]/.test(ch) && !/[\^/÷]/.test(source[i-1])) return;
      else if (split>=0 && (/[×·*]/.test(ch) || /[\d.)]/.test(source[i-1]) && /[a-zπ]/i.test(ch))) return;
    }
  }
  if (depth || split<=0 || split>=source.length-1) return;
  const unpack=s=>s[0]==='(' && groups(s).get(0)?.end===s.length?s.slice(1,-1):s;
  const sides=[unpack(source.slice(0,split).trim()),unpack(source.slice(split+1).trim())];
  if (sides.every(Boolean)) return sides;
}
export function mathHTML(source,cursor=null) {
  const live=cursor!==null, forms=fields(source);
  if (!live) {
    const sides=quotient(source);
    if (sides) return `<span class="ratio"><span>${mathHTML(sides[0])}</span><span>${mathHTML(sides[1])}</span></span>`;
  }
  const at=i=>cursor===i?caret:'';
  const point=(i,content)=>live?`<span data-cmd="cursor:${i}">${content}</span>`:content;
  function range(from,to,depth) {
    let html='';
    for (let i=from;i<to;) {
      const form=forms.get(i);
      if (form && form.end<=to && depth<12) {
        if (!form.loose) html+=at(i);
        const values=form.slots.map(([a,b],n)=>{
          const value=range(a,b,depth+1);
          const endCaret=form.loose && n===1?'':at(b);
          if (!live) return value || '▫';
          const blank=a===b;
          return `<span class="math-field${blank?' placeholder':''}" data-cmd="cursor:${b}" data-field="${n}">${value}${endCaret}</span>`;
        });
        const [a,b,c,d]=values;
        if (form.kind==='fraction') html+=`<span class="ratio"><span>${a}</span><span>${b}</span></span>`;
        else if (form.kind==='^') html+=`<sup>${a}</sup>`;
        else if (form.kind==='abs') html+=`<span class="absolute">${a}</span>`;
        else if (form.kind==='log') html+=`log${b?'<sub>'+b+'</sub>':''}(${a})`;
        else if (['sum','product','integral'].includes(form.kind)) {
          const integral=form.kind==='integral';
          const sign=integral?'∫':form.kind==='sum'?'∑':'∏';
          const low=integral?c:b+'='+c;
          html+=`<span class="bounded ${form.kind}"><span class="limits"><span>${d}</span><b>${sign}</b><span>${low}</span></span><span>${integral?a+' d'+b:'('+a+')'}</span></span>`;
        }
        else if (form.kind==='derivative'||form.kind==='evaluated') {
          const point=form.kind==='evaluated', power=point?d:c;
          const superscript=power?'<sup>'+power+'</sup>':'';
          // Repeated symbols are echoes. Only one copy carries a live caret.
          const copy=i=>escape(source.slice(...form.slots[i]))||'▫';
          const exponent=power?'<sup>'+copy(values.length-1)+'</sup>':'';
          html+=`<span class="diff"><span class="ratio"><span>d${superscript}</span><span>d${b}${exponent}</span></span>(${a})${point?'<span class="at-value"><sub>'+copy(1)+'='+c+'</sub></span>':''}</span>`;
        }
        else if (symbols[form.kind]) html+=symbols[form.kind]+'('+a+', '+b+')';
        else html+=`<span class="radical">${b?'<sup>'+b+'</sup>':form.kind==='cbrt'?'<sup>3</sup>':''}√<span>${a}</span></span>`;
        i=form.end;
        continue;
      }
      html+=at(i);
      const char=String.fromCodePoint(source.codePointAt(i));
      const power=char==='^' && source.slice(i+1,to).match(/^(-?\d+(?:\.\d+)?|[a-z])(?![a-z0-9.^])/i);
      if (power && cursor!==i+1) {
        const end=i+1+power[0].length;
        html+='<sup>'+range(i+1,end,depth+1)+'</sup>';
        i=end;
      } else if (source.startsWith('->',i) && cursor!==i+1) {
        html+='→'; i+=2;
      } else if (!live && /^pi\b/i.test(source.slice(i,to))) {
        html+='π'; i+=2;
      } else {
        const letter=/[a-z]/i.test(char) && !/[a-z]/i.test(source[i-1]??'') && !/[a-z]/i.test(source[i+1]??'');
        const symbol=char==='*'||char==='×'?'·':escape(pretty(char));
        html+=point(i,letter?'<var>'+symbol+'</var>':symbol);
        i+=char.length;
      }
    }
    return html;
  }
  return range(0,source.length,0)+at(source.length);
}

export function gallery(index) {
  return `<div class="template-grid">${palette.map((n,i)=>{
    const [name,formula]=templates[n];
    const icon=({9:'C',10:'P',11:'mod',12:'∑',13:'∏',14:'∫',15:'d',16:'d²',17:'dⁿ'})[n];
    const art=n>=15?'<span class="ratio"><span>'+icon+'</span><span>d▫</span></span>':
      n>=12?'<span class="operator-icon">'+icon+'</span>▫':icon||(n===3||n===6?'x':'')+mathHTML(formula);
    return `<button data-cmd="option:${i}" title="${name}" aria-label="${name}" class="${i===index?'highlight':''}">${art}</button>`;
  }).join('')}</div>`;
}
