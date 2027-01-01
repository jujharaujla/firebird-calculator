// Calculator commands with structured arguments or answers. Scalar leaves
// use the same ARM engine and rational companion as ordinary calculations.
import {finance,financeNames} from './finance.js';
import {distribution,distributionNames} from './distributions.js';
import {numericExtremum} from './extrema.js';
import {splitTop} from './solve.js';
import {cellOp,exactValue} from './rational.js';
import {real,isList,isMatrix,isCell,maxList,maxSide,scalarAnswer,validSystem} from './answer-data.js';
import {linSolve} from './algebra.js';
import {polynomial,roots} from './polynomial.js';
import {complex,complexOp,conjugate,modulus,pair,promote} from './complex.js';
import {aggregate,integer,cellInt,asFraction,fractionParts,factorText,sumCells} from './number-tools.js';
import {grid,zero,one,transpose,joinColumns,product,dot,cross,eliminate,identity,square,
        matrixPower,simultaneous,inverse,determinant} from './matrices.js';

const functions=new Set(('nfmin nfmax seq system linsolve polyroots cpolyroots det ref rref inverse simult transpose identity dim diag trace '+
  'augment colaugment rowdim coldim newmat newlist norm rownorm colnorm rowswap rowadd mrow mrowadd dotp crossp unitv list mat2list list2mat deltalist getlockinfo '+
  'mean median variance varpop varsamp stddev stddevpop stddevsamp sorta sortd cumsum '+
  'approx decimal approxfraction approxrational factor numerator denominator properfrac real imag conj angle '+
  'rand randint randmat randnorm randbinom randbin randsamp').split(' '));
const aggregateNames=new Set('sum product mean median min max variance varpop varsamp stddev stddevpop stddevsamp sorta sortd'.split(' '));
// When a list operation returns a real number, a surrounding scalar
// function still runs in the guest with the active angle and precision.
const scalarCommands=new Set(('sin cos tan asin acos atan sinh cosh tanh sec csc cot sech csch coth asinh acosh atanh '+
  'asec acsc acot asech acsch acoth sqrt cbrt ln log exp floor ceil ceiling round sign deg rad log2 int root '+
  'ipart fpart remain intdiv min max hypot mod ncr npr atan2 gcd lcm').split(' '));
