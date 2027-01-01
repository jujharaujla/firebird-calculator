import {summaryValue} from './descriptive.js';
import {financeNames,expandTVM} from './finance.js';
import {distributionNames} from './distributions.js';
import {expandStatistics} from './regression.js';

// A function is stored as data and compiled into the same arithmetic syntax
// as a typed expression. Nothing from a workspace is JavaScript source.
const builtins=new Set(('pi e ans define delvar constructor prototype when piecewise system not true false undef and or degree dms '+
  'sin cos tan asin acos atan sinh cosh tanh sec csc cot sech csch coth asinh acosh atanh '+
  'asec acsc acot asech acsch acoth sqrt cbrt abs ln log exp floor ceil round sign deg rad log2 int root '+
  'ipart fpart ceiling remain intdiv min max hypot mod ncr npr atan2 gcd lcm nsolve '+
  'linsolve polyroots cpolyroots real imag conj angle abs complex factor approx approxfraction approxrational decimal '+
  'det ref rref identity diag augment colaugment transpose dim rowdim coldim trace norm inverse simult dotp crossp '+
  'newmat newlist seq fill mean median variance varpop varsamp stddev stddevpop stddevsamp sorta sortd '+
  'rand randint randnorm randbinom randmat randpoly randseed randbin randsamp list2mat mat2list unitv cumsum deltalist getlockinfo lock unlock clearaz nfmin nfmax rownorm colnorm rowswap rowadd mrow mrowadd gcd lcm numerator denominator properfrac '+
  'sumseq prodseq sum product nint integral nderivative derivative at onevar twovar linregmx linregbx').split(' '));
for(const name of [...distributionNames,...financeNames])builtins.add(name);
const binder=/^(?:seq|sumseq|prodseq|sum|product|nint|integral|nderivative|derivative|at)$/;
const normalized=source=>source.replace(/[∑Σ]/g,'sumseq').replace(/[∏Π]/g,'prodseq')
  .replaceAll('∫','nint').replaceAll('\uf008','nderivative');
export const graphName=name=>/^f[1-9]\d?$/.test(name);
const validName=s=>typeof s==='string'&&/^[a-z][a-z0-9]{0,15}$/.test(s)&&
  !builtins.has(s)&&!/^arc(?:sin|cos|tan|sec|csc|cot)h?$/.test(s)&&(!/^f\d+$/.test(s)||graphName(s));
export const variableName=s=>validName(s)&&!graphName(s);
const maxFunctions=128;
const invalid=()=>{throw Error('Use Define f(x)=x² or f(x):=x².');};
const long=()=>{throw Error('Expanded equation is too long.');};

