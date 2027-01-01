import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankWorkspace, newBook, activeSheet, newSheet, newPage, newProblem, changeLayout, groupPages, restore, parseLine, toolResults, format, complete } from '../web/workspace.js';
import { historyMath } from '../web/calculator.js';
import { graphHeight, graphSVG, plotHeight } from '../web/plot.js';
import { escape } from '../web/ui.js';
import { navigate } from '../web/home.js';

test('backups round-trip, preserving settings and per-document data',()=>{
  const work = blankWorkspace();
  work.settings.degrees = true;
  work.documents.push(newBook('Work',work.settings));
  const book=work.documents[1], doc=activeSheet(book);
  doc.last='calculate';
  book.problems[0].vars.a = 17;
  doc.notes = 'Local text';
  doc.history.push({q:'2+2',v:4});
  doc.graph.functions[1] = 'x^2';
  assert.deepEqual(restore(JSON.parse(JSON.stringify(work))),work);
  assert.equal(work.documents[0].vars.a,undefined);
});
test('reject bad backups, skip unknown fields and escape text in the UI',()=>{
  for(const input of [{},null,[],{version:2,documents:[]},{version:2,documents:[null]}]) assert.throws(()=>restore(input));
  const raw = blankWorkspace();
  raw.documents[0].vars = JSON.parse('{"__proto__":{"test":1},"f":4}');
  raw.kit = 'private';
  raw.screen = 'evil';
  raw.documents[0].input = '>'.repeat(5000);
  const work = restore(raw);
  assert.equal(work.kit,undefined);
  assert.equal(work.screen,'home');
  assert.deepEqual(work.documents[0].vars,{f:4});
  assert.equal(work.documents[0].input.length,240);
  assert.equal(escape('<b>"&"'), '&lt;b&gt;&quot;&amp;&quot;');
});
test('the math editor supports storage in both directions',()=>{
  assert.deepEqual(parseLine(' A := 22 '),{expr:'22',saveAs:'a'});
  assert.deepEqual(parseLine('12 → b'),{expr:'12',saveAs:'b'});
  assert.equal(parseLine('*2').expr,'ans*2');
  assert.throws(()=>parseLine('e=12'));
  assert.equal(format(-1.23456789,5),'−1.2346');
  assert.equal(complete('sqrt((2+3)*4'),'sqrt((2+3)*4)');
  assert.equal(complete('1+)('),'1+)(');
  assert.match(historyMath('sqrt(2)+x^2'),/radical.*<sup>2<\/sup>/);
  assert.ok(!historyMath('<script>alert(1)</script>').includes('<script>'));
});
test('statistics, geometry and unit tools compute values',()=>{
  assert.equal(toolResults('stats',{input:'1,2,5,8'})[1][1],4);
  assert.equal(toolResults('stats',{input:'1,2,5,8'})[2][1],3.5);
  assert.equal(toolResults('geometry',{type:1,input:'3,4'})[0][1],5);
  assert.equal(toolResults('science',{type:4,input:'100'})[0][1],212);
  assert.throws(()=>toolResults('geometry',{type:0,input:'-1'}));
});
test('home navigation and graph discontinuities',()=>{
  assert.equal(navigate(0,'ArrowRight'),2);
  assert.equal(navigate(0,'ArrowDown'),1);
  assert.equal(navigate(13,'ArrowRight'),7);
  const svg = graphSVG(newSheet().graph, [[1,NaN,-1]],null);
  assert.ok(!svg.includes('NaN'));
  assert.match(svg,/M0 [0-9.]+M2 /);
});

test('v2 documents migrate to a page per application and round-trip as v3',()=>{
  const work=blankWorkspace();
  work.version=2;
  delete work.current;
  work.active=1;
  work.screen='notes';
  const old=newSheet('Saved project');
  old.history=[{q:'2+3',v:5}];
  old.vars={b:4};
  old.graph.drafts[1]='x+b';
  old.notes='My conclusion';
  old.last='notes';
  old.sheet.cells.B2='4';
  work.documents.push(old);
  const migrated=restore(work);
  const book=migrated.documents[1], problem=book.problems[0];
  assert.equal(migrated.version,3);
  assert.equal(migrated.current,1);
  assert.equal(activeSheet(book).notes,'My conclusion');
  assert.equal(problem.vars.b,4);
  assert.deepEqual(problem.pages.map(page=>page.panes[0].last),['calculate','graph','sheet','notes']);
  assert.equal(problem.pages[0].panes[0].history[0].v,5);
  assert.equal(problem.pages[1].panes[0].graph.drafts[1],'x+b');
  assert.equal(problem.pages[2].panes[0].sheet.cells.B2,'4');
  assert.deepEqual(restore(JSON.parse(JSON.stringify(migrated))),migrated);
});

