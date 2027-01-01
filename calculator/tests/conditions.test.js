import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {boot} from '../web/engine.js';
import {expandFunctions,parseDefinition,proposed,saveFunction} from '../web/functions.js';
import {newSheet,blankWorkspace,restore} from '../web/workspace.js';
import {exactValue} from '../web/rational.js';
import {specialResult} from '../web/operations.js';
import {answerText,readAnswer} from '../web/answer-data.js';

const {calculate}=await boot({rom:await readFile(new URL('../web/runtime/calculator.bin',import.meta.url))});
const at=(s,x)=>calculate(s,{vars:{x}})[0];
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,actual+' expected '+expected);

test('the ARM guest selects just one value per sample and preserves gaps at a missed branch',()=>{
  const trace=expr=>calculate(expr,{plot:true,count:7,start:-3,step:1});
  assert.deepEqual(trace('piecewise(-x,x<0,x,x≥0)'),[3,2,1,0,1,2,3]);
  assert.deepEqual(trace('piecewise(-1,x<0,3,x=0,2,)'),[-1,-1,-1,3,2,2,2]);
  assert.deepEqual(trace('when(-2<x≤2,x²)'),[NaN,NaN,1,0,1,4,NaN]);
  assert.deepEqual(trace('when(x!=0,1/x,0)'),[-1/3,-.5,-1,0,1,.5,1/3]);
  assert.deepEqual(trace('when(x=0,0,when(x>0,1,-1))'),[-1,-1,-1,0,1,1,1]);
  assert.deepEqual(trace('when(x=2 or (x>0 and x<2),-x,undef)'),[NaN,NaN,NaN,NaN,-1,-2,NaN]);
  assert.equal(at('when(x≠0,2,1/0)',2),2);
  assert.equal(at('when(not(x=0),5,z)',1),5);
  assert.equal(at('when(x=2,1,2,3)'),3);
  assert.throws(()=>at('piecewise(77,5<0,88,2=3)'),/No matching condition/);
  assert.throws(()=>at('when(1=2,3)'),/No matching condition/);
  assert.throws(()=>at('when(1=1,z,7)'),/Variable has no value/);
  assert.equal(at('when(when(0,1),2,3,4)'),4);
  assert.equal(at('when(1<x<3,42,-1)',8),-1);
  assert.equal(at('when(2<=x and x<=4 or x=-2,1,0)',-2),1);
  assert.equal(at('sumSeq(when(i>0,i,-i),i,-2,2)'),6);
  near(at('nInt(piecewise(x,x>=0,-x),x,-2,2)'),4);
  assert.equal(at('piecewise(1,x>0,2,x>0,3)|x=1',3),1);
  for(const text of ['when(1)','when(0<,1,2)','when(1,2,3,4,5)','piecewise(1,0)','when(0,4)',
      'when(0,3,1/0)','piecewise(,,,)','when(true,1,unknown())','piecewise('+Array(21).fill(1)+')']) {
    assert.throws(()=>calculate(text),undefined,text);
    assert.equal(at('42'),42);
  }
});
test('untaken invalid branches never spoil an exact result',()=>{
  for(const [s,wanted] of [
    ['when(1<2,1/3,1/0)','1/3'],['piecewise(1/3,x<0,1/2,x=0,3/5,)','3/5'],
    ['when(0<x≤1,1/7,0)+1/2','9/14'],['when(false,0,when(x≠0,1/4,1/0))','1/4'],
    ['sumSeq(when(n=1,1/n,1/3),n,1,3)','5/3'],['when(1>2,1/0,2^3)','8/1'],
    ['when(1,2.5,2)',null],['when(1,pi,2)',null],['piecewise(1,x=0)',null],
  ])assert.equal(exactValue(s,{x:'1/3'}),wanted,s);
});
test('piecewise definitions, including restricted domains, survive a document round trip',()=>{
  const w=blankWorkspace(),s=w.documents[0];
  const {name,args,body}=parseDefinition('f1(x):=piecewise(sqrt(-x),x<0,sqrt(x),x>=0)');
  const {expanded}=proposed(s,name,{args,body});
  assert.equal(at(expanded),1);
  saveFunction(s,name,{args,body});
  const scope=restore(JSON.parse(JSON.stringify(w))).documents[0];
  assert.equal(at(expandFunctions('f1(-9)+f1(4)',scope)),5);
  assert.equal(scope.graph.functions[0],body);
  for(const text of ['when(x):=1','f(x):=piecewise(<script>,x>0,1)','piecewise(x):=0'])
    assert.throws(()=>parseDefinition(text));
});
test('degree input and the DMS template use the active scale in RAD, DEG and GRAD',()=>{
  for(const [opts,scale] of [[{},Math.PI/180],[{gradians:true},10/9],[{degrees:true},1]]) {
    for (const s of ["30°30'0''",'dms((27+3),30,0)','30°30′0″','30.5°'])
      near(calculate(s,opts)[0],30.5*scale);
    near(calculate("sin(30°)",opts)[0],.5);
    near(calculate('cos(dms(60,0,0))',opts)[0],.5);
    near(calculate('dms(-0,30,0)',opts)[0],-.5*scale);
    near(calculate('dms(-25,15,18)',opts)[0],-25.255*scale);
  }
  for (const s of ['dms(1,2)','dms(1,2,-3)','dms(1,-2,0)','dms(1,2,3,4)'])assert.throws(()=>calculate(s));
});
test('an equation template can be stored as data, reloaded, recalled and solved in another command',async()=>{
  const w=blankWorkspace(),s=w.documents[0];
  const solve=(expr,scope,previous)=>specialResult(expr,{scope,previous,request:calculate,options:{}});
  const row=await solve('system(x+y=1,x-y=0)',s);
  assert.equal(answerText(row),'system(x+y=1,x-y=0)');
  s.collections.a=row;
  const saved=restore(JSON.parse(JSON.stringify(w))).documents[0];
  for(const text of ['linSolve(system(x+y=1,x-y=0),{x,y})','linSolve(a,{x,y})','linSolve(ans,{x,y})'])
    assert.equal(answerText(await solve(text,saved,row)),'{1/2,1/2}');
  assert.equal(answerText(await solve('system(1/2,2/3)',newSheet())),'{1/2,2/3}');
  assert.equal(readAnswer({v:null,system:['x=1','<html>=2']}),undefined);
  await assert.rejects(solve('system(x=1,)',s));
});

