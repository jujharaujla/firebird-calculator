// LinRegMx and LinRegBx share a least-squares fit. Only finite numeric lists
// or named columns are accepted. Never evaluate a command from a backup.
const numeric=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const fn=/^f[1-9]\d?$/i;
const listName=/^[a-z][a-z\d_]{0,14}(?:\[\])?$/i;
const valid=list=>Array.isArray(list)&&list.length<=120&&list.length>0&&list.every(Number.isFinite);

export function parseList(text,lists={}) {
  const s=text.trim().replaceAll('−','-');
  if (listName.test(s)) {
    const name=s.toLowerCase().replace(/\[\]$/,'');
    if (!Object.hasOwn(lists,name) || !valid(lists[name])) throw Error('Choose a numeric list in this problem.');
    return lists[name].slice();
  }
  const body=s.startsWith('{')&&s.endsWith('}')?s.slice(1,-1).trim():s;
  const values=body.split(/\s*,\s*|\s+/).map(t=>numeric.test(t)?Number(t):NaN);
  if (!valid(values)) throw Error('Use 1 to 120 numbers separated by commas.');
  return values;
}

// Compensated summation of small deviations avoids cancellation in data
// such as timestamps that span a small range relative to their offset.
function sum(list) {
  let value=0,error=0;
  for (const item of list) {
    const delta=item-error,next=value+delta;
    error=(next-value)-delta;
    value=next;
  }
  return value;
}

export function linearFit(x,y,frequency=[1],mode='mx',category=null,include=null) {
  if (!['mx','bx'].includes(mode)||!valid(x)||!valid(y)||x.length!==y.length)
    throw Error('Use X and Y lists of equal length.');
  if (!valid(frequency)||![1,x.length].includes(frequency.length)||frequency.some(f=>f<0))
    throw Error('Use nonnegative frequencies matching the lists.');
  if (category||include) {
    if (!valid(category)||category.length!==x.length||!valid(include))
      throw Error('Set both category fields. Match the X List length in Category List.');
  }
  const xx=[],yy=[],w=[];
  for (let i=0;i<x.length;i++) {
    const count=frequency.length===1?frequency[0]:frequency[i];
    if (count>0&&(!category||include.includes(category[i]))) {
      xx.push(x[i]);yy.push(y[i]);w.push(count);
    }
  }
  if (xx.length<2) throw Error('Select at least two pairs of data.');
  const total=sum(w);
  const centered=v=>{
    const offset=sum(v.map((a,i)=>(a-v[0])*w[i]))/total;
    return [v.map(a=>(a-v[0])-offset),v[0]+offset];
  };
  const [u,meanX]=centered(xx),[v,meanY]=centered(yy);
  const product=(p,q)=>sum(w.map((f,i)=>p[i]*q[i]*f));
  const sxx=product(u,u),syy=product(v,v),sxy=product(u,v);
  if (!sxx) throw Error('The X List needs two distinct values.');
  const slope=sxy/sxx,intercept=meanY-slope*meanX;
  const r=syy===0?null:Math.max(-1,Math.min(1,sxy/Math.sqrt(sxx)/Math.sqrt(syy)));
  if (![sxx,syy,sxy,total,slope,intercept,r??0].every(Number.isFinite)) throw Error('Regression outside numeric range.');
  const resid=v.map((a,i)=>a-slope*u[i]);
  if (!resid.every(Number.isFinite)) throw Error('Residual outside numeric range.');
  const coefficients=mode==='mx'?{m:slope,b:intercept}:{a:intercept,b:slope};
  return {mode,x:xx,y:yy,w,resid,coefficients,slope,intercept,r,r2:r===null?null:r*r};
}
export function snapshot(fit) {
  const {mode,x,y,w}=fit;
  return {mode,x,y,w};
}
export function readFit(data) {
  if (!data||!valid(data.w)||!['mx','bx'].includes(data.mode)) return null;
  try {return snapshot(linearFit(data.x,data.y,data.w,data.mode));}
  catch {return null;}
}
export const fitOf=source=>linearFit(source.x,source.y,source.w,source.mode);
export function readModels(source) {
  const result={};
  for (let i=1;i<=99;i++) {
    const pair=source?.['f'+i];
    if (valid(pair)&&pair.length===2) result['f'+i]=pair.slice();
  }
  return result;
}
export function modelEquation([m,b],variable='x') {
  return String(m)+'*'+variable+(b<0?'':'+')+b;
}

