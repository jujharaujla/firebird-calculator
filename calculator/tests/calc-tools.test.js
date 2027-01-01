import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {boot} from '../web/engine.js';
import {specialResult} from '../web/operations.js';
import {distribution,distributions} from '../web/distributions.js';
import {finance,solveTVM,expandTVM,readTVM} from '../web/finance.js';
import {parseSummary,summaryValue,readSummary} from '../web/descriptive.js';
import {answerText} from '../web/answer-data.js';
import {calculatorMenu} from '../web/calculate-menu.js';

const {calculate}=await boot({rom:await readFile(new URL('../web/runtime/calculator.bin',import.meta.url))});
const solve=s=>specialResult(s,{request:calculate,scope:{vars:{a:5},ratios:{a:'5/1'},locks:['a'],collections:{}},options:{vars:{a:5}}});
const near=(a,b,tolerance=2e-11)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tolerance*Math.max(1,Math.abs(b)),a+' ≈ '+b);

test('calculator menu routes every submenu and preserves the numeric and letter shortcuts',()=>{
  const visited=new Set(),calc={scope:{}};
  function visit(key) {
    if(key==='catalog')return;
    assert.ok(!visited.has(key),'cycle '+key);visited.add(key);
    const result=calculatorMenu(key,calc);
    assert.ok(result?.calculator&&result.rows.length,key);
    const keys=new Set();
    for(const [title,command,,,shortcut] of result.rows) {
      assert.ok(title&&command&&shortcut,key+': '+title);
      assert.ok(!keys.has(shortcut));keys.add(shortcut);
      if (command.startsWith('menu:'))visit(command.slice(5));
    }
    visited.delete(key);
  }
  visit('menu');
  assert.deepEqual(calculatorMenu('menu',calc).rows.map(r=>r[0]),['Actions','Number','Algebra','Calculus','Probability',
    'Statistics','Matrix & Vector','Finance','Functions & Programs']);
  assert.equal(calculatorMenu('distributions',calc).rows.find(row=>row[4]==='D')[0],'Binomial Pdf…');
  assert.equal(calculatorMenu('matrix',calc).rows.find(row=>row[4]==='C')[0],'Vector');
});
test('distributions integrate central areas and very small tails, and reject reversed bounds and invalid parameters',async()=>{
  const fixtures=[
    ['normPdf(0)',1/Math.sqrt(2*Math.PI)],['normCdf(-1,1)',.6826894921370859],
    ['normCdf(-10^5,60,75,15)',.15865525393145707],['invNorm(0.975)',1.959963984540054],
    ['invT(.975,10)',2.2281388519649385],['tCdf(-1,1,1)',.5],['tPdf(0,1)',1/Math.PI],
    ['chi2Cdf(0,2,2)',1-1/Math.E],['chi2Pdf(0,2)',.5],['invChi2(.95,5)',11.07049769351635],
    ['FCdf(0,1,1,1)',.5],['invF(.95,5,15)',2.901294536236157],['FPdf(1,2,2)',.25],
    ['binomPdf(4,.5,2)',.375],['binomCdf(4,.5,1,3)',.875],['poissPdf(1,2)',.5/Math.E],
    ['poissCdf(5,3)',.2650259152973617],['geomPdf(.5,1)',.5],['geomCdf(.5,2,4)',.4375],
    ['invBinom(.77,30,1/6)',6],['invBinomN(.01,.7,49)',86],
  ];
  for(const [expr,v] of fixtures)near((await solve(expr)).v,v);
  for (const [,name] of distributions)assert.ok(fixtures.some(row=>row[0].startsWith(name+'(')),name);
  near(distribution('normCdf',[9,10])*1e20,11.2851220742359,1e-9);
  const r=await solve('binomCdf(8,.5)');
  assert.equal(r.list.length,9);near(r.list[8],1);
  const values=await solve('normPdf({0,1})');
  near(values.list[1],.24197072451914337);
  for (const expr of ['normCdf(3,2)','normPdf(1,2,0)','invNorm(1)','chi2Cdf(0,3,-2)','invF(0,1,2)',
    'binomPdf(-1,.5,2)','binomCdf(101,.5)','geomPdf(0,1)','invBinom(.5,30,1.1)','poissPdf(2,1.3)'])
    await assert.rejects(solve(expr),undefined,expr);
});
test('numerical extrema vary a local ROM variable, including defined variables and supplied endpoints',async()=>{
  for(const [expr,result] of [['nfMin((x-3)^2,x)',3],['nfMax(4-(t+2)^2,t,-5,0)',-2],
    ['nfMin((a-1)^2,a)',1],['nfMin((x-a)^2,x,0,4)',4],['nfMin((x+35)^2,x)',-35],
    ['nfMax(sin(x),x,0,3)',Math.PI/2],['nfMin(2x,x,-1,3)',-1]])near((await solve(expr)).v,result,3e-8);
  for(const expr of ['nfMin(-x,x)','nfMax(x,x,2,1)','nfMin(x,yz)','nfMax(1/x,x,-1,1)'])
    await assert.rejects(solve(expr),undefined,expr);
});
test('time value variables and functions agree including zero, different frequencies, timing and negative rates',async()=>{
  for (const [rate,ppy,cpy,when] of [[6,12,12,0],[8.5,4,12,1],[0,1,1,0],[-2,12,4,0],[.000001,12,1,1]]) {
    const all=[60,rate,12000,0,0,ppy,cpy,when];
    all[3]=solveTVM(3,all);
    if(rate===6)near(all[3],-231.9936183531393);
    if(rate===0)near(all[3],-200);
    for (const [target,key] of ['tvmn','tvmi','tvmpv','tvmpmt','tvmfv'].entries()) {
      const values=all.filter((_,i)=>i!==target);
      near(finance(key,values),all[target],1e-8);
    }
    assert.equal(expandTVM('tvm.N+tvm.ppy',{tvm:all}),'(60)+('+ppy+')');
    assert.deepEqual(readTVM(all),all);
  }
  near((await solve('tvmFV(10,5,-1000,0)')).v,1628.894626777442);
  near((await solve('nom(eff(6,12),12)')).v,6);
  near((await solve('npv(10,-100,{55,55})')).v,-4.54545454545454);
  near((await solve('npv(10,-100,{55},{2})')).v,-4.54545454545454);
  near((await solve('irr(-100,{110})')).v,10);
  for(const s of ['irr(-100,{-10})','npv(1,1,{1,2},{2})','tvmpmt(0,0,1,1)','tvmPV(2,10,1,1,12,0)','tvmI(1,1,1,1)','tvmI(5000,0,0,100)','tvmI(1,0,1,-1)','tvmI(50,2,-2,0,1,1,1)'])
    await assert.rejects(solve(s),undefined,s);
  assert.equal(readTVM(Array(8).fill(1/2)),null);
});
test('row operations use one-based indices without changing the source matrix',async()=>{
  const grid='[[1,2][3,4]]';
  for(const [expr,expected] of [
    ['rowSwap('+grid+',1,2)','[[3,4][1,2]]'],['rowAdd('+grid+',1,2)','[[1,2][4,6]]'],
    ['mRow(1/2,'+grid+',2)','[[1,2][3/2,2]]'],['mRowAdd(-3,'+grid+',1,2)','[[1,2][0,-2]]'],
    ['rowNorm('+grid+')','7'],['colNorm('+grid+')','6'],[grid+'.*'+grid,'[[1,4][9,16]]'],
    [grid+'.^2','[[1,4][9,16]]'],['deltaList({2,5,11})','{3,6}'],['getLockInfo(a)','1'],['getLockInfo(z)','0'],
    ['linSolve(x+y=3 and x-y=1,x,y)','{2,1}'],
  ])assert.equal(answerText(await solve(expr)),expected,expr);
  const draws=(await solve('rand(9)')).list;
  assert.equal(draws.length,9);assert.ok(draws.every(x=>x>=0&&x<1));
  assert.equal(new Set((await solve('randSamp({1,2,3},3,1)')).list).size,3);
  for (const s of ['rowSwap('+grid+',1,4)','mRowAdd(2,'+grid+',0,2)','randSamp({1},2,1)'])
    await assert.rejects(solve(s));
});
test('descriptive statistics respect the frequency list and do not replay typed inputs from storage',()=>{
  const summary=parseSummary('OneVar 1,{1,3,4},{2,1,2}: stat.results');
  for(const [k,v] of [['xbar',2.6],['n',5],['med',3],['q1',1],['q3',4],['sumx',13],['sumx2',43]])
    near(summaryValue(summary,k),v);
  const pair=parseSummary('twoVar xlist,ylist',{xlist:[1,2,3],ylist:[3,4,5]});
  near(summaryValue(pair,'ybar'),4);near(summaryValue(pair,'sx'),1);near(summaryValue(pair,'sumxy'),26);
  assert.deepEqual(readSummary({...pair,expression:'bad'}),pair);
  assert.equal(readSummary({x:[1,2],w:[0,0]}),undefined);
  assert.throws(()=>parseSummary('OneVar 1,{1,2},{1,2,-1}'));
});
