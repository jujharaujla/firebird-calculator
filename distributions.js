// Probability tools for the numeric classroom calculator. Densities and
// areas use different code paths. In particular, small tail probabilities
// are evaluated directly, never as the difference of two numbers near 1.
const invalid=(reason='Check the distribution parameters.')=>{throw Error(reason);};
const positive=x=>x>0&&Number.isFinite(x)?x:invalid('Use a positive scale or degrees of freedom.');
const trials=n=>Number.isInteger(n)&&n>=0&&n<=1e6?n:invalid('Use 0 to 1000000 trials.');
const prob=p=>p>=0&&p<=1?p:invalid('Probability must be between 0 and 1.');
const area=p=>p>0&&p<1?p:invalid('Area must be strictly between 0 and 1.');
const clamp=x=>Math.min(1,Math.max(0,x));
const tooLarge=()=>invalid('Try smaller parameters.');
const check=x=>Number.isFinite(x)?x:invalid('The result is not finite.');
const eps=2e-15;
const small=x=>Math.abs(x)<1e-290?1e-290:x;
function logGamma(x) {
  let offset=0;
  while (x<12) {offset-=Math.log(x);x++;}
  const a=1/x,b=a*a;
  return offset+(x-.5)*Math.log(x)-x+.5*Math.log(2*Math.PI)+
    a*(1/12+b*(-1/360+b*(1/1260+b*(-1/1680+b*(1/1188-b*691/360360)))));
}
const logBeta=(a,b)=>logGamma(a)+logGamma(b)-logGamma(a+b);
// Regularized lower (P) and upper (Q) incomplete gamma. Use the power
// series below the mean and the continued fraction beyond the mean.
function gamma(a,x,upper=false) {
  if (x<=0)return upper?1:0;
  if (x>1e100)return upper?0:1;
  const scale=Math.exp(a*Math.log(x)-x-logGamma(a));
  if (x<a+1) {
    let term=1/a,s=term;
    for(let n=1;n<=15000;n++) {
      term*=x/(a+n);s+=term;
      if(term<=s*eps)return clamp(upper?1-s*scale:s*scale);
    }
  } else {
    let h=x+1-a,c=1e290,d=1/small(h),s=d;
    for(let n=1;n<=15000;n++) {
      const v=n*(a-n);h+=2;
      d=1/small(h+v*d);c=small(h+v/c);
      const step=d*c;
      s*=step;
      if(Math.abs(step-1)<eps)return clamp(upper?s*scale:1-s*scale);
    }
  }
  tooLarge();
}
function beta(a,b,x) {
  if (x<=0)return 0;
  if (x>=1)return 1;
  if (x>(a+1)/(a+b+2))return 1-betaPart(b,a,1-x);
  return betaPart(a,b,x);
}
function betaPart(a,b,x) {
  const factor=Math.exp(a*Math.log(x)+b*Math.log1p(-x)-logBeta(a,b))/a;
  let c=1,d=1/small(1-(a+b)*x/(a+1)),s=d;
  function advance(k) {c=small(1+k/c);d=1/small(1+k*d);s*=c*d;return c*d;}
  for(let i=1;i<=2048;i++) {
    const v=a+2*i;
    advance(i*(b-i)*x/((v-1)*v));
    if (Math.abs(advance(-(a+i)*(a+b+i)*x/(v*(v+1)))-1)<eps)return clamp(s*factor);
  }
  tooLarge();
}
function continuous(family,params) {
  if (family==='norm') {
    if (params.length>2)invalid();
    const [mu=0,sigma=1]=params;positive(sigma);
    const z=x=>(x-mu)/sigma;
    return {pdf:x=>Math.exp(-(z(x)**2)/2)/(sigma*Math.sqrt(2*Math.PI)),
      cdf:(x,upper)=>.5*gamma(.5,z(x)**2/2,upper?z(x)>=0:z(x)<0)+(upper?z(x)<0:z(x)>=0)*.5,center:mu,scale:sigma};
  }
  if (params.length!==(family==='f'?2:1))invalid();
  const [d,e]=params.map(positive);
  if(d>1e6||e>1e6)tooLarge();
  const a=d/2;
  if (family==='t') {
    const c=Math.exp(-logBeta(.5,a))/Math.sqrt(d);
    return {pdf:x=>c*Math.exp(-(a+.5)*Math.log1p(x*x/d)),
      cdf:(x,upper)=>{const tail=.5*beta(a,.5,d/(d+x*x));return (upper?x>=0:x<0)?tail:1-tail;},center:0,scale:1};
  }
  if(family==='chi2') {
    return {pdf:x=>x<0?0:x===0?a<1?Infinity:a===1?.5:0:Math.exp((a-1)*Math.log(x/2)-x/2-logGamma(a))/2,
      cdf:(x,upper)=>gamma(a,x/2,upper),center:d,scale:Math.sqrt(2*d),positive:true};
  }
  const b=e/2;
  return {pdf:x=>x<0?0:x===0?a<1?Infinity:a===1?1:0:
      Math.exp(a*Math.log(d/e)+(a-1)*Math.log(x)-logBeta(a,b)-(a+b)*Math.log1p(d*x/e)),
    cdf:(x,upper)=>x<=0?Number(!!upper):upper?beta(b,a,e/(e+d*x)):beta(a,b,d*x/(e+d*x)),center:1,scale:1,positive:true};
}
function interval(cdf,l,h) {
  if (l>h)invalid('Use a lower bound no greater than the upper bound.');
  const lower=cdf(l,false);
  return clamp(lower>.5?cdf(l,true)-cdf(h,true):cdf(h,false)-lower);
}
function inverse(dist,u) {
  area(u);
  const {center,scale,cdf}=dist;
  const less=x=>u<=.5?cdf(x,false)<u:cdf(x,true)>1-u;
  if (u===.5&&cdf(center,false)===.5)return center;
  let lower=dist.positive?0:center-scale,upper=center+scale;
  for(let i=0;!dist.positive&&!less(lower);i++) {
    if (i>300)tooLarge();
    lower=center-2*(center-lower);
  }
  for(let i=0;less(upper);i++) {
    if (i>300)tooLarge();
    upper=center+2*(upper-center);
  }
  for(let n=0;n<210;n++) {
    const mid=lower+(upper-lower)/2;
    if (lower===mid||upper===mid)break;
    if (less(mid))lower=mid;else upper=mid;
  }
  return (lower+upper)/2;
}
function discrete(family,args) {
  const [a,b]=args;
  if(family==='binom') {
    const n=trials(a),p=prob(b);
    return {low:0,high:n,pdf:k=>k<0||k>n?0:p===0?+(k===0):p===1?+(k===n):
      Math.exp(logGamma(n+1)-logGamma(k+1)-logGamma(n-k+1)+k*Math.log(p)+(n-k)*Math.log1p(-p)),
      cdf:(k,above)=>k<0?+above:k>=n?+!above:above?beta(k+1,n-k,p):beta(n-k,k+1,1-p)};
  }
  if (family==='poiss') {
    if (a<0||a>1e6||a==null)invalid('Use a mean between 0 and 1000000.');
    return {low:0,pdf:k=>k<0?0:!a?+(k===0):Math.exp(k*Math.log(a)-a-logGamma(k+1)),
      cdf:(k,above)=>k<0?+above:k>1e10?+!above:gamma(k+1,a,!above)};
  }
  if (!prob(a))invalid();
  return {low:1,pdf:k=>k<1?0:a*(1-a)**(k-1),
    cdf:(k,above)=>k<1?+above:above?(1-a)**k:-Math.expm1(k*Math.log1p(-a))};
}
function findInteger(test,lo,hi) {
  if (!test(hi))invalid('No solution in the supported range.');
  while(lo<hi) {
    const mid=Math.floor((lo+hi)/2);
    if(test(mid))hi=mid;else lo=mid+1;
  }
  return lo;
}
const vectorize=(args,fn)=>{
  const list=args.find(Array.isArray);
  if(!list)return fn(args);
  if(list.length>100||args.some(x=>Array.isArray(x)&&x.length!==list.length))invalid();
  return list.map((_,i)=>check(fn(args.map(x=>Array.isArray(x)?x[i]:x))));
};
export function distribution(name,args) {
  const model=name.toLowerCase();
  if(args.some(x=>Array.isArray(x)?!x.every(Number.isFinite):!Number.isFinite(x)))invalid();
  return vectorize(args,values=>{
    const [a,b,c,d]=values;
    if (model==='invbinom'||model==='invbinomn') {
      if(values.length!==3&&(values.length!==4||d!==0))invalid('Use scalar output (0).');
      const target=prob(a);
      if(model==='invbinom') {
        const dist=discrete('binom',[b,c]);
        return findInteger(x=>dist.cdf(x,false)>=target-8*Number.EPSILON*Math.max(.01,target),0,b);
      }
      trials(c);prob(b);
      return findInteger(n=>discrete('binom',[n,b]).cdf(c,false)<=target+8*Number.EPSILON*Math.max(.01,target),c,1e6);
    }
    const inv=model.startsWith('inv'),pdf=model.endsWith('pdf');
    const family=inv?model.slice(3):model.slice(0,-3);
    if(['binom','poiss','geom'].includes(family)) {
      const dist=discrete(family,values),rest=values.slice(family==='binom'?2:1);
      if (!rest.length&&dist.high!=null) {
        if(dist.high>=100)invalid('Specify a value or bounds for more than 99 trials.');
        return Array.from({length:dist.high+1},(_,k)=>check(pdf?dist.pdf(k):dist.cdf(k,false)));
      }
      if (rest.length<1||rest.length>(pdf?1:2)||!rest.every(Number.isInteger))invalid('Use whole-number values and bounds.');
      if(pdf)return check(dist.pdf(rest[0]));
      return check(interval(dist.cdf,(rest.length>1?rest[0]:dist.low)-1,rest.at(-1)));
    }
    if(!['norm','t','chi2','f'].includes(family)||values.length<(inv||pdf?1:2))invalid();
    const dist=continuous(family,values.slice(inv||pdf?1:2));
    return check(inv?inverse(dist,a):pdf?dist.pdf(a):interval(dist.cdf,a,b));
  });
}

