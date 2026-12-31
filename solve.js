// Command arguments are calculator syntax. Never evaluate source as JavaScript.
const pairs={'(':')','[':']','{':'}'};
export function splitTop(input,delimiter=',') {
  const stack=[],parts=[];
  let start=0;
  for (let i=0;i<input.length;++i) {
    const c=input[i];
    if (pairs[c]) stack.push(pairs[c]);
    else if (')]}'.includes(c)) {
      if (stack.pop()!==c) throw Error('Check the parentheses and brackets.');
    } else if (!stack.length && c===delimiter) {
      parts.push(input.slice(start,i).trim());start=i+1;
    }
  }
  if (stack.length) throw Error('Check the parentheses and brackets.');
  parts.push(input.slice(start).trim());
  return parts;
}
export function equation(text) {
  const parts=splitTop(text,'=');
  if (parts.length>2 || parts.some(x=>!x)) throw Error('Enter an expression or one equation.');
  return parts.length===1?parts[0]:'('+parts[0]+')-('+parts[1]+')';
}
const opposite=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.sign(a)!==Math.sign(b);
const distance=(x,guess)=>Math.abs(x-guess);
export class NoSolution extends Error {}
const failed=()=>new NoSolution('No solution found. Try a different guess or bounds.');

// Search batches are compiled once per pass by the ARM calculator. A change
// of sign alone is insufficient. A root must reduce the residual in its
// local neighbourhood, even at a vertical asymptote or a discontinuity.
export async function findRoot(sample,guess=0,lower,upper) {
  const limited=lower!==undefined || upper!==undefined;
  if (!Number.isFinite(guess)) throw Error('Enter a finite guess.');
  if (limited && !(Number.isFinite(lower)&&Number.isFinite(upper)&&lower<upper&&Number.isFinite(upper-lower)))
    throw Error('Enter a lower bound smaller than the upper bound.');
  if (limited && (guess<lower || guess>upper)) throw Error('Use a guess inside the bounds.');
  const abs=Math.abs;
  const read=async x=>(await sample(x,0,1))[0];
  if (await read(guess)===0) return guess;
  let tries=0;
  async function refine({a,b,scale,crossing}) {
    let best=Infinity,point;
    for(let pass=0;pass<16;pass++) {
      const step=(b-a)/32;
      if (!(step>0)) break;
      const y=await sample(a,step,33);
      let j=-1,bracket=-1;
      for(let i=0;i<=32;i++) {
        if (!Number.isFinite(y[i])) continue;
        if (y[i]===0) return a+step*i;
        if (j===-1 || abs(y[i])<abs(y[j])) j=i;
        if (i && opposite(y[i-1],y[i]) && (bracket===-1 ||
             distance(a+step*(i-.5),guess)<distance(a+step*(bracket-.5),guess))) bracket=i;
      }
      if (j===-1) return;
      if (abs(y[j])<best) {best=abs(y[j]);point=a+j*step;}
      if (bracket!==-1) {
        crossing=true;
        const left=y[bracket-1],right=y[bracket];
        // A final secant step improves accuracy for roots very near zero.
        const t=left/(left-right);
        if (Number.isFinite(t) && t>0 && t<1 && (pass>=5 || step<1e-9)) {
          const x=a+step*(bracket-1+t),v=await read(x);
          if (v===0) return x;
          if (abs(v)<best) {best=abs(v);point=x;}
        }
        b=a+step*bracket;
        a+=step*(bracket-1);
      } else {
        if (crossing || j===0 || j===32 || !Number.isFinite(y[j-1]) || !Number.isFinite(y[j+1])) return;
        b=a+step*(j+1);
        a+=step*(j-1);
      }
      if (step<=Math.max(Number.MIN_VALUE,abs(point)*Number.EPSILON/2)) break;
    }
    if (point===undefined || best>scale*1e-9) return;
    // Do not accept a distant end of the original interval just because
    // the function had a huge value at the other end, near a pole.
    const fuzz=Math.max(1,abs(point))*Number.EPSILON*16;
    if (point<a-fuzz || point>b+fuzz) return;
    // Compare with nearby samples at the scale of this solution. Using
    // the search radius here would turn x² + epsilon into a false root.
    const h=Math.max(1,abs(point))*1e-5;
    const [left,,right]=await sample(point-h,h,3);
    const local=Math.min(abs(left),abs(right),scale);
    if (!Number.isFinite(local) || !local) return;
    if (best<=local*(crossing?1e-6:Number.EPSILON**1.5)) return point;
  }
  for (let pass=0;pass<(limited?1:14);pass++) {
    const radius=Math.max(4,abs(guess)*.125)*8**pass;
    const a=limited?lower:guess-radius,b=limited?upper:guess+radius;
    const step=(b-a)/256;
    if (!Number.isFinite(step) || step<=0) break;
    const ys=await sample(a,step,257),candidates=[];
    // Include the stated upper endpoint exactly even when rounding a+256h.
    if (a+step*256!==b) ys[256]=await read(b);
    for(let j=0;j<=256;j++) {
      const value=ys[j],x=j===256?b:a+step*j;
      if (!Number.isFinite(value)) continue;
      if (value===0) candidates.push({point:x,d:distance(x,guess)});
      else if (j && ys[j-1]!==0 && opposite(ys[j-1],value)) {
        candidates.push({a:x-step,b:x,scale:Math.max(abs(value),abs(ys[j-1])),
          crossing:true,d:distance(x-step/2,guess)});
      } else if (j>0 && j<256 && Number.isFinite(ys[j-1]) && Number.isFinite(ys[j+1]) &&
                 abs(value)<abs(ys[j-1]) && abs(value)<=abs(ys[j+1]) && !opposite(value,ys[j+1])) {
        candidates.push({a:x-step,b:x+step,scale:Math.max(abs(ys[j-1]),abs(ys[j+1])),
          crossing:false,d:distance(x,guess)});
      }
    }
    candidates.sort((u,v)=>u.d-v.d || (v.point??v.b)-(u.point??u.b));
    for (const candidate of candidates.slice(0,6)) {
      if (candidate.point!==undefined) return candidate.point;
      if (++tries>16) throw failed();
      const root=await refine(candidate);
      if (root!==undefined && (!limited || root>=lower && root<=upper)) return root;
    }
  }
  throw failed();
}

export async function nSolve(body,request,options={}) {
  const args=splitTop(body);
  if (![2,4].includes(args.length)) throw Error('Use nSolve(equation, variable[, lower, upper]).');
  const expr=equation(args[0]),variable=splitTop(args[1],'=');
  if (!/^[a-df-z]$/i.test(variable[0]) || variable.length>2 || variable[1]==='')
    throw Error('Choose one variable or give a guess such as x=2.');
  const number=async text=>(await request(text,options))[0];
  const lower=args.length===4?await number(args[2]):undefined;
  const upper=args.length===4?await number(args[3]):undefined;
  const guess=variable[1]?await number(variable[1]):lower===undefined?0:lower/2+upper/2;
  const axis=variable[0].toLowerCase();
  return findRoot((start,step,count)=>request(expr,{...options,variable:axis,plot:true,start,step,count}),guess,lower,upper);
}
