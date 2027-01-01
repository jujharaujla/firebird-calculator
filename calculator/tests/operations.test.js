import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {boot} from '../web/engine.js';
import {specialResult,needsTools} from '../web/operations.js';
import {answerText,readAnswer} from '../web/answer-data.js';
import {factorText,asFraction} from '../web/number-tools.js';

const {calculate}=await boot({rom:await readFile(new URL('../web/runtime/calculator.bin',import.meta.url))});
const scope={vars:{a:2},ratios:{a:'2/1'},collections:{}};
const solve=(text,extras={})=>specialResult(text,{request:calculate,scope,options:{vars:scope.vars},...extras});
const check=async(values,extra={})=>{
  for(const [s,expected] of Object.entries(values)){
    const row=await solve(s,extra);
    assert.equal(answerText(row,x=>String(+x.toPrecision(15))),expected,s);
    assert.deepEqual(readAnswer(JSON.parse(JSON.stringify(row))),row,s);
  }
};
test('numbers, units and ARM calculus keep their own parser',async()=>{
  for (const s of ['12_in▶_ft','20_m→_ft','max(5,7)','sumSeq(x^2,x,1,2)','nSolve(2x=1,x)','1/2+1/3'])
    assert.equal(needsTools(s,scope),false,s);
  await check({'1/2▶Decimal':'0.5','0.125▶approxFraction':'1/8','denominator(5/6)':'6',
    'numerator(-7/3)':'-7','properFrac(-11/4)':'-11/4','factor(48)':'48','approx(1/5)':'0.2'});
  assert.equal(asFraction(Math.PI,.000001),'355/113');
  assert.equal(factorText(-72),'-1*2^3*3^2');
  assert.deepEqual(await solve('1/3▶Decimal'),{v:1/3,decimal:true});
  assert.equal((await solve('properFrac(7/4)')).mixed,true);
});
test('solve linear systems using exact arithmetic, implicit products, assigned coefficients and fractions',async()=>{
  await check({
    'linSolve({2x+5y=10,y=x-5},{x,y})':'{5,0}',
    'linSolve({2x+y=1,x-y=0},{x,y})':'{1/3,1/3}',
    'linSolve({x+y+z=4,x-y=1,2y-z=1},{x,y,z})':'{2,1,1}',
    'linSolve({a*(x+1)=5,x+1=5/2},{x})':'{3/2}',
    'linSolve({x+y=1,x-y=1/2},{y,x})':'{1/4,3/4}',
    'linSolve(3x=1,x)':'{1/3}',
  });
  for(const s of ['linSolve({x=1,x=2},{x})','linSolve({x+y=1},{x,y})','linSolve({x*y=1,x=0},{x,y})',
    'linSolve(x^2=4,x)','linSolve({x=y,x=2},{x,x})','linSolve({x=x+1},{e})'])
    await assert.rejects(solve(s),/solution|linear|different/i,s);
});
test('real and complex polynomial roots include repeated roots and exact quadratics',async()=>{
  await check({
    'polyRoots(x^2-6x-16,x)':'{-2,8}','polyRoots({2,1,-1})':'{-1,1/2}',
    'polyRoots((t-2)^2*(t+1),t)':'{-1,2,2}','polyRoots(3y+1=0,y)':'{-1/3}',
    'polyRoots(x^2+1,x)':'{}','cPolyRoots(x^2+1,x)':'{-ⅈ,ⅈ}',
    'polyRoots(x^4-5x^2+4,x)':'{-2,-1,1,2}',
    'cPolyRoots({1,0,0,0,0})':'{0,0,0,0}',
  });
  const {list}=await solve('cPolyRoots(x^4+1,x)');
  assert.equal(list.length,4);
  for(const {re,im} of list) {
    assert.ok(Math.abs(Math.abs(re)-Math.SQRT1_2)<1e-10);
    assert.ok(Math.abs(Math.abs(im)-Math.SQRT1_2)<1e-10);
  }
  for(const s of ['polyRoots(x^11,x)','polyRoots(x/(-x+1),x)','polyRoots(0,x)','polyRoots({1,2,ⅈ})'])
    await assert.rejects(solve(s));
});
test('matrix arithmetic, transposition, elimination, negative powers, solutions, row selection and shape checks',async()=>{
  const m=await solve('[[1,2][3,4]]'),storage={...scope,collections:{m}};
  await check({
    'det(m)':'-2','m^(-1)':'[[-2,1][3/2,-1/2]]','m^2':'[[7,10][15,22]]',
    'm*inverse(m)':'[[1,0][0,1]]','rref([[1,2,3][0,1,1]])':'[[1,0,1][0,1,1]]',
    'transpose(m)':'[[1,3][2,4]]','simult(m,[[2][1]])':'[[-3][5/2]]',
    'm[2,1]':'3','m[1]':'{1,2}','rowDim(m)':'2','colDim(m)':'2','trace(m)':'5',
    'diag(m)':'{1,4}','diag({1,2},-1)':'[[0,0,0][1,0,0][0,2,0]]',
    'm+2*identity(2)':'[[3,2][3,6]]','list2mat(mat2list(m),2)':'[[1,2][3,4]]',
    'dim(augment(m,m))':'{2,4}','dim(colAugment(m,m))':'{4,2}',
  },{scope:storage});
  assert.deepEqual(await solve('ans^(-1)',{previous:m,approximate:true}),{v:null,matrix:[[-2,1],[1.5,-.5]]});
  for (const s of ['inverse([[1,2][2,4]])','identity(5000)','m[0,0]','m[3,1]','[[1,2][3]]',
    '[[1,2]]*[[1,2]]','det([[1,2]])','m^100','m+{1,2}','det(m]]','m/0','newMat(1,11)'])
    await assert.rejects(solve(s,{scope:storage}),undefined,s);
});
test('row vector entry, orientation, and two-dimensional cross products',async()=>{
  await check({
    'dotP([1,-2,3],[-4,5,6])':'4',
    'crossP([1,-2,3],[-4,5,6])':'[[-27,-18,-3]]',
    'crossP([1,2],[3,4])':'[[0,0,-2]]',
    'crossP({1/3,2/3},{1,1})':'{0,0,-1/3}',
    'crossP([[1][2]],[[3][4]])':'[[0][0][-2]]',
    'dotP([[1][2]],[[3][4]])':'11',
    'transpose([4,5])':'[[4][5]]','[9,7,8][1,2]':'7',
    'dotP([1/3,1/2],[3,6])':'4',
    'unitV([3,4])':'[[0.6,0.8]]',
  });
  for (const s of ['dotP([1,2],[[3][4]])','crossP([[1][2]],[3,4])',
    'crossP([1],[2])','dotP({1,2},[3,4])','crossP({1,2},{1,2,3})',
    'crossP({1,2,3,4},{1,2,3,4})','[1,2,3,4,5,6,7,8,9,10,11]','[1,]','[1,2][0,1]'])
    await assert.rejects(solve(s),undefined,s);
});

