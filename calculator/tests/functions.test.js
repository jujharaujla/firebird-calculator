import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {boot} from '../web/engine.js';
import {parseDefinition,readFunctions,expandFunctions,proposed,saveFunction,linkFunctions} from '../web/functions.js';
import {blankWorkspace,newSheet,newBook,newPage,restore} from '../web/workspace.js';
import {exactValue} from '../web/rational.js';

const {calculate}=await boot({rom:await readFile(new URL('../web/runtime/calculator.bin',import.meta.url))});
const define=(scope,text)=>{
  const {name,args,body}=parseDefinition(text);
  const fn={args,body};
  const {expanded}=proposed(scope,name,fn);
  calculate(expanded,{plot:true,vars:scope.vars});
  saveFunction(scope,name,fn);
};
const value=(scope,q)=>calculate(expandFunctions(q,scope),{vars:scope.vars})[0];

test('Define, := and store arrow accept complete names and expressions and preserve exact arithmetic',()=>{
  const s=newSheet();
  define(s,'Define volumeSphere(r)=4/3*pi*r^3');
  assert.ok(Math.abs(value(s,'VolumeSphere(3)')-36*Math.PI)<1e-11);
  define(s,'f(x):=x^2+1/3');
  define(s,'f(side)*height→area(side,Height)');
  assert.equal(exactValue(expandFunctions('area(1/2,3)',s),{}),'7/4');
  assert.equal(value(s,'2area(1,3)+1e-2'),8.01);
  assert.equal(value(s,'area(area(1,3),3)'),49);
  assert.equal(value(s,'nDerivative(f(x),x=3)'),6);
  assert.deepEqual(parseDefinition('DelVar AREA'),{name:'area',remove:true});
  assert.equal(parseDefinition('x:=2'),null);
  assert.equal(parseDefinition('x+3->a'),null);
  assert.equal(parseDefinition('sin(1)'),null);
});

test('parameters, caller values and bound indices never overwrite each other',()=>{
  const s=newSheet();
  s.vars.i=7;
  define(s,'g(t):=sumSeq(i*t,i,1,3)');
  assert.equal(value(s,'g(i)'),42);
  assert.equal(value(s,'g(g(i))'),252);
  define(s,'p(t):=t+i');
  assert.equal(value(s,'sumSeq(p(i),i,1,3)'),27);
  define(s,'total(i):=Σ(i,i,1,i)');
  assert.equal(value(s,'total(i)'),28);
  define(s,'diff(x):=nDerivative(x^3,x)');
  assert.equal(value(s,'diff(4)'),48);
  assert.equal(value(s,'diff(i)'),147);
  define(s,'area(t):=nInt(x*t,x,0,t)');
  assert.equal(value(s,'area(2)'),4);
  assert.equal(value(s,'i'),7);
  s.models.f4=[3,2];
  assert.equal(value(s,'f4(g(2))'),38);
});

test('malformed and recursive definitions fail atomically and expansion is bounded',()=>{
  const s=newSheet();
  define(s,'h(x):=1/(x-1)');
  define(s,'g(z):=h(z+1)');
  for (const text of ['Define h(x)', 'h(x):=g(x)','h(x):=h(2)','h(x):=1+','h(x):=x+x:=1',
    'h():=2','h(a,A):=a','f100(x):=1','f1(t):=5','log(x):=1','ans(x):=3',
    'constructor(x):=4','u(x):=<b>','a(a):=a','v(a,b,c,d,f,g,h):=1'])
    assert.throws(()=>define(s,text),undefined,text);
  assert.equal(value(s,'g(2)'),.5);
  for (const text of ['h(1,2)','h()','h(1','h(,)','f1(2)']) assert.throws(()=>expandFunctions(text,s));
  define(s,'sq(k):=k*k');
  assert.throws(()=>expandFunctions('sq('.repeat(16)+'3'+')'.repeat(16),s),/long/);
  const functions=readFunctions(JSON.parse('{"__proto__":{"args":["x"],"body":"2"},"g":{"args":["x"],"body":"<script>"},"h":{"args":["x"],"body":"h(x)"}}'));
  assert.deepEqual(Object.keys(functions),['h']);
  assert.throws(()=>expandFunctions('h(0)',{functions}),/Circular/);
});

test('problem-level f1 to f99 update all plots and preserve an unrelated draft',()=>{
  const s=newBook('Graphs').problems[0];
  const a=newPage('graph'),b=newPage('graph');
  s.pages.push(a,b);
  const g=a.panes[0].graph,h=b.panes[0].graph;
  g.drafts[0]='x^';
  define(s,'f1(x):=x+3');
  assert.equal(g.functions[0],'x+3');
  assert.equal(g.drafts[0],'x^');
  assert.equal(h.drafts[0],'x+3');
  assert.equal(h.entry,false);
  define(s,'f99(x):=f1(x)*2');
  assert.equal(value(s,'f99(5)'),16);
  const j=newSheet().graph;
  linkFunctions(j,s);
  assert.equal(j.functions[98],'f1(x)*2');
  saveFunction(s,'f1',null);
  assert.equal(g.drafts[0],'x^');
  assert.equal(h.functions[0],'');
  assert.throws(()=>value(s,'f99(3)'),/f1/);
});

test('migrates unambiguous 3.6 curves without overriding older independent charts or regressions',()=>{
  const w=blankWorkspace(),scratch=w.documents[0];
  delete scratch.functions;
  scratch.graph.functions[1]='x+1';
  scratch.graph.drafts[1]='x+';
  const book=newBook('Old book'),s=book.problems[0];
  delete s.functions;
  s.pages=[newPage('graph'),newPage('table')];
  s.pages[0].panes[0].graph.functions=['x-3','x^2','3*x'];
  s.pages[1].panes[0].graph.functions=['x+4','x^2','3*x'];
  s.models={f3:[3,0]};
  w.documents.push(book);
  const [old,newer]=restore(w).documents;
  assert.equal(value(old,'f2(7)'),8);
  assert.equal(old.graph.drafts[1],'x+');
  assert.deepEqual(Object.keys(newer.problems[0].functions),['f2']);
  assert.equal(value(newer.problems[0],'f2(7)+f3(2)'),55);
});
