import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseList,linearFit,fitOf,snapshot,readFit,regressionCommand,parseRegression,
  expandStatistics,modelEquation} from '../web/regression.js';
import {blankWorkspace,restore,newProblem,newSheet} from '../web/workspace.js';
import {Statistics,previewModels} from '../web/statistics.js';
import {boxSummary,histogram,plotStatistics} from '../web/data-plot.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-11,a+' ≠ '+b);
test('LinRegMx accepts the handheld guide command, keeps per-problem statistics and exposes saved values',()=>{
  const text=regressionCommand('mx',{x:'{1,2,3,4,5}',y:'5,8,11,14,17',save:'f1',frequency:'1'});
  assert.equal(text,'LinRegMx {1,2,3,4,5},{5,8,11,14,17},1: CopyVar stat.RegEqn,f1: stat.results');
  const {fit,name}=parseRegression(text);
  assert.equal(name,'f1');
  assert.deepEqual(fit.coefficients,{m:3,b:2});
  assert.equal(fit.r2,1);assert.equal(fit.r,1);
  assert.deepEqual(fit.resid,[0,0,0,0,0]);
  const work=blankWorkspace(),scope=work.documents[0];
  const stats=new Statistics({scope});
  stats.store({fit,name});
  assert.equal(scope.graph.functions[0],'3*x+2');
  assert.equal(stats.slot(),'f2');
  assert.equal(expandStatistics('stat.m+stat.B',scope),'(3)+(2)');
  assert.equal(expandStatistics('stat.Resid[5]+stat.r2',scope),'(0)+(1)');
  assert.throws(()=>expandStatistics('stat.m',newProblem()),/first/);
  assert.equal(expandStatistics('f1(f1(0))',scope),'(3*((3*(0)+2))+2)');
  assert.equal(modelEquation([1,-4]),'1*x-4');
  scope.history.push({q:text,v:3,fit:snapshot(fit)});
  assert.deepEqual(restore(JSON.parse(JSON.stringify(work))),work);
  const data=newSheet().graph;
  previewModels(data,scope);
  assert.equal(data.functions[0],'3*x+2');
  assert.throws(()=>expandStatistics('stat.resid[6]',scope),/numeric/);
  assert.throws(()=>expandStatistics('f2(2)',scope),/saved/);
  assert.throws(()=>expandStatistics('f1()',scope),/value/);
});
test('LinRegBx, weights, zero frequency, category filters and high offsets keep their numeric meaning',()=>{
  const {fit}=parseRegression('LinRegBx year[],cost,{1,0,1,1,4},{1,2,1,2,1},{1}: stat.results',
    {year:[1,2,3,4,5],cost:[8,99,4,-48,0]});
  assert.deepEqual(fit.x,[1,3,5]);
  assert.deepEqual(fit.w,[1,1,4]);
  near(fit.coefficients.a,10);near(fit.coefficients.b,-2);near(fit.r,-1);
  const weighted=linearFit([10,20,30],[4,12,-6],[1,2,3]);
  const expanded=linearFit([10,20,20,30,30,30],[4,12,12,-6,-6,-6]);
  for (const key of ['slope','intercept','r','r2']) near(weighted[key],expanded[key]);
  const constant=linearFit([0,1,2],[3,3,3]);
  assert.equal(constant.slope,0);assert.equal(constant.r,null);assert.equal(constant.r2,null);
  const exact=linearFit([1e13,1e13+1,1e13+3],[3,5,9]);
  near(exact.slope,2);near(exact.intercept,3-2e13);
  assert.deepEqual(fitOf(snapshot(exact)),exact);
  assert.deepEqual(parseList('{1.25,−2,1e-2}'),[1.25,-2,.01]);
});
test('invalid data, malformed backup fields and commands never become executable input',()=>{
  for (const q of ['LinRegMx {1,2},{3}','LinRegMx {1,1},{2,3}','LinRegMx {1,2},{5,6},-1',
    'LinRegMx {1,2},{4,5},1,{1,2}','LinRegMx {1,,2},{4,5,6}','LinRegMx {1,2},{3,4}: CopyVar stat.RegEqn,f100',
    'LinRegMx {1,2},{3,4}: x:=9','LinRegMx name,constructor','LinRegMx {1e350,2},{4,5}'])
    assert.throws(()=>parseRegression(q),undefined,q);
  assert.throws(()=>regressionCommand('mx',{x:'1,2',y:'4,6',save:'f0'}));
  assert.equal(readFit({mode:'mx',x:[1,1],y:[4,3],w:[1]}),null);
  const w=blankWorkspace();
  w.documents[0].stat={mode:'bad',x:[1],y:[1],w:[1]};
  w.documents[0].models={f100:[0,0],f1:['1',2],f2:[0,2],f4:[4,Infinity]};
  w.documents[0].sheet.names=['<x>','a','__proto__'];
  const doc=restore(w).documents[0];
  assert.deepEqual(doc.models,{f2:[0,2]});
  assert.equal(doc.stat,null);
  assert.deepEqual(doc.sheet.names,['','a','']);
});
test('a gap in a spreadsheet column cannot silently shift dependent pairs',async()=>{
  const scope=newSheet();
  scope.sheet.names=['year','sales',''];
  scope.sheet.cells={A1:'1',A3:'3',B1:'6',B2:'10'};
  const stats=new Statistics({scope,settings:{},request:async expr=>[Number(expr)]});
  await assert.rejects(stats.evaluate('LinRegMx year,sales'),/numeric list/);
  scope.sheet.cells.A2='2';scope.sheet.cells.B3='14';
  const {fit}=await stats.evaluate('LinRegMx year,sales');
  near(fit.slope,4);near(fit.intercept,2);
});
test('box plots preserve outliers and histograms count the final endpoint only once',()=>{
  assert.deepEqual(boxSummary([80,1,2,2,4,3,3,1]),{low:1,q1:1.5,median:2.5,q3:3.5,high:4,outliers:[80]});
  assert.equal(boxSummary([12]).median,12);
  assert.deepEqual(histogram([0,1,2,3,4],4).counts,[1,1,1,2]);
  assert.deepEqual(histogram([3,3,3],6).counts,[3]);
  assert.throws(()=>histogram([1,2],99),/30 bins/);
  const graph=plotStatistics({plot:'scatter',input:'time',y:'height',regression:true},{time:[1,2,3],height:[4,6,8]},1);
  assert.equal(graph.model.slope,2);
  assert.match(graph.svg,/data-fit="linear"/);
  assert.equal(graph.info[1],'(2, 6)');
  for (const plot of ['dot','box','histogram','scatter','line']) {
    const {svg}=plotStatistics({plot,input:'1,1,1',y:'1,2,3'});
    assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
  }
});
