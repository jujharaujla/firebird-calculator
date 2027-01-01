// Small, validated datasets for OneVar and TwoVar. Keep the input rows,
// not a rendered table or an executable formula, in a saved document.
import {parseList} from './regression.js';
import {splitTop} from './solve.js';

export function readSummary(data) {
  if (!data||!Array.isArray(data.x)||data.x.length<1||data.x.length>120||!data.x.every(Number.isFinite))return;
  const x=data.x.slice(),y=data.y,w=data.w;
  if(y!=null&&(!Array.isArray(y)||y.length!==x.length||!y.every(Number.isFinite)))return;
  if(!Array.isArray(w)||w.length!==x.length||!w.every(v=>Number.isInteger(v)&&v>=0&&v<=1e6)||!w.some(Boolean))return;
  return {x,y:y?.slice()??null,w:w.slice()};
}
export function parseSummary(q,lists) {
  const two=/^twovar\b/i.test(q);
  const body=q.replace(/^(?:onevar|twovar)\s*/i,'').replace(/:\s*stat\.results\s*$/i,'');
  const args=splitTop(body[0]==='('&&body.at(-1)===')'?body.slice(1,-1):body);
  // The OneVar command may include the number of lists as its first item.
  if(!two&&args[0]==='1'&&args.length>=2)args.shift();
  if (args.length<(two?2:1)||args.length>(two?3:2))throw Error('Check the number of lists.');
  const x=parseList(args.shift(),lists);
  const y=two?parseList(args.shift(),lists):null;
  const w=args[0]&&args[0]!=='1'?parseList(args[0],lists):x.map(()=>1);
  const result=readSummary({x,y,w});
  if(!result)throw Error('Use equally long lists and non-negative whole frequencies with a positive total.');
  return result;
}
function describe(values,weights,letter) {
  const rows=values.map((x,i)=>[x,weights[i]]).filter(([,w])=>w>0).sort((a,b)=>a[0]-b[0]);
  const n=rows.reduce((v,[,w])=>v+w,0),base=rows[0][0];
  const sum=fn=>rows.reduce((s,[x,w])=>s+fn(x)*w,0);
  const offset=sum(x=>x-base)/n;
  const mean=base+offset;
  const squares=sum(x=>(x-base-offset)**2);
  const at=i=>{
    for (const [x,w] of rows) {if(i<w)return x;i-=w;}
  };
  const median=(lo,count)=>at(lo+Math.floor((count-1)/2))/2+at(lo+Math.floor(count/2))/2;
  const half=Math.floor(n/2);
  const cap=letter.toUpperCase(),l=letter;
  return [
    [l+'bar',l+'̄',mean],['sum'+l,'Σ'+l,sum(x=>x)],['sum'+l+'2','Σ'+l+'²',sum(x=>x*x)],
    ['s'+l,'S'+l,n>1?Math.sqrt(squares/(n-1)):null],['sigma'+l,'σ'+l,Math.sqrt(squares/n)],
    ...(l==='x'?[['n','n',n]]:[]),['min'+l,'Min'+cap,at(0)],
    ['q1'+l,'Q₁'+cap,half?median(0,half):at(0)],['med'+l,'Med'+cap,median(0,n)],
    ['q3'+l,'Q₃'+cap,half?median(n-half,half):at(0)],['max'+l,'Max'+cap,at(n-1)],
    ['ss'+l,'SS'+cap,squares],
  ];
}
export function summaryRows({x,y,w}) {
  const rows=describe(x,w,'x');
  if (y) {
    const other=describe(y,w,'y');
    const product=x.reduce((s,v,i)=>s+w[i]*v*y[i],0);
    const centered=x.reduce((s,v,i)=>s+w[i]*(v-rows[0][2])*(y[i]-other[0][2]),0);
    rows.push(...other,['sumxy','Σxy',product],['ssxy','SSxy',centered]);
  }
  return rows.map(([key,label,v])=>[key,label,Number.isFinite(v)?v:null]);
}
export function summaryValue(summary,key) {
  key=key.toLowerCase().replaceAll('²','2');
  if (['q1','med','q3'].includes(key))key+='x';
  const result=summaryRows(summary).find(row=>row[0]===key)?.[2];
  if (!Number.isFinite(result))throw Error('Choose a defined statistics result.');
  return result;
}
