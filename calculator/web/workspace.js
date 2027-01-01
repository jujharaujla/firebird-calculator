import {readSummary} from './descriptive.js';
import {readTVM} from './finance.js';
import {readFunctions,variableName} from './functions.js';
import {readBoxes} from './note-data.js';
import {readAnswer,scalarAnswer} from './answer-data.js';
import {blankGeometry,readGeometry} from './constructions.js';
import {readRelations} from './relations.js';
import {readFit,readModels} from './regression.js';
import { validRatio, numeric } from './rational.js';
import { emptySheet, readSheet } from './sheet.js';
export const pages = ['home','calculate','graph','geometry','table','stats','notes','science','sheet','blank','sorter','data','program'];
export const titles = ['Home','Calculate','Graphs','Geometry','Table','Statistics','Notes','Convert','Lists & Spreadsheet','New Page','Page Sorter','Data Collection','Program Editor'];
export const maxCurves=99;
const pens=['#0824ed','#c31727','#13835b','#bc2784','#6049be','#a64a10','#118eae','#2b2b2b'];
export const graphColors = Array.from({length:maxCurves},(_,i)=>pens[i%pens.length]);
export const tableRows=5;
export const askedValues=200;
function readTable(raw) {
  const t=raw&&typeof raw==='object'?raw:{};
  const step=Number.isFinite(t.step)&&Math.abs(t.step)>=1e-9&&Math.abs(t.step)<=1e9?t.step:1;
  const independent=t.independent===true;
  const ask=Array.isArray(t.ask)?t.ask.slice(0,askedValues).map(x=>Number.isFinite(x)?x:null):[];
  const hidden=Array.isArray(t.hidden)?[...new Set(t.hidden.filter(n=>Number.isInteger(n)&&n>=0&&n<maxCurves))]:[];
  const n=independent?0:-1e6;
  const last=independent?askedValues-tableRows:1e6;
  return {focus:t.focus===true,independent,dependent:t.dependent===true,ask,hidden,
    row:index(t.row,tableRows),column:t.column===true,fn:index(t.fn,maxCurves),
    start:clamp(finite(t.start,0),-1e12,1e12),step,offset:clamp(Math.trunc(finite(t.offset,0)),n,last)};
}

export function newSheet(title = 'Scratchpad') {
  return {
    title, history: [], vars: {}, ratios:{}, collections:{}, locks:[], tvm:null, summary:null, models:{}, functions:{}, stat:null, input: '', notes: '', boxes:[], noteStyle:{template:'plain',size:0,italic:false,bold:false,hidden:false}, last: 'calculate', sheet:emptySheet(),
    graph: { functions: ['', '', ''], drafts: ['', '', ''], index:0, points:[], relations:[], relation:-1, cx:0, cy:0, width:20, height:0,
      stepX:0, stepY:0, axes:true, grid:false, labels:true, entry:true, split:false, traceStep:0,
      relationStart:0, relationStep:1,values:readTable() },
    geometry:blankGeometry(), stats: {input:'',y:'',plot:'auto',mean:false,regression:false,residual:false,bins:0}, science: {type: 0, input: ''},
    tableStart: -3, tableStep: 1, modified: Date.now(),
    data: {input:'',points:[]}, program: {source:'',output:''},
  };
}
export function blankWorkspace() {
  return {
    version: 3, screen: 'home', active: 0, current: 0, documents: [newSheet()], folders: [],
    settings: { ...settingsFor(), white:true, firebird:false, sound:false, brightness:100, pointerSpeed:1 },
  };
}

const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const string = (value, max = 240) => typeof value === 'string' ? value.slice(0,max) : '';
const index = (value, max) => Number.isInteger(value) && value >= 0 && value < max ? value : 0;

// Named documents have problem-scoped variables. A pane contains only the
// application data. Scratchpad remains a single, separate, fast-switching sheet.
export const paneCounts=[0,1,2,2,3,3,3,3,4];
const validApp=name=>pages.includes(name) && !['home','sorter'].includes(name);

function settingsFor(s={}) {
  return {
    degrees:s?.degrees===true && !s.gradians,gradians:s?.gradians===true,
    digits:Number.isInteger(s?.digits) && s.digits>=0 && s.digits<=14 ? s.digits:10,
    fixed:Number.isInteger(s?.fixed) && s.fixed>=0 && s.fixed<=12 ? s.fixed:null,
    exponent:['scientific','engineering'].includes(s?.exponent)?s.exponent:'normal',
    mode:s?.mode==='approximate'?'approximate':'auto',
  };
}

