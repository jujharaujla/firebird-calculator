import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {boot} from '../web/engine.js';
import {blankWorkspace,restore} from '../web/workspace.js';
import {evaluateRelation,relationPoints,readRelations,translateRelation} from '../web/relations.js';
import {graphSVG} from '../web/plot.js';

const {calculate}=await boot({rom:await readFile(new URL('../web/runtime/calculator.bin',import.meta.url))});
const frame={width:20,height:12,cx:0,cy:0};
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' != '+y);
const evaluate=(kind,args,options={})=>evaluateRelation({kind,args},calculate,options);
test('traced points obey the selected conic equation',async()=>{
  const args={h:'-2',k:'1',a:'5',b:'4',r:'3'};
  for (const kind of ['circle','ellipse','hyperbola','upright','parabola','sideways']) {
    const shape=await evaluate(kind,args);
    for (const p of relationPoints(shape,frame)) {
      if (!p) continue;
      const [x,y]=p,u=(x+2)**2,v=(y-1)**2;
      if (kind==='circle') near(u+v,9);
      if (kind==='ellipse') near(u/25+v/16,1);
      if (kind==='hyperbola') near(u/25-v/16,1);
      if (kind==='upright') near(v/16-u/25,1);
      if (kind==='parabola') near(y,5*u+1);
      if (kind==='sideways') near(x,5*v-2);
    }
  }
  const variable=await evaluate('circle',{h:'a',k:'0',r:'b/2'},{vars:{a:3,b:6}});
  assert.deepEqual(relationPoints(variable,frame)[0],[6,0]);
  assert.deepEqual(readRelations(false),[]);
  await assert.rejects(evaluate('circle',{h:'1',k:'0',r:'0'}),/Radius/);
  await assert.rejects(evaluate('ellipse',{h:'1',k:'0',a:'1',b:'-3'}),/positive/);
  await assert.rejects(evaluate('standard',{a:'0',b:'0',c:'5'}),/nonzero/);
});
test('polar and parametric graph samples obey angle settings and point limits',async()=>{
  const bounds={from:'0',to:'360',step:'1'};
  const polar=await evaluate('polar',{...bounds,radius:'2'},{degrees:true});
  const param=await evaluate('parametric',{...bounds,xt:'2*cos(t)',yt:'2*sin(t)'},{degrees:true});
  assert.equal(param.points.length,361);
  for (let i=0;i<param.points.length;i++) {
    near(polar.points[i][0],param.points[i][0]);
    near(polar.points[i][1],param.points[i][1]);
  }
  const rose=await evaluate('polar',{radius:'2*cos(3*θ)',from:'0',to:'2*π',step:'2*π/180'});
  near(rose.points.at(-1)[0],2);
  await assert.rejects(evaluate('polar',{...bounds,step:'0.001',radius:'1'}),/640/);
  await assert.rejects(evaluate('polar',{...bounds,step:'0',radius:'1'}),/640/);
});
test('restoring an equation keeps formulas and discards malformed rows and unknown templates',async()=>{
  const work=blankWorkspace(),graph=work.documents[0].graph;
  const row={kind:'circle',args:{h:'a',k:'2',r:'3'}};
  graph.relations=[row,{kind:'constructor'},null,{kind:'circle',args:{h:0,k:0,r:'3'}}];
  graph.relation=0;
  const restored=restore(JSON.parse(JSON.stringify(work))).documents[0].graph;
  assert.deepEqual(restored.relations,[row]);
  const shape=await evaluate(row.kind,row.args,{vars:{a:1}});
  assert.equal(translateRelation(row,shape.values,1,1),null);
  assert.deepEqual(translateRelation({kind:'circle',args:{...row.args,h:'1'}},shape.values,1,1),
    {kind:'circle',args:{h:'2',k:'3',r:'3'}});
  assert.match(graphSVG(restored,[],null,null,213,[shape]),/data-shape="circle"/);
  assert.deepEqual(readRelations([{kind:'__proto__'}]),[]);
});
