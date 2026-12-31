// Calculator forms are descendants of the LCD. They always insert editable
// math, so the same operation can be corrected, copied or entered by hand.
import {$,dialog,close,escape} from './ui.js';
import {solveTVM,tvmKeys,readTVM} from './finance.js';
import {distributions} from './distributions.js';
import {variables} from './algebra.js';
import {saveFunction,graphName} from './functions.js';
import {readAnswer,answerText} from './answer-data.js';

export function put(calc,text,offset=text.length) {
  const lo=Math.min(calc.cursor,calc.anchor??calc.cursor),hi=Math.max(calc.cursor,calc.anchor??calc.cursor);
  calc.updateField({input:calc.input.slice(0,lo)+text+calc.input.slice(hi),cursor:lo+offset});
}
export function call(calc,name) {
  const lo=Math.min(calc.cursor,calc.anchor??calc.cursor),hi=Math.max(calc.cursor,calc.anchor??calc.cursor);
  const value=calc.input.slice(lo,hi);
  put(calc,name+'('+value+')',name.length+1+value.length);
}
export const buttons=(text='OK')=>`<div class="row"><button class="primary" type="submit">${text}</button><button class="secondary" type="button" data-action="cancel">Cancel</button></div>`;
export const field=(name,label,value='',attrs='')=>`<label><span>${label}</span><input name="${name}" value="${escape(String(value))}" autocomplete="off" spellcheck="false" ${attrs}></label>`;
export const choice=(name,label,values,index=0)=>`<label><span>${label}</span><select name="${name}">${values.map((text,i)=>`<option value="${i}" ${i===index?'selected':''}>${text}</option>`).join('')}</select></label>`;
export function form(kind,title,html,submit,ok='OK') {
  return dialog(title,`<form class="calc-panel" data-panel="${kind}">${html}${buttons(ok)}</form>`,submit);
}
const spin=(name,label,value,min=1,max=10)=>`<label><span>${label}</span><span class="stepper"><input name="${name}" inputmode="numeric" maxlength="2" value="${value}" data-min="${min}" data-max="${max}" autocomplete="off"><span aria-hidden="true"><button type="button" tabindex="-1" data-partner="${name}" data-step="1">▲</button><button type="button" tabindex="-1" data-partner="${name}" data-step="-1">▼</button></span></span></label>`;
function spinners(body) {
  const adjust=(input,delta)=>{
    input.value=String(Math.min(+input.dataset.max,Math.max(+input.dataset.min,(+input.value||0)+delta)));
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.focus({preventScroll:true});
    input.select();
  };
  body.querySelectorAll('[data-step]').forEach(button=>{
    button.onpointerdown=e=>e.preventDefault();
    button.onclick=()=>adjust(button.form.elements[button.dataset.partner],+button.dataset.step);
  });
  $('dialog').panelKey=(k,_shift,_ctrl,current)=>{
    if (!current?.dataset.min||!['ArrowUp','ArrowDown'].includes(k))return false;
    adjust(current,k==='ArrowUp'?1:-1);
    return true;
  };
  body.querySelector('.stepper input')?.select();
}
function count(data,name) {
  const n=Number(data.get(name));
  if (!Number.isInteger(n)||n<1||n>10)throw Error('Enter a whole number from 1 to 10.');
  return n;
}
export function distributionForm(calc,index) {
  const [title,fn,fields,defaults='']=distributions[index];
  const labels=fields.split(','),preset=defaults.split(',');
  const html=labels.map((name,i)=>field('arg'+i,name,preset[i]??'','maxlength="40"')).join('');
  form('distribution',title,html,data=>{
    const values=labels.map((_,i)=>data.get('arg'+i).trim());
    if (fn==='binomPdf'&&!values[2])values.pop();
    if(fn==='binomCdf'&&!values[3]&&values[2]==='0')values.splice(2);
    const missing=values.findIndex(x=>!x);
    if(missing!==-1)throw Error('Enter '+labels[missing]+'.');
    const q=fn+'('+values.join(',')+')';
    close();put(calc,q);
  });
}
export function linear(calc) {
  const byCount=n=>'xyztuvwabc'.slice(0,n).split('').join(',');
  const body=form('linear','Solve a System of Linear Equations',
    spin('equations','Number of equations',2)+field('letters','Variables',byCount(2),'maxlength="32"')+
    '<p>Enter variable names separated by commas</p>',data=>{
      const n=count(data,'equations'),names=variables(data.get('letters'));
      const text='linSolve({'+','.repeat(n-1)+'},{'+names.join(',')+'})';
      close();put(calc,text,text.indexOf('{')+1);
    });
  const letters=body.querySelector('[name=letters]');
  let auto=letters.value;
  body.querySelector('[name=equations]').oninput=event=>{
    const n=+event.target.value;
    if (n>0&&n<=10&&letters.value===auto)letters.value=auto=byCount(n);
  };
  spinners(body);
}
export function templateRows(calc,pieces) {
  const title=pieces?'Create Piecewise Function':'Create a System of Equations';
  const body=form('template-rows',title,spin('rows',pieces?'Number of function pieces':'Number of equations',3),data=>{
    const n=count(data,'rows'),prefix=pieces?'piecewise(':'system(';
    close();put(calc,prefix+','.repeat(n*(pieces?2:1)-1)+')',prefix.length);
  });
  spinners(body);
}
export function matrix(calc) {
  const body=form('matrix','Create a Matrix',spin('rows','Number of rows',2)+spin('cols','Number of columns',2),data=>{
    const rows=count(data,'rows'),cols=count(data,'cols');
    const text='['+('['+','.repeat(cols-1)+']').repeat(rows)+']';
    close();put(calc,text,2);
  });
  spinners(body);
}
const sub=n=>Array.from(String(n),x=>'₀₁₂₃₄₅₆₇₈₉'[+x]).join('');
const power=n=>n<2?'':Array.from(String(n),x=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[+x]).join('');
export function polynomialForm(calc) {
  const host=form('polynomial','Find Roots of a Polynomial',spin('degree','Degree',2)+choice('roots','Roots',['Real','Complex'],1),data=>{
    const n=count(data,'degree'),cmd=data.get('roots')==='1'?'cPolyRoots':'polyRoots';
    const indices=Array.from({length:n+1},(_,i)=>n-i);
    const equation=indices.map(i=>'a'+sub(i)+(i?'x'+power(i):'')).join(' + ')+' = 0';
    const fields=indices.map(i=>field('a'+i,'a'+sub(i)+'=',i===n?'1':'','maxlength="18" inputmode="decimal"')).join('');
    const el=form('coefficients','Roots of a Polynomial',
      `<p class="polynomial">${equation}</p>${fields}`,values=>{
        const factors=indices.map(i=>values.get('a'+i).trim()||'0');
        if (!factors.every(x=>/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(x)&&Number.isFinite(+x)))
          throw Error('Use numeric coefficients.');
        if (+factors[0]===0)throw Error('The leading coefficient cannot be zero.');
        const terms=factors.map((v,k)=>{
          if (!+v)return '';
          const i=n-k,sign=+v<0?'-':k?'+':'';
          const coefficient=i&&Math.abs(+v)===1?'':v.replace(/^[-+]/,'');
          return sign+coefficient+(i?'x'+(i>1?'^'+i:''):'');
        }).join('');
        const text=cmd+'('+terms+',x)';
        close();put(calc,text);
      });
    el.querySelector('input').select();
  });
  spinners(host);
}
export function derivative(calc) {
  form('derivative','Numerical Derivative at a Point',choice('order','Order',['First','Second','Specify'])+
    field('variable','Variable','x','maxlength="1"')+field('at','Value','','maxlength="28"'),data=>{
    const variable=variables(data.get('variable'))[0],value=data.get('at').trim();
    const order=['',',2',','][+data.get('order')];
    const text='nDerivative(,'+variable+'='+value+order+')';
    close();put(calc,text,text.indexOf('(')+1);
  });
}
function names(scope) {
  return [...Object.keys(scope.vars),...Object.keys(scope.collections),...Object.keys(scope.functions)].sort();
}
function definition(scope,key) {
  const fn=scope.functions[key];
  if (fn)return 'Define '+key+'('+fn.args.join(',')+')='+fn.body;
  return key+':='+(scope.collections[key]?answerText(scope.collections[key]):answerText({v:scope.vars[key],exact:scope.ratios[key]}));
}
export function recall(calc,functionsOnly=false) {
  const scope=calc.scope,all=names(scope).filter(k=>!functionsOnly||scope.functions[k]);
  const title=functionsOnly?'Functions in This Problem':'Recall Definition';
  if(!all.length)return dialog(title,'<p>No '+(functionsOnly?'functions':'variables')+' defined in this problem.</p><div class="row"><button class="primary" data-action="cancel">OK</button></div>');
  form('recall',title,choice('name',functionsOnly?'Function':'Variable',all)+
    '<p class="definition"></p>',data=>{
      const key=all[Number(data.get('name'))];
      close();put(calc,definition(scope,key));
    });
  const select=$('dialog-body').querySelector('select');
  const show=()=>$('dialog-body').querySelector('.definition').textContent=definition(scope,all[select.selectedIndex]);
  select.onchange=show;show();
}
export function done(calc,q) {
  const last=readAnswer(calc.doc.history.at(-1))??{v:0};
  return calc.record({q,done:true,...last});
}
export function clearLetters(calc) {
  const scope=calc.scope;
  const keys=names(scope).filter(k=>k.length===1&&!scope.locks.includes(k));
  if (!keys.length)throw Error('There are no unlocked single-letter variables.');
  form('clear-letters','Clear a–z',
    '<p>Delete the unlocked variables '+escape(keys.join(', '))+' in this problem?</p>',()=>{
      for (const k of keys) {
        delete scope.vars[k]; delete scope.ratios[k]; delete scope.collections[k];
        if (scope.functions[k])saveFunction(scope,k,null);
      }
      close();return done(calc,'ClearAZ');
    });
}
export function actionLine(calc,q) {
  if (q.startsWith('©'))return done(calc,q);
  if (/^clearaz$/i.test(q)) {clearLetters(calc);return true;}
  const change=/^(lock|unlock)\s+(.+)$/i.exec(q);
  if (!change)return;
  const {scope}=calc;
  const keys=change[2].split(',').map(x=>x.trim().toLowerCase());
  for(const k of keys) {
    if (!names(scope).includes(k)) throw Error('Choose a defined variable.');
    if (graphName(k)) throw Error('Graph functions are edited from Graphs.');
  }
  const locks=new Set(scope.locks);
  for(const key of keys)change[1].toLowerCase()==='lock'?locks.add(key):locks.delete(key);
  scope.locks=[...locks];
  return done(calc,q);
}

