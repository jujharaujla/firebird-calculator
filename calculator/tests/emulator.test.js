import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { boot, validateDocument, validatePair, MiB } from '../web/engine.js';
import { rom, flash, panelROM } from './fixtures.js';
import { analyze } from '../web/analysis.js';
import { newSheet } from '../web/workspace.js';
import { columnData, evaluateSheet, readSheet, toCSV } from '../web/sheet.js';

const machine = await boot({rom:await readFile(new URL('../web/runtime/calculator.bin',import.meta.url))});
const {calculate} = machine;
const close = (actual,wanted) => assert.ok(Math.abs(actual-wanted) <= 1e-11*Math.max(1,Math.abs(wanted)),
  actual + ' expected ' + wanted);

test('boots the distributed ARM calculator and idles at a real WFI instruction',()=>{
  assert.equal(machine.product,0x1d0);
  assert.ok(machine.f._fb_mailbox());
  assert.equal(machine.f._fb_run(10),1);
});
test('operator precedence, constants, assignments, degrees, combinations and signs',()=>{
  const cases = [
    ['2+3×4',14], ['2(3+4)',14], ['6/2/3',1], ['.125*8',1],['3.14159e-2',.0314159],
    ['2^3^2',512],['-2^2',-4],['2^-3',.125],['(-2)^3',-8],['4!',24],['0!',1],
    ['sin(π/6)',.5],['sqrt(9)+4×5',23],['sin(30)',.5,{degrees:true}],
    ['asin(1)',90,{degrees:true}],['acos(0)',Math.PI/2],['atan(1)',Math.PI/4],
    ['log(8,2)',3],['ln(e)',1],['log2(128)',7],['log(100)',2],['10^3',1000],
    ['3a+ans',17,{vars:{a:4},ans:5}],['gcd(234,60)',6],['lcm(8,6)',24],['exp(1)',Math.E],
    ['nCr(8,3)',56],['nPr(8,3)',336],['mod(19,7)',5],['abs(-3)+cbrt(-8)',1],
    ['root(-27,3)',-3],['hypot(3,4)',5],['min(7,2)+max(7,2)',9],['100*7%',7],
    ['rad(180)',Math.PI],['round(2.501,0)+floor(1.9)+ceil(2.1)',7],
  ];
  for (const [expr,result,options] of cases) close(calculate(expr,options)[0],result);
});
test('catalog number operations distinguish floor, signed parts and the two remainder conventions',()=>{
  for (const [expr,expected] of [
    ['int(-2.75)',-3],['iPart(-2.75)',-2],['fPart(-2.75)',-.75],['ceiling(-2.75)',-2],
    ['intDiv(-5,2)',-2],['mod(-5,2)',1],['mod(5,-2)',-1],['remain(-5,2)',-1],
    ['remain(5,-2)',1],['mod(3.5,0)',3.5],['remain(-7,0)',-7],['round(2.501)',2.501],
    ['round(-3.143,2)',-3.14],['round(0.000000003456789123456)*1e20',345678912346],
    ['round(12345678901234)',12345678901200],
  ]) close(calculate(expr)[0],expected);
  for (const expr of ['round(1,13)','round(1,-1)','round(1,2.3)','intDiv(1,0)']) assert.throws(()=>calculate(expr));
});
test('reciprocal and hyperbolic functions honor angles, inverse names and poles',()=>{
  for (const [expr,expected] of [
    ['sec(60)',2],['csc(30)',2],['cot(45)',1],['arccos(0)',90],['arcsec(2)',60],
    ['arcsinh(sinh(-2))',-2],['arccosh(cosh(2))',2],['arctanh(tanh(.2))',.2],
    ['arccoth(coth(2))',2],['arcsech(sech(2))',2],['arccsch(csch(-2))',-2],
  ]) close(calculate(expr,{degrees:true})[0],expected);
  for (const expr of ['csc(0)','cot(180)','sec(90)','acosh(0)','atanh(1)']) assert.throws(()=>calculate(expr,{degrees:true}));
});
test('the ARM interpreter binds indices locally and observes reversed sequence limits',()=>{
  const vars={i:7,n:4,x:10};
  for (const [expr,result] of [
    ['sumSeq(n,n,3,7)',25],['∑(n,n,3,7)+n',29],['prodSeq(i,i,1,5)',120],
    ['∏(i,i,5,2)',1/12],['sumSeq(i,i,5,2)',-7],['sumSeq(x^2,x,1,0)',0],
    ['prodSeq(1/i,i,2,1)',1],['sumSeq(n,n,-2,2)',0],
    ['sumSeq(sumSeq(i,i,1,i)+i,i,1,3)',16],['sumSeq(n*x,n,1,n)+n',104],
    ['x^2+1|x=2',5],['nDerivative(x^2,x=3)+x',16],
  ]) close(calculate(expr,{vars})[0],result);
  assert.deepEqual(vars,{i:7,n:4,x:10});
  for (const expr of ['sumSeq(x,x,1,1000000)','sumSeq(x,x+1,1,3)','sumSeq(x,x,1,2.5)',
    'sumSeq(a,i,1,3)','sumSeq(,i,1,3)','prodSeq(i,i,2,-1)','at(x,aa,2)']) {
    assert.throws(()=>calculate(expr));
    assert.equal(calculate('83')[0],83);
  }
});
test('automatic differentiation supports stored values, overrides, angle scaling and graph samples',()=>{
  for (const [expr,result,options] of [
    ['nDerivative(x^3,x=3)',27],['nDerivative(x^3,x=3,2)',18],
    ['nDerivative(x^2,x,2)|x=3',2],['nDerivative(x^2,x=4)|x=3',8],
    ['derivative(x*sin(x),x=0,2)',2],['nDerivative(x^4,x)',32,{vars:{x:2}}],
    ['nDerivative(ln(x)/x,x=1,2)',-3],['nDerivative(sin(x),x=60)',Math.PI/360,{degrees:true}],
    ['nDerivative(x^x,x=2)',4*(1+Math.log(2))],['nDerivative(exp(2*x),x=0,2)',4],
    ['nDerivative(root(x,3),x=-8)',1/12],['nDerivative(x^2,x=0,2)',2],
    ['nDerivative(asin(x),x=0)',200/Math.PI,{gradians:true}],
  ]) close(calculate(expr,options)[0],result);
  const y=calculate('nDerivative(sin(x),x)',{plot:true,count:7,start:-3,step:1});
  y.forEach((v,i)=>close(v,Math.cos(i-3)));
  for (const expr of ['nDerivative(x,x)','nDerivative(x,x=1,3)','nDerivative(abs(x),x=0)',
    'nDerivative(floor(x),x=2)','nDerivative(sqrt(x),x=0)']) assert.throws(()=>calculate(expr));
});
test('definite integrals use open intervals and report poles and convergence failures',()=>{
  for (const [expr,result] of [
    ['nInt(x^2,x,0,1)',1/3],['∫(sin(t),t,0,π)',2],['integral(x,x,3,1)',-4],
    ['nInt(1/sqrt(x),x,0,1)',2],['nInt(1/x,x,0,0)',0],['nInt(exp(x),x,-1,1)',Math.E-1/Math.E],
    ['nInt(x,x,0,2)+nInt(t,t,0,4)',10],['nInt(abs(x),x,-1,1)',1],
  ]) close(calculate(expr)[0],result);
  assert.throws(()=>calculate('nInt(1/x,x,-1,1)'));
  assert.throws(()=>calculate('nInt(1/x,x,0,1)'),/converge/);
  assert.deepEqual(calculate('1/2+1/3'),[1/2+1/3]);
});
test('malformed, out-of-domain and oversized entries fail without damaging subsequent input',()=>{
  for (const expr of ['(1','1/0','0/0','noSuchFunction(1)','w','ln(-1)','sqrt(-1)','2.4.5','++','2+3)',
    'x;alert(1)','0xzz','<img>','sin()','min(1)','1e500','(-2)!','171!','100^1000','-'.repeat(70)+'1','5'.repeat(256)]) {
    assert.throws(()=>calculate(expr),undefined,'Expected rejection of '+expr);
    assert.equal(calculate('8+1')[0],9);
  }
  assert.throws(()=>calculate('tan(90)',{degrees:true}));
  assert.throws(()=>calculate('x',{count:641}));
});
test('plots sample batches over the entire window with gaps for undefined values',()=>{
  const ys = calculate('sin(2x)+cos(x)',{plot:true,count:321,start:-10,step:.0625});
  ys.forEach((value,i)=>{const x = -10+.0625*i; close(value,Math.sin(2*x)+Math.cos(x));});
  const gap = calculate('1/x',{plot:true,count:3,start:-1,step:1});
  assert.deepEqual(gap,[-1,NaN,1]);
});
const graphTool = (kind,f,from,to,g='')=>{
  const doc = newSheet();
  doc.graph.functions = [f,g,''];
  return analyze(calculate,doc,{}, {kind,curve:0,other:1,from,to});
};
test('numeric graph tools find zeros, tangencies, intersections, extrema and definite integrals',async()=>{
  const near = (x,y) => assert.ok(Math.abs(x-y)<1e-6, x+' expected '+y);
  near((await graphTool('zero','x^2-2',0,2)).x,Math.SQRT2);
  assert.equal((await graphTool('zero','x-0.1',-12,.1)).x,.1);
  assert.equal((await graphTool('zero','x*(x-2)',.1,2)).x,2);
  await assert.rejects(graphTool('zero','x-2',0,1.999),/No zero/);
  near((await graphTool('zero','(x-1.42)^2',0,2)).x,1.42);
  near((await graphTool('zero','(x+2.137)^2*(x-1.0001)^2',1,2)).x,1.0001);
  near((await graphTool('zero','(x-1.9999)^2',1,2)).x,1.9999);
  near((await graphTool('intersection','(x-1.0001)^2+1',1,2,'1')).x,1.0001);
  await assert.rejects(graphTool('zero','(x-1.0001)^2',0,1),/No zero/);
  await assert.rejects(graphTool('zero','x^2+1E-18',0,1),/No zero/);
  near((await graphTool('min','(x-1.37)^2+2',-8,8)).x,1.37);
  near((await graphTool('max','sin(x)',0,3)).x,Math.PI/2);
  near((await graphTool('intersection','x^2',1,4,'2x')).x,2);
  near((await graphTool('slope','x^2',3)).amount,6);
  near((await graphTool('area','x^2',0,3)).amount,9);
  near((await graphTool('area','sin(x)',0,Math.PI)).amount,2);
});
test('graph tools reject false crossings, singularities, corners and inverted bounds',async()=>{
  await assert.rejects(graphTool('zero','1/(x-0.3751)',0,1),/No zero/);
  await assert.rejects(graphTool('zero','tan(x)',1,2),/No zero/);
  await assert.rejects(graphTool('zero','x^2+1',-8,8),/No zero/);
  await assert.rejects(graphTool('area','1/x',-1,1),/undefined/);
  await assert.rejects(graphTool('min','sqrt(x)',-1,1),/undefined/);
  await assert.rejects(graphTool('slope','abs(x)',0),/derivative/);
  await assert.rejects(graphTool('max','x',10,0),/greater/);
});
test('spreadsheet evaluates dependent ARM expressions and recalculates aggregate ranges',async()=>{
  const cells = {A1:'2',A2:'3',A3:'=A1^2',B1:'=sum(A1:A3)',B2:'=mean(A1:A2)',B3:'=sqrt(B1)',
    B4:'=count(a1:b3)',C1:'=min(a1:b3)',C2:'=max(a1:a2)',C3:'=a1+2*b1',C4:'=c3+5'};
  const values = await evaluateSheet(calculate,cells,{});
  assert.deepEqual(columnData(values,0),[2,3,4]);
  assert.deepEqual(columnData(values,1),[9,2.5,3,6]);
  assert.deepEqual(columnData(values,2),[2,3,20,25]);
  assert.equal(toCSV(values),'A,B,C\r\n2,9,2\r\n3,2.5,3\r\n4,3,20\r\n,6,25\r\n');
  cells.A1 = '1';
  assert.equal((await evaluateSheet(calculate,cells,{})).C4,16);
});
test('spreadsheet reports cycles and invalid data without running formula text or exporting it',async()=>{
  const cells = {A1:'=b1',B1:'=a1',A2:'=c91',A3:'=sqrt(-1)',C1:'=sum(C1:C2)',C2:'=alert("hi")',
    C3:'1',D1:'4',A40:'invalid'};
  const safe = readSheet({cells});
  assert.equal(safe.cells.D1,undefined);
  assert.equal(safe.cells.A40,undefined);
  const values = await evaluateSheet(calculate,safe.cells,{});
  assert.deepEqual(values,{A1:'#LOOP',B1:'#LOOP',A2:'#REF',A3:'#ERROR',C1:'#LOOP',C2:'#ERROR',C3:1});
  assert.throws(()=>toCSV(values),/Correct/);
});
test('only accepts matching input kinds and plausible file sizes',()=>{
  assert.throws(()=>validatePair());
  assert.throws(()=>validatePair({size:0},{size:33*MiB}));
  assert.throws(()=>validatePair({size:999999},{size:33*MiB}));
  assert.throws(()=>validatePair({size:1024},{size:14*MiB}));
  validatePair({size:512*1024},{size:132*MiB});
  for (const name of ['../unsafe.tns','doc.txt','foo:bar.tns','x'.repeat(240)+'.tns','no.tns.exe']) {
    assert.throws(()=>validateDocument({name,size:40}));
  }
  validateDocument({name:'My quiz.tns',size:100});
});
test('rejects blank ROMs and unprepared blank flash before machine startup',async()=>{
  const empty = Buffer.alloc(33*MiB);
  await assert.rejects(boot({rom:Buffer.alloc(32),flash:empty}),/Boot1 ROM is empty/);
  await assert.rejects(boot({rom,flash:empty}),/flash image is empty/);
  empty.fill(255);
  await assert.rejects(boot({rom,flash:empty}),/flash image is empty/);
});
test('a saved CX II session cannot restore a held key or a touch that ended with the tab',async()=>{
  const firmware={rom:panelROM,flash:flash(132)};
  function contacts(core) {
    assert.ok(core._fb_run(120)>=0);
    const base=core._fb_frame();
    assert.equal(core.HEAPU8[base+4*88+2],255);
    return Array.from({length:91},(_,id)=>id).filter(id=>core.HEAPU8[base+4*id+1]===255);
  }
  const {f}=await boot(firmware);
  assert.deepEqual(contacts(f),[]);
  f._fb_key(86,true);
  f._fb_key(70,true);
  f._fb_touch(.25,.5,true,true);
  assert.deepEqual(contacts(f),[70,86,89,90]);
  assert.equal(f._fb_snapshot(),1);
  const restored=await boot({...firmware,snapshot:f.FS.readFile('/session')});
  assert.deepEqual(contacts(restored.f),[]);
  restored.f._fb_key(1,true);
  assert.deepEqual(contacts(restored.f),[1]);
});

for (const size of [33,132]) {
  test(`${size} MiB machine boots, scans keypad, paints LCD and restores a saved RAM snapshot`,async()=>{
    const firmware = {rom,flash:flash(size)};
    const {f,product} = await boot(firmware);
    assert.equal(product,size===33 ? 0x100 : 0x1d0);
    function color(core) {
      core._fb_run(85);
      const base = core._fb_frame();
      return [...core.HEAPU8.slice(base,base+4)];
    }
    assert.deepEqual(color(f),[0,0,255,255]);
    f._fb_key(18,true);
    assert.deepEqual(color(f),[0,255,0,255]);
    f._fb_key(18,false);
    assert.equal(f._fb_save(),0);
    assert.equal(f._fb_snapshot(),1);
    const restored = await boot({...firmware,snapshot:f.FS.readFile('/session')});
    assert.deepEqual(color(restored.f),[0,255,0,255]);
  });
}