export function parseRegression(text,lists={}) {
  const match=/^linreg(mx|bx)\s+(.+?)(?:\s*:\s*copyvar\s+stat\.regeqn\s*,\s*(f[1-9]\d?))?(?:\s*:\s*stat\.results)?$/i.exec(text.trim());
  if (!match) throw Error('Use LinRegMx X List, Y List with optional frequencies.');
  const [,mode,raw,name]=match;
  const args=raw.split(/,(?![^{}]*\})/).map(v=>v.trim());
  if (![2,3,5].includes(args.length)) throw Error('Check X, Y, Frequency and both category lists.');
  const [x,y,w,category,include]=args.map((v,i)=>i===2&&!v?[1]:parseList(v,lists));
  return {fit:linearFit(x,y,w,mode.toLowerCase(),category,include),name:name?.toLowerCase()};
}
export function regressionCommand(mode,fields) {
  const {x,y,save,frequency,category,include}=fields;
  const list=value=>listName.test(value)||value.startsWith('{')?value:'{'+value+'}';
  const args=[list(x),list(y),!frequency?'1':numeric.test(frequency)?frequency:list(frequency)];
  if (category||include) args.push(list(category),list(include));
  if (save&&!fn.test(save)) throw Error('Save to f1 through f99, or leave blank.');
  return (mode==='bx'?'LinRegBx ':'LinRegMx ')+args.join(',')+
    (save?': CopyVar stat.RegEqn,'+save.toLowerCase():'')+': stat.results';
}

export function expandStatistics(text,scope) {
  if (!/\bstat\.|\bf\d+\s*\(/i.test(text)) return text;
  const fit=scope.stat?fitOf(scope.stat):null;
  let expr=text.replace(/\bstat\.([a-z0-9²]+)(?:\[(\d+)\])?/gi,(_,key,at)=>{
    if (!fit) throw Error('Run a regression in this problem first.');
    const name=key.toLowerCase().replace('²','2');
    const values={...fit.coefficients,r:fit.r,r2:fit.r2,resid:fit.resid,xreg:fit.x,yreg:fit.y,freqreg:fit.w};
    let v=values[name];
    if (Array.isArray(v)&&at) v=v[Number(at)-1];
    else if (at) throw Error('Only lists use a row index.');
    if (!Number.isFinite(v)) throw Error('Choose a numeric result or list element.');
    return '('+v+')';
  });
  // Function arguments can contain nested calls. Expand one innermost
  // saved function at a time, with a hard cap on the ARM input length.
  for (let repeat=0;repeat<24;repeat++) {
    const match=[...expr.matchAll(/\b(f[1-9]\d?)\s*\(/gi)].at(-1);
    if (!match) return expr;
    const pair=scope.models?.[match[1].toLowerCase()];
    if (!pair) throw Error('No regression is saved to '+match[1]+'.');
    const start=match.index+match[0].length;
    let end=start,depth=1;
    while (end<expr.length) {
      if (expr[end]==='(') depth++;
      if (expr[end]===')' && --depth===0) break;
      end++;
    }
    if (depth!==0||end===start) throw Error('Supply a value for '+match[1]+'.');
    expr=expr.slice(0,match.index)+'('+modelEquation(pair,'('+expr.slice(start,end)+')')+')'+expr.slice(end+1);
    if (expr.length>240) throw Error('Expanded equation is too long.');
  }
  throw Error('Too many nested function calls.');
}