test('lists, statistical aggregates and vectors preserve exact answers and the ordering of inputs',async()=>{
  await check({
    'dotP({1,2,3},{4,5,6})':'32','crossP({1,0,0},{0,1,0})':'{0,0,1}',
    'norm({3,4})':'5','unitV({3,4})':'{0.6,0.8}','{1,2,3}*2':'{2,4,6}',
    'mean({4,6,7})':'17/3','median({7,4,3,9})':'11/2','mean({sin(0),a})':'1',
    'sum({1/2,1/3})':'5/6','product({1,2,3,4})':'24','cumSum({1,2,3})':'{1,3,6}',
    'sortA({2,1/2,0})':'{0,1/2,2}','min({2,5})':'2','stdDevSamp({1,2,3})':'1',
    'varPop({1,2,3})':'2/3','dim(newList(9))':'9','randInt(3,3,3)':'{3,3,3}',
    'randBinom(5,1)':'5','dim(randMat(2,3))':'{2,3}',
  });
  for (const s of ['mean({})','stdDevSamp({1})','randInt(5,3)','randBinom(20000,0)',
    'randInt(0,9,101)','randNorm(0,-1)','newList(0)','dotP({ⅈ},{2})','unitV({0,0})'])
    await assert.rejects(solve(s),undefined,s);
});
test('complex answers support a previous result, list members, angles and validation at import',async()=>{
  const z=await solve('3+4ⅈ');
  assert.deepEqual(z,{v:null,complex:{re:3,im:4}});
  await check({'abs(ans)':'5','conj(ans)':'3-4*ⅈ','ans^2':'-7+24*ⅈ','ans/conj(ans)':'-0.28+0.96*ⅈ',
    'real(ans)':'3','imag(ans)':'4','ⅈ^2':'-1','angle(ⅈ)':'90','real({ⅈ,2})':'{0,2}'},
    {previous:z,options:{degrees:true}});
  for (const row of [{v:null,complex:{re:1,im:Infinity}},{v:null,list:[{}]},{v:null,matrix:[[1,2],[3]]},
    {v:null,list:Array(101).fill(1)},{v:null,matrix:[['1/0']]},{v:null,list:['<svg>']}])assert.equal(readAnswer(row),undefined);
  assert.deepEqual(readAnswer({v:null,list:[{re:1,im:2,extra:123}]}),{v:null,list:[{re:1,im:2}]});
});