export const distributions=[
  ['Normal Pdf','normPdf','x,μ,σ',',0,1'],['Normal Cdf','normCdf','Lower Bound,Upper Bound,μ,σ',',,0,1'],
  ['Inverse Normal','invNorm','Area,μ,σ',',0,1'],['t Pdf','tPdf','x,df'],['t Cdf','tCdf','Lower Bound,Upper Bound,df'],
  ['Inverse t','invT','Area,df'],['χ² Pdf','chi2Pdf','x,df'],['χ² Cdf','chi2Cdf','Lower Bound,Upper Bound,df'],
  ['Inverse χ²','invChi2','Area,df'],['F Pdf','FPdf','x,Numerator df,Denominator df'],
  ['F Cdf','FCdf','Lower Bound,Upper Bound,Numerator df,Denominator df'],['Inverse F','invF','Area,Numerator df,Denominator df'],
  ['Binomial Pdf','binomPdf','Num Trials,p,x'],['Binomial Cdf','binomCdf','Num Trials,p,Lower Bound,Upper Bound',',,0,'],
  ['Poisson Pdf','poissPdf','Mean,x'],['Poisson Cdf','poissCdf','Mean,Lower Bound,Upper Bound',',0,'],
  ['Geometric Pdf','geomPdf','p,x'],['Geometric Cdf','geomCdf','p,Lower Bound,Upper Bound',',1,'],
  ['Inverse Binomial','invBinom','Cumulative Prob,Num Trials,p'],['Inverse Binomial N','invBinomN','Cumulative Prob,p,Num Successes'],
];
export const distributionNames=new Set(distributions.map(row=>row[1].toLowerCase()));