export function newPane(last='blank') {
  const {title,modified,vars,ratios,collections,locks,tvm,summary,models,functions,stat,...pane}=newSheet();
  pane.last=last;
  return pane;
}
export function newPage(app='blank') {
  return {layout:1,active:0,x:50,y:50,panes:[newPane(app)]};
}
export function newProblem() {
  return {name:'',page:0,vars:{},ratios:{},collections:{},locks:[],tvm:null,summary:null,models:{},functions:{},stat:null,pages:[newPage()]};
}
export function newBook(title,settings,source) {
  const problem=newProblem();
  const book={title,modified:Date.now(),settings:settingsFor(settings),problem:0,problems:[problem]};
  if (source) {
    // Give each previously used application a separate page when migrating a
    // 2.x document or when saving Scratchpad as a named document.
    const old=structuredClone(source);
    book.modified=old.modified;
    problem.vars=old.vars;
    problem.ratios=old.ratios;
    problem.collections=old.collections??{};
    problem.locks=old.locks??[];
    problem.tvm=old.tvm??null;
    problem.summary=old.summary??null;
    problem.models=old.models??{};
    problem.functions=old.functions??{};
    problem.stat=old.stat??null;
    const apps=[];
    const add=(app,used)=>{ if (used || old.last===app) apps.push(app); };
    add('calculate',old.history.length || old.input);
    add(old.last==='table'?'table':'graph',old.graph.functions.some(Boolean) || old.graph.drafts.some(Boolean) ||
      old.graph.relations?.length || old.graph.points?.length || old.graph.values?.ask?.length);
    add('geometry',old.geometry.input || old.geometry.type || old.geometry.points?.length);
    add('sheet',old.sheet.input || Object.keys(old.sheet.cells).length);
    add('stats',old.stats.input);
    add('notes',old.notes || old.boxes?.length);
    add('science',old.science.input || old.science.type);
    add('data',old.data.input || old.data.points.length);
    add('program',old.program.source);
    problem.pages=apps.map(app=>{
      const page=newPage(app), pane=page.panes[0];
      const keys=app==='notes'?['notes','boxes','noteStyle']:app==='calculate'?['history','input']:['graph','table'].includes(app)?['graph','tableStart','tableStep']:[app];
      for (const key of keys) pane[key]=old[key];
      return page;
    });
    if (!problem.pages.length) problem.pages.push(newPage());
    problem.page=Math.max(0,apps.indexOf(old.last));
  }
  return book;
}
export function draftTitle(work) {
  let i=1;
  while (work.documents.some(book=>book.title==='Document '+i)) ++i;
  return 'Document '+i;
}

// Scratchpad has its own variable namespace. In a current document keep
// the copied pages together in a new problem, so the two scopes cannot
// silently overwrite each other's variables or functions.
export function saveScratchpad(work,{calculate,graph,current}) {
  if (work.active!==0) throw Error('Open Scratchpad first.');
  if (!calculate && !graph) throw Error('Select Calculate, Graph or both.');
  const target=current && work.current ? work.documents[work.current] : null;
  if (current && !target) throw Error('No current document.');
  if (target?.problems.length>=30) throw Error('This document already has 30 problems. Choose New Document.');
  if (!target && work.documents.length>=51) throw Error('Save a backup and remove a document first.');
  const source=work.documents[0],problem=newProblem();
  for (const key of ['vars','ratios','collections','locks','tvm','summary','models','functions','stat']) problem[key]=structuredClone(source[key]);
  problem.pages=[];
  function add(app,fields) {
    const page=newPage(app);
    for (const key of fields) page.panes[0][key]=structuredClone(source[key]);
    problem.pages.push(page);
  }
  if (calculate) add('calculate',['input','history']);
  if (graph) add('graph',['graph','tableStart','tableStep']);
  if (target) {
    target.problem=target.problems.push(problem)-1;
    target.modified=Date.now();
    return work.current;
  }
  const book=newBook(draftTitle(work),work.settings);
  book.draft=true;
  book.problems=[problem];
  return work.documents.push(book)-1;
}

export function clearScratchpad(work) {
  if (work.active!==0) throw Error('Open Scratchpad first.');
  const scratch=work.documents[0],empty=newSheet();
  // Older backups can include other app data in slot zero. A request to
  // clear Calculate and Graph must leave unrelated notes and lists intact.
  for (const key of ['input','history','graph','tableStart','tableStep','vars','ratios','collections','locks','tvm','summary','models','functions','stat'])
    scratch[key]=empty[key];
  scratch.modified=Date.now();
}

