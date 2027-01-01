import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {boot} from '../web/engine.js';
import {nSolve,findRoot,splitTop} from '../web/solve.js';

const {calculate}=await boot({rom:await readFile(new URL('../web/runtime/calculator.bin',import.meta.url))});
const close=(a,b)=>assert.ok(Math.abs(a-b)<=2e-11*Math.max(1,Math.abs(b)),a+' vs '+b);
test('ROM can vary a letter other than x and nested indices keep lexical scope',()=>{
  const o={variable:'y',vars:{x:5,y:10},plot:true,count:3,start:1,step:1};
  assert.deepEqual(calculate('x+y',o),[6,7,8]);
  assert.deepEqual(calculate('sumSeq(y,y,1,2)+y+x',o),[9,10,11]);
  assert.deepEqual(calculate('x+y',{vars:o.vars}),[15]);
  for(const variable of ['X','e','constructor','1',null,54])
    assert.throws(()=>calculate('y',{...o,variable}),/variable/);
  assert.deepEqual(splitTop('f(x,2),{1,3},[[1,2][3,4]]'),['f(x,2)','{1,3}','[[1,2][3,4]]']);
  assert.throws(()=>splitTop('f(1,2],3'),/parentheses/);
});
test('nSolve works with implicit products, initial guesses, bounds, trig and saved coefficients',async()=>{
  for(const [text,expected,opts] of [
    ['3x-7=5x-1,x',-3],['7x-4x+2=3x+2,x=3',3],['x^2-2,x',Math.SQRT2],
    ['a^2=9,a=-2',-3],['k^2=9,k,1,10',3],['x^2=9,x,-5,-2',-3],
    ['x^2=9,x,-5,-3',-3],['(z-1.111)^2=0,z',1.111],['abs(t-0.1),t',.1],
    ['sin(t)=0,t=3',Math.PI],['sin(t)=0.5,t=40,0,90',30,{degrees:true}],
    ['x+2y=9,y',2,{vars:{x:5,y:-2}}],['sqrt(t)=5,t',25],
    ['z=1e7,z',1e7],['x=0,x,-1/3,1/4',0],['cos(x)=x,x',.7390851332151607],
  ]) close(await nSolve(text,calculate,opts),expected);
});
test('refuse poles, jumps, holes and missing roots without claiming convergence',async()=>{
  for(const text of ['5x-8=5x+1,x','x^2+1=0,x','exp(-x),x','e^(-x),x','1/(x-2)=0,x','1/(x-.1)=0,x,-1,1',
      'tan(x)=0,x,1,2','(x-1)/(x-1),x','x^2+1e-20,x','x^2=1,x,2,4','sqrt(-t)=2,t,1,2'])
    await assert.rejects(nSolve(text,calculate),/No solution/,text);
  for(const text of ['x=4,x,3,2','x,x=7,0,1','x,x,y','x,e','x=2,xx','x=3=4,x','x,'])
    await assert.rejects(nSolve(text,calculate));
  await assert.rejects(findRoot((start,step,n)=>Array.from({length:n},(_,i)=>start+step*i<.123?-1:1)),/No solution/);
});
