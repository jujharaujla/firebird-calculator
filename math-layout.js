import { escape } from './ui.js';
import { pretty } from './workspace.js';

// Templates are stored as ordinary expressions, so pasting, undo, old
// workspaces, the ARM engine and the exact arithmetic path use the same text.
export const templates = [
  ['Fraction','()/()',1],['Square root','sqrt()',5],['Nth root','root(,)',5],
  ['Power','^()',2],['Absolute value','abs()',4],['Logarithm with base','log(,)',4],
  ['Square','^2',2],['Cube root','cbrt()',5],['Exponential','e^()',3],
  ['Combinations','nCr(,)',4],['Permutations','nPr(,)',4],['Remainder','mod(,)',4],
];

function groups(source) {
  const stack=[], result=new Map();
  for (let i=0;i<source.length;i++) {
    if (source[i]==='(') stack.push({start:i,commas:[]});
    else if (source[i]===',' && stack.length) stack.at(-1).commas.push(i);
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
  const operators=['sqrt','√','cbrt','root','abs','log','ncr','npr','mod','^'];
  for (const [open,{end,commas}] of pairs) {
    const before=source.slice(0,open).toLowerCase();
    const tag=operators.find(k=>before.endsWith(k) && (k==='^' || !/[a-z]/.test(before.at(-k.length-1)??'')));
    if (tag) {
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
  if (values.every(s=>!s) || (i===1 && !values[1] && form.kind==='fraction')) {
    return {input:source.slice(0,start)+values[0]+source.slice(end),cursor:start+values[0].length};
  }
  return {input:source,cursor:i?slots[i-1][1]:start};
}

const caret='<i class="caret"></i>';
const symbols={ncr:'nCr',npr:'nPr',mod:'mod'};
export function mathHTML(source,cursor=null) {
  const live=cursor!==null, forms=fields(source);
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
        const [a,b]=values;
        if (form.kind==='fraction') html+=`<span class="ratio"><span>${a}</span><span>${b}</span></span>`;
        else if (form.kind==='^') html+=`<sup>${a}</sup>`;
        else if (form.kind==='abs') html+=`<span class="absolute">${a}</span>`;
        else if (form.kind==='log') html+=`log${b?'<sub>'+b+'</sub>':''}(${a})`;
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
        html+=point(i,escape(pretty(char)));
        i+=char.length;
      }
    }
    return html;
  }
  return range(0,source.length,0)+at(source.length);
}

export function gallery(index) {
  return `<div class="template-grid">${templates.map(([name,formula],i)=>
    `<button data-cmd="option:${i}" title="${name}" aria-label="${name}" class="${i===index?'highlight':''}">${i===3 || i===6?'x':''}${mathHTML(formula)}</button>`).join('')}</div>`;
}