export function currentProblem(book) { return book.problems?.[book.problem]; }
export function currentPage(book) {
  const problem=currentProblem(book);
  return problem?.pages[problem.page];
}
export function activeSheet(book) {
  const page=currentPage(book);
  return page?.panes[page.active] ?? book;
}
export function changeLayout(problem,layout) {
  const page=problem.pages[problem.page], count=paneCounts[layout];
  if (!count) throw Error('Select a layout.');
  const extra=page.panes.slice(count).filter(pane=>pane.last!=='blank');
  if (extra.length+problem.pages.length>50) throw Error('Move or remove pages first. Each problem can hold 50 pages.');
  // Changing a layout must never silently discard work.
  if (extra.length) problem.pages.splice(problem.page+1,0,...extra.map(pane=>({...newPage(),panes:[pane]})));
  while (page.panes.length<count) page.panes.push(newPane());
  page.panes.length=count;
  page.layout=layout;
  page.x=page.y=50;
  page.active=Math.min(page.active,count-1);
  return extra.length;
}
// Pages in one problem already share a scope. Only rearrange the actual
// panes so formulas, calculation history and even unsubmitted edits survive.
export function groupPages(problem,split=false) {
  const {page:i,pages}=problem;
  const page=pages[i];
  if (split) {
    if (page.panes.length<2) throw Error('Select a page with more than one application.');
    if (pages.length+page.panes.length-1>50) throw Error('Free space in this problem before ungrouping.');
    pages.splice(i,1,...page.panes.map(pane=>({...newPage(),panes:[pane]})));
    problem.page+=page.active;
    return;
  }
  const next=pages[i+1];
  if (!next) throw Error('Choose a page with another page after it in this problem.');
  const panes=page.panes.concat(next.panes);
  if (panes.length>4) throw Error('A group can contain up to four applications.');
  pages.splice(i,2,{...newPage(),layout:[0,1,2,4,8][panes.length],panes,active:page.active});
}
function readVariables(item) {
  const vars={}, ratios={};
  for (const [name,value] of Object.entries(item.vars ?? {})) {
    if (variableName(name) && Number.isFinite(value)) {
      vars[name]=value;
      const exact = item.ratios?.[name];
      if (validRatio(exact) && numeric(exact)===value) ratios[name]=exact;
    }
  }
  const functions=readFunctions(item.functions),models=readModels(item.models);
  for (const name of Object.keys(vars)) delete functions[name];
  for (const name of Object.keys(functions)) delete models[name];
  const collections={};
  for(const [name,record] of Object.entries(item.collections??{})){
    if(!variableName(name)||Object.hasOwn(vars,name)||Object.hasOwn(functions,name)) continue;
    const row=readAnswer(record);
    if(row?.list||row?.matrix||row?.complex||row?.system)collections[name]=row;
  }
  const locks=Array.isArray(item.locks)?[...new Set(item.locks.filter(k=>typeof k==='string'&&
    [vars,functions,collections].some(obj=>Object.hasOwn(obj,k))))]:[];
  return {vars,ratios,collections,locks,tvm:readTVM(item.tvm),summary:readSummary(item.summary)??null,models,functions,stat:readFit(item.stat)};
}
// Before named functions, graphs on different pages could use the same
// slot for different curves. Keep both plots and migrate only unambiguous
// definitions into the problem, leaving unsaved drafts alone.
function inheritGraphs(scope) {
  const panes=scope.pages?scope.pages.flatMap(page=>page.panes).filter(p=>['graph','table'].includes(p.last)):[scope];
  const definitions=new Map();
  for (const pane of panes) pane.graph.functions.forEach((body,i)=>{
    const name='f'+(i+1);
    if (!body||scope.models[name]) return;
    definitions.set(name,!definitions.has(name)||definitions.get(name)===body?body:null);
  });
  scope.functions=readFunctions(Object.fromEntries([...definitions].map(([name,body])=>[name,{body,args:['x']}])));
}
function readPage(page) {
  if (!page || !Number.isInteger(page.layout) || !paneCounts[page.layout] ||
      !Array.isArray(page.panes) || page.panes.length!==paneCounts[page.layout]) {
    throw Error('A page in the document is incomplete.');
  }
  return {
    active:index(page.active,page.panes.length),layout:page.layout,
    x:clamp(finite(page.x,50),25,75),y:clamp(finite(page.y,50),25,75),
    panes:page.panes.map(item=>readPane(item,true)),
  };
}
function readBook(item,i,settings) {
  if (!item || !Array.isArray(item.problems) || !item.problems.length || item.problems.length>30) {
    throw Error('This document needs between 1 and 30 problems.');
  }
  return {
    ...(item.draft===true?{draft:true}:{}),
    ...(item.folder ? {folder:item.folder}:{}),
    title:string(item.title,42).trim() || 'Document '+i,modified:finite(item.modified,Date.now()),
    settings:settingsFor(item.settings ?? settings),problem:index(item.problem,item.problems.length),
    problems:item.problems.map(p=>{
      if (!p || !Array.isArray(p.pages) || !p.pages.length || p.pages.length>50) {
        throw Error('Each problem needs between 1 and 50 pages.');
      }
      const problem={name:string(p.name,42),page:index(p.page,p.pages.length),...readVariables(p),pages:p.pages.map(readPage)};
      if (p.functions===undefined) inheritGraphs(problem);
      return problem;
    }),
  };
}

