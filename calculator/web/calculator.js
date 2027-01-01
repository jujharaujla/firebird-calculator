import {calculatorMenu,calculatorCommand} from './calculate-menu.js';
import {done,actionLine,templateRows,matrix} from './calc-panels.js';
import {Sample} from './games.js';
import {specialResult} from './operations.js';
import {scalarAnswer,answerText} from './answer-data.js';
import {nSolve,NoSolution} from './solve.js';
import {operationIcon} from './menu-symbols.js';
import { Catalog } from './catalog.js';
import { Statistics, regressionTable, summaryTable } from './statistics.js';
import {Notes} from './notes.js';
import { Geometry } from './geometry.js';
import {parseDefinition,proposed,saveFunction,expandFunctions} from './functions.js';
import { fitOf, snapshot } from './regression.js';
import {quantity} from './units.js';
import { $, icon, escape, notice, download } from './ui.js';
import { home, actions, navigate, appIcon } from './home.js';
import { glyph, battery, personalCatalog } from './artwork.js';
import { pages, titles, shapes, conversions, toolResults, clamp, format, complete, graphColors,
         parseLine, mathOptions, activeSheet, currentProblem } from './workspace.js';
import { Documents } from './documents.js';
import { History, selectionHTML } from './history.js';
import { numericAnswer, mathHTML, selectionStep, moveField, insertTemplate, extendTemplate, removeField, gallery, templates, palette } from './math-layout.js';
import { activityHTML, activityCommand } from './activities.js';
import { GraphTools } from './graph-tools.js';
import {GraphTrace} from './graph-trace.js';
import {FunctionTable} from './function-table.js';
import { graphSVG, sampleCount, coord, plotHeight, graphHeight } from './plot.js';
import { exactValue, numeric } from './rational.js';
import { columns, rows, cellKey, columnData, evaluateSheet, toCSV } from './sheet.js';

const choices = {
  trig: ['Trigonometry','sin(','cos(','tan(','asin(','acos(','atan(','sinh(','cosh(','tanh('],
  template: ['Math templates',...palette.map(i=>templates[i][0])],
  comparisons:['Comparison','|','≠','>','≥','<','≤','=',' and ',' or ','not('],
  symbols: ['Punctuation','!','%',':=','→',',','.','?','[',']','{','}'],
  flag: ['Constants & symbols','π','e','ans','√(','!','%',':=','→'],
};
const control = {square:'sqrt(',exp:'ln(',ten:'log(',neg:'ans',var:'→',template:':=', '^':'root(',
  '(': '[', ')':']', '/':'/', '*':'"'};
const normal = { square:'^2', exp:'e^(', ten:'10^(', EE:'E', neg:'-', pi:'π', sqrt:'sqrt(' };
const isEnter = k => ['Enter','Return','select'].includes(k);
const horizontal = k => k === 'ArrowRight' || k === 'ArrowLeft';
const vertical = k => k === 'ArrowUp' || k === 'ArrowDown';
const delta = k => k === 'ArrowUp' || k === 'ArrowLeft' ? -1 : 1;
const button = (code,label,title='') => `<button data-cmd="${code}" ${title ? `aria-label="${title}" title="${title}"` : ''}>${label}</button>`;

const layoutPaths=['','M8 1V15','M1 8H15','M8 1V15 M8 8H15','M8 1V15 M1 8H8',
  'M1 8H15 M8 8V15','M1 8H15 M8 1V8','M1 8H15 M8 1V15'];
function layoutSymbol(i) {
  return glyph(i,`<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="#f7f7f7" stroke="#222" d="M1 1H15V15H1Z"/><path fill="none" stroke="#2472c4" d="${layoutPaths[i]}"/></svg>`);
}
function menuKey(p,i) {
  return p.rows[i]?.[4] ?? (i<9?String(i+1):p.kind==='insert'?String.fromCharCode(56+i):'');
}
function popupHTML(p,depth=0) {
  if (p.kind==='catalog') return p.html();
  if (p.kind==='template') return `<div class="lcd-popup" data-menu="template" aria-label="Math templates">${gallery(p.index)}</div>`;
  const ancestor=p.parent?popupHTML(p.parent,depth+1):'';
  const level=p.parent?p.parent.parent?2:1:0;
  const heading=!p.calculator&&['doc','menu','var','catalog','type','sorter','trig'].includes(p.kind);
  const body=p.rows.map(([label,cmd,hint,disabled],i)=>{
    const index=p.kind==='apps'?i:-1;
    const symbol=index>=0 ? appIcon(index) : p.kind==='layouts'?layoutSymbol(i):
      operationIcon(p,i);
    const cmdKey=depth?'ancestor:'+depth+':'+i:'option:'+i;
    const key=menuKey(p,i);
    return `<button class="${p.index===i?'highlight':''}" data-cmd="${cmdKey}" ${disabled?'disabled':''}>
      ${symbol?`<span class="menu-symbol">${symbol}</span>`:''}<small>${key}</small>${escape(label)}${hint?`<kbd>(${hint})</kbd>`:cmd.startsWith('menu:')?'<i>▸</i>':''}</button>`;
  }).join('');
  const row=p.parent?Math.max(0,Math.min((p.parent.offset??0)+p.parent.index,11.8-p.rows.length)):0;
  p.offset=row;
  const placement=p.calculator?` style="--menu-y:${row*6.25}cqw"`:'';
  return ancestor+`<div${placement} class="lcd-popup${p.calculator?' calc-cascade':''}${depth?' behind':''}" data-menu="${p.kind}" data-level="${level}" aria-label="${escape(p.title)}">
    ${heading?`<h3>${escape(p.title)}</h3>`:''}<div>${body}</div></div>`;
}

// Typeset the answer history without accepting markup from a document.
export function historyMath(value,scope) {
  return mathHTML(value,null,null,scope);
}

