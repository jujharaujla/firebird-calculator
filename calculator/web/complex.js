// A pair of finite numbers is the only complex representation stored.
export const pair=x=>!!x&&Number.isFinite(x.re)&&Number.isFinite(x.im);
export const complex=(re,im=0)=>{
  if (!Number.isFinite(re)||!Number.isFinite(im)) throw Error('Result out of range.');
  return {re,im};
};
export const modulus=a=>Math.hypot(a.re,a.im);
export const conjugate=a=>complex(a.re,-a.im);
export const promote=a=>pair(a)?a:complex(a);
export function complexOp(a,op,b) {
  switch(op) {
    case '+':return complex(a.re+b.re,a.im+b.im);
    case '-':return complex(a.re-b.re,a.im-b.im);
    case '*':return complex(a.re*b.re-a.im*b.im,a.re*b.im+a.im*b.re);
    case '/':{
      const d=modulus(b);
      if (!d) throw Error('Cannot divide by zero.');
      const x=b.re/d,y=b.im/d;
      return complex((a.re*x+a.im*y)/d,(a.im*x-a.re*y)/d);
    }
    case '^':{
      if (b.im||!Number.isInteger(b.re)||Math.abs(b.re)>128)
        throw Error('Use a whole-number power between −128 and 128.');
      let result=complex(1);
      for(let i=0;i<Math.abs(b.re);i++)result=complexOp(result,'*',a);
      return b.re<0?complexOp(complex(1),'/',result):result;
    }
  }
  throw Error('Check the complex expression.');
}
export function complexText({re,im},show=String) {
  if (!im) return show(re);
  const sign=im<0?'-':re?'+':'';
  const factor=Math.abs(im)===1?'':show(Math.abs(im))+'*';
  return (re?show(re):'')+sign+factor+'ⅈ';
}
