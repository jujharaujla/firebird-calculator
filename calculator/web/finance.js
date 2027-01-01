// Time value of money. Cash received and cash paid have opposite signs.
// The rate entered on a handheld is an annual percentage. Convert it to
// a log growth factor per payment so small rates retain precision.
const error=message=>{throw Error(message);};
const finite=x=>Number.isFinite(x)?x:error('Check the cash flows and payment periods.');
const periods=value=>Number.isInteger(value)&&value>0&&value<=1000000?value:error('Use positive whole numbers for PpY and CpY.');
const noRate=()=>error('No unique rate found. Check the cash flow signs.');
const annual=(q,ppy,cpy)=>finite(100*cpy*Math.expm1(q*ppy/cpy));
function growth(rate,ppy,cpy) {
  if (rate<=-100*cpy)error('The rate per compounding period must exceed −100%.');
  return finite(Math.log1p(rate/(100*cpy))*cpy/ppy);
}
function factors(n,q,start) {
  // Divide through by the growth factor for positive rates to avoid
  // overflow on long loans. Payments at the start accrue one extra period.
  const present=q>0?1:Math.exp(n*q);
  const future=q>0?Math.exp(-n*q):1;
  const payments=q===0?n:(q>0?-Math.expm1(-n*q):Math.expm1(n*q))/Math.expm1(q);
  return [present,payments*(start?Math.exp(q):1),future];
}
function findRate(value) {
  const zero=value(0);
  if (zero===0) {
    if (value(.1)===0&&value(-.1)===0)noRate();
    return 0;
  }
  const brackets=[];
  for(const direction of [1,-1]) {
    let lo=0,old=zero;
    for(let step=1e-9;step<=34;step*=1.5) {
      const hi=direction*step,next=value(hi);
      if (!Number.isFinite(next))break;
      if (next===0||next*old<0) {
        if (next===0&&value(hi*.999)===0)break;
        brackets.push([lo,hi]);break;
      }
      lo=hi;old=next;
    }
  }
  if(brackets.length!==1)noRate();
  let [l,r]=brackets[0];
  const lower=value(l);
  for(let i=0;i<100;i++) {
    const mid=(l+r)/2,v=value(mid);
    if (v===0||mid===l||mid===r)return mid;
    if (Math.sign(v)===Math.sign(lower))l=mid;else r=mid;
  }
  return (l+r)/2;
}
export const tvmKeys=['n','i','pv','pmt','fv','ppy','cpy','pmtat'];
export const financeNames=new Set(['tvmn','tvmi','tvmpv','tvmpmt','tvmfv','eff','nom','npv','irr']);
export function readTVM(data) {
  if(!Array.isArray(data)||data.length!==8||!data.every(Number.isFinite)||data[0]<0||
    data.slice(5,7).some(v=>!Number.isInteger(v)||v<1||v>1e6)||![0,1].includes(data[7]))return null;
  return data.slice();
}
export function solveTVM(target,state) {
  if(!Number.isInteger(target)||target<0||target>4||state.length!==8)error('Select N, I%, PV, Pmt or FV.');
  const [n,rate,pv,pmt,fv,ppy,cpy,start]=state;
  periods(ppy);periods(cpy);
  if (![0,1].includes(start))error('PmtAt must be 0 (END) or 1 (BEGIN).');
  if (target!==0&&!(n>0))error('Enter a positive number of payments.');
  if (target===1) {
    // A zero residual from underflow alone is not a root. For an annuity
    // due the first payment happens at time zero, otherwise the last
    // payment and FV share the final period.
    const flows=n>=1?[pv+(start?pmt:0),n>1?pmt:0,fv+(start?0:pmt)]:[pv,pmt,fv];
    if (!flows.some(v=>v<0)||!flows.some(v=>v>0))noRate();
    const value=q=>{
      const [p,a,f]=factors(n,q,start);
      return pv*p+pmt*a+fv*f;
    };
    return annual(findRate(value),ppy,cpy);
  }
  const q=growth(rate,ppy,cpy);
  if (target===0) {
    const r=Math.expm1(q),payment=pmt*(start?Math.exp(q):1);
    const count=q===0?-(pv+fv)/pmt:Math.log1p(-r*(pv+fv)/(pv*r+payment))/q;
    if (!(count>0))error('No positive payment period found. Check the cash flow signs.');
    return finite(count);
  }
  const [p,a,f]=factors(n,q,start);
  if(target===2)return finite(-(fv*f+pmt*a)/p);
  if(target===3)return finite(-(pv*p+fv*f)/a);
  return finite(-(pv*p+pmt*a)/f);
}
function cashFlows([initial,list,count]) {
  if (!Number.isFinite(initial)||!Array.isArray(list)||!list.length||!list.every(Number.isFinite)||
     count!=null&&(!Array.isArray(count)||count.length!==list.length||
       !count.every(n=>Number.isInteger(n)&&n>0&&n<=10000)))error('Enter cash flows and matching positive frequencies.');
  const values=[initial];
  list.forEach((v,i)=>{
    const n=count?.[i]??1;
    if (values.length+n>10001)error('Use at most 10000 cash flows.');
    for(let j=0;j<n;j++)values.push(v);
  });
  return values;
}
export function finance(name,args) {
  if(name==='npv'||name==='irr') {
    const flows=name==='npv'?args.slice(1):args;
    if (![2,3].includes(flows.length))error('Check cash flow arguments.');
    const amounts=cashFlows(flows);
    if (name==='npv') {
      if(!Number.isFinite(args[0])||args[0]<=-100)error('Enter an interest rate above −100%.');
      const r=1+args[0]/100;
      return finite(amounts.reduceRight((next,amount)=>next/r+amount,0));
    }
    const signs=amounts.filter(v=>v!==0).map(Math.sign);
    if(signs.filter((s,i)=>i&&signs[i-1]!==s).length!==1)noRate();
    return annual(findRate(q=>{
      const factor=Math.exp(-Math.abs(q));
      const sum=(v,x)=>v*factor+x;
      return q>=0?amounts.reduceRight(sum,0):amounts.reduce(sum,0);
    }),1,1);
  }
  if(!args.every(Number.isFinite))error('Use real numbers.');
  if (name==='eff'||name==='nom') {
    if(args.length!==2)error('Use the annual percentage and CpY.');
    const [rate,c]=args;periods(c);
    return name==='eff'?annual(growth(rate,1,c),1,1):annual(growth(rate,1,1),1,c);
  }
  if (args.length<4||args.length>7)error('Enter four financial values and optional PpY, CpY and PmtAt.');
  const target=tvmKeys.indexOf(name.slice(3));
  const values=args.slice(0,4);
  values.splice(target,0,0);
  return solveTVM(target,[...values,args[4]??1,args[5]??1,args[6]??0]);
}
export function expandTVM(expr,scope) {
  return expr.replace(/\btvm\.([a-z]+)\b/gi,(_,key)=>{
    const value=scope.tvm?.[tvmKeys.indexOf(key.toLowerCase())];
    if(!Number.isFinite(value))error('Use Finance Solver to store the TVM variables.');
    return '('+value+')';
  });
}
