// Exact companion for the real-number ARM engine. Build a ratio from tokens,
// never by guessing a small denominator from a floating point approximation.
const limit = 10n**96n;
const unsupported = () => { throw new RangeError(); };
function gcd(a,b) {
  a = a<0n ? -a:a;
  b = b<0n ? -b:b;
  while (b) [a,b] = [b,a%b];
  return a;
}
function ratio(n,d=1n) {
  if (!d) unsupported();
  if (d<0n) { n=-n; d=-d; }
  const divisor = gcd(n,d);
  n /= divisor;
  d /= divisor;
  if (n>=limit || n<=-limit || d>=limit) unsupported();
  return {n,d};
}
export function validRatio(raw) {
  return typeof raw==='string' && /^-?\d{1,96}\/[1-9]\d{0,95}$/.test(raw);
}
function stored(raw) {
  if (!validRatio(raw)) unsupported();
  const [n,d] = raw.split('/');
  return ratio(BigInt(n),BigInt(d));
}
export function numeric(raw) {
  const {n,d} = stored(raw);
  return Number(n)/Number(d);
}
const integer = value => value.d===1n ? value.n : unsupported();
const floor = a => a.n/a.d-(a.n<0n && a.n%a.d ? 1n:0n);
function factorial(n) {
  if (n<0n || n>65n) unsupported();
  let v=1n;
  for (let i=2n;i<=n;i++) v*=i;
  return v;
}
function op(symbol,a,b) {
  if (symbol==='+') return ratio(a.n*b.d+b.n*a.d,a.d*b.d);
  if (symbol==='-') return ratio(a.n*b.d-b.n*a.d,a.d*b.d);
  if (symbol==='*') return ratio(a.n*b.n,a.d*b.d);
  if (symbol==='/') return ratio(a.n*b.d,a.d*b.n);
  const e = integer(b);
  if (e>316n || e< -316n) unsupported();
  return e<0n ? ratio(a.d**(-e),a.n**(-e)) : ratio(a.n**e,a.d**e);
}
function call(name,args) {
  const [a,b] = args;
  if (args.length===1) {
    if (name==='abs') return ratio(a.n<0n?-a.n:a.n,a.d);
    if (name==='sign') return ratio(a.n>0n?1n:a.n<0n?-1n:0n);
    if (name==='ipart') return ratio(a.n/a.d);
    if (name==='fpart') return ratio(a.n%a.d,a.d);
    if (name==='floor'||name==='int') return ratio(floor(a));
    if (name==='ceil'||name==='ceiling') return ratio(a.n/a.d+(a.n>0n && a.n%a.d ? 1n:0n));
    if (name==='sqrt' || name==='cbrt') {
      const fn = name==='sqrt' ? Math.sqrt:Math.cbrt;
      const power = name==='sqrt' ? 2n:3n;
      const root = v=>{
        const k = BigInt(Math.round(fn(Number(v))));
        if (k**power!==v) unsupported();
        return k;
      };
      return ratio(root(a.n),root(a.d));
    }
  } else if (args.length===2) {
    if (name==='min') return a.n*b.d<=b.n*a.d?a:b;
    if (name==='max') return a.n*b.d>=b.n*a.d?a:b;
    if (name==='mod' || name==='remain' || name==='intdiv') {
      if (!b.n && name!=='intdiv') return a;
      const q=op('/',a,b);
      const count=ratio(name==='mod'?floor(q):q.n/q.d);
      return name==='intdiv'?count:op('-',a,op('*',count,b));
    }
    const n=integer(a), r=integer(b);
    if (name==='gcd') return ratio(gcd(n,r));
    if (name==='lcm') return n && r ? ratio((n<0n?-n:n)*(r<0n?-r:r)/gcd(n,r)) : ratio(0n);
    if (name==='ncr') return ratio(factorial(n),factorial(n-r)*factorial(r));
    if (name==='npr') return ratio(factorial(n),factorial(n-r));
  }
  unsupported();
}
export function exactValue(source,variables={},answer='0/1') {
  if (typeof source!=='string' || source.length>255 || /[.]/.test(source)) return null;
  const raw = source.trim().replace(/[∑Σ]/g,'sumseq').replace(/[∏Π]/g,'prodseq')
    .toLowerCase().replaceAll('×','*').replaceAll('·','*')
    .replaceAll('÷','/').replaceAll('−','-').replaceAll('²','^2').replaceAll('√','sqrt').replaceAll('**','^');
  const tokens = raw.match(/<=|>=|<>|!=|==|\d+|[a-z][a-z0-9]*|[^\s]/g) ?? [];
  let i=0,work=25000;
  const scope=new Map();
  const next=()=>tokens[i];
  const eat=k=>next()===k && (++i,true);
  // Evaluate finite rational sequences only when every bound and term is
  // exact. Never infer a ratio for a numerical integral or derivative.
  function sequence(product,depth) {
    const start=i;
    let level=0;
    while (i<tokens.length) {
      const t=tokens[i++];
      if (t==='(') level++;
      if (t===')' && --level<0) unsupported();
      if (t===',' && !level) break;
    }
    const end=i-1, variable=tokens[i++];
    if (!/^[a-df-z]$/.test(variable) || !eat(',')) unsupported();
    let low=integer(parse(0,depth)),high;
    if (!eat(',')) unsupported();
    high=integer(parse(0,depth));
    if (!eat(')')) unsupported();
    const after=i,previous=scope.get(variable),reverse=high<low;
    if (reverse) [low,high]=[high+1n,low-1n];
    if (high-low>BigInt(work)) unsupported();
    let value=ratio(product?1n:0n);
    for (let k=low;k<=high;k++) {
      scope.set(variable,ratio(k));
      i=start;
      const term=parse(0,depth);
      if (i!==end) unsupported();
      value=op(product?'*':'+',value,term);
    }
    if (previous) scope.set(variable,previous);
    else scope.delete(variable);
    i=after;
    if (!reverse) return value;
    return product?op('/',ratio(1n),value):ratio(-value.n,value.d);
  }
  // Match the guest's lazy selection. Only exact, comparable numeric
  // conditions qualify. Never infer a fraction by rounding the guest result.
  function conditional(when,depth) {
    const args=[];
    let level=0,begin=i,closed=false;
    for(;i<tokens.length;i++) {
      if(tokens[i]==='(')++level;
      if(!level&&(tokens[i]===','||tokens[i]===')')) {
        args.push([begin,i]);begin=i+1;
        if(tokens[i]===')'){closed=true;break;}
      }
      if(tokens[i]===')')--level;
    }
    if(!closed||args.length>(when?4:20)||depth>64)unsupported();
    const after=i+1;
    const test=([from,end])=>{
      i=from;
      if(end===i+1 && ['true','false'].includes(tokens[i])) return tokens[i]==='true';
      let a=parse(0,depth);
      if (i===end)return !!a.n;
      let yes=true;
      while (i<end) {
        const sign=tokens[i++],b=parse(0,depth);
        const diff=a.n*b.d-b.n*a.d;
        const ok=sign==='<'?diff<0n:sign==='>'?diff>0n:sign==='≤'||sign==='<='?diff<=0n:
          sign==='≥'||sign==='>='?diff>=0n:sign==='='||sign==='=='?diff===0n:
          ['!=','≠','<>'].includes(sign)?diff!==0n:unsupported();
        yes&&=ok;
        a=b;
      }
      if(i!==end)unsupported();
      return yes;
    };
    let selected;
    if(when) selected=args[test(args[0])?1:2];
    else for(let j=0;j<args.length;j+=2) {
      const rule=args[j+1];
      if (!rule||rule[0]===rule[1]||test(rule)){selected=args[j];break;}
    }
    if(!selected)unsupported();
    i=selected[0];
    const value=parse(0,depth);
    if(i!==selected[1])unsupported();
    i=after;
    return value;
  }
  function parse(min=0,depth=0) {
    if (--work<0 || depth>64 || i>=tokens.length) unsupported();
    const token = tokens[i++];
    let left;
    if (token==='-') {
      const value = parse(3,depth+1);
      left = ratio(-value.n,value.d);
    } else if (token==='+') left = parse(3,depth+1);
    else if (token==='(') {
      left=parse(0,depth+1);
      if (!eat(')')) unsupported();
    } else if (/^\d+$/.test(token)) left=ratio(BigInt(token));
    else if (token==='ans') left=stored(answer);
    else if (/^[a-df-z]$/.test(token)) left=scope.get(token)??stored(variables[token]);
    else if (token.length>1&&Object.hasOwn(variables,token)) left=stored(variables[token]);
    else if ((token==='when'||token==='piecewise')&&eat('('))left=conditional(token==='when',depth+1);
    else if (['sum','sumseq','product','prodseq'].includes(token) && eat('(')) {
      left=sequence(token.startsWith('p'),depth+1);
    }
    else if (/^[a-z]{2,}$/.test(token) && eat('(')) {
      const args = [parse(0,depth+1)];
      if (eat(',')) args.push(parse(0,depth+1));
      if (!eat(')')) unsupported();
      left=call(token,args);
    } else unsupported();
    while (i<tokens.length) {
      if (eat('!')) { left=ratio(factorial(integer(left))); continue; }
      if (eat('%')) { left=ratio(left.n,left.d*100n); continue; }
      let symbol=next();
      const inferred = symbol==='(' || /^[a-z]/.test(symbol);
      if (inferred) symbol='*';
      const prec = symbol==='+'||symbol==='-'?1:symbol==='*'||symbol==='/'?2:symbol==='^'?4:0;
      if (!prec || prec<min) break;
      if (!inferred) ++i;
      left=op(symbol,left,parse(prec+(symbol==='^'?0:1),depth+1));
    }
    return left;
  }
  try {
    const r = parse();
    return i===tokens.length ? String(r.n)+'/'+String(r.d) : null;
  } catch { return null; }
}

// Matrices, lists and linear systems reuse the same reduced ratios as the
// calculator. If either operand is approximate, the result is approximate.
export function cellOp(a,symbol,b) {
  if (typeof a==='string' && typeof b==='string') {
    try {
      const value=op(symbol,stored(a),stored(b));
      return value.n+'/'+value.d;
    } catch { /* Propagate as an approximate value if precision ran out. */ }
  }
  const x=typeof a==='string'?numeric(a):a,y=typeof b==='string'?numeric(b):b;
  if (symbol==='/'&&y===0) throw Error('Cannot divide by zero.');
  const v=symbol==='+'?x+y:symbol==='-'?x-y:symbol==='*'?x*y:symbol==='/'?x/y:symbol==='^'?x**y:NaN;
  if (!Number.isFinite(v)) throw Error('Result out of range.');
  return v;
}