function validate(name,args,body) {
  if (!validName(name)) throw Error('Choose a free name of up to 16 letters and digits.');
  if (!Array.isArray(args)||!args.length||args.length>6||!args.every(p=>validName(p)&&p!==name&&!graphName(p))||
      new Set(args).size!==args.length) throw Error('Use 1 to 6 different parameter names.');
  if (graphName(name)&&(args.length!==1||args[0]!=='x')) throw Error('Use x as the parameter for '+name+'(x).');
  if (typeof body!=='string'||!body.trim()||body.length>240||/[;:{}\\"'\x00-\x08\x0a-\x1f]/.test(body)||/[<>]/.test(body)&&(!/\b(?:when|piecewise|not)\s*\(/i.test(body)||/<\/?[a-z][a-z0-9]*\s*>/i.test(body))) invalid();
}
export function readFunctions(raw) {
  const result={};
  if (raw&&typeof raw==='object'&&!Array.isArray(raw)) {
    for (const [name,item] of Object.entries(raw).slice(0,maxFunctions)) {
      try {
        validate(name,item?.args,item?.body);
        result[name]={args:item.args.slice(),body:item.body};
      } catch { /* Ignore invalid records without changing valid functions. */ }
    }
  }
  return result;
}
export function parseDefinition(text) {
  const q=text.trim();
  const remove=/^delvar\s+([a-z][a-z0-9]*)$/i.exec(q);
  if (remove) return {name:remove[1].toLowerCase(),remove:true};
  const define=/^define\s+/i.test(q);
  const clause=/^([a-z][a-z0-9]*)\s*\(([^()]*)\)\s*(:?=)\s*(.*)$/i.exec(q.replace(/^define\s+/i,''));
  const arrow=/^(.+?)\s*(?:→|->)\s*([a-z][a-z0-9]*)\s*\(([^()]*)\)$/i.exec(q);
  if (!clause&&!arrow) {
    if (define||/^delvar\b/i.test(q)) invalid();
    return null;
  }
  if (clause&&!define&&clause[3]!==':=') return null;
  const name=(clause?.[1]??arrow[2]).toLowerCase();
  const args=(clause?.[2]??arrow[3]).split(',').map(x=>x.trim().toLowerCase());
  const body=(clause?.[4]??arrow[1]).trim();
  validate(name,args,body);
  return {name,args,body};
}

function argumentsAt(input,start) {
  const values=[];
  let depth=0,from=start;
  for (let i=start;i<input.length;i++) {
    const c=input[i];
    if ('([{'.includes(c)) depth++;
    else if (!depth&&(c===','||c===')')) {
      if (values.length>8) invalid();
      values.push(input.slice(from,i).trim());
      if (c===')') return {values,end:i+1};
      from=i+1;
    } else if (')]}'.includes(c)) depth--;
  }
  throw Error('Check the parentheses.');
}

// Expand only complete identifiers. Nested calls, decimal exponents,
// juxtaposed factors and the variables of finite sums keep their meaning.
export function expandFunctions(text,scope) {
  if(scope.summary)text=text.replace(/\bstat\.([a-z0-9²]+)\b/gi,(_,key)=>'('+summaryValue(scope.summary,key)+')');
  const functions=scope.functions||{};
  if (!Object.keys(functions).length) return expandTVM(expandStatistics(text,scope),scope);
  let remaining=3000,calls=0;
  const letters=raw=>raw.match(/[a-z][a-z0-9]*/gi)?.map(s=>s.toLowerCase())??[];
  const allocate=(expr,params)=>{
    const used=new Set();
    const include=raw=>{
      for (const token of letters(raw)) {
        if (used.has(token)) continue;
        used.add(token);
        if (Object.hasOwn(functions,token)) include(functions[token].body);
      }
    };
    include(expr);
    for (const value of params.values()) include(value);
    const name=[...'zywvutsrqponmlkjihgfdcba'].find(x=>!used.has(x));
    if (!name) throw Error('Use a different index variable.');
    return name;
  };
  function visit(source,params,stack,depth) {
    if (depth>32) throw Error('Too many nested function calls.');
    source=normalized(source);
    let output='',end=0;
    const tokens=/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|stat\.[a-z0-9²]+|_[a-z]+|[a-z][a-z0-9]*/gi;
    let token;
    while ((token=tokens.exec(source))) {
      if (--remaining<0) long();
      const name=token[0].toLowerCase();
      const param=params.get(name);
      const fn=Object.hasOwn(functions,name)?functions[name]:null;
      const opening=/^\s*\(/.exec(source.slice(tokens.lastIndex));
      const scoped=opening&&binder.test(name)&&
        !(['sum','product'].includes(name)&&argumentsAt(source,tokens.lastIndex+opening[0].length).values.length===1);
      if (!param&&!(fn&&opening)&&!scoped) continue;
      output+=source.slice(end,token.index);
      if (param) {
        output+=param;
        end=tokens.lastIndex;
      } else {
        const call=argumentsAt(source,tokens.lastIndex+opening[0].length);
        const args=call.values;
        if (fn) {
          if (stack.includes(name)||++calls>40) throw Error('Circular or deeply nested function definition.');
          if (args.length!==fn.args.length||args.some(x=>!x))
            throw Error('Supply '+fn.args.length+' value'+(fn.args.length===1?'':'s')+' for '+name+'.');
          const bindings=new Map(fn.args.map((key,i)=>[key,'('+visit(args[i],params,stack,depth+1)+')']));
          output+='('+visit(fn.body,bindings,[...stack,name],depth+1)+')';
        } else {
          // In sumSeq(expr,i,lo,hi), i binds only the first argument.
          // Keep free variables in both actual arguments and the bodies
          // of called functions separate from this local binding.
          const local=/^([a-df-z])(?:\s*=\s*(.+))?$/i.exec(args[1]??'');
          if (!local) throw Error('Check the index variable.');
          const letter=local[1].toLowerCase(),scope=new Map(params);
          const capture=[...params.values()].some(v=>letters(v).includes(letter))||
            letters(args[0]).some(key=>Object.hasOwn(functions,key)&&!params.has(key));
          const fresh=capture?allocate(args[0],params):letter;
          scope.set(letter,fresh);
          const body=visit(args[0],scope,stack,depth+1);
          let at=local[2]?'='+visit(local[2],params,stack,depth+1):'';
          if (!at&&/^(?:nderivative|derivative)$/.test(name)&&(capture||params.has(letter)))
            at='='+(params.get(letter)??letter);
          output+=name+'('+[body,fresh+at,...args.slice(2).map(v=>visit(v,params,stack,depth+1))].join(',')+')';
        }
        end=tokens.lastIndex=call.end;
      }
      if (output.length>255) long();
    }
    output+=source.slice(end);
    if (output.length>255) long();
    return output;
  }
  return expandTVM(expandStatistics(visit(text,new Map(),[],0),scope),scope);
}

export function proposed(scope,name,fn) {
  if (!Object.hasOwn(scope.functions,name)&&Object.keys(scope.functions).length>=maxFunctions)
    throw Error('Delete an unused function before adding more.');
  validate(name,fn.args,fn.body);
  const next={...scope,functions:{...scope.functions,[name]:fn}};
  // Check the complete call graph before publishing the new expression.
  const expanded=expandFunctions(name+'('+fn.args.map(()=>'1').join(',')+')',next);
  return {next,expanded};
}

const graphs=scope=>scope.pages?scope.pages.flatMap(p=>p.panes).filter(p=>p.last==='graph'||p.last==='table').map(p=>p.graph):[scope.graph];
const link=(g,name,body,activate)=>{
  const i=+name.slice(1)-1;
  while (g.functions.length<=i) {g.functions.push('');g.drafts.push('');}
  if (g.drafts[i]===g.functions[i]||!g.drafts[i]) g.drafts[i]=body;
  g.functions[i]=body;
  if (activate) {g.index=i;g.entry=false;g.relation=-1;}
};
export function saveFunction(scope,name,fn,fromGraph=null) {
  if (fn) scope.functions[name]={args:fn.args.slice(),body:fn.body};
  else delete scope.functions[name];
  if (!graphName(name)) return;
  delete scope.models[name];
  for (const g of graphs(scope)) {
    if (!fn) g.points=g.points.filter(p=>p.curve!==+name.slice(1)-1);
    if (g===fromGraph) continue;
    if (fn) link(g,name,fn.body,!fromGraph&&!g.drafts[g.index]?.trim());
    else {
      const i=+name.slice(1)-1;
      if (i<g.functions.length) {
        if (g.drafts[i]===g.functions[i]) g.drafts[i]='';
        g.functions[i]='';
        if (!g.functions.some(Boolean)&&!g.relations.length) g.entry=true;
      }
    }
  }
}
export function linkFunctions(g,scope) {
  for (const [name,fn] of Object.entries(scope.functions||{})) if (graphName(name))
    link(g,name,fn.body,!g.functions.some(Boolean));
}