test('bounded sequences sample a local variable on the ARM guest, retaining exact terms and stored variables',async()=>{
  await check({
    'seq(n^2,n,1,4)':'{1,4,9,16}','seq(1/a,a,3,1,-1)':'{1/3,1/2,1}',
    'seq(x,x,0,1,1/3)':'{0,1/3,2/3,1}','seq(x,x,1,0)':'{}',
    'sum(seq(1/i,i,1,3))':'11/6','sqrt(mean({2,6}))':'2',
    'gcd({12,15},6)':'{6,3}','fPart({-3/2,7/3})':'{-1/2,1/3}',
    'min(sum({1,2}),mean({5,2}))':'3','sqrt({1/4,4,9})':'{1/2,2,3}',
    'round(sin({0,30,90}),10)':'{0,0.5,1}',
  },{options:{degrees:true,vars:scope.vars}});
  assert.equal(scope.vars.a,2);
  await check({'0.3333333333333333▶approxFraction':'1/3','approxRational(.125)':'1/8',
    'seq(1/x,x,1,2)':'{1,0.5}'},{approximate:true});
  for (const s of ['seq(x,x,1,500)','seq(n,n,1,3,0)','seq(1/i,i,-2,2)','seq(x,xy,1,2)',
    'gcd({1},{2,3})','sin({1,2},1)','sqrt({1,-1})','min({1,2},{1})'])await assert.rejects(solve(s),undefined,s);
});

test('subscripts work directly on solutions, list expressions and matrix results',async()=>{
  const expr='linSolve({2*x+3*y=7,5*x-4*y=1},{x,y})';
  await check({
    [expr+'[2]']:'33/23',[expr+'[1]+1']:'54/23',
    '{1/3,2/3}[2]':'2/3','{5,6}[{2,1}[1]]':'6',
    'inverse([[2,1][1,1]])[2,2]':'2','[[2,3][4,5]][2][1]':'4',
    'seq(n^2,n,1,4)[3]':'9','({1,2}+{3,4})[2]':'6'
  });
  for(const q of [expr+'[3]','identity(2)[0,1]','{7,8}[3/2]','{4,5}[]','1[1]'])
    await assert.rejects(solve(q),undefined,q);
});

test('variance is invariant under translation and zero for identical decimal samples',async()=>{
  await check({
    'stdDevSamp({0.1,0.1,0.1})':'0','varPop({1.1,1.1,1.1})':'0',
    'stdDevSamp({1000000000.25,1000000000.5,1000000000.75})':'0.25',
    'varSamp({1/3,2/3,1})':'1/9','stdDevSamp({1/3,2/3,1})':'1/3'
  });
});