test('standalone comparisons and decimal boundaries agree with the selected branch',()=>{
  for (const [expr,wanted] of [
    ['2+3=5',1],['3<2',0],['not(7>3)',0],['1<2<=2',1],['2=3 or 5=5',1],
    ['1/10+2/10=3/10',1],['1/10+2/10>3/10',0],['0.1+0.2!=0.3',0],
    ['0.1+0.2<0.30000001',1],['1E-17=0',0],['9007199254740991<9007199254740992',1],
    ['when(1/10+2/10=3/10,11,1/0)',11],['piecewise(8,0.1+0.2>0.3,9,)',9]
  ]) assert.equal(at(expr),wanted,expr);
  assert.deepEqual(readAnswer({v:0,logical:false}),{v:0,logical:false});
  assert.equal(answerText({v:1,logical:true}),'true');
  assert.deepEqual(readAnswer({v:42,logical:true}),{v:42});
});
test('named quantities share the scalar engine without shadowing plot and local variables',()=>{
  const vars={speed2:5,alpha:1/3,x:2,z:3};
  assert.equal(calculate('speed2*x+z',{vars})[0],13);
  assert.deepEqual(calculate('SPEED2*x+z',{plot:true,vars,count:3,start:1,step:2}),[8,18,28]);
  assert.equal(calculate('sumSeq(speed2*j,j,1,3)',{vars})[0],30);
  assert.equal(calculate('alpha*3',{vars})[0],1);
  assert.equal(exactValue('alpha+speed2/6',{alpha:'1/3',speed2:'5/1'}),'7/6');
  const w=blankWorkspace(),s=w.documents[0];
  s.vars=vars;
  s.ratios={alpha:'1/3',speed2:'5/1'};
  s.collections.scores={v:null,list:[3,4]};
  const saved=restore(JSON.parse(JSON.stringify(w))).documents[0];
  assert.deepEqual(saved.vars,vars);
  assert.deepEqual(saved.ratios,s.ratios);
  assert.deepEqual(saved.collections,s.collections);
});
