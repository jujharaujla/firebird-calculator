import {answerText,maxSide} from './answer-data.js';
import {factorText,fractionParts} from './number-tools.js';
import { escape } from './ui.js';
import { pretty, format } from './workspace.js';

export function numericAnswer(row,digits) {
  if (typeof row.logical==='boolean')return String(row.logical);
  if (row.noSolution) return '"No solution found"';
  if (row.factor) return mathHTML(factorText(row.v));
  if (row.mixed&&row.exact) {
    const {whole,remainder,denominator}=fractionParts(row.exact);
    if (whole&&remainder) return pretty(String(whole))+numericAnswer({exact:remainder+'/'+denominator},digits);
  }
  if (row.list||row.matrix||row.complex||row.system) return mathHTML(answerText(row,x=>format(x,digits)));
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
  ['Piecewise function, 2 pieces','piecewise(,,,)',10],['Piecewise function, n pieces…','piecewise(,,,,,)',10],
  ['System of 2 equations','system(,)',7],['System of n equations…','system(,,)',7],
  ['Degrees, minutes, seconds','dms(,,)',4],
  ['2 × 2 matrix','[[,][,]]',2],['1 × 2 matrix','[[,]]',2],['2 × 1 matrix','[[][]]',2],
  ['m × n matrix…','[[,][,]]',2],
];
// Separate the 11-column handheld palette from the existing numeric
// shortcuts. Both it and the full Catalog insert the same expressions.
export const palette=[0,3,1,2,8,5,18,19,20,21,4,22,23,24,25,26,12,13,15,16,17,14];
const bounded={sumseq:'sum',sum:'sum','∑':'sum','σ':'sum',prodseq:'product',product:'product',
  '∏':'product',nint:'integral',integral:'integral','∫':'integral'};

// Record separators only at their own nesting depth. The same ranges
// drive hit testing, keyboard navigation and typesetting.
function groups(source) {
  const opening={'(':')','[':']','{':'}'};
  const stack=[],result=new Map();
  for(let i=0;i<source.length;++i) {
    const c=source[i],top=stack.at(-1);
    if (opening[c]) stack.push({start:i,close:opening[c],commas:[]});
    else if (top && c===',') top.commas.push(i);
    else if (top && c==='=') top.equal=i;
    else if (top && c===top.close) {
      stack.pop();
      result.set(top.start,{...top,end:i+1});
    }
  }
  return result;
}
const slotsOf=({start,commas,end})=>[start,...commas].map((x,i)=>[x+1,commas[i]??end-1]);
function matrixFields(start,end,pairs) {
  const slots=[];
  let cols=0;
  for(let pos=start+1;pos<end-1;) {
    const row=pairs.get(pos);
    if (!row || row.close!==']' || row.end>=end) return;
    const next=slotsOf(row);
    if (cols && cols!==next.length) return;
    cols=next.length;
    slots.push(...next);
    pos=row.end;
    if (cols>10 || slots.length>cols*10) return;
  }
  if (cols) return {slots,cols};
}

