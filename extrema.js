// nfMin and nfMax return the location of the extremum. The values are
// evaluated in batches on the ROM with a local independent variable.
export async function numericExtremum(name,args,request,options) {
  const [expr,letter]=args;
  if (!expr||!/^[a-df-z]$/i.test(letter??'')||args.length<2||args.length>4)
    throw Error('Use nfMin(expression, variable [, lower, upper]).');
  const sign=name==='nfmin'?1:-1;
  const variable=letter.toLowerCase();
  const bound=async s=>(await request(s,options))[0];
  const left=args.length>2?await bound(args[2]):null;
  const right=args.length>3?await bound(args[3]):null;
  const sample=async(start,step,count)=>{
    const y=await request(expr,{...options,variable,plot:true,start,step,count});
    return y.map(v=>sign*v);
  };
  const fail=()=>{throw Error('No stable extremum found. Check the bounds.');};
  let lo=left??-10,hi=right??(left??0)+10;
  if(!(lo<hi&&Number.isFinite(hi-lo)))throw Error('Use a lower bound smaller than the upper bound.');
  const bestIndex=y=>{
    let i=-1;
    y.forEach((v,j)=>{if(Number.isFinite(v)&&(i<0||v<y[i]))i=j;});
    if(i<0)fail();
    return i;
  };
  // Without two bounds, extend the search if it is still travelling
  // downhill at an open endpoint. Never report a made-up search limit.
  for(let pass=0;pass<18;pass++) {
    const step=(hi-lo)/128;
    const y=await sample(lo,step,129),i=bestIndex(y);
    if (y.every(x=>x===y[0]))return lo<=0&&hi>=0?0:lo;
    if (right===null&&i===128){hi+=3*(hi-lo);continue;}
    if (left===null&&!i){lo-=3*(hi-lo);continue;}
    const origin=lo+step*i;
    if ((!i&&left!==null)||(i===128&&right!==null))return i?hi:lo;
    if (i&&i<128&&(!Number.isFinite(y[i-1])||!Number.isFinite(y[i+1])))fail();
    let x=origin,best=y[i],span=step;
    for (let round=0;round<12;round++) {
      const start=Math.max(lo,x-span),end=Math.min(hi,x+span),h=(end-start)/32;
      if(h<=Number.EPSILON*Math.max(1,Math.abs(x)))break;
      const values=await sample(start,h,33),j=bestIndex(values);
      if(values.some(v=>!Number.isFinite(v)))fail();
      if (values[j]<best) {best=values[j];x=start+j*h;}
      if (j>0&&j<32) {
        const a=values[j-1]-values[j],b=values[j+1]-values[j];
        if (a+b>0) {
          const candidate=start+h*(j+.5*(a-b)/(a+b));
          const [v]=await sample(candidate,0,1);
          if(!Number.isFinite(v))fail();
          if (v<best) {best=v;x=candidate;}
        }
      }
      span=h;
    }
    if (x!==left&&x!==right) {
      const delta=1e-7*Math.max(1,Math.abs(x));
      const around=await sample(x-delta,delta,3);
      if(around.some(v=>!Number.isFinite(v)||v<best-1e-11*Math.max(1,Math.abs(best))))fail();
    }
    return x;
  }
  fail();
}