// Validate the complete backup before modifying a saved profile. Keep unknown
// keys (especially personal firmware) out of the new workspace.
export function restore(raw) {
  const result=blankWorkspace();
  if (![2,3].includes(raw?.version) || !Array.isArray(raw.documents) || !raw.documents.length || raw.documents.length>51) {
    throw Error('Choose a Firebird workspace backup from this version.');
  }
  result.settings={...settingsFor(raw.settings),white:raw.version===2 || raw.settings?.white!==false,firebird:raw.settings?.firebird===true,sound:raw.settings?.sound===true,
    pointerSpeed:[.6,1,1.5].includes(raw.settings?.pointerSpeed)?raw.settings.pointerSpeed:1,
    brightness:clamp(Math.round(finite(raw.settings?.brightness,100)/10)*10,40,120)};
  result.active=index(raw.active,raw.documents.length);
  result.current=result.active || index(raw.current,raw.documents.length);
  if (raw.version===3 && raw.folders!==undefined) {
    const names=raw.folders;
    if (!Array.isArray(names) || names.length>50 ||
        names.some(x=>typeof x!=='string' || !x || x.trim()!==x || x.length>42 || /[\x00-\x1f]/.test(x)) ||
        new Set(names.map(x=>x.toLowerCase())).size!==names.length) {
      throw Error('The folder list is invalid.');
    }
    result.folders=names.slice();
  }
  result.documents=raw.documents.map((item,i)=>{
    if (!i) return readPane(item,false);
    if (raw.version===2) return newBook(string(item?.title,42).trim() || 'Document '+i,result.settings,readPane(item,false));
    if (item?.folder && !result.folders.includes(item.folder)) throw Error('A document refers to a missing folder.');
    return readBook(item,i,result.settings);
  });
  const sheet=activeSheet(result.documents[result.active]);
  result.screen=raw.screen==='home' || !pages.includes(raw.screen)?'home':
    raw.screen==='sorter' && result.active?'sorter':sheet.last;
  return result;
}
function readPane(item,named) {
    if (!item || !Array.isArray(item.history) || !item.graph) throw Error('The document is incomplete.');
    const doc = named ? newPane():newSheet();
    if (!named) {
      doc.modified = finite(item.modified, Date.now());
      Object.assign(doc,readVariables(item));
    }
    doc.input = string(item.input);
    doc.last = validApp(item.last) && (named || item.last!=='blank') ? item.last : 'calculate';
    doc.history = item.history.slice(-120).flatMap(row=>{
      if (typeof row?.q!=='string') return [];
      const answer=readAnswer(row);
      if (!answer) return [];
      const fit=answer.v===null?null:readFit(row.fit);
      const summary=!fit&&answer.v!==null?readSummary(row.summary):null;
      return [{q:string(row.q),...answer,...(row.done===true?{done:true}:{}),...(fit?{fit}:summary?{summary}:{})}];
    });
    doc.program.source=string(item.program?.source,12000);
    doc.program.output=string(item.program?.output,6000);
    doc.data.input=string(item.data?.input);
    if (Array.isArray(item.data?.points)) doc.data.points=item.data.points.slice(0,300).filter(Number.isFinite);
    doc.notes = string(item.notes, 12000);
    doc.boxes=readBoxes(item.boxes,doc.notes);
    const style=item.noteStyle;
    if (style) {
      if (['qa','proof'].includes(style.template)&&doc.notes.includes('\n')) doc.noteStyle.template=style.template;
      if (Number.isInteger(style.size)) doc.noteStyle.size=clamp(style.size,-1,2);
      for (const k of ['italic','bold','hidden']) doc.noteStyle[k]=style[k]===true;
    }
    doc.sheet = readSheet(item.sheet);
    const count=clamp(Math.max(3,...['functions','drafts'].map(field=>Array.isArray(item.graph[field])?item.graph[field].length:0)),3,maxCurves);
    doc.graph.index=index(item.graph.index,count);
    doc.graph.relations=readRelations(item.graph.relations);
    if (Array.isArray(item.graph.points)) for (const point of item.graph.points.slice(0,16)) {
      if (!point||!Number.isFinite(point.x)) continue;
      const {curve,x,y}=point;
      if (curve===-1&&Number.isFinite(y)) doc.graph.points.push({curve,x,y});
      else if (Number.isInteger(curve)&&curve>=0&&curve<count) doc.graph.points.push({curve,x});
    }
    doc.graph.relationStart=Math.floor(clamp(finite(item.graph.relationStart,0),0,642));
    doc.graph.relationStep=Math.floor(clamp(finite(item.graph.relationStep,1),1,512));
    const selected=item.graph.relation;
    doc.graph.relation=Number.isInteger(selected) && doc.graph.relations[selected]?selected:-1;
    if (doc.graph.relation<0 && doc.graph.relations.length &&
        !(Array.isArray(item.graph.functions) && item.graph.functions.some(Boolean))) doc.graph.relation=0;
    for (const key of ['axes','labels','entry']) doc.graph[key]=item.graph[key]!==false;
    for (const key of ['grid','split']) doc.graph[key]=item.graph[key]===true;
    doc.graph.values=readTable(item.graph.values);
    if (!doc.graph.split||doc.graph.entry) doc.graph.values.focus=false;
    for (const key of ['height','stepX','stepY','traceStep']) {
      const value=finite(item.graph[key],0);
      doc.graph[key]=value>0?clamp(value,1e-7,1e9):0;
    }
    for (const field of ['functions','drafts']) {
      for (let j = 0; j < count; ++j) doc.graph[field][j] = string(item.graph[field]?.[j]);
    }
    if (!named&&item.functions===undefined) inheritGraphs(doc);
    for (const axis of ['cx','cy']) doc.graph[axis] = clamp(finite(item.graph[axis], 0),-1e10,1e10);
    doc.graph.width = clamp(finite(item.graph.width,20), 1e-5, 1e9);
    for (const field of ['geometry','stats','science']) doc[field].input = string(item[field]?.input);
    doc.stats.y=string(item.stats?.y);
    doc.stats.plot=['dot','box','histogram','scatter','line'].includes(item.stats?.plot)?item.stats.plot:'auto';
    for (const key of ['mean','regression','residual']) doc.stats[key]=item.stats?.[key]===true;
    doc.stats.bins=index(item.stats?.bins,31);
    doc.geometry=readGeometry(item.geometry);
    doc.science.type = index(item.science?.type, conversions.length);
    doc.tableStart = clamp(finite(item.tableStart,-3),-1e12,1e12);
    doc.tableStep = clamp(finite(item.tableStep,1),1e-6,1e8);
    return doc;
}
export function clamp(x,lo,hi) { return Math.min(hi,Math.max(lo,x)); }
export function format(value, digits=10) {
  if (!Number.isFinite(value)) return '—';
  const settings=typeof digits==='object'?digits:{digits};
  const significant=settings.digits || 12;
  const stringify=n=>settings.fixed==null ? String(Number(n.toPrecision(significant))) : n.toFixed(settings.fixed);
  if (settings.exponent==='engineering' || settings.exponent==='scientific') {
    const step=settings.exponent==='engineering'?3:1;
    const [number,power]=value.toExponential(15).split('e');
    let exponent=Math.floor(Number(power)/step)*step;
    let mantissa=stringify(Number(number)*10**(Number(power)-exponent));
    if (Math.abs(Number(mantissa))>=10**step) {
      mantissa=stringify(Number(mantissa)/10**step);
      exponent+=step;
    }
    return (mantissa+'ᴇ'+exponent).replaceAll('-','−');
  }
  return stringify(value).replaceAll('-', '−');
}
export function pretty(value) {
  return value.replaceAll('*','×').replaceAll('/','÷').replaceAll('-','−');
}
// Only supply trailing closing parentheses. An extra ')' or incomplete
// operator still reaches the ARM parser and produces its normal error.
export function complete(value) {
  let depth = 0;
  for (const c of value) {
    if (c==='(') depth++;
    if (c===')' && --depth<0) return value;
  }
  return depth>0 && depth<=16 && value.length+depth<=240 ? value+')'.repeat(depth) : value;
}
export function mathOptions(sheet, settings, scope=sheet) {
  return { ans: scalarAnswer(sheet.history.at(-1)), vars: scope.vars, degrees: settings.degrees, gradians:settings.gradians };
}