test('all standard layouts round-trip and malformed page trees are rejected',()=>{
  const work=blankWorkspace(),book=newBook('Practice',work.settings);
  work.documents.push(book);
  const problem=book.problems[0];
  for (const [n,count] of [1,2,2,3,3,3,3,4].entries()) {
    changeLayout(problem,n+1);
    assert.equal(problem.pages[0].panes.length,count);
    assert.deepEqual(restore(work),work);
  }
  problem.pages[0].panes[3].last='notes';
  problem.pages[0].panes[3].notes='keep';
  assert.equal(changeLayout(problem,1),1);
  assert.equal(problem.pages[1].panes[0].notes,'keep');
  problem.pages[0].panes=[];
  assert.throws(()=>restore(work));
  problem.pages=Array.from({length:51},()=>newPage());
  assert.throws(()=>restore(work));
  book.problems=Array.from({length:31},()=>newProblem());
  assert.throws(()=>restore(work));
});

test('group and ungroup preserve panes, drafts, active application and problem limits',()=>{
  const p=newProblem();
  p.pages=['calculate','graph','notes','sheet','geometry'].map(app=>newPage(app));
  p.pages[2].panes[0].notes='Keep my input';
  const panes=p.pages.flatMap(page=>page.panes);
  for (const layout of [2,4,8]) {groupPages(p);assert.equal(p.pages[0].layout,layout);}
  assert.throws(()=>groupPages(p),/four/);
  assert.equal(p.pages.length,2);
  p.pages[0].active=2;
  groupPages(p,true);
  assert.equal(p.page,2);
  assert.deepEqual(p.pages.flatMap(page=>page.panes),panes);
  assert.equal(p.pages[p.page].panes[0].notes,'Keep my input');
  assert.throws(()=>groupPages(p,true),/more than one/);
  p.page=4;
  assert.throws(()=>groupPages(p),/another page/);
  changeLayout(p,2);
  while (p.pages.length<50) p.pages.push(newPage());
  assert.throws(()=>groupPages(p,true),/Free space/);
  assert.equal(p.pages[4].panes.length,2);
});

test('restore folders and reject orphaned documents and ambiguous folder names',()=>{
  const work=blankWorkspace();
  work.folders=['Class 1','Class 2'];
  work.documents.push({...newBook('Work',work.settings),folder:'Class 1'});
  assert.deepEqual(restore(work),work);
  assert.throws(()=>restore({...work,folders:['Class 2']}),/missing folder/);
  for (const folders of [['Class 1','cLass 1'],[0],{},[' '],['Class 1','a'.repeat(43)]]) {
    assert.throws(()=>restore({...work,folders}),/folder list/);
  }
  delete work.folders;
  delete work.documents[1].folder;
  assert.deepEqual(restore(work).folders,[]);
});

test('variable assignments respect names, constants and equality',()=>{
  assert.deepEqual(parseLine('5 → Alpha'),{expr:'5',saveAs:'alpha'});
  assert.deepEqual(parseLine('Speed2:=12/5'),{expr:'12/5',saveAs:'speed2'});
  assert.equal(parseLine('a==5').saveAs,undefined);
  for(const v of ['sin','pi','ans','constructor','prototype','f1','abcdefghij1234567'])
    assert.throws(()=>parseLine(v+':=1'));
});

test('group heights follow structured content and preserve the source punctuation',()=>{
  const fraction=historyMath('approx((2^8*12)/(42))');
  assert.equal(fraction.match(/class="math-delimiter"/g).length,2);
  assert.equal(fraction.replace(/<[^>]*>/g,''),'approx(28·12/42)');
  assert.doesNotMatch(historyMath('sin(x)+cos(2)'),/math-fenced/);
  assert.match(historyMath('sqrt((9)/(16))'),/class="root-stem"/);
});

test('Scratchpad uses the same vertical bounds in the chart, split table and trace',()=>{
  const graph=newSheet().graph;
  assert.equal(graphHeight(graph),20*212/319);
  for(const width of [160,320]){
    const render=()=>graphSVG(graph,[],null,null,plotHeight,[],width);
    assert.match(render(),/>6\.65<\/text>/);
    assert.match(render(),/>−6\.65<\/text>/);
    graph.height=9;
    graph.cy=2;
    assert.equal(graphHeight(graph),9);
    assert.match(render(),/>6\.5<\/text>/);
    assert.match(render(),/>−2\.5<\/text>/);
    graph.height=graph.cy=0;
  }
});

test('captions avoid all three visible curves after editing',()=>{
  const graph=newSheet().graph;
  graph.functions=['x^2-2','4-x^2','x/2+1'];
  const vals=[x=>x*x-2,x=>4-x*x,x=>x/2+1].map(fn=>Array.from({length:321},(_,i)=>fn((i-160)/16)));
  const svg=graphSVG(graph,vals,null,null,213);
  const labels=[...svg.matchAll(/textLength="(\d+)"[^>]*data-cmd="plot:edit:\d+" x="([\d.]+)" y="([\d.]+)"/g)];
  assert.equal(labels.length,3);
  for(const [,width,x,y] of labels)for(const curve of vals){
    for(let i=+x;i<=+x+Number(width);i++){
      const px=plotHeight/2-curve[i]*plotHeight/graphHeight(graph);
      assert.ok(px<+y-12||px>+y+3,'A label covers a sample');
    }
  }
});