export function financeSolver(calc) {
  const {scope}=calc;
  const state=readTVM(scope.tvm)??[0,0,0,0,0,12,12,0];
  const labels=['N','I%','PV','Pmt','FV','PpY','CpY'];
  const body=dialog('Finance Solver',`<form class="calc-panel tvm" data-panel="finance">
      <div class="tvm-values">${labels.map((label,i)=>field(tvmKeys[i],label+' =',state[i],'maxlength="38" inputmode="decimal"')).join('')}
      ${choice('pmtat','PmtAt',['END','BEGIN'],state[7])}</div>
      <div class="row"><span class="tvm-prompt">Enter to solve</span><button type="button" class="primary" data-action="cancel">Close</button></div>
    </form>`,
    (_,el)=>{
      const target=tvmKeys.indexOf(document.activeElement.name);
      if(target<0||target>4) throw Error('Select N, I%, PV, Pmt or FV and press Enter.');
      const data=new FormData(el);
      const values=tvmKeys.map((k,i)=>{
        if(i===target)return 0;
        const text=data.get(k).trim();
        if(!text||!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(text)||!Number.isFinite(+text))
          throw Error('Enter a number for '+labels[i]+'.');
        return +text;
      });
      const answer=solveTVM(target,values);
      if (!el.isConnected||scope!==calc.scope)return;
      values[target]=answer;
      scope.tvm=values;
      const input=el.elements[tvmKeys[target]];
      input.value=String(+answer.toPrecision(14));
      body.querySelectorAll('.solved').forEach(row=>row.classList.remove('solved'));
      input.closest('label').classList.add('solved');
      body.querySelector('.tvm-prompt').textContent='Stored tvm.'+tvmKeys[target];
      input.select();
      // Keep Escape responsive during an IndexedDB write. changed() queues
      // this save before the next result and reports failures in the status bar.
      calc.touch();
    });
  const form=body.querySelector('form');
  form.elements.n.select();
  let auto=String(state[6]);
  form.elements.ppy.oninput=e=>{
    const c=form.elements.cpy;
    if (c.value===auto) c.value=auto=e.target.value;
  };
  form.oninput=()=>{
    body.querySelectorAll('.solved').forEach(row=>row.classList.remove('solved'));
    body.querySelector('.tvm-prompt').textContent='Enter to solve';
  };
}
