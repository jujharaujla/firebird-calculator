import test from 'node:test';
import assert from 'node:assert/strict';
import {blankGeometry,construct,readGeometry,resolve,vertices,measurement,dragPoint,locus,removeItem} from '../web/constructions.js';
import {curveModel,curvePath,curveMeasure} from '../web/geometry-curves.js';
import {geometrySVG} from '../web/geometry-view.js';

const make=(tool,picks,n)=>construct(blankGeometry(),tool,picks,n);
const value=(g,key,i=0)=>measurement(g.objects[i],resolve(g),key,g.scale);
const approx=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,`${x} ≈ ${y}`);
const point=(p,q)=>{approx(p[0],q[0]);approx(p[1],q[1]);};
const restore=g=>readGeometry(JSON.parse(JSON.stringify(g)));

test('rectangle keeps its height as its base rotates, with a constrained corner and a bisector',()=>{
  let g=make('rectangle',[[40,50],[168,50],[180,146]]);
  approx(value(g,'area'),12);approx(value(g,'distance'),14);
  g=construct(g,'midpoint',[0,1]);
  dragPoint(g,1,[40,178]);
  assert.deepEqual(resolve(g),[[40,50],[40,178],[-56,178],[-56,50],[40,114]]);
  dragPoint(g,2,[-24,140]);
  assert.deepEqual(resolve(g)[3],[-24,50]);
  approx(value(g,'area'),8);
  g=construct(g,'bisector',[0,1]);
  const [a,b]=vertices(g.objects[1],resolve(g));
  point(a,[40,114]);approx(a[1],b[1]);
  assert.deepEqual(restore(g),g);
  assert.throws(()=>make('rectangle',[[1,2],[2,4],[3,6]]),/base/);
});

test('triangle measurements recompute and directed and ordinary angles follow the document settings',()=>{
  let g=make('triangle',[[80,44],[80,140],[208,140]]);
  g=construct(g,'midpoint',[0,2]);
  approx(value(g,'area'),6);approx(value(g,'distance'),12);point(resolve(g)[3],[144,92]);
  dragPoint(g,0,[80,76]);approx(value(g,'area'),4);point(resolve(g)[3],[144,108]);
  g=construct(g,'angle',[0,1,2]);g=construct(g,'directed',[0,1,2]);
  approx(value(g,'angle',1),Math.PI/2);approx(value(g,'directed',2),Math.PI*1.5);
  assert.match(geometrySVG(g,{}),/>1.5708 rad</);
  assert.match(geometrySVG(g,{degrees:true}),/>270°</);
  assert.match(geometrySVG(restore(g),{gradians:true}),/>300ᵍ</);
  const square=make('regular',[[100,100],[132,100]],4);
  approx(value(square,'area'),2);approx(value(square,'distance'),4*Math.sqrt(2));
  assert.throws(()=>make('regular',[[100,100],[132,100]],99),/sides/);
});

test('transformations and construction lines retain their dependencies after deletion and restore',()=>{
  let g=make('point',[[9,7]]);
  g=construct(g,'segment',[[50,50],[114,50]]);
  g=construct(g,'point',[[82,82]]);
  for (const [tool,picks,where,amount] of [
    ['reflect',[3,1,2],[82,18]],['symmetry',[3,1],[18,18]],['rotate',[3,1],[82,18],Math.PI/2],
    ['translate',[3,1,2],[146,82]],['dilate',[3,1],[114,114],2],['perpendicular',[1,2,3],[82,120]],
    ['parallel',[1,2,3],[120,82]],['transfer',[1,2,3,[82,125]],[82,146]],['compass',[1,2,3],[146,82]],
  ]) {
    g=construct(g,tool,picks,amount);point(resolve(g).at(-1),where);
  }
  const before=resolve(g);
  g=removeItem(restore(g),{point:0});
  assert.deepEqual(resolve(g),before.slice(1));
  const kept=removeItem(g,{point:0});
  assert.deepEqual(resolve(kept),[[114,50],[82,82],[82,125]]);
  assert.equal(kept.objects.length,0);
  assert.equal(removeItem(g,{object:0}).points.length,g.points.length);
});

test('line, circle and segment intersections recompute, disappear and return',()=>{
  let g=make('circle',[[120,100],[120,164]]);
  g=construct(g,'segment',[[20,100],[220,100]]);
  g=construct(g,'intersect',[0,1,2,3],0,{first:'circle',second:'segment'});
  assert.deepEqual(resolve(g).slice(4),[[56,100],[184,100]]);
  dragPoint(g,2,[100,100]);
  assert.deepEqual(resolve(g).slice(4),[null,[184,100]]);
  dragPoint(g,2,[20,100]);
  assert.deepEqual(resolve(restore(g)).slice(4),[[56,100],[184,100]]);
  const two=construct(g,'intersect',[0,1,[184,100],[184,164]],0,{first:'circle',second:'circle'});
  const [a,b]=resolve(two).slice(-2);
  approx(a[0],152);approx(b[0],152);approx(Math.abs(a[1]-b[1]),64*Math.sqrt(3));
  assert.throws(()=>make('intersect',[[1,1],[2,2],[3,4],[4,5]]),/intersection/);
  point(resolve(make('intersect',[[0,10],[40,10],[20,0],[20,30]])).at(-1),[20,10]);
  const segment=make('segment',[[10,10],[50,10]]);
  assert.throws(()=>construct(segment,'intersect',[0,1,[60,0],[60,20]],0,{first:'segment',second:'line'}),/intersection/);
});