const invalid=()=>{throw Error('Check the arguments and dimensions.');};
const number=x=>isCell(x)?real(x):invalid();
const matrix=m=>isMatrix(m)?m:invalid();
const vector=v=>isList(v)&&v.every(isCell)?v:isMatrix(v)&&v.length===1?v[0]:isMatrix(v)&&v[0].length===1?v.flat():invalid();
const atom=v=>pair(v)?v:number(v);
const asAnswer=row=>row?.complex??row?.matrix??row?.list??row?.exact??row?.v;
const map=(value,fn)=>Array.isArray(value)?value.map(x=>map(x,fn)):fn(value);
function output(v,approximate,style={}) {
  if (approximate) v=map(v,real);
  if (isCell(v))return {v:real(v),...(typeof v==='string'?{exact:v}:{}),...style};
  if (pair(v))return v.im===0?{v:v.re}:{v:null,complex:v};
  if (isList(v))return {v:null,list:v};
  if (isMatrix(v))return {v:null,matrix:v};
  invalid();
}
function arithmetic(a,s,b,element=false) {
  if (!element&&isMatrix(a)&&s==='^')return matrixPower(a,integer(b));
  if (!element&&isMatrix(a)&&isMatrix(b)&&s==='*')return product(a,b);
  if (Array.isArray(a)&&Array.isArray(b)) {
    if (a.length!==b.length||isMatrix(a)!==isMatrix(b)) invalid();
    return a.map((x,i)=>arithmetic(x,s,b[i],element));
  }
  if (Array.isArray(a))return map(a,x=>arithmetic(x,s,b));
  if (Array.isArray(b))return map(b,x=>arithmetic(a,s,x));
  if (pair(a)||pair(b))return complexOp(promote(atom(a)),s,promote(atom(b)));
  if (!isCell(a)||!isCell(b)) invalid();
  return cellOp(a,s,b);
}
export function needsTools(expr,scope,previous) {
  if (/[\[\]{}ⅈ]|▶(?:decimal|approxfraction|properfrac)\b/i.test(expr))return true;
  for(const token of expr.matchAll(/[a-z][a-z0-9]*/gi)) {
    const key=token[0].toLowerCase();
    if ((functions.has(key)||distributionNames.has(key)||financeNames.has(key))&&/^\s*\(/.test(expr.slice(token.index+token[0].length)))return true;
    if (key==='ans'&&(previous?.list||previous?.matrix||previous?.complex||previous?.system)||
        Object.hasOwn(scope.collections??{},key))return true;
  }
  return false;
}
function operator(s) {
  let depth=0,split=-1,priority=5;
  for(let i=0;i<s.length;i++){
    const c=s[i];
    if('([{'.includes(c))depth++;
    else if(')]}'.includes(c))depth--;
    else if (!depth && '+-*/^'.includes(c)&&i) {
      if ('+-'.includes(c)&&(/[-+*/^]\s*$/.test(s.slice(0,i))||/[\d.][eE]$/.test(s.slice(0,i))))continue;
      const p='+-'.includes(c)?1:'*/'.includes(c)?2:4;
      if(p<priority||p===priority&&c!=='^'){priority=p;split=i;}
    }
  }
  return {split,priority};
}
function enclosing(s) {
  if (s[0]!=='('||s.at(-1)!==')')return false;
  let count=0;
  for(let i=0;i<s.length-1;i++){
    if(s[i]==='(')count++;
    if(s[i]===')'&&!--count)return false;
  }
  return true;
}
// Peel only the final subscript. Brackets belonging to a literal matrix
// or to an index inside it must stay in the expression that owns them.
function subscript(text) {
  if (!text.endsWith(']'))return;
  let depth=0;
  for(let i=text.length-1;i>0;i--){
    if(text[i]===']')depth++;
    if(text[i]!=='['||--depth)continue;
    const base=text.slice(0,i).trimEnd();
    if (!/^[a-z][a-z0-9]{0,15}$/i.test(base) && !/[)\]}]$/.test(base))return;
    return {base,indices:splitTop(text.slice(i+1,-1))};
  }
}
function sequence(n,fn) {
  if (!Number.isInteger(n)||n<1||n>maxList)throw Error('Use 1 to 100 entries.');
  return Array.from({length:n},(_,i)=>fn(i));
}
function random(name,args) {
  const int=n=>Math.floor(Math.random()*n);
  const [a,b,c]=args.map(number);
  const sizes={rand:1,randint:3,randmat:2,randnorm:3,randbinom:3,randbin:3};
  if (args.length>sizes[name])invalid();
  if (name==='randmat')return grid(a,b,()=>cellInt(int(19)-9));
  if (name==='rand') {
    return a==null?Math.random():sequence(a,Math.random);
  }
  if (a==null||b==null)invalid();
  let draw;
  if (name==='randint') {
    if (!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a>b||!Number.isSafeInteger(b-a+1))invalid();
    draw=()=>cellInt(a+int(b-a+1));
  } else if (name==='randnorm') {
    if (b<=0) invalid();
    draw=()=>a+b*Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(2*Math.PI*Math.random());
  } else {
    if(!Number.isInteger(a)||a<0||a>10000||b<0||b>1)invalid();
    draw=()=>{let count=0;for(let i=0;i<a;i++)if(Math.random()<b)count++;return cellInt(count);};
  }
  return c==null?draw():sequence(c,draw);
}