export function parseLine(source) {
  let q = source.trim();
  const prefix = q.match(/^([a-z][a-z0-9]*)\s*:=(.+)$/i) ?? q.match(/^([a-z])\s*=(?!=)(.+)$/i);
  const suffix = q.match(/^(.+?)\s*(?:→|->)\s*([a-z][a-z0-9]*)$/i);
  let saveAs = prefix?.[1] ?? suffix?.[2];
  if (saveAs) {
    saveAs = saveAs.toLowerCase();
    if (saveAs === 'e') throw Error('e is a constant. Pick another letter.');
    if (!variableName(saveAs))throw Error('Choose an unused variable name with up to 16 letters and digits.');
    q = (prefix?.[2] ?? suffix[1]).trim();
  }
  if (/^[+*/^]/.test(q)) q = 'ans' + q;
  if (!q) throw Error('Enter an expression.');
  return {expr:q,saveAs};
}

export const shapes = [
  { label:'Circle', fields:'Radius', formulas:([r]) => [['Area',Math.PI*r*r],['Circumference',2*Math.PI*r],['Diameter',2*r]] },
  { label:'Right triangle', fields:'Leg a, leg b', formulas:([a,b]) => [['Hypotenuse',Math.hypot(a,b)],['Area',a*b/2],['Perimeter',a+b+Math.hypot(a,b)]] },
  { label:'Rectangle', fields:'Width, height', formulas:([a,b]) => [['Area',a*b],['Perimeter',2*(a+b)],['Diagonal',Math.hypot(a,b)]] },
  { label:'Sphere', fields:'Radius', formulas:([r]) => [['Volume',4/3*Math.PI*r**3],['Surface area',4*Math.PI*r*r]] },
  { label:'Cylinder', fields:'Radius, height', formulas:([r,h]) => [['Volume',Math.PI*r*r*h],['Surface area',2*Math.PI*r*(r+h)]] },
];
export const conversions = [
  ['cm → in', x=>x/2.54], ['in → cm', x=>x*2.54],
  ['km → mi', x=>x/1.609344], ['mi → km', x=>x*1.609344],
  ['°C → °F', x=>x*1.8+32], ['°F → °C', x=>(x-32)/1.8],
  ['kg → lb', x=>x/.45359237], ['lb → kg', x=>x*.45359237],
  ['rad → deg', x=>x*180/Math.PI], ['deg → rad', x=>x*Math.PI/180],
  ['m/s → km/h', x=>x*3.6], ['km/h → m/s', x=>x/3.6],
];