export function fields(source,pairs=groups(source)) {
  const result=new Map();
  const add=(start,end,kind,slots,loose=false)=>result.set(start,{start,end,kind,slots,loose});
  const operators=['sqrt','√','cbrt','root','abs','log','ncr','npr','mod','^','piecewise','system','dms',
    ...Object.keys(bounded),'nderivative','derivative','\uf008'];
  for (const [open,{end,commas,equal}] of pairs) {
    const before=source.slice(0,open).toLowerCase();
    if (source[open]==='[') {
      const grid=matrixFields(open,end,pairs);
      if (grid)result.set(open,{start:open,end,kind:'matrix',...grid});
      else if (commas.length && commas.length<maxSide &&
          (!before.trimEnd()||'(:,=+-*/^'.includes(before.trimEnd().at(-1)))) {
        // A standalone [x,y] is one row. A trailing subscript or the
        // inner row of a full matrix must not gain another pair of bars.
        const slots=slotsOf(pairs.get(open));
        result.set(open,{start:open,end,kind:'matrix',cols:slots.length,slots});
      }
      continue;
    }
    if (source[open]==='{') {
      if (/(?:^|[^a-z])linsolve\s*\(\s*$/i.test(before)) {
        const slots=slotsOf(pairs.get(open));
        if (slots.length<=10)result.set(open,{start:open,end,kind:'systems',cols:1,slots});
      }
      continue;
    }
    const tag=operators.find(k=>before.endsWith(k) && (k==='^' || !/[a-z]/.test(before.at(-k.length-1)??'')));
    if (tag) {
      if (tag==='piecewise'||tag==='system') {
        const slots=slotsOf(pairs.get(open)),cols=tag==='piecewise'?2:1;
        if (slots.length<=cols*10) {
          const start=open-tag.length;
          result.set(start,{start,end,kind:tag,cols,slots});
        }
        continue;
      }
      if (tag==='dms') {
        if (commas.length===2) add(open-tag.length,end,tag,slotsOf(pairs.get(open)));
        continue;
      }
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
  for (const match of source.matchAll(/(?:^|[+\-=(,→{\[])\s*(\d+(?:\.\d+)?)(\s*[÷/]\s*)(\d+(?:\.\d+)?)(?=\s*(?:$|[+\-),→}\]]))/g)) {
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
      if (form.cols && (key==='ArrowUp'||key==='ArrowDown')) {
        const next=i+(key==='ArrowUp'?-1:1)*form.cols;
        const slot=slots[next];
        return slot?Math.min(slot[0]+cursor-from,slot[1]):cursor;
      }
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

// Reapplying a two-row template while editing a piece or an equation
// inserts one new row below the current row, keeping the others intact.
export function extendTemplate(source,cursor,index) {
  const f=innermost(source,cursor);
  if (!f||!(index===18&&f.kind==='piecewise'||index===20&&['system','systems'].includes(f.kind)))return;
  if (f.slots.length>=10*f.cols)throw Error('Use at most 10 rows.');
  const i=f.slots.findIndex(([a,b])=>a<=cursor&&cursor<=b);
  if (i===-1)return;
  const last=(Math.floor(i/f.cols)+1)*f.cols-1;
  const pad=last>=f.slots.length?1:0;
  const pos=f.slots[last-pad][1],text=','.repeat(f.cols+pad);
  return {input:source.slice(0,pos)+text+source.slice(pos),cursor:pos+1+pad};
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
  if (!/[/÷]/.test(source)||/[\[\]{}]/.test(source)) return;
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
// Standard command capitalization is a display property. Keep the typed
// spelling in history and leave every caret and hit target at its own index.
const commandCase=new Map(('nSolve linSolve polyRoots cPolyRoots nDerivative nInt nfMin nfMax normPdf normCdf '+
  'tPdf tCdf invNorm invT chi2Pdf chi2Cdf invChi2 FPdf FCdf invF binomPdf binomCdf poissPdf poissCdf geomPdf geomCdf '+
  'invBinom invBinomN approxFraction approxRational properFrac iPart fPart intDiv nCr nPr randInt randNorm randBin randMat randSamp '+
  'stdDevPop stdDevSamp varSamp varPop deltaList cumSum rowDim colDim rowSwap mRow mRowAdd rowAdd newMat '+
  'colAugment list2mat mat2list unitV dotP crossP tvmN tvmI tvmPV tvmPmt tvmFV getLockInfo').split(' ').map(k=>[k.toLowerCase(),k]));
// Each visible field has a continuous range in the underlying expression.
// Shift+arrows can select its characters or a whole template. Never leave
// half a function name, a fraction delimiter or a matrix bracket selected.
export function selectionStep(source,anchor,cursor,right,history=false) {
  const direction=right?1:-1;
  let edge=Math.min(source.length,Math.max(0,cursor+direction));
  const pair=right?source.slice(cursor,cursor+2):source.slice(Math.max(0,cursor-2),cursor);
  if(['<=','>=','!=','<>','->'].includes(pair) || history&&/^pi$/i.test(pair))edge+=direction;
  // Don't bisect a two-code-unit symbol at the cursor.
  if(edge>0 && edge<source.length && /[\uDC00-\uDFFF]/.test(source[edge]))edge+=direction;
  edge=Math.min(source.length,Math.max(0,edge));
  // Resolve nested fields first. Moving across the boundary of the
  // innermost one selects that template before extending into its parent.
  const forms=[...fields(source).values()];
  if(history) {
    const sides=quotient(source);
    if (sides&&!forms.some(f=>f.start===0&&f.end===source.length)) {
      const a=source.indexOf(sides[0]),b=source.lastIndexOf(sides[1]);
      forms.push({start:0,end:source.length,slots:[[a,a+sides[0].length],[b,b+sides[1].length]]});
    }
    // From the outside of a single-argument call, the first Shift+arrow
    // picks its structured argument. A second press includes the call.
    const prefix=/^[a-z][a-z0-9]*\(/i.exec(source)?.[0];
    if(prefix&&source.endsWith(')')&&forms.some(f=>f.start===prefix.length&&f.end===source.length-1)){
      const start=prefix.length,end=source.length-1;
      if(cursor===anchor&&cursor===(right?0:source.length))
        return {anchor:right?start:end,cursor:right?end:start};
      forms.push({start:0,end:source.length,slots:[[start,end]]});
    }
  }
  forms.sort((a,b)=>(a.end-a.start)-(b.end-b.start));
  for(const {start,end,slots} of forms) {
    const from=Math.min(anchor,edge),to=Math.max(anchor,edge);
    if(from===to||to<=start||from>=end||from<=start&&to>=end)continue;
    if(slots.some(([a,b])=>from>=a&&to<=b))continue;
    if(anchor>start&&anchor<end)anchor=right?start:end;
    edge=right?Math.max(edge,end):Math.min(edge,start);
  }
  return {anchor:anchor===edge?null:anchor,cursor:edge};
}

// Draw tall punctuation at the height of its content. Keep real text for
// copying and assistive technology, and keep the normal cursor indices.
function delimiter(side,index,live) {
  const left=side==='(';
  const path=left?'M7 1 Q-2 30 7 59':'M1 1 Q10 30 1 59';
  const cmd=live?' data-cmd="cursor:'+index+'"':'';
  return '<span class="math-delimiter"'+cmd+'><span class="sr-only">'+side+'</span>'+
    '<svg aria-hidden="true" viewBox="0 0 8 60" preserveAspectRatio="none"><path d="'+path+'"/></svg></span>';
}
const rootStem='<span class="root-stem"><span class="sr-only">√</span>'+
  '<svg aria-hidden="true" viewBox="0 0 18 64" preserveAspectRatio="none"><path d="M0 50 L4 49 L8 62 L13 0.7 H18"/></svg></span>';

export function mathHTML(source,cursor=null,selection=null,scope=null) {
  source=source.replace(/\b[a-z][a-z0-9]+(?=\s*\()/gi,s=>commandCase.get(s.toLowerCase())??s);
  const live=cursor!==null, pairs=groups(source), forms=fields(source,pairs);
  if (!live) {
    const sides=quotient(source);
    if (sides) {
      const whole=selection&&selection[0]===0&&selection[1]===source.length;
      const side=(s,start)=>{
        const range=selection&&!whole?[Math.max(0,selection[0]-start),Math.min(s.length,selection[1]-start)]:null;
        return mathHTML(s,null,range&&range[0]<range[1]?range:null,scope);
      };
      const top=side(sides[0],source.indexOf(sides[0]));
      const bottom=side(sides[1],source.lastIndexOf(sides[1]));
      const html=`<span class="ratio"><span>${top}</span><span class="sr-only">/</span><span>${bottom}</span></span>`;
      return whole?'<mark>'+html+'</mark>':html;
    }
  }
  // User-defined names on the Scratchpad use math italics. Keep the
  // individual cursor targets and leave built-in commands upright.
  const italic=new Set();
  if(scope) for(const token of source.matchAll(/[a-z][a-z0-9]+/gi)) {
    const id=token[0].toLowerCase();
    if([scope.functions,scope.vars,scope.collections].some(dict=>dict && Object.hasOwn(dict,id)))
      for(let n=0;n<id.length;n++) italic.add(token.index+n);
  }
  // A range crossing one bracket still needs an unbroken selection mark.
  // Scale only complete groups containing a two-dimensional field.
  const fences=new Map();
  const tall=[...forms.values()].filter(f=>f.kind!=='^' && f.kind!=='dms');
  if(tall.length) for(const [i,{end,close}] of pairs){
    if(close!==')' || forms.has(i))continue;
    if(selection && ((selection[0]<=i && i<selection[1]) !== (selection[0]<end && end<=selection[1])))continue;
    if(tall.some(f=>f.start>i && f.end<end))fences.set(i,end);
  }
  const at=i=>cursor===i?caret:'';
  const point=(i,content)=>live?`<span data-cmd="cursor:${i}">${content}</span>`:content;
  function range(from,to,depth,markedParent=false) {
    let html='',marked=false;
    for (let i=from;i<to;) {
      const form=forms.get(i),structured=form && form.end<=to && depth<12;
      if (selection&&!markedParent) {
        const next=selection[0]<=i && (structured?form.end:i+1)<=selection[1];
        if(next!==marked)html+=next?'<mark>':'</mark>';
        marked=next;
      }
      const end=fences.get(i);
      if(!structured && end!==undefined && end<=to && depth<12){
        const inner=range(i+1,end-1,depth+1,markedParent||marked);
        html+=at(i)+'<span class="math-fenced">'+delimiter('(',i,live)+
          '<span>'+inner+at(end-1)+'</span>'+delimiter(')',end-1,live)+'</span>';
        i=end;
        continue;
      }
      if (structured) {
        if (!form.loose) html+=at(i);
        const values=form.slots.map(([a,b],n)=>{
          const value=range(a,b,depth+1,markedParent||marked);
          const endCaret=form.loose && n===1?'':at(b);
          if (!live) return value || '▫';
          const blank=a===b;
          return `<span class="math-field${blank?' placeholder':''}" data-cmd="cursor:${b}" data-field="${n}">${value}${endCaret}</span>`;
        });
        const [a,b,c,d]=values;
        if (form.cols) {
          const matrix=form.kind==='matrix';
          const rows=[];
          const pieces=form.kind==='piecewise';
          for (let j=0;j<values.length;j+=form.cols) {
            const cells=values.slice(j,j+form.cols);
            if (pieces && !live && (!cells[1]||form.slots[j+1][0]===form.slots[j+1][1]))
              cells[1]='<span class="otherwise">otherwise</span>';
            rows.push('<span class="math-row">'+cells.map((v,k)=>'<span>'+(pieces&&!k?v+',':v)+'</span>').join('')+'</span>');
          }
          html+='<span class="'+(matrix?'math-matrix':'math-system')+'">'+
            (matrix?'':'<svg viewBox="0 0 10 60" preserveAspectRatio="none" aria-hidden="true"><path d="M9 1 Q5 1 5 10V23 Q5 30 1 30 Q5 30 5 37V50 Q5 59 9 59"/></svg>')+
            '<span class="math-grid">'+rows.join('')+'</span></span>';
        }
        else if (form.kind==='dms') html+='<span class="angle-entry">'+a+'°'+b+'′'+c+'″</span>';
        else if (form.kind==='fraction') html+=`<span class="ratio"><span>${a}</span>${live?'':'<span class="sr-only">/</span>'}<span>${b}</span></span>`;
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
        else {
          const rank=b?'<sup>'+b+'</sup>':form.kind==='cbrt'?'<sup>3</sup>':'';
          const tallRoot=/class="(?:ratio|math-matrix|math-system|bounded|diff)\b/.test(a);
          html+='<span class="radical'+(tallRoot?' tall-root':'')+'">'+rank+(tallRoot?rootStem:'√')+'<span>'+a+'</span></span>';
        }
        i=form.end;
        continue;
      }
      html+=at(i);
      const char=String.fromCodePoint(source.codePointAt(i));
      // Exponentiation is right-associative. A typed 2^3^2 therefore
      // has a superscript inside the first superscript, like 2^(3^2).
      const power=char==='^' && depth<12 && source.slice(i+1,to).match(/^-?(?:\d+(?:\.\d+)?|[a-z])(?![a-z0-9.])(?:\^-?(?:\d+(?:\.\d+)?|[a-z])(?![a-z0-9.]))*/i);
      if (power) {
        const end=i+1+power[0].length;
        html+='<sup>'+range(i+1,end,depth+1,markedParent||marked)+'</sup>';
        i=end;
      } else if (['<=','>=','!=','<>'].includes(source.slice(i,i+2)) && cursor!==i+1 && i+1<to) {
        html+=point(i,char==='<' && source[i+1]==='='?'≤':char==='>'?'≥':'≠');i+=2;
      } else if (source.startsWith('->',i) && cursor!==i+1) {
        html+='→'; i+=2;
      } else if (!live && /^pi\b/i.test(source.slice(i,to))) {
        html+='π'; i+=2;
      } else {
        const letter=italic.has(i) || /[a-z]/i.test(char) && !/[a-z]/i.test(source[i-1]??'') && !/[a-z]/i.test(source[i+1]??'');
        const symbol=char==='*'||char==='×'?'·':escape(pretty(char));
        html+=point(i,letter?'<var>'+symbol+'</var>':symbol);
        i+=char.length;
      }
    }
    return html+(marked?'</mark>':'');
  }
  return range(0,source.length,0)+at(source.length);
}

// Tiny original vector diagrams, drawn in the same two rows as the
// handheld picker. The large Catalog grid reuses these glyphs.
export function templateIcon(n) {
  const slots=(...positions)=>positions.map(([x,y,w=5,h=6])=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="currentColor" stroke-dasharray="2 1"/>`).join('');
  const path=d=>`<path d="${d}" stroke="currentColor" fill="none" stroke-width="1.3"/>`;
  const label=(text,x,y,size=11)=>`<text x="${x}" y="${y}" fill="currentColor" font-size="${size}" text-anchor="middle">${text}</text>`;
  const grid=(rows,cols)=>{
    let body=path('M6 3H3V21H6M18 3H21V21H18');
    for(const y of rows===2?[5,13]:[9])for (const x of cols===2?[6,13]:[10])body+=slots([x,y,4,5]);
    return body;
  };
  let icon;
  if (n===0)icon=slots([9,2,6,7],[9,15,6,7])+path('M4 12H20');
  else if (n===3||n===8)icon=(n===3?slots([4,9,7,10]):label('e',8,19,17))+slots([14,3,6,7]);
  else if (n===1||n===2)icon=path('M2 13H5L8 20L12 6H23')+slots([14,9,6,8])+(n===2?slots([2,3,5,6]):'');
  else if (n===4)icon=path('M6 3V21M18 3V21')+slots([9,8,6,8]);
  else if (n===5)icon=label('log',8,15,11)+slots([14,16,3,4],[18,7,4,6]);
  else if (n===12||n===13||n===14)icon=label(n===12?'∑':n===13?'∏':'∫',9,17,16)+slots([7,1,4,3],[7,20,4,3],[17,9,5,7]);
  else if (n>=15&&n<=17)icon=label(n===15?'d':n===16?'d²':'dⁿ',11,10)+path('M3 12H21')+label('d',7,21)+slots([11,15,5,6]);
  else if (n>=18&&n<=21) {
    icon=path('M7 2Q4 2 4 6V9Q4 12 1 12Q4 12 4 15V18Q4 22 7 22');
    const width=n<=19?5:12;
    icon+=slots([8,4,width,5],[8,15,width,5]);
    if (n<=19)icon+=slots([16,4,5,5],[16,15,5,5]);
    if (n%2)icon+=label('⋯',14,14,10);
  } else if (n===22)icon=label('° ′ ″',12,13,13)+slots([1,13,4,5],[9,13,4,5],[17,13,4,5]);
  else if (n===26)icon=path('M5 3H2V21H5M19 3H22V21H19')+label('m×n',12,15,9);
  else if (n>=23&&n<=25)icon=grid(n===24?1:2,n===25?1:2);
  else return mathHTML(templates[n][1]);
  return `<svg class="form-glyph" viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;
}
export function gallery(index) {
  return `<div class="template-grid">${palette.map((n,i)=>{
    const [name]=templates[n],art=templateIcon(n);
    return `<button data-cmd="option:${i}" title="${name}" aria-label="${name}" class="${i===index?'highlight':''}">${art}</button>`;
  }).join('')}</div>`;
}