export async function specialResult(expr,{scope,previous,request,options,approximate=false}) {
  if (!needsTools(expr,scope,previous))return;
  if (expr.length>255)throw Error('Entry too long.');
  splitTop(expr);
  const constants={...scope.vars,...scope.ratios,ans:previous?.exact??scalarAnswer(previous)};
  const normalized=expr.replace(/[×·]/g,'*').replaceAll('−','-').replaceAll('÷','/');
  let remaining=400;
  const style={};
  let explicitFraction=false;
  const perCell=async(name,args)=>{
    if(args.length<1||args.length>2)return invalid();
    const arrays=args.filter(Array.isArray);
    if(arrays.length) {
      const n=arrays[0].length;
      if(arrays.some(a=>!isList(a)||a.length!==n))return invalid();
      const values=[];
      for(let i=0;i<n;i++)values.push(await perCell(name,args.map(v=>Array.isArray(v)?v[i]:v)));
      return values;
    }
    if (--remaining<0)throw Error('Simplify this expression.');
    const [p,q]=args.map(number),text=name+(args.length===1?'(p)':'(p,q)');
    const [v]=await request(text,{...options,vars:{p,q}});
    if (!Number.isFinite(v))throw Error('Result out of range.');
    return exactValue(text,{p:args[0],q:args[1]})??v;
  };
  const storedSystem=name=>{
    const key=name.trim().toLowerCase();
    return key==='ans'?previous?.system:scope.collections?.[key]?.system;
  };
  const saved=storedSystem(normalized);
  if (saved)return {v:null,system:saved.slice()};
  const unevaluated=/^system\s*\((.*)\)$/i.exec(normalized.trim());
  if(unevaluated&&unevaluated[1].includes('=')) {
    const system=splitTop(unevaluated[1]);
    if (!validSystem(system))throw Error('Enter one complete equation per row.');
    return {v:null,system};
  }
  const scalar=async s=>{
    if (!s) invalid();
    if (/^\d{1,15}$/.test(s))return cellInt(Number(s));
    const [x]=await request(s,options);
    if(!Number.isFinite(x))throw Error('Result out of range.');
    return exactValue(s,scope.ratios,previous?previous.exact??null:zero)??x;
  };
  async function read(source,depth=0) {
    if (--remaining<0||depth>28)throw Error('Simplify this expression.');
    let s=source.trim();
    if(!s)invalid();
    const next=x=>read(x,depth+1);
    const many=async parts=>{
      const values=[];
      for (const part of parts)values.push(await next(part));
      return values;
    };
    while(enclosing(s))s=s.slice(1,-1).trim();
    const key=s.toLowerCase();
    if (key==='ans'&&previous&&!previous.noSolution)return asAnswer(previous);
    if (Object.hasOwn(scope.collections??{},key))return asAnswer(scope.collections[key]);
    if (s==='ⅈ')return complex(0,1);
    const suffix=/^(.+)▶(decimal|approxfraction|properfrac)(?:\(([^()]*)\))?$/i.exec(s);
    if(suffix) {
      const [,value,fn,extra]=suffix;
      return read(fn+'('+value+(extra?','+extra:'')+')',depth);
    }
    if (!needsTools(s,scope,previous))return scalar(s);
    const {split,priority}=operator(s);
    if ((s[0]==='-'||s[0]==='+')&&priority>3)
      return arithmetic(s[0]==='-'?'-1/1':one,'*',await next(s.slice(1)));
    if (split>0) {
      const point=s[split-1]==='.'&&'*/^'.includes(s[split])&&!/\d/.test(s[split-2]);
      return arithmetic(await next(s.slice(0,split-Number(point))),s[split],await next(s.slice(split+1)),point);
    }
    const index=subscript(s);
    if (index) {
      let value=await next(index.base);
      if(!index.indices.length||index.indices.length>2)invalid();
      for(const k of await many(index.indices)) {
        const i=integer(k)-1;
        if (!Array.isArray(value)||i<0||i>=value.length) throw Error('Index out of range. Indexing starts at 1.');
        value=value[i];
      }
      return value;
    }
    if(s.startsWith('{')&&s.endsWith('}')){
      const parts=s.slice(1,-1).trim()?splitTop(s.slice(1,-1)):[];
      if(parts.length>maxList)invalid();
      const values=await many(parts);
      return isList(values)?values:invalid();
    }
    if(s.startsWith('[')&&s.endsWith(']')){
      // Single brackets are a row vector. Named and computed subscripts
      // were peeled off above, so m[1,2] still addresses one cell.
      const rows=s.startsWith('[[')&&s.endsWith(']]')?
        s.slice(2,-2).split(/\]\s*\[/):[s.slice(1,-1)];
      if(rows.length>maxSide)invalid();
      const matrix=[];
      for(const row of rows){
        const cells=splitTop(row);
        if(cells.length>maxSide)invalid();
        matrix.push(await many(cells));
      }
      if(!isMatrix(matrix))throw Error('Use equally long rows, up to 10 × 10.');
      return matrix;
    }
    const implicit=/^(\d+(?:\.\d+)?|ans)([a-zⅈ]|\[\[.*\]\]|\{.*\})$/i.exec(s);
    if (implicit) return arithmetic(await next(implicit[1]),'*',await next(implicit[2]));
    const fn=/^([a-z][a-z0-9]*)\s*\((.*)\)$/i.exec(s);
    if (!fn)throw Error('Check the list, matrix or command.');
    const name=fn[1].toLowerCase();
    const params=fn[2].trim()?splitTop(fn[2]):[];
    if (name==='seq') {
      if (![4,5].includes(params.length)||!params[0]||!/^[a-df-z]$/i.test(params[1]))
        throw Error('Use seq(expression, variable, low, high [, step]).');
      const variable=params[1].toLowerCase();
      const [low,high,step=one]=await many(params.slice(2));
      const x=number(low),end=number(high),increment=number(step);
      if (!increment)throw Error('Step cannot be zero.');
      const last=(end-x)/increment;
      if(last<0)return [];
      const count=1+Math.floor(last+8*Number.EPSILON*Math.max(1,last));
      if(!Number.isInteger(count)||count>maxList)throw Error('Use at most 100 terms.');
      const terms=await request(params[0],{...options,variable,plot:true,count,start:x,step:increment});
      return terms.map((v,i)=>{
        if(!Number.isFinite(v))throw Error('Undefined sequence term at '+variable+' = '+(x+increment*i)+'.');
        if(approximate||typeof low!=='string'||typeof high!=='string'||typeof step!=='string')return v;
        const arg=cellOp(low,'+',cellOp(step,'*',cellInt(i)));
        return exactValue(params[0],{...scope.ratios,[variable]:arg},previous?previous.exact??null:zero)??v;
      });
    }
    if (name==='nfmin'||name==='nfmax')return numericExtremum(name,params,request,options);
    if(name==='getlockinfo') {
      if (params.length!==1||!/^[a-z][a-z0-9]*$/i.test(params[0]))invalid();
      return cellInt(scope.locks?.includes(params[0].toLowerCase())?1:0);
    }
    if(name==='linsolve') {
      const saved=params.length&&storedSystem(params[0]);
      if (saved)params[0]='{'+saved.join(',')+'}';
      return linSolve(params,constants);
    }
    if (name==='polyroots'||name==='cpolyroots') {
      const all=name==='cpolyroots';
      if(params.length===1) return roots(vector(await next(params[0])).map(x=>{number(x);return x;}).reverse(),all);
      return polynomial(params,constants,all);
    }
    const args=await many(params);
    if (scalarCommands.has(name)&&!(args.length===1&&['min','max'].includes(name)))return perCell(name,args);
    if (name==='system')return args.length&&args.length<=10&&isList(args)?args:invalid();
    if (financeNames.has(name))return finance(name,args.map(x=>Array.isArray(x)?vector(x).map(number):number(x)));
    if (distributionNames.has(name)) return distribution(name,args.map(x=>Array.isArray(x)?vector(x).map(number):number(x)));
    if (/^(rand|randint|randmat|randbinom|randbin|randnorm)$/.test(name))return random(name,args);
    if (name==='randsamp') {
      if (![2,3].includes(args.length))invalid();
      const list=vector(args[0]).slice(),n=integer(args[1]),remove=args[2]==null?0:integer(args[2]);
      if (!list.length||![0,1].includes(remove)||remove&&n>list.length)invalid();
      return sequence(n,()=>{
        const index=Math.floor(Math.random()*list.length);
        return remove?list.splice(index,1)[0]:list[index];
      });
    }
    if (['rowadd','rowswap','mrow','mrowadd'].includes(name)) {
      const scale=name.startsWith('mrow');
      if (args.length!==(name==='mrowadd'?4:3)||scale&&!isCell(args[0]))invalid();
      const m=matrix(args[scale?1:0]).map(r=>r.slice());
      const i=integer(args[scale?2:1])-1,j=name==='mrow'?i:integer(args.at(-1))-1;
      if (!m[i]||!m[j])throw Error('Row index out of range.');
      if (name==='rowswap') [m[i],m[j]]=[m[j],m[i]];
      else m[j]=m[i].map((x,k)=>{
        const value=scale?cellOp(args[0],'*',x):x;
        return name==='mrow'?value:cellOp(value,'+',m[j][k]);
      });
      return m;
    }
    const [a,b]=args;
    const two=['augment','colaugment','simult','dotp','crossp','newmat'];
    if(two.includes(name)?args.length!==2:['list2mat','approxfraction','approxrational','diag'].includes(name)?
      ![1,2].includes(args.length):args.length!==1)invalid();
    if(aggregateNames.has(name))return aggregate(name,vector(a));
    if (name==='cumsum') {
      let t=zero;return vector(a).map(x=>t=arithmetic(t,'+',x));
    }
    switch (name) {
      case 'deltalist':{
        const list=vector(a);
        return list.slice(1).map((v,i)=>cellOp(v,'-',list[i]));
      }
      case 'rownorm':case 'colnorm':{
        const rows=name==='rownorm'?matrix(a):transpose(matrix(a));
        const totals=rows.map(row=>sumCells(row.map(x=>number(x)<0?cellOp(zero,'-',x):x)));
        return aggregate('max',totals);
      }
      case 'identity':return identity(integer(a));
      case 'newmat':return grid(integer(a),integer(b));
      case 'newlist':return sequence(integer(a),()=>zero);
      case 'det':return determinant(matrix(a));
      case 'inverse':return inverse(matrix(a));
      case 'ref':case 'rref':return eliminate(matrix(a),name==='rref').matrix;
      case 'transpose':return transpose(matrix(a));
      case 'simult':return simultaneous(matrix(a),matrix(b));
      case 'trace':return sumCells(Array.from({length:square(matrix(a))},(_,i)=>a[i][i]));
      case 'dim':return isMatrix(a)?[cellInt(a.length),cellInt(a[0].length)]:cellInt(vector(a).length);
      case 'rowdim':return cellInt(matrix(a).length);
      case 'coldim':return cellInt(matrix(a)[0].length);
      case 'augment':
        if(isList(a)&&isList(b)&&a.length+b.length<=maxList)return a.concat(b);
        return joinColumns(matrix(a),matrix(b));
      case 'colaugment':return transpose(joinColumns(transpose(matrix(a)),transpose(matrix(b))));
      case 'diag':{
        const offset=b==null?0:integer(b);
        if(isList(a)){
          const n=a.length+Math.abs(offset);
          return grid(n,n,(r,c)=>c-r===offset?a[Math.min(r,c)]:zero);
        }
        const m=matrix(a);
        const entries=m.map((row,r)=>row[r+offset]).filter(x=>x!==undefined);
        if(!entries.length)invalid();
        return entries;
      }
      case 'mat2list':return matrix(a).flat();
      case 'list2mat':{
        const list=vector(a),cols=b==null?list.length:integer(b);
        return grid(Math.ceil(list.length/cols),cols,(i,j)=>list[i*cols+j]??zero);
      }
      case 'dotp':case 'crossp':{
        const left=vector(a),right=vector(b);
        if (isList(a)!==isList(b) || isMatrix(a) && (a.length===1)!==(b.length===1))
          throw Error('Use two lists, two row vectors or two column vectors.');
        if (name==='dotp')return dot(left,right);
        const v=cross(left,right);
        return isList(a)?v:a.length===1?[v]:v.map(x=>[x]);
      }
      case 'unitv':case 'norm':{
        const norm=Math.hypot(...(isMatrix(a)?a.flat():vector(a)).map(number));
        if(name==='norm')return norm;
        if(!norm)throw Error('Cannot normalize a zero vector.');
        return map(a,x=>number(x)/norm);
      }
      case 'decimal':case 'approx':
        if (!depth) style.decimal=true;
        return map(a,real);
      case 'approxfraction':case 'approxrational':
        if(!depth)explicitFraction=true;
        return map(a,x=>asFraction(number(x),b==null?undefined:number(b)));
      case 'properfrac':
        if(!depth){style.mixed=true;explicitFraction=true;}
        return typeof a==='string'?a:asFraction(number(a));
      case 'factor':
        factorText(number(a));
        if (!depth)style.factor=true;
        return a;
      case 'numerator':case 'denominator':
        return map(a,x=>{number(x);return fractionParts(x)[name]+'/1';});
      case 'real':return map(a,x=>pair(x)?x.re:x);
      case 'imag':return map(a,x=>pair(x)?x.im:zero);
      case 'conj':return map(a,x=>pair(x)?conjugate(x):x);
      case 'abs':return map(a,x=>pair(x)?modulus(x):number(x)<0?cellOp(zero,'-',x):x);
      case 'angle':{
        const z=promote(atom(a));
        if (!modulus(z))throw Error('Argument of zero is undefined.');
        return Math.atan2(z.im,z.re)*(options.degrees?180/Math.PI:options.gradians?200/Math.PI:1);
      }
      default:throw Error('This command does not accept that type of value.');
    }
  }
  const answer=await read(normalized);
  return output(answer,approximate&&!explicitFraction,style);
}