// A condition used as a branch or an equation inside a solver does not
// change the result type. Only an outer predicate displays true or false.
function isPredicate(text) {
  const s=text.trim();
  if (/^(?:true|false)$/i.test(s))return true;
  let level=0,wrapped=s[0]==='('&&s.at(-1)===')';
  for (let i=0;i<s.length;i++) {
    const c=s[i];
    if ('([{'.includes(c))level++;
    else if (')]}'.includes(c)) {
      if (!--level && i!==s.length-1)wrapped=false;
    } else if (!level) {
      if (c==='|')return false;
      if ('=<>≠≤≥∧∨'.includes(c)||/^\b(?:and|or)\b/i.test(s.slice(i))&&(!i||!/[a-z0-9]/i.test(s[i-1])))return true;
    }
  }
  return wrapped?isPredicate(s.slice(1,-1)):/^not\s*\(.*\)$/i.test(s);
}
function answerHTML(row,digits,index) {
  if (row.done) return 'Done';
  if (row.summary) return summaryTable(row.summary,digits,index);
  if (row.fit) return regressionTable(row.fit,digits,index);
  return numericAnswer(row,digits);
}
export class Calculator {
  geometry = new Geometry(this);
  notes = new Notes(this);
  statistics = new Statistics(this);
  documents = new Documents(this);
  graphs = new GraphTools(this);
  values = new FunctionTable(this);
  probe = new GraphTrace(this);
  selected = 0;
  cursor = 0;
  tape = new History(this);
  anchor = null;
  clipboard = '';
  popup = null;
  error = '';
  trace = null;
  marker = null;
  #plotCache = new Map();
  #grid = {};
  #undo = [];
  #redo = [];
  #queue = Promise.resolve();
  #disposed = false;
  sample=null;
  constructor(work, {request, changed, action, game}) {
    this.gameRequest=game;
    this.work = work;
    this.engine=request;
    this.request=(expr,options)=>request(expandFunctions(expr,this.scope),options);
    this.changed = changed;
    this.action = action;
    this.notes.reset();
    this.cursor = this.input.length;
  }
  get book() { return this.work.documents[this.work.active]; }
  get doc() { return activeSheet(this.book); }
  get scope() { return currentProblem(this.book) ?? this.doc; }
  get settings() { return this.book.settings ?? this.work.settings; }
  get editingText() { return this.page==='notes'&&!this.notes.current || this.page==='program'; }
  get mathEditor() { return ['calculate','graph','sheet','data'].includes(this.page)||this.page==='notes'&&!!this.notes.current; }
  dispose() { this.documents.stopPreviews(); this.tape.detach(); this.#disposed = true; }
  get page() { return this.work.screen; }
  get input() {
    const doc = this.doc;
    if (this.page === 'graph') return doc.graph.drafts[doc.graph.index];
    if (this.page === 'notes') return this.notes.current?.q??doc.notes;
    if (this.page === 'program') return doc.program.source;
    if (this.page === 'calculate') return doc.input;
    return doc[this.page]?.input ?? '';
  }
  set input(value) {
    const doc = this.doc;
    if (this.page === 'graph') doc.graph.drafts[doc.graph.index] = value;
    else if (this.page === 'notes') {
      if (this.notes.current) this.notes.setExpression(value);
      else doc.notes=value;
    }
    else if (this.page === 'program') doc.program.source = value;
    else if (this.page === 'calculate') doc.input = value;
    else if (['geometry','science','stats','sheet','data'].includes(this.page)) doc[this.page].input = value;
  }
  touch() {
    if (this.#disposed) return;
    this.book.modified = Date.now();
    return this.changed();
  }
  async play(id) {
    const sample=new Sample(id,this.gameRequest);
    await sample.update(8);
    this.tape.detach();
    this.documents.stopPreviews();
    this.popup=null;
    this.sample=sample;
    this.render();
  }
  show(page, index = this.work.active) {
    this.sample=null;
    if (!pages.includes(page)) return this.action(page);
    if (!this.work.documents[index]) return;
    this.documents.sorting.leave();
    this.work.active = index;
    if (index) this.work.current=index;
    this.clearUndo();
    this.work.screen = page;
    this.graphs.selection=null;
    this.probe.reset();
    this.statistics.selected=-1;
    this.geometry.reset();
    this.notes.reset();
    if (page !== 'home' && page !== 'sorter') this.doc.last = page;
    this.cursor = this.input.length;
    this.tape.reset();
    this.anchor=null;
    this.trace = null;
    this.marker = null;
    this.popup = null;
    this.error = '';
    const saved=this.touch();
    // Match the answer boundary when returning Home. A reload as soon as
    // Home becomes visible should not restore the page we just left.
    if (page==='home' && saved) return saved.then(()=>this.render());
    if (page==='blank') return this.openMenu('apps');
    this.render();
  }
  launch(i) {
    this.selected = i;
    const action = actions[i];
    if (i <= 1) return this.show(action, 0);
    if (action === 'current') return this.documents.command('current');
    if (action==='new') return this.documents.create();
    if (pages.includes(action)) return this.documents.homeApp(action);
    // An action can leave Home underneath its panel. Paint the same selection
    // the next Enter will use before control passes to that panel.
    this.render();
    return this.action(action);
  }
  clearUndo() {
    this.#undo=[];
    this.#redo=[];
  }
  checkpoint(extra={}) {
    if (!['calculate','graph','geometry','science','stats'].includes(this.page)) return;
    this.#redo=[];
    this.#undo.push({text:this.input,cursor:this.cursor,...extra});
    if (this.#undo.length>64) this.#undo.shift();
  }
  undo(forward=false) {
    const before=(forward?this.#redo:this.#undo).pop();
    if (!before) return;
    this.tape.cancel();
    const reverse={text:this.input,cursor:this.cursor};
    if (before.history) reverse.history=this.doc.history;
    (forward?this.#undo:this.#redo).push(reverse);
    this.input = before.text;
    this.cursor = before.cursor;
    if (before.history) this.doc.history=before.history;
    this.tape.reset();
    this.anchor=null;
    this.touch();
    this.render();
  }
  clearHistory() {
    this.tape.cancel();
    this.checkpoint({history:this.doc.history});
    this.doc.history=[];
    this.touch();
    this.render();
  }
  get selection() {
    if (this.tape.active) return this.tape.selected;
    if (this.anchor==null) return '';
    return this.input.slice(Math.min(this.anchor,this.cursor),Math.max(this.anchor,this.cursor));
  }
  copy(cut=false) {
    if (this.sample) return '';
    const text=this.selection;
    if (text) {
      this.clipboard=text;
      if (this.tape.active) { this.tape.cancel(); this.touch(); this.render(); }
      else if (cut) this.insert('\b');
    }
    return text;
  }
  insert(text) {
    if (this.sample) return;
    if (this.page==='notes'&&this.editingText&&this.notes.rich) return this.notes.insertText(text);
    if (this.page==='geometry'&&this.doc.geometry.canvas) {
      this.geometry.stop();
      this.doc.geometry.canvas=false;
      this.cursor=this.input.length;
    }
    if (this.page==='stats' && this.doc.stats.plot!=='auto') {
      this.doc.stats.plot='auto';
      this.statistics.selected=-1;
      this.cursor=this.input.length;
    }
    if (this.page === 'home') this.show('calculate',0);
    else if (this.page==='table') this.show('graph');
    else if (this.page==='blank' || this.page==='sorter') return;
    this.trace = null;
    this.marker = null;
    if (this.page==='graph' && !this.doc.graph.entry) {
      if (text==='\b') this.graphs.edit(this.doc.graph.index);
      else this.graphs.newFunction();
      if (!this.doc.graph.entry) return;
    }
    const notes = this.editingText;
    const sheet = this.page === 'sheet';
    if (sheet && !this.doc.sheet.editing) {
      this.doc.sheet.editing = true;
      this.input = '';
      this.cursor = 0;
    }
    const start = notes ? $('notes')?.selectionStart ?? this.cursor : Math.min(this.anchor??this.cursor,this.cursor);
    const end = notes ? $('notes')?.selectionEnd ?? start : Math.max(this.anchor??this.cursor,this.cursor);
    const limit = notes ? 12000 : sheet ? 120 : 240;
    // A wizard has already supplied the closing parenthesis. Advance
    // across it if the existing expression is balanced.
    if (this.mathEditor && text===')' && start===end && this.input[start]===')' &&
        (this.input.match(/\(/g)?.length??0)===(this.input.match(/\)/g)?.length??0)) {
      this.cursor=start+1;this.anchor=null;return this.render();
    }
    if (text !== '\b' && this.input.length + text.length - (end-start) > limit) return notice('Entry limit reached.',true);
    this.checkpoint();
    if (text === '\b') {
      if (start === 0 && end === start) return;
      this.cursor = start === end ? start-1 : start;
      this.input = this.input.slice(0,this.cursor) + this.input.slice(end);
    } else {
      this.input = this.input.slice(0,start) + text + this.input.slice(end);
      this.cursor = start+text.length;
    }
    this.error = '';
    this.tape.reset();
    this.anchor=null;
    this.touch();
    this.render();
  }

  updateField(result) {
    const limit=this.page==='sheet'?120:240;
    if (result.input.length>limit) {
      this.render();
      return notice('Entry limit reached.',true);
    }
    this.checkpoint();
    this.input=result.input;
    this.cursor=result.cursor;
    this.error='';
    this.tape.reset();
    this.anchor=null;
    this.trace=null;
    this.marker=null;
    this.touch();
    this.render();
  }
  addTemplate(index) {
    if (this.page==='notes'&&!this.notes.current) this.notes.insertBox();
    if (this.editingText) return this.insert(templates[index][1]);
    if (this.page==='home') this.show('calculate',0);
    if (this.page==='table') this.show('graph');
    if (this.page==='sheet' && !this.doc.sheet.editing) {
      this.doc.sheet.editing=true;
      this.input='=';
      this.cursor=1;
    }
    if (!this.mathEditor) return this.render();
    if (this.page==='graph' && !this.doc.graph.entry) this.graphs.newFunction();
    if (index===19||index===21||index===26) {
      this.render();
      return index===26?matrix(this):templateRows(this,index===19);
    }
    if (this.anchor==null && (index===18||index===20)) {
      const more=extendTemplate(this.input,this.cursor,index);
      if (more)return this.updateField(more);
    }
    if (this.anchor!=null) {
      const start=Math.min(this.anchor,this.cursor),end=Math.max(this.anchor,this.cursor);
      const input=this.input.slice(0,start)+this.input.slice(end);
      const value=this.input.slice(start,end);
      let next;
      if (index===0 || index===3 || index===6) {
        const term='('+value+')';
        const added=index===0?term+'/()':term+templates[index][1];
        next={input:input.slice(0,start)+added+input.slice(start),cursor:start+added.length-(index===6?0:1)};
      } else {
        next=insertTemplate(input,start,index);
        next.input=next.input.slice(0,next.cursor)+value+next.input.slice(next.cursor);
        next.cursor+=value.length;
      }
      this.updateField(next);
    } else this.updateField(insertTemplate(this.input,this.cursor,index));
  }
  async evaluate(approximate=false) {
    const doc = this.doc;
    const q = complete(doc.input.trim()) || doc.history.at(-1)?.q;
    if (!q) return;
    const scope=this.scope, settings=this.settings;
    const status=actionLine(this,q);
    if(status)return status;
    const definition=parseDefinition(q);
    if (definition) return this.define(definition,q);
    if (/^(?:onevar|twovar)\b/i.test(q)) return this.statistics.summarize(q);
    if (/^linreg(?:mx|bx)\b/i.test(q)) {
      const result=await this.statistics.evaluate(q);
      this.statistics.store(result);
      return this.record({q,v:result.fit.slope,fit:snapshot(result.fit)});
    }
    if (/^stat\.results$/i.test(q)) {
      if (scope.summary) return this.statistics.recordSummary(q,scope.summary);
      if (!scope.stat) throw Error('Run a statistics calculation in this problem first.');
      return this.record({q,v:fitOf(scope.stat).slope,fit:scope.stat});
    }
    return this.record({q,...await this.mathResult(q,approximate,settings)});
  }
  async define({name,args,body,remove},q) {
    const {scope,doc}=this;
    if (scope.locks?.includes(name)) throw Error(name+' is locked. Unlock it first.');
    if (remove) {
      if (Object.hasOwn(scope.vars,name)) {
        delete scope.vars[name];delete scope.ratios[name];
      } else if (Object.hasOwn(scope.collections,name)) {
        delete scope.collections[name];
      } else if (Object.hasOwn(scope.functions,name)||Object.hasOwn(scope.models,name)) {
        saveFunction(scope,name,null);
      } else throw Error('No variable named '+name+'.');
    } else {
      if (Object.hasOwn(scope.vars,name)||Object.hasOwn(scope.collections,name)) throw Error('Delete the stored variable '+name+' first.');
      const fn={args,body};
      const {expanded}=proposed(scope,name,fn);
      // The plot flag checks syntax in the ARM parser without rejecting a
      // valid function solely because it has a singularity at the sample.
      await this.engine(expanded,{...mathOptions(doc,this.settings,scope),start:1,plot:true});
      if (this.scope!==scope||this.doc!==doc) return;
      saveFunction(scope,name,fn);
    }
    return done(this,q);
  }
  // Both Calculator and Notes use the same ARM engine, unit handling and
  // rational arithmetic. A background refresh never stores an assignment.
  async mathResult(q,approximate,settings=this.settings,previous=this.doc.history.at(-1),store=true) {
    const doc=this.doc,scope=this.scope;
    const {expr,saveAs}=parseLine(expandFunctions(q,scope));
    if (saveAs&&!store) return null;
    if (saveAs&&scope.locks?.includes(saveAs)) throw Error(saveAs+' is locked. Unlock it first.');
    if (saveAs&&Object.hasOwn(scope.functions,saveAs)) throw Error('Delete the function '+saveAs+' first.');
    const options={...mathOptions(doc,settings,scope),ans:scalarAnswer(previous)};
    const special=await specialResult(expr,{scope,previous,options,request:this.engine,
      approximate:approximate||settings.mode==='approximate'});
    if (special) {
      if (saveAs) {
        if (special.v===null) {
          scope.collections[saveAs]=structuredClone(special);
          delete scope.vars[saveAs];
          delete scope.ratios[saveAs];
        } else {
          delete scope.collections[saveAs];
          scope.vars[saveAs]=special.v;
          if (special.exact) scope.ratios[saveAs]=special.exact;
          else delete scope.ratios[saveAs];
        }
      }
      return special;
    }
    const measure=quantity(expr,previous);
    if (measure && saveAs) throw Error('Store a number without units.');
    const solve=/^nsolve\s*\((.*)\)$/i.exec(expr);
    let approx;
    if (solve) {
      try { approx=await nSolve(solve[1],this.engine,options); }
      catch (error) {
        if (!(error instanceof NoSolution)||saveAs) throw error;
        return {v:null,noSolution:true};
      }
    } else [approx]=await this.engine(measure?.expr??expr,options);
    const logical=!solve && !measure && isPredicate(expr);
    const exact=(solve||measure||approximate||settings.mode==='approximate')?null:
      exactValue(logical?'when('+expr+',1,0)':expr,scope.ratios,previous?previous.exact??null:'0/1');
    const v=measure?measure.convert(approx):exact?numeric(exact):approx;
    if (!Number.isFinite(v)) throw Error('Result out of range.');
    if (saveAs) {
      delete scope.collections[saveAs];
      scope.vars[saveAs]=v;
      if (exact) scope.ratios[saveAs]=exact;
      else delete scope.ratios[saveAs];
    }
    if (logical && (v===0||v===1))return {v,logical:!!v};
    return {v,...(solve?{decimal:true}:{}),...(exact?{exact}:{}),...(measure?{unit:measure.unit}:{})};
  }
  async record(row) {
    const doc=this.doc;
    doc.history.push(row);
    if (doc.history.length > 120) doc.history.shift();
    this.clearUndo();
    doc.input = '';
    this.tape.reset();
    this.anchor=null;
    this.cursor = 0;
    // Publishing a result is a save boundary. Even a reload immediately
    // after the answer appears must find it in the local workspace.
    await this.touch();
    this.render();
  }

  async plotData(graph, start, step, count, override, sheet=this.doc,scope=this.scope,preview=null) {
    const options = {...mathOptions(sheet,this.settings,scope), plot:true,start,step,count};
    const functions = override ?? graph.functions;
    const samples = [];
    for (const expr of functions) {
      if (preview && !preview.isConnected) break;
      if (!expr) { samples.push([]); continue; }
      const expanded=expandFunctions(expr,scope);
      const key=JSON.stringify([expanded,options]);
      if (!this.#plotCache.has(key)) {
        const result = await this.engine(expanded, options);
        if (this.#plotCache.size >= 205) this.#plotCache.delete(this.#plotCache.keys().next().value);
        this.#plotCache.set(key,result);
      }
      samples.push(this.#plotCache.get(key));
    }
    return samples;
  }
  async acceptGraph(slot=this.doc.graph.index,expression=this.doc.graph.drafts[slot]) {
    const g = this.doc.graph;
    const fn = complete(expression.replace(/^\s*(?:y|f\d{0,2}\(x\))\s*=\s*/i,'').trim());
    const next = [...g.functions];
    next[slot] = fn;
    const name='f'+(slot+1),changed=fn!==g.functions[slot];
    const definition=fn?{args:['x'],body:fn}:null;
    const scope=changed&&fn?proposed(this.scope,name,definition).next:this.scope;
    await this.plotData(g,coord(g,0),g.width/(sampleCount-1),sampleCount,next,this.doc,scope);
    if (changed) saveFunction(this.scope,name,definition,g);
    g.index=slot;
    if (changed&&fn) g.values.hidden=g.values.hidden.filter(n=>n!==slot);
    g.functions = next;
    g.relation=-1;
    g.drafts[g.index] = fn;
    g.entry=!g.functions.some(Boolean) && !g.relations.length;
    this.cursor = fn.length;
    this.trace = null;
    this.marker = null;
    await this.touch();
    this.render();
  }
  mark(result) {
    const g = this.doc.graph;
    this.trace = null;
    this.marker = result;
    this.clearUndo();
    g.index = result.curve;
    g.relation=-1;
    g.entry=false;
    this.cursor = this.input.length;
    if (Math.abs(result.x-g.cx) > g.width*.48) g.cx = clamp(result.x,-1e10,1e10);
    if (result.kind === 'area') g.width = clamp(Math.max(g.width,(result.to-result.from)*1.15),1e-5,1e9);
    if (Math.abs(result.y-g.cy) > g.width*.25) g.cy = clamp(result.y,-1e10,1e10);
    this.touch();
    this.render();
  }
  plotCommand(cmd) {
    this.probe.reset();
    const g = this.doc.graph;
    this.marker = null;
    if ((cmd === 'trace' || cmd.startsWith('at:')) && !g.functions[g.index] && g.functions.some(Boolean)) {
      g.index = g.functions.findIndex(Boolean);
      this.cursor = this.input.length;
    }
    this.graphs.selection=null;
    if (cmd === 'next') {
      this.clearUndo();
      this.graphs.next();
    }
    if (cmd === 'zoom-in'||cmd==='zoom-out') {
      const ratio=cmd==='zoom-in'?1/1.7:1.7;
      g.width=clamp(g.width*ratio,1e-5,1e9);
      if (g.height) g.height=clamp(g.height*ratio,1e-5,1e9);
    }
    if (cmd === 'origin') Object.assign(g,{cx:0,cy:0,width:20,height:0,stepX:0,stepY:0});
    if (cmd==='trace'||cmd.startsWith('at:')) {
      if (!g.functions.some(Boolean) && !g.relations.length) return this.graphs.command('edit');
      if (!g.functions.some(Boolean) && g.relation<0) g.relation=0;
      g.entry=false;
    }
    if (cmd === 'trace') this.trace = this.trace === null ? 160 : null;
    if (cmd === 'example') {
      g.drafts[g.index] = 'sin(x)';
      this.cursor = 6;
      return this.acceptGraph();
    }
    if (cmd.startsWith('at:')) this.trace = clamp(+cmd.slice(3),0,320);
    if (cmd.startsWith('pan-')) {
      const axis = cmd.endsWith('up') || cmd.endsWith('down') ? 'cy' : 'cx';
      const dir = cmd.endsWith('up') || cmd.endsWith('right') ? 1 : -1;
      g[axis] = clamp(g[axis]+dir*g.width/8,-1e10,1e10);
    }
    this.touch();
    this.render();
  }
  tableCommand(cmd) {
    if (this.graphs.equations.active && $('values')) return this.graphs.equations.table($('values'),cmd);
    if (cmd === 'step-up' || cmd === 'step-down') {
      this.doc.tableStep = clamp(this.doc.tableStep*(cmd === 'step-up'?2:.5),1e-6,1e8);
    } else this.doc.tableStart = clamp(this.doc.tableStart+(cmd === 'prev'?-5:5)*this.doc.tableStep,-1e12,1e12);
    this.touch();
    this.render();
  }

  sheetValues() {
    const {cells} = this.doc.sheet;
    const options = mathOptions(this.doc,this.settings,this.scope);
    const key=JSON.stringify([cells,options,this.scope.functions,this.scope.models,this.scope.stat]);
    if (key !== this.#grid.key) {
      this.#grid = {key, values:evaluateSheet(this.request,{...cells},options)};
    }
    return this.#grid.values;
  }
  async sheetCommand(cmd) {
    const s = this.doc.sheet;
    const current = cellKey(s.row,s.col);
    if (s.editing && cmd !== 'cancel-cell' && cmd !== 'edit-cell') {
      const raw = s.input.trim();
      if (raw) s.cells[current] = raw;
      else delete s.cells[current];
    }
    s.editing = cmd === 'edit-cell';
    if (cmd.startsWith('cell:')) {
      const [,row,col] = cmd.split(':');
      s.row = +row;
      s.col = +col;
    }
    if (cmd === 'ArrowDown' || cmd === 'accept') s.row = Math.min(rows-1,s.row+1);
    if (cmd === 'ArrowUp') s.row = Math.max(0,s.row-1);
    if (cmd === 'Tab') {
      s.col = (s.col+1)%columns.length;
      if (!s.col) s.row = (s.row+1)%rows;
    }
    if (cmd === 'ArrowLeft') s.col = Math.max(0,s.col-1);
    if (cmd === 'ArrowRight') s.col = Math.min(columns.length-1,s.col+1);
    if (cmd === 'sheet-up' || cmd === 'sheet-down') {
      s.row = clamp(s.row+(cmd === 'sheet-up'?-6:6),0,rows-1);
    }
    if (!s.editing) s.input = s.cells[cellKey(s.row,s.col)] ?? '';
    this.cursor = s.input.length;
    const saved=this.touch();
    this.render();
    await saved;
    if (cmd === 'csv') download(toCSV(await this.sheetValues()),'Firebird-values.csv','text/csv');
    if (cmd === 'column') {
      const values = columnData(await this.sheetValues(),s.col);
      if (!values.length) return notice('Enter numbers in this column first.',true);
      const list = values.map(v=>Number(v.toPrecision(10))).join(',');
      if (list.length>240) return notice('Too many digits for the statistics list.',true);
      this.action('column:'+list);
    }
  }

  openMenu(kind,parent=null) {
    if (kind==='catalog' || kind==='palette' || kind==='template' && personalCatalog()) {
      this.popup=new Catalog(this,parent,kind==='palette'?3:kind==='template'?4:0,kind!=='catalog');
      return this.render();
    }
    if (kind==='menu') kind=({blank:'apps',sorter:'sorter',home:'doc'})[this.page]??'menu';
    const documentMenu=this.documents.menu(kind) ?? (this.page==='calculate'?calculatorMenu(kind,this):this.page==='graph'?this.graphs.menu(kind):
      this.page==='stats'?this.statistics.menu(kind):this.page==='notes'?this.notes.menu(kind):this.page==='geometry'?this.geometry.menu(kind):null);
    let rows, title;
    if (documentMenu) ({rows,title}=documentMenu);
    else if (kind === 'menu') {
      title = titles[pages.indexOf(this.page)];
      const state=this.doc;
      const menus={
        table:[['Graphs','graph'],['Previous values','prev'],['More values','more'],['Halve step','step-down'],['Double step','step-up']],
        science:[['Conversion','menu:type'],['Clear value','clear-entry'],['Document Settings…','settings']],
        sheet:[['Edit cell','edit-cell'],['Statistics for '+columns[state.sheet.col],'column'],['Export CSV','csv'],['Clear sheet…','clear-sheet'],
          ['Name column…','stat:column:'+state.sheet.col],['Statistics','menu:statistics']],
        data:[['Record value','activity:record'],['Analyze samples','activity:stats'],['Undo last sample','activity:pop'],['Export CSV','activity:csv'],['Unit conversion','book:add:science']],
        program:[['Run','activity:run'],['Insert Disp','text:Disp '],['Store value','text::='],['Hide output','activity:hide'],['Export text','activity:text'],['Clear program…','clear-text']],
      };
      rows=menus[this.page];
    } else if (kind==='statistics') {
      title='Statistics';
      rows=[['Linear Regression (mx+b)…','stat:reg:mx'],['Linear Regression (a+bx)…','stat:reg:bx'],
        ['Show stat.results','stat:results',null,!this.scope.stat]];
    } else if (kind === 'var') {
      title = 'Variables';
      rows = [['ans','text:ans'],...Object.entries(this.scope.vars).map(([k,v])=>[k+' = '+format(v,7),'text:'+k]),
        ...Object.entries(this.scope.collections).map(([k,row])=>[k+' = '+answerText(row,x=>format(x,5)).slice(0,24),'text:'+k]),
        ...Object.keys(this.scope.models).map(name=>[name+'(x)','text:'+name+'(']),
        ...Object.entries(this.scope.functions).map(([name,fn])=>[name+'('+fn.args.join(',')+')','text:'+name+'(']),
        ...(this.scope.stat||this.scope.summary?[['stat.results','text:stat.results']]:[]),['Store value →','text:→']];
    } else if (kind === 'type') {
      title = this.page === 'geometry' ? 'Shape' : 'Conversion';
      rows = (this.page === 'geometry' ? shapes.map(s=>s.label) : conversions.map(v=>v[0]))
        .map((label,i)=>[label,'type:'+i]);
    } else {
      const [name,...items] = choices[kind];
      title = name;
      rows = items.map(s => [s,'text:'+s]);
    }
    const index=kind==='layouts' ? (this.documents.page?.layout??1)-1 : 0;
    this.popup = {kind,page:this.page,title,rows,index,parent,calculator:!!documentMenu?.calculator};
    this.render();
  }
  choose(i) {
    const parent=this.popup;
    if (!parent?.rows[i] || parent.rows[i][3]) return;
    parent.index=i;
    const [,command] = parent.rows[i];
    this.popup = null;
    if (parent.kind==='template') return this.addTemplate(palette[i]);
    if (command.startsWith('menu:')) return this.openMenu(command.slice(5),parent);
    if (command.startsWith('text:')) {
      const value = command.slice(5);
      this.insert(value);
    } else if (command.startsWith('type:')) {
      this.doc[this.page].type = +command.slice(5);
      this.touch();
      this.render();
    } else return this.command(command);
  }

  command(cmd) {
    this.error = '';
    if (cmd.startsWith('calc:')) return calculatorCommand(this,cmd.slice(5));
    if (cmd.startsWith('values:')) return this.values.command(cmd.slice(7));
    if (cmd.startsWith('stat:')) return this.statistics.command(cmd.slice(5));
    if (cmd.startsWith('note:')) return this.notes.command(cmd.slice(5));
    if (cmd.startsWith('geo:')) return this.geometry.command(cmd.slice(4));
    if (cmd.startsWith('catalog:') && this.popup?.kind==='catalog') return this.popup.command(cmd.slice(8));
    if (cmd.startsWith('plot:')) {
      this.clearUndo();
      return this.graphs.command(cmd.slice(5));
    }
    if (cmd.startsWith('book:')) return this.documents.command(cmd.slice(5));
    if (cmd.startsWith('menu:')) return this.openMenu(cmd.slice(5));
    if (cmd.startsWith('activity:')) return activityCommand(this,cmd.slice(9));
    if (cmd==='approximate') { this.render(); return this.evaluate(true); }
    if (cmd==='undo'||cmd==='redo') { this.render(); return this.undo(cmd==='redo'); }
    if (cmd==='paste') return this.insert(this.clipboard);
    if (cmd==='clear-entry') {
      if (this.editingText) { this.render(); return this.action('clear-text'); }
      return this.#handle('Backspace',true,false);
    }
    if (cmd==='end-entry') { this.cursor=this.input.length; return this.render(); }
    if (cmd.startsWith('ancestor:')) {
      const [,depth,index]=cmd.split(':');
      for (let i=0;i<+depth;i++) this.popup=this.popup?.parent;
      return this.choose(+index);
    }
    if (cmd.startsWith('option:')) return this.choose(+cmd.slice(7));
    if (cmd.startsWith('launch:')) return this.launch(+cmd.slice(7));
    if (this.page==='sheet' && (cmd.startsWith('cell:') || ['edit-cell','accept','csv','column','sheet-down','sheet-up'].includes(cmd))) {
      return this.sheetCommand(cmd);
    }
    if (cmd.startsWith('result:')) return this.tape.copyResult(+cmd.slice(7));
    if (cmd.startsWith('recall:')) {
      this.tape.cancel();
      return this.insert(this.doc.history[+cmd.slice(7)].q);
    } else if (cmd.startsWith('cursor:')) {
      this.anchor=null;
      this.tape.reset();
      this.cursor = +cmd.slice(7);
    } else if (cmd === 'type') return this.openMenu('type');
    else if (cmd === 'angle') {
      this.marker = null;
      const {degrees,gradians}=this.settings;
      this.settings.degrees=!degrees && !gradians;
      this.settings.gradians=degrees;
      this.touch();
    } else if (cmd === 'dismiss') {
      this.probe.reset();
      this.marker = null;
      this.trace = null;
    } else if (cmd === 'menu') return this.openMenu('menu');
    else if (pages.includes(cmd)) return this.show(cmd);
    else if (this.page === 'graph' && /^(next|zoom-in|zoom-out|origin|trace|example|at:|pan-)/.test(cmd)) return this.plotCommand(cmd);
    else if (['table','graph'].includes(this.page) && ['prev','more','step-up','step-down'].includes(cmd)) return this.tableCommand(cmd);
    else {
      this.render();
      return this.action(cmd);
    }
    this.render();
  }
  enqueue(fn) {
    this.#queue = this.#queue.then(()=>{ if (!this.#disposed) return fn(); }).catch(error => {
      this.sample=null;
      this.error = error.message || 'The calculation failed.';
      this.render();
    });
    return this.#queue;
  }
  click(event) {
    if (this.sample) return this.enqueue(()=>this.sample?.tap(event.clientX,event.clientY));
    const tile = event.target.closest('[data-home]');
    const item = event.target.closest('[data-cmd]');
    if (this.popup && !/^(option|ancestor|catalog):/.test(item?.dataset.cmd)) {
      this.popup = null;
      return this.render();
    }
    if (tile) return this.enqueue(()=>this.launch(+tile.dataset.home));
    const board=event.target.closest('#geometry');
    if (board) return this.enqueue(()=>this.geometry.click(event,board));
    const plot = event.target.closest('#plot');
    if (plot&&this.values.focused) return this.enqueue(()=>this.values.command('plot'));
    if (item && (!plot || this.trace===null && !this.graphs.selection))
      return this.enqueue(()=>this.command(item.dataset.cmd));
    if (plot) {
      const rect = plot.getBoundingClientRect();
      const x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;
      return this.enqueue(()=>{
        if (this.graphs.selection) return this.graphs.pick(Math.round(320*x));
        const g=this.doc.graph;
        if (item?.dataset.cmd.startsWith('plot:eqedit:')) g.relation=+item.dataset.cmd.split(':')[2];
        if (item?.dataset.cmd.startsWith('plot:edit:')) {
          g.index=+item.dataset.cmd.split(':')[2];
          g.relation=-1;
        }
        const position=plot.position?.(g.relation,x,y,rect.height/rect.width)??Math.round(320*x);
        return this.command('at:'+position);
      });
    }
  }
  // Shared keypad semantics for the on-screen handheld and its controller.
  // Shifted +/- are calculus shortcuts only on the virtual keypad. A typed
  // plus on a computer keyboard still means addition.
  padKey(k,ctrl,shift,virtualShift=shift) {
    if (ctrl && k==='Shift') {
      this.caps=!this.caps;
      this.updateModifiers(this.caps?'CAPS':'');
      return;
    }
    if (virtualShift && !ctrl && (k==='+' || k==='-') && !this.popup && !this.sample && this.mathEditor)
      return this.enqueue(()=>this.addTemplate(k==='+'?14:15));
    const invert=!ctrl && this.caps && /^[a-z]$/.test(k);
    return this.key(k,ctrl,invert?!shift:shift);
  }
  key(k, ctrl, shift) { return this.enqueue(()=>this.#handle(k,ctrl,shift)); }
  async #handle(k,ctrl,shift) {
    this.error = '';
    if(this.sample) {
      if (k==='Home') return this.show('home');
      if (k==='Escape'||k==='scratch') {this.sample=null;return this.render();}
      if (!ctrl) return this.sample.key(k);
      return;
    }
    if (this.popup) {
      const p = this.popup;
      if (p.kind==='catalog') return p.key(k,ctrl,shift);
      if (isEnter(k)) return this.choose(p.index);
      if (p.kind==='template' && /^[1-9]$/.test(k)) {
        this.popup=null;
        return this.addTemplate(+k-1);
      }
      if (p.kind==='template' && (horizontal(k) || vertical(k) || k==='Tab')) {
        const col=p.index%11;
        if (vertical(k)) p.index=p.index<11&&col+11<p.rows.length?col+11:col;
        else p.index=(p.index+(shift?-1:delta(k))+p.rows.length)%p.rows.length;
        return this.render();
      }
      if (p.kind==='comparisons' && (horizontal(k)||vertical(k)||k==='Tab')) {
        const step=vertical(k)?5:1;
        p.index=(p.index+(shift?-1:delta(k))*step+p.rows.length)%p.rows.length;
        return this.render();
      }
      if (k==='ArrowRight' && p.rows[p.index]?.[1].startsWith('menu:')) return this.choose(p.index);
      if (k === 'Escape' || k === 'ArrowLeft') this.popup = p.parent;
      else if (k==='Home') return this.show('home');
      else if (k === 'menu') this.popup = null;
      else if (/^[1-9]$/.test(k) && p.rows[+k-1] && menuKey(p,+k-1)===k) return this.choose(+k-1);
      else if (p.rows.length>8 && /^[a-z]$/i.test(k) && p.rows.some((row,i)=>menuKey(p,i)===k.toUpperCase()))
        return this.choose(p.rows.findIndex((row,i)=>menuKey(p,i)===k.toUpperCase()));
      else if ((vertical(k) || k==='Tab') && p.rows.length) {
        const step=k==='Tab'&&shift?-1:delta(k);
        for (let n=0;n<p.rows.length;n++) {
          p.index=(p.index+step+p.rows.length)%p.rows.length;
          if (!p.rows[p.index][3]) break;
        }
      }
      else if (k.length === 1) {
        const i = p.rows.findIndex(([label])=>label.toLowerCase().startsWith(k));
        if (i !== -1) p.index = i;
      }
      return this.render();
    }
    if (ctrl && k==='a') {
      // Restrict Select All to the current editor. No page-level DOM
      // selection or system clipboard is available to a remote keypad.
      if (this.editingText) {
        if ($('notes')) {
          $('notes').focus({preventScroll:true});
          $('notes').select();
        } else if (this.page==='notes') this.notes.selectPart();
        return;
      }
      if (this.page==='calculate'||this.page==='graph'&&this.doc.graph.entry) {
        if (this.tape.active) this.tape.cancel();
        this.cursor=this.input.length;
        this.anchor=this.cursor?0:null;
        return this.render();
      }
      return;
    }
    if (this.page==='sorter' && (this.documents.sorting.grabbing || ctrl && ['c','x','v'].includes(k)) && k!=='Home')
      return this.documents.sorting.key(k,ctrl,shift);
    if (this.page==='calculate') {
      if (ctrl && ['c','x'].includes(k)) return this.copy(k==='x');
      if (ctrl && k==='v') {
        this.tape.cancel();
        if (this.clipboard) return this.insert(this.clipboard);
        return this.render();
      }
      if (this.tape.active && !ctrl) {
        if (horizontal(k)) return this.tape.horizontal(k==='ArrowRight',shift);
        if (vertical(k)) return this.tape.move(delta(k));
        if (isEnter(k)) return this.tape.accept();
        if (k==='Escape') { this.tape.cancel(); this.touch(); return this.render(); }
        this.tape.reset();
      }
    }
    if (this.page==='graph'&&this.values.key(k,ctrl,shift)) return;
    if (this.page==='graph'&&this.values.focused&&!ctrl&&(k.length===1||['Backspace','neg','square','sqrt'].includes(k))) {
      this.error='Choose Ask in Table Settings to enter x values.';
      return this.render();
    }
    if (['calculate','graph'].includes(this.page) && !ctrl && this.trace===null) {
      if (shift && (vertical(k) || horizontal(k)) && this.input) {
        this.anchor??=this.cursor;
        if(vertical(k))this.cursor=k==='ArrowUp'?0:this.input.length;
        else ({anchor:this.anchor,cursor:this.cursor}=selectionStep(this.input,this.anchor,this.cursor,k==='ArrowRight'));
        if (this.anchor===this.cursor) this.anchor=null;
        return this.render();
      }
      if (this.anchor!=null && (horizontal(k) || vertical(k) || k==='Escape')) {
        if (horizontal(k)) this.cursor=k==='ArrowLeft'?Math.min(this.anchor,this.cursor):Math.max(this.anchor,this.cursor);
        this.anchor=null;
        return this.render();
      }
      if (this.anchor!=null && k==='Backspace') return this.insert('\b');
    }
    if (ctrl && this.work.active && ['4','6'].includes(k) && this.page!=='home')
      return this.documents.command(k==='4'?'group':'ungroup');
    if (this.page==='graph') {
      if (ctrl && k==='g') return this.command('plot:entry');
      if (ctrl && k==='t') return this.command('plot:toggle-table');
      if (!ctrl&&this.probe.accepts(k)) return this.probe.type(k);
      if (this.graphs.selection) {
        if (k==='Home'||k==='scratch'||k==='menu') this.graphs.selection=null;
        else return this.graphs.key(k,shift);
      }
      if (ctrl && k==='Backspace') this.doc.graph.entry=true;
      if (k==='Escape' && this.doc.graph.entry && (this.doc.graph.functions.some(Boolean)||this.doc.graph.relations.length)) return this.command('plot:entry');
      if (!ctrl && !this.doc.graph.entry && this.trace===null && !this.marker) {
        if (k==='Tab') return this.command('plot:new');
        if (isEnter(k) || horizontal(k) || vertical(k)) return this.command(this.graphs.equations.active?'plot:eqedit:'+this.doc.graph.relation:'plot:edit');
        if (k==='template'||k==='sqrt'||(ctrl && ['square','^','/'].includes(k))) this.graphs.newFunction();
      }
    }
    if (ctrl && k==='k' && this.work.active) return this.openMenu('panes');
    if (ctrl && k === 'Home') return this.action('power');
    if (this.page==='geometry' && this.geometry.key(k,ctrl,shift)) return;
    if (this.page==='notes') {
      if (this.notes.key(k,ctrl,shift)) return;
      if (this.notes.current&&isEnter(k)) return this.notes.evaluate(ctrl);
    }
    if (ctrl && k==='y' || shift && k==='Escape') return this.undo(true);
    if (ctrl && (k === 'z' || k === 'Escape')) return this.undo();
    if (ctrl && (k==='8'||k==='2') && (this.page==='calculate' || this.page==='program')) {
      this.tape.cancel();
      const selection=$('notes')?.selectionStart??this.cursor;
      this.cursor=k==='8'?this.input.slice(0,selection).lastIndexOf('\n')+1:this.input.indexOf('\n',selection);
      if (this.cursor<0) this.cursor=this.input.length;
      this.anchor=null;
      this.touch();
      return this.render();
    }
    if (ctrl && this.page==='calculate' && ['7','9','3','1'].includes(k)) {
      if (k==='1') { this.tape.cancel(); this.touch();return this.render(); }
      return this.tape.move(k==='7'?-this.doc.history.length:(k==='9'?-1:1)*this.tape.pageStep());
    }
    if (ctrl && (k === 's' || k === 'scratch')) return this.action(this.book.draft?'name-draft':'save');
    if (ctrl && k === '.') return this.action('capture');
    if (ctrl && k==='n') return this.documents.create();
    if (ctrl && k==='o') return this.action('browse');
    if (ctrl && k==='w') return this.documents.command('close');
    if (ctrl && (k==='doc' || k==='i')) return this.documents.command('page');
    if (ctrl && k==='ArrowUp') return this.page==='sorter'?this.action('browse'):this.documents.command('sorter');
    if (ctrl && this.work.active && k==='ArrowDown') return this.documents.open();
    if (ctrl && this.work.active && k==='Tab') return this.documents.cycle(shift);
    if (ctrl && this.work.active && horizontal(k)) return this.documents.move(delta(k));
    if (ctrl && (k === '+' || k === '-')) return this.action(k === '+'?'brighter':'dimmer');
    if (ctrl && k === 'Backspace') {
      this.checkpoint();
      if (this.page==='sheet') this.doc.sheet.editing = true;
      this.tape.reset();
      this.anchor=null;
      this.input = ''; this.cursor = 0; this.touch(); return this.render();
    }
    if (k === 'Home') return this.show('home');
    if (k === 'scratch') return this.show(this.page === 'calculate' ? 'graph':'calculate', 0);
    if (['menu','doc'].includes(k)) return this.openMenu(k);
    if (this.page==='stats' && !ctrl && this.statistics.key(k)) return;
    if (this.page==='sorter') return this.documents.sorting.key(k,ctrl,shift);
    if (this.page==='blank' && k!=='Escape') return this.openMenu('apps');
    if (k === 'Escape') {
      if (this.page === 'sheet' && this.doc.sheet.editing) return this.sheetCommand('cancel-cell');
      if (this.trace !== null || this.marker) return this.command('dismiss');
      return this.show('home');
    }
    if (this.page === 'home') {
      if (isEnter(k)) return this.launch(this.selected);
      if (vertical(k) || horizontal(k) || k === 'Tab') {
        this.selected = navigate(this.selected,k);
        return this.render();
      }
      if (k === 'a' || k === 'b') return this.launch(k === 'a' ? 0 : 1);
      if (/^[1-5]$/.test(k) && this.selected >= 2 && this.selected <= 6) return this.launch(+k+1);
      this.show('calculate', 0);
    }
    if (k==='catalog') return this.openMenu(ctrl?'palette':'catalog');
    if (this.mathEditor && (!this.doc.sheet.editing || this.page!=='sheet' || this.input.startsWith('='))) {
      if (ctrl && k==='=') return this.openMenu('comparisons');
      if (ctrl && k==='/') return this.addTemplate(0);
      if (ctrl && k==='square' || k==='sqrt') return this.addTemplate(1);
      if (ctrl && k==='^') return this.addTemplate(2);
      if (this.trace===null && this.input && (this.page!=='sheet' || this.doc.sheet.editing)) {
        if (vertical(k) || horizontal(k) || ['Tab',')',',','='].includes(k)) {
          const next=moveField(this.input,this.cursor,k,shift);
          if (next!==undefined) { this.cursor=next; return this.render(); }
        }
        if (k==='Backspace') {
          const next=removeField(this.input,this.cursor);
          if (next) return this.updateField(next);
        }
      }
    }
    if (this.page === 'table') {
      if (vertical(k)) return this.tableCommand(delta(k)<0?'prev':'more');
      if (horizontal(k)) return this.tableCommand(delta(k)<0?'step-down':'step-up');
      if (isEnter(k)) return this.show('graph');
    }
    if (this.page === 'sheet') {
      if (isEnter(k)) return this.sheetCommand('accept');
      if (vertical(k) || k === 'Tab' || (horizontal(k) && !this.doc.sheet.editing)) return this.sheetCommand(k);
      if (k==='Backspace' && !this.doc.sheet.editing) {
        this.input = '';
        this.doc.sheet.editing = true;
        return this.sheetCommand('commit');
      }
    }
    if (this.page === 'graph' && this.trace !== null) {
      if (horizontal(k)) {
        const g=this.doc.graph;
        if (this.graphs.equations.active) {
          const row=await this.graphs.equations.evaluate(this.graphs.equations.active);
          const n=(row.points?.length??(['upright','hyperbola'].includes(row.kind)?643:321))-1;
          let j=Math.round(this.trace*n/320)+delta(k);
          if (n===642 && j===321) j+=delta(k);
          return this.plotCommand('at:'+j*320/n);
        }
        const step=shift?g.width/320:g.traceStep||g.width/64;
        return this.probe.go(this.probe.x+delta(k)*step);
      }
      if (vertical(k)) return this.graphs.cycleTrace(delta(k));
      if (isEnter(k)) return this.probe.pin();
    }
    if (this.editingText) {
      if (this.page==='program' && ctrl && isEnter(k)) return activityCommand(this,'run');
      if (isEnter(k)) return this.insert('\n');
      if (k.length === 1) return this.insert(shift?k.toUpperCase():k);
    }
    if (isEnter(k)) {
      if (this.page === 'data') return activityCommand(this,'record');
      if (this.page === 'calculate') return this.evaluate(ctrl);
      if (this.page === 'graph') return this.acceptGraph();
      if (['geometry','science'].includes(this.page) && !this.input) return this.openMenu('type');
      return this.render();
    }
    if (this.page === 'graph' && (k === 'Tab' || vertical(k))) {
      if (this.input && this.input!==this.doc.graph.functions[this.doc.graph.index]) await this.acceptGraph();
      this.graphs.next(k==='ArrowUp'||shift?-1:1);
      this.clearUndo();
      return this.graphs.change();
    }
    if (['science','geometry'].includes(this.page) && (k === 'Tab' || vertical(k))) return this.openMenu('type');
    if (vertical(k) && this.page === 'calculate') return this.tape.move(delta(k));
    if (vertical(k) && this.page === 'stats') {
      $('tool-results')?.scrollBy(0,delta(k)*35);
      return;
    }
    if (horizontal(k)) {
      this.cursor = clamp(this.cursor+delta(k),0,this.input.length);
      if (this.editingText) $('notes').setSelectionRange(this.cursor,this.cursor);
      else this.render();
      return;
    }
    if (k === 'Backspace') return this.insert('\b');
    if (ctrl && control[k]) return this.insert(control[k]);
    if (k === 'var' || choices[k]) return this.openMenu(k);
    if (normal[k]) return this.insert(normal[k]);
    if (k.length === 1) this.insert(shift && !ctrl?k.toUpperCase():k);
  }

  caps=false;
  modifiers='';
  updateModifiers(value=this.modifiers) {
    this.modifiers=value;
    const indicator=$('display')?.querySelector('.key-status');
    if (indicator) indicator.textContent=value;
  }
  bar() {
    if (this.page==='sorter') return this.documents.sorting.bar();
    const scratch=!this.work.active;
    const title=scratch?'Scratchpad':this.book.draft?'*Doc':this.book.title;
    const tab=(target,label,symbol,active)=>`<button class="${active?'active':''}" data-cmd="${target}" aria-label="${label}">${glyph(symbol,icon(symbol==='graph'?this.trace==null?'scratchGraph':'scratchTrace':symbol))}</button>`;
    const {html:tabs,count}=scratch?{count:0,html:`<div class="lcd-tabs">${tab('calculate','Scratchpad Calculate','scratch',this.page==='calculate')}${tab('graph','Scratchpad Graph','graph',this.page!=='calculate')}</div>`}:this.documents.tab();
    return `<div class="lcd-bar app-bar${scratch?' scratch':''}" data-app="${this.page}" style="--tabs:${count}">
      ${tabs}<span><button class="doc-title" data-cmd="menu:doc" aria-label="Documents menu" title="${escape(title)}">${escape(title)}</button></span>
      <i class="key-status" aria-live="polite"></i>
      <button data-cmd="angle" aria-label="Change angle mode" title="${this.settings.gradians?'Gradians':this.settings.degrees?'Degrees':'Radians'}">${this.settings.gradians?'GRAD':this.settings.degrees?'DEG':'RAD'}</button>
      <button class="power-menu" data-cmd="menu:docSettings" aria-label="Settings and Status" title="Simulated battery · Settings and Status">${battery(scratch)}</button>
      ${button(scratch?'home':'book:close',glyph(scratch?'closeDark':'close',icon('close')),scratch?'Close Scratchpad':'Close document')}
    </div>`;
  }
  editor(hint) {
    const source=this.input;
    const chars=this.anchor==null?mathHTML(source,this.cursor,null,this.scope):selectionHTML(source,this.anchor,this.cursor,true,this.scope);
    return `<div class="entry" role="textbox" aria-label="Expression" aria-readonly="true" aria-valuetext="${escape(source)}" data-cmd="cursor:${source.length}">
      <span class="entry-text">${chars}${source||!hint?'':`<em>${hint}</em>`}</span>
    </div>`;
  }
  calcHTML() {
    return `<div class="paper">
      <div class="tape">${this.doc.history.map((row,i) =>
        `<button class="history${row.fit||row.summary?' regression-history':''}" data-cmd="recall:${i}" aria-label="Recall ${escape(row.q)} = ${row.done?'Done':row.fit||row.summary?'stat.results':escape(answerText(row,x=>format(x,this.settings)))}">${this.tape.part(i,false,row.fit||row.summary?escape(row.q):historyMath(row.q,this.scope))}${this.tape.part(i,true,answerHTML(row,this.settings,i))}</button>`).join('')}</div>
      ${this.editor('')}${this.tape.rail()}
    </div>`;
  }
  graphHTML() {
    const g = this.doc.graph;
    const entry=g.entry?`<div class="graph-input">
      <button data-cmd="next" aria-label="Next function"><i style="--curve:${g.functions[g.index]?graphColors[g.index]:'transparent'}"></i>f${g.index+1}(x)=</button>${this.editor('')}
      ${button('menu:list','☷','Function list')}</div>`:'';
    const hasFunctions=g.functions.some(Boolean);
    const controls=this.trace!==null?`<button class="graph-mode" title="Graph Trace" aria-label="Exit Graph Trace" data-cmd="dismiss">${operationIcon({kind:'tracing'},0)}</button>`:
      (hasFunctions||g.relations.length)&&!g.split&&!g.entry&&!this.graphs.selection?`<div class="graph-actions">
      ${hasFunctions?button('analysis',icon('graph'),'Analyze graph'):button('trace','⊕','Trace equation')}${button('next','ƒ+','Next function')}${hasFunctions?button('table','▦','Function table'):button('menu:equations','☷','Equations')}</div>`:'';
    const table=this.values.active?this.values.html():g.split?`<div class="linked-table"><div class="table-view" id="values"></div>
      <div class="table-actions">${button('prev','◂','Previous values')}${button('more','▸','More values')}${button('plot:remove-table','×','Remove table')}</div></div>`:'';
    return `<div class="graph-view${g.split?' with-table':''}"><div class="chart"><div id="plot"></div>
      ${entry}${controls}${this.graphs.overlay()}${this.probe.overlay()}
      <button id="trace" data-cmd="dismiss" aria-label="Clear marker" hidden></button>
    </div>${table}</div>`;
  }
  async drawPlot() {
    const plot = $('plot'), g = this.doc.graph;
    if (g.split) this.drawTable().catch(error=>notice(error.message,true));
    const samples = await this.plotData(g,coord(g,0),g.width/(sampleCount-1),sampleCount);
    if (!plot.isConnected) return;
    const rows=await this.graphs.equations.data();
    if (!plot.isConnected) return;
    const width=g.split?160:320;
    const frame={...g,height:graphHeight(g)};
    const annotations=await this.probe.data(plot);
    if (!plot.isConnected) return;
    plot.innerHTML = graphSVG(g,samples,this.trace,this.marker,plotHeight,rows,width,annotations);
    this.graphs.equations.attach(plot,rows,frame);
    const issue=rows.find(r=>r.error);
    if (issue && this.trace===null && !this.marker) {
      $('trace').hidden=false;
      $('trace').textContent=issue.error;
    }
    if (this.marker) {
      const {kind,x,y,amount} = this.marker;
      const tag = ({zero:'Zero',min:'Min',max:'Max',intersection:'Intersection'})[kind];
      const message = kind === 'area' ? '∫ f(x) dx ≈ ' + format(amount,9) :
        kind === 'slope' ? 'dy/dx ≈ ' + format(amount,8) + ' at x = ' + format(x,6) :
        tag + ' ≈ (' + format(x,7) + ', ' + format(kind==='zero'?0:y,7) + ')';
      $('trace').hidden = false;
      $('trace').textContent = message;
    } else if (this.trace !== null) {
      $('trace').hidden = false;
      if (rows[g.relation]) {
        $('trace').textContent=this.graphs.equations.traceText(frame,rows[g.relation],this.trace);
        return;
      }
      this.probe.attach(plot,annotations.traceY);
    }
  }
  tableHTML() {
    return `<div class="table-view" id="values"></div><div class="table-actions">
      ${button('prev','↑','Previous values')}${button('step-down','−','Halve step')}
      <span>${this.graphs.equations.active?'Stride '+this.doc.graph.relationStep:'Step '+format(this.doc.tableStep,5)}</span>
      ${button('step-up','+','Double step')}${button('more','↓','More values')}${button('graph','Graph')}
    </div>`;
  }
  sheetHTML() {
    const s = this.doc.sheet, start = Math.floor(s.row/6)*6;
    const row = n=>`<tr><th>${n+1}</th>${Array.from(columns,(_,c)=>{
      const id = cellKey(n,c);
      return `<td class="${s.row===n && s.col===c?'current':''}"><button data-cell="${id}" data-cmd="cell:${n}:${c}" aria-label="${id}"></button></td>`;
    }).join('')}</tr>`;
    return `<div class="table-view grid-view" id="grid"><table><thead>
      <tr><th>${button('sheet-up','▴','Previous rows')}</th>${Array.from(columns,(col,i)=>`<th class="${i===s.col?'active-col':''}">${button('stat:column:'+i,col+(s.names[i]?' '+escape(s.names[i]):''),'Name column '+col)}</th>`).join('')}</tr>
      </thead><tbody>${Array.from({length:6},(_,i)=>row(start+i)).join('')}</tbody></table></div>
      <div class="sheet-input">${button('edit-cell',cellKey(s.row,s.col),'Edit selected cell')}${this.editor('Enter a value or formula')}
      ${button('accept','✓','Confirm cell')}${button('sheet-down','▾','More rows')}</div>`;
  }
  async drawSheet() {
    const el = $('grid');
    const values = await this.sheetValues();
    if (!el.isConnected) return;
    for (const cell of el.querySelectorAll('[data-cell]')) {
      const key = cell.dataset.cell;
      const v = values[key];
      if (v == null) continue;
      const label = typeof v === 'string' ? v : format(v,{...this.settings,digits:Math.min(this.settings.digits||12,6)});
      cell.title = key+' = '+label;
      cell.ariaLabel = cell.title;
      cell.textContent = label;
      cell.classList.toggle('cell-error',typeof v === 'string');
    }
  }
  async drawTable() {
    const node = $('values');
    if (this.page==='graph'&&this.values.active) return this.values.draw(node);
    const {graph,tableStart:start,tableStep:step} = this.doc;
    if (this.graphs.equations.active) return this.graphs.equations.table(node);
    if (!graph.functions.some(Boolean)) {
      node.innerHTML = `<div class="empty-table">${button('graph','Add a graph function')}</div>`;
      return;
    }
    const results = await this.plotData(graph,start,step,6);
    if (!node.isConnected) return;
    node.innerHTML = `<table><thead><tr><th>x</th>${results.map((data,i) =>
      data.length ? `<th style="color:${graphColors[i]}">f${i+1}(x)</th>`:'').join('')}</tr></thead>
      <tbody>${Array.from({length:6},(_,i)=>`<tr><td>${format(start+i*step,6)}</td>${results.map(data=>
        data.length?`<td>${format(data[i],this.settings)}</td>`:'').join('')}</tr>`).join('')}</tbody></table>`;
  }
  toolHTML() {
    const state = this.doc[this.page];
    const type = this.page === 'geometry' ? shapes[state.type].label :
      this.page === 'science' ? conversions[state.type][0] : '';
    const hint = this.page === 'geometry' ? shapes[state.type].fields : 'Value';
    let rows = '';
    try {
      rows = toolResults(this.page,state).map(([label,v]) =>
        `<div><span>${label}</span><strong>${format(v,this.settings)}</strong></div>`).join('');
    } catch (error) { rows = `<p>${escape(error.message)}</p>`; }
    return `<div class="tool-view">${type ? button('type',escape(type)+' ▾') : ''}
      ${this.editor(hint)}<div id="tool-results">${rows}</div></div>`;
  }
  render() {
    if (this.#disposed) return;
    if(this.sample) return this.sample.render();
    const display = $('display');
    let content='';
    if (this.page === 'calculate') content=this.calcHTML();
    else if (this.page === 'graph') content=this.graphHTML();
    else if (this.page === 'table') content=this.tableHTML();
    else if (this.page === 'sheet') content=this.sheetHTML();
    else if (this.page === 'stats') content=this.statistics.html();
    else if (this.page === 'geometry') content=this.geometry.html();
    else if (this.page === 'sorter') content=this.documents.sorterHTML();
    else if (this.page === 'blank') content='<button class="blank-page" data-cmd="menu:apps">Press <b>menu</b></button>';
    else if (this.page === 'notes') content=this.notes.html();
    else if (['program','data'].includes(this.page)) content=activityHTML(this);
    else if (this.page !== 'home') content=this.toolHTML();
    let html=this.page==='home'?home(this.selected):this.bar()+this.documents.panels(content);
    if (this.popup) html+=popupHTML(this.popup);
    if (this.error) html += `<div role="alert" class="lcd-error">${escape(this.error)}</div>`;
    this.documents.stopPreviews();
    this.tape.detach();
    display.innerHTML = html;
    this.updateModifiers();
    if (this.page==='sorter') this.documents.sorting.focus();
    if (this.page==='geometry') this.geometry.attach();
    if (this.page==='notes') this.notes.attach();
    if (display.querySelector('.other-graph')) this.documents.drawPreviews();
    if (this.popup?.kind==='catalog') this.popup.scroll();
    const tape = display.querySelector('.tape');
    this.tape.attach(tape);
    const entry = display.querySelector('.entry');
    if (entry) {
      const caret = entry.querySelector('.caret');
      if (caret) {
        const mark=caret.getBoundingClientRect(),box=entry.getBoundingClientRect();
        entry.scrollLeft=Math.max(0,mark.right-box.right+16);
        entry.scrollTop=Math.max(0,mark.bottom-box.bottom+7);
      }
    }
    for (const selected of display.querySelectorAll('.lcd-popup .highlight')) {
      const holder=selected.parentElement;
      if (!holder.classList.contains('template-grid')) holder.scrollTop=Math.max(0,selected.offsetTop-holder.clientHeight+selected.offsetHeight);
    }
    const notes = $('notes');
    if (notes) {
      notes.value = this.input;
      notes.oninput = () => { this.input = notes.value; this.cursor = notes.selectionStart; this.touch(); };
      notes.onselect = () => { this.cursor = notes.selectionStart; };
      notes.setSelectionRange(this.cursor,this.cursor);
      if (!this.popup && !$('dialog').open) notes.focus({preventScroll:true});
    }
    const draw = this.page === 'graph' ? this.drawPlot() : this.page === 'table' ? this.drawTable() :
      this.page === 'sheet' ? this.drawSheet() : this.page==='stats'?this.statistics.draw():null;
    draw?.catch(error => notice(error.message,true));
  }
}