export function toolResults(page, state) {
  if (!state.input.trim()) return [];
  const fields = state.input.split(/[,\s]+/).map(v => v.trim());
  if (fields.some(v=>!v || !Number.isFinite(Number(v)))) throw Error('Enter numbers separated by commas.');
  const values = fields.map(Number);
  if (page === 'geometry') {
    const shape = shapes[state.type];
    if (values.length !== shape.fields.split(',').length || values.some(v => v <= 0)) {
      throw Error('Enter positive values for ' + shape.fields.toLowerCase() + '.');
    }
    return shape.formulas(values);
  }
  if (page === 'science') {
    if (values.length !== 1) throw Error('Enter one value.');
    const [label,convert] = conversions[state.type];
    return [[label.split(' → ')[1],convert(values[0])]];
  }
  values.sort((a,b)=>a-b);
  const n = values.length, total = values.reduce((a,b) => a + b,0), mean = total/n;
  const middle = Math.floor(n/2);
  const median = n%2 ? values[middle] : (values[middle-1]+values[middle])/2;
  const ss = values.reduce((sum,value) => sum + (value - mean)**2,0);
  return [['Count',n],['Mean',mean],['Median',median],['Sum',total],['Min',values[0]],['Max',values[n-1]],
    ['Population σ',Math.sqrt(ss/n)],['Sample s',n > 1 ? Math.sqrt(ss/(n-1)) : NaN]];
}