test('moving point on a circle drives a locus, its midpoint and the tangent',()=>{
  let g=make('circle',[[120,100],[184,100]]);
  g=construct(g,'on',[[120,22]],0,{source:g.objects[0]});
  point(resolve(g)[2],[120,36]);
  g=construct(g,'midpoint',[0,2]);
  g=construct(g,'locus',[3,2]);
  g=construct(g,'tangent',[[120,42]],0,{source:g.objects[0]});
  const samples=locus(g,g.objects[1].ids);
  assert.equal(samples.length,97);
  for (const [x,y] of samples) approx(Math.hypot(x-120,y-100),32);
  dragPoint(g,2,[20,100]);point(resolve(g)[3],[88,100]);
  dragPoint(g,1,[168,100]);point(resolve(g)[2],[72,100]);
  const [a,b]=vertices(g.objects[2],resolve(restore(g)));
  approx(a[1],b[1]);approx(a[1],52);
  assert.match(geometrySVG(g,{}),/data-figure="locus"/);
});

test('arcs, ellipses, hyperbolas and both parabola constructions',()=>{
  const arc=make('arc',[[132,100],[100,68],[68,100]]);
  approx(value(arc,'radius'),1);approx(value(arc,'distance'),Math.PI);
  const g=make('ellipse',[[64,100],[256,100],[160,228]]);
  approx(value(g,'area'),20*Math.PI);approx(value(g,'distance'),28.361667889,1e-6);
  assert.match(geometrySVG(g,{}),/A160 128/);
  const curve=curveModel('hyperbola',[[60,100],[260,100],[220,100]]);
  approx(curve.a,60);approx(curve.b,80);
  let p=make('line',[[10,120],[180,120]]);
  p=construct(p,'parabola',[[110,40],0],0,{source:p.objects[0]});
  point(resolve(p).at(-1),[110,80]);
  assert.match(geometrySVG(p,{}),/Q/);
  assert.throws(()=>make('arc',[[10,20],[20,40],[30,60]]),/undefined/);
});

test('five-point conics recover their center, rotation and type without an assumed constant coefficient',()=>{
  for (const t of [0,.382,1.9]) {
    const turn=([x,y])=>[160+x*Math.cos(t)-y*Math.sin(t),106+y*Math.cos(t)+x*Math.sin(t)];
    for (const [kind,points] of [
      ['ellipse',[[40,0],[0,-20],[-40,0],[0,20],[32,12]]],
      ['hyperbola',[-2,-1,0,1,2].map(k=>[32*Math.cosh(k),16*Math.sinh(k)])],
      ['parabola',[-2,-1,0,1,2].map(k=>[32*k,16*k*k])],
    ]) {
      const m=curveModel('conic',points.map(turn));
      assert.equal(m.kind,kind);point(m.center,[160,106]);
      assert.doesNotMatch(curvePath(m),/NaN|Infinity|undefined/);
      if (kind==='ellipse') approx(curveMeasure(m,'area',1),800*Math.PI);
      else approx(m.a,kind==='hyperbola'?32:16);
    }
  }
  assert.throws(()=>make('conic',[[1,1],[2,2],[3,3],[4,4],[5,5]]),/undefined/);
});

test('restore ignores unsupported objects, unsafe labels, broken references and excess entries',()=>{
  let g=make('triangle',[[1,3],[2,8],[8,9]]);
  g.points[0].name='"><script>';
  g.points[0].color='bad"';
  g.objects[0].measures=['abc','area','area'];g.objects[0].width=-2;
  g.points.push({kind:'midpoint',ids:[3,0],amount:0},g.points[0]);
  g.objects.push({type:'line',ids:[0,3]},{type:'__proto__',ids:[]});
  const copy=restore(g);
  assert.equal(copy.points.length,3);assert.equal(copy.objects.length,1);
  assert.deepEqual(copy.objects[0].measures,['area']);
  assert.doesNotMatch(geometrySVG(copy,{}),/script|bad|NaN/);
  assert.equal(readGeometry({type:1,input:'2,3'}).canvas,false);
  assert.equal(readGeometry({points:Array(110).fill(g.points[0]),objects:Array(70).fill(g.objects[0])}).points.length,100);
});
