import { $, icon, escape, notice } from './ui.js';
import { home, actions, navigate } from './home.js';
import { pages, titles, shapes, conversions, toolResults, clamp, format, pretty, graphColors,
         parseLine, mathOptions } from './workspace.js';
import { graphSVG, sampleCount, coord } from './plot.js';

const choices = {
  trig: ['Trigonometry','sin(','cos(','tan(','asin(','acos(','atan(','sinh(','cosh(','tanh('],
  template: ['Math templates','( ) / ( )','sqrt(','root(','abs(','nCr(','nPr(','log(','mod('],
  catalog: ['Catalog','abs(','acos(','asin(','atan(','atan2(','cbrt(','ceil(','cos(','cosh(','deg(','exp(',
    'floor(','gcd(','hypot(','int(','lcm(','ln(','log(','log2(','max(','min(','mod(','nCr(','nPr(',
    'rad(','root(','round(','sign(','sin(','sinh(','sqrt(','tan(','tanh('],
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

export class Calculator {
  selected = 0;
  cursor = 0;
  recall = -1;
  popup = null;
  error = '';
  trace = null;
  marker = null;
  #plotCache = new Map();
  #queue = Promise.resolve();
  #disposed = false;
  constructor(work, {request, changed, action}) {
    this.work = work;
    this.request = request;
    this.changed = changed;
    this.action = action;
    this.cursor = this.input.length;
  }
  get doc() { return this.work.documents[this.work.active]; }
  dispose() { this.#disposed = true; }
  get page() { return this.work.screen; }
  get input() {
    const doc = this.doc;
    if (this.page === 'graph') return doc.graph.drafts[doc.graph.index];
    if (this.page === 'notes') return doc.notes;
    if (this.page === 'calculate') return doc.input;
    return doc[this.page]?.input ?? '';
  }
  set input(value) {
    const doc = this.doc;
    if (this.page === 'graph') doc.graph.drafts[doc.graph.index] = value;
    else if (this.page === 'notes') doc.notes = value;
    else if (this.page === 'calculate') doc.input = value;
    else if (['geometry','science','stats'].includes(this.page)) doc[this.page].input = value;
  }
  touch() {
    if (this.#disposed) return;
    this.doc.modified = Date.now();
    this.changed();
  }
  show(page, index = this.work.active) {
    if (!pages.includes(page)) return this.action(page);
    this.work.active = index;
    this.work.screen = page;
    if (page !== 'home') this.doc.last = page;
    this.cursor = this.input.length;
    this.recall = -1;
    this.trace = null;
    this.marker = null;
    this.popup = null;
    this.error = '';
    this.touch();
    this.render();
  }
  launch(i) {
    this.selected = i;
    const action = actions[i];
    if (i <= 1) return this.show(action, 0);
    if (action === 'current') return this.show(this.doc.last);
    if (pages.includes(action)) return this.show(action);
    this.action(action);
  }
  insert(text) {
    if (this.page === 'home' || this.page === 'table') this.show(this.page === 'table' ? 'graph' : 'calculate');
    this.trace = null;
    this.marker = null;
    const notes = this.page === 'notes';
    const start = notes ? $('notes')?.selectionStart ?? this.cursor : this.cursor;
    const end = notes ? $('notes')?.selectionEnd ?? start : start;
    const limit = notes ? 12000 : 240;
    if (text !== '\b' && this.input.length + text.length - (end-start) > limit) return notice('Entry limit reached.',true);
    if (text === '\b') {
      if (start === 0 && end === start) return;
      this.cursor = start === end ? start-1 : start;
      this.input = this.input.slice(0,this.cursor) + this.input.slice(end);
    } else {
      this.input = this.input.slice(0,start) + text + this.input.slice(end);
      this.cursor = start+text.length;
    }
    this.error = '';
    this.recall = -1;
    this.touch();
    this.render();
  }

  async evaluate() {
    const doc = this.doc;
    const q = doc.input.trim() || doc.history.at(-1)?.q;
    if (!q) return;
    const {expr,saveAs} = parseLine(q);
    const [v] = await this.request(expr, mathOptions(doc,this.work.settings));
    if (!Number.isFinite(v)) throw Error('Result out of range.');
    if (saveAs) doc.vars[saveAs] = v;
    doc.history.push({q,v});
    if (doc.history.length > 120) doc.history.shift();
    doc.input = '';
    this.recall = -1;
    this.cursor = 0;
    this.touch();
    this.render();
  }

  async plotData(graph, start, step, count, override) {
    const options = {...mathOptions(this.doc,this.work.settings), plot:true,start,step,count};
    const functions = override ?? graph.functions;
    const samples = [];
    for (const expr of functions) {
      if (!expr) { samples.push([]); continue; }
      const key = JSON.stringify([expr,options]);
      if (!this.#plotCache.has(key)) {
        const result = await this.request(expr, options);
        if (this.#plotCache.size >= 15) this.#plotCache.delete(this.#plotCache.keys().next().value);
        this.#plotCache.set(key,result);
      }
      samples.push(this.#plotCache.get(key));
    }
    return samples;
  }
  async acceptGraph() {
    const g = this.doc.graph;
    const fn = g.drafts[g.index].replace(/^\s*(?:y|f[1-3]?\(x\))\s*=\s*/i,'').trim();
    const next = [...g.functions];
    next[g.index] = fn;
    await this.plotData(g,coord(g,0),g.width/(sampleCount-1),sampleCount,next);
    g.functions = next;
    g.drafts[g.index] = fn;
    this.cursor = fn.length;
    this.trace = null;
    this.marker = null;
    this.touch();
    this.render();
  }
  mark(result) {
    const g = this.doc.graph;
    this.trace = null;
    this.marker = result;
    g.index = result.curve;
    this.cursor = this.input.length;
    if (Math.abs(result.x-g.cx) > g.width*.48) g.cx = clamp(result.x,-1e10,1e10);
    if (result.kind === 'area') g.width = clamp(Math.max(g.width,(result.to-result.from)*1.15),1e-5,1e9);
    if (Math.abs(result.y-g.cy) > g.width*.25) g.cy = clamp(result.y,-1e10,1e10);
    this.touch();
    this.render();
  }
  plotCommand(cmd) {
    const g = this.doc.graph;
    this.marker = null;
    if ((cmd === 'trace' || cmd.startsWith('at:')) && !g.functions[g.index] && g.functions.some(Boolean)) {
      g.index = g.functions.findIndex(Boolean);
      this.cursor = this.input.length;
    }
    if (cmd === 'next') {
      g.index = (g.index + 1) % 3;
      this.cursor = this.input.length;
      this.trace = null;
    }
    if (cmd === 'zoom-in') g.width = clamp(g.width/1.7,1e-5,1e9);
    if (cmd === 'zoom-out') g.width = clamp(g.width*1.7,1e-5,1e9);
    if (cmd === 'origin') Object.assign(g,{cx:0,cy:0,width:20});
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
    if (cmd === 'step-up' || cmd === 'step-down') {
      this.doc.tableStep = clamp(this.doc.tableStep*(cmd === 'step-up'?2:.5),1e-6,1e8);
    } else this.doc.tableStart = clamp(this.doc.tableStart+(cmd === 'prev'?-5:5)*this.doc.tableStep,-1e12,1e12);
    this.touch();
    this.render();
  }

  openMenu(kind) {
    let rows, title;
    if (kind === 'menu') {
      title = titles[pages.indexOf(this.page)];
      rows = [['Calculate','calculate'], ['Graphs','graph'], ['Function table','table'],
        ['Angle mode','angle'], ['Documents','browse'], ['Settings','settings']];
      if (this.page === 'graph') rows.unshift(['Next function','next'],['Trace','trace'],['Analyze graph','analysis'],['Reset window','origin'],
        ['Pan left','pan-left'], ['Pan right','pan-right'],['Pan up','pan-up'],['Pan down','pan-down']);
      if (this.page === 'calculate') rows.push(['Clear history','clear-history']);
    } else if (kind === 'doc') {
      title = 'Documents';
      rows = [['New document','new'],['Browse','browse'],['Save','save'],['Save a copy','copy'],
        ['Rename','rename'],['Export workspace','export']];
    } else if (kind === 'var') {
      title = 'Variables';
      rows = [['ans','text:ans'],...Object.entries(this.doc.vars).map(([k,v])=>[k+' = '+format(v,7),'text:'+k]),
        ['Store value →','text:→']];
    } else if (kind === 'type') {
      title = this.page === 'geometry' ? 'Shape' : 'Conversion';
      rows = (this.page === 'geometry' ? shapes.map(s=>s.label) : conversions.map(v=>v[0]))
        .map((label,i)=>[label,'type:'+i]);
    } else {
      const [name,...items] = choices[kind];
      title = name;
      rows = items.map(s => [s,'text:'+s]);
    }
    this.popup = {title, rows, index:0};
    this.render();
  }
  choose(i) {
    const [,command] = this.popup.rows[i];
    this.popup = null;
    if (command.startsWith('text:')) {
      const value = command.slice(5);
      if (value === '( ) / ( )') {
        this.insert('()/()');
        this.cursor = Math.max(0,this.cursor-4);
        this.render();
      } else this.insert(value);
    } else if (command.startsWith('type:')) {
      this.doc[this.page].type = +command.slice(5);
      this.touch();
      this.render();
    } else return this.command(command);
  }

  command(cmd) {
    this.error = '';
    if (cmd.startsWith('option:')) return this.choose(+cmd.slice(7));
    if (cmd.startsWith('launch:')) return this.launch(+cmd.slice(7));
    if (cmd.startsWith('recall:')) {
      this.input = this.doc.history[+cmd.slice(7)].q;
      this.cursor = this.input.length;
      this.touch();
    } else if (cmd.startsWith('cursor:')) {
      this.cursor = +cmd.slice(7);
    } else if (cmd === 'type') return this.openMenu('type');
    else if (cmd === 'angle') {
      this.marker = null;
      this.work.settings.degrees = !this.work.settings.degrees;
      this.touch();
    } else if (cmd === 'dismiss') {
      this.marker = null;
      this.trace = null;
    } else if (cmd === 'menu') return this.openMenu('menu');
    else if (pages.includes(cmd)) return this.show(cmd);
    else if (this.page === 'graph' && /^(next|zoom-in|zoom-out|origin|trace|example|at:|pan-)/.test(cmd)) return this.plotCommand(cmd);
    else if (this.page === 'table' && ['prev','more','step-up','step-down'].includes(cmd)) return this.tableCommand(cmd);
    else {
      this.render();
      return this.action(cmd);
    }
    this.render();
  }
  enqueue(fn) {
    this.#queue = this.#queue.then(()=>{ if (!this.#disposed) return fn(); }).catch(error => {
      this.error = error.message || 'The calculation failed.';
      this.render();
    });
    return this.#queue;
  }
  click(event) {
    const tile = event.target.closest('[data-home]');
    const item = event.target.closest('[data-cmd]');
    if (this.popup && !item?.dataset.cmd.startsWith('option:')) {
      this.popup = null;
      return this.render();
    }
    if (tile) return this.enqueue(()=>this.launch(+tile.dataset.home));
    if (item) return this.enqueue(()=>this.command(item.dataset.cmd));
    const plot = event.target.closest('#plot');
    if (plot) {
      const rect = plot.getBoundingClientRect();
      const x = Math.round(320*(event.clientX-rect.left)/rect.width);
      return this.enqueue(()=>this.command('at:'+x));
    }
  }
  key(k, ctrl, shift) { return this.enqueue(()=>this.#handle(k,ctrl,shift)); }
  #handle(k,ctrl,shift) {
    this.error = '';
    if (this.popup) {
      const p = this.popup;
      if (isEnter(k)) return this.choose(p.index);
      if (k === 'Escape' || k === 'menu') this.popup = null;
      else if (/^[1-9]$/.test(k) && p.rows[+k-1]) return this.choose(+k-1);
      else if (vertical(k) || k === 'Tab') p.index = (p.index+delta(k)+p.rows.length)%p.rows.length;
      else if (k.length === 1) {
        const i = p.rows.findIndex(([label])=>label.toLowerCase().startsWith(k));
        if (i !== -1) p.index = i;
      }
      return this.render();
    }
    if (ctrl && k === 'Home') return this.action('power');
    if (ctrl && (k === 's' || k === 'scratch')) return this.action('save');
    if (ctrl && k === '.') return this.action('capture');
    if (ctrl && (k === 'doc' || k === 'n')) return this.action('new');
    if (ctrl && (k === '+' || k === '-')) return this.action(k === '+'?'brighter':'dimmer');
    if (ctrl && k === 'Backspace') { this.input = ''; this.cursor = 0; this.touch(); return this.render(); }
    if (k === 'Home') return this.show('home');
    if (k === 'scratch') return this.show(this.page === 'calculate' ? 'graph':'calculate', 0);
    if (['menu','doc'].includes(k)) return this.openMenu(k);
    if (k === 'Escape') {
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
    if (this.page === 'table') {
      if (vertical(k)) return this.tableCommand(delta(k)<0?'prev':'more');
      if (horizontal(k)) return this.tableCommand(delta(k)<0?'step-down':'step-up');
      if (isEnter(k)) return this.show('graph');
    }
    if (this.page === 'graph' && this.trace !== null) {
      if (horizontal(k)) return this.plotCommand('at:'+(this.trace+delta(k)*(shift?1:5)));
      if (vertical(k)) return this.plotCommand(delta(k)<0?'zoom-in':'zoom-out');
      if (isEnter(k)) return this.plotCommand('trace');
    }
    if (this.page === 'notes') {
      if (isEnter(k)) return this.insert('\n');
      if (k.length === 1) return this.insert(shift?k.toUpperCase():k);
    }
    if (isEnter(k)) {
      if (this.page === 'calculate') return this.evaluate();
      if (this.page === 'graph') return this.acceptGraph();
      if (['geometry','science'].includes(this.page) && !this.input) return this.openMenu('type');
      return this.render();
    }
    if (this.page === 'graph' && (k === 'Tab' || vertical(k))) return this.plotCommand('next');
    if (['science','geometry'].includes(this.page) && (k === 'Tab' || vertical(k))) return this.openMenu('type');
    if (vertical(k) && this.page === 'calculate') {
      const h = this.doc.history;
      this.recall = clamp((this.recall === -1 ? h.length : this.recall) + delta(k),0,h.length);
      this.input = h[this.recall]?.q ?? '';
      this.cursor = this.input.length;
      this.touch();
      return this.render();
    }
    if (vertical(k) && this.page === 'stats') {
      $('tool-results')?.scrollBy(0,delta(k)*35);
      return;
    }
    if (horizontal(k)) {
      this.cursor = clamp(this.cursor+delta(k),0,this.input.length);
      if (this.page === 'notes') $('notes').setSelectionRange(this.cursor,this.cursor);
      else this.render();
      return;
    }
    if (k === 'Backspace') return this.insert('\b');
    if (ctrl && control[k]) return this.insert(control[k]);
    if (k === 'var' || choices[k]) return this.openMenu(k);
    if (normal[k]) return this.insert(normal[k]);
    if (k.length === 1) this.insert(k);
  }

  bar() {
    const title = this.work.active ? this.doc.title : titles[pages.indexOf(this.page)];
    return `<div class="lcd-bar app-bar">
      ${button('home',icon('home'),'Home screen')}
      <span>${escape(title)}</span>
      ${button('angle',this.work.settings.degrees?'DEG':'RAD','Change angle mode')}
      <i class="battery"></i>${button('home','×','Close page')}
    </div>`;
  }
  editor(hint) {
    const source = this.input;
    const chars = [...pretty(source)].map((char,i)=>
      `${i === this.cursor ? '<i class="caret"></i>':''}<span data-cmd="cursor:${i}">${escape(char)}</span>`);
    return `<div class="entry" role="textbox" aria-label="Expression" aria-readonly="true" data-cmd="cursor:${source.length}">
      <span class="entry-text">${chars.join('')}${this.cursor >= source.length ? '<i class="caret"></i>':''}${source ? '' : `<em>${hint}</em>`}</span>
    </div>`;
  }
  calcHTML() {
    return `<div class="paper">
      <div class="tape">${this.doc.history.map(({q,v},i) =>
        `<button class="history" data-cmd="recall:${i}"><span>${escape(pretty(q))}</span><output>${format(v,this.work.settings.digits)}</output></button>`).join('')}</div>
      ${this.editor('Enter an expression')}
    </div>`;
  }
  graphHTML() {
    const g = this.doc.graph;
    return `<div class="chart"><div id="plot"></div>
      <div class="zoom">${button('zoom-in','+','Zoom in')}${button('zoom-out','−','Zoom out')}${button('origin','⊙','Reset window')}</div>
      ${!g.functions.some(Boolean) && !this.input ? button('example','Try sin(x)') : ''}
      ${g.functions.some(Boolean) ? button('analysis','Analyze ▾','Analyze graph') : ''}
      <button id="trace" data-cmd="dismiss" aria-label="Clear marker" hidden></button>
    </div><div class="graph-input" style="--curve:${graphColors[g.index]}">
      ${button('next','f'+(g.index+1)+'(x)=','Next function')}${this.editor('Enter a function')}
      ${button('table','▦','Function table')}</div>`;
  }
  async drawPlot() {
    const plot = $('plot'), g = this.doc.graph;
    const samples = await this.plotData(g,coord(g,0),g.width/(sampleCount-1),sampleCount);
    if (!plot.isConnected) return;
    plot.innerHTML = graphSVG(g,samples,this.trace,this.marker);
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
      $('trace').textContent = 'x = ' + format(coord(g,this.trace),6) + '   y = ' + format(samples[g.index][this.trace],7);
    }
  }
  tableHTML() {
    return `<div class="table-view" id="values"></div><div class="table-actions">
      ${button('prev','↑','Previous values')}${button('step-down','−','Halve step')}
      <span>Step ${format(this.doc.tableStep,5)}</span>
      ${button('step-up','+','Double step')}${button('more','↓','More values')}${button('graph','Graph')}
    </div>`;
  }
  async drawTable() {
    const node = $('values');
    const {graph,tableStart:start,tableStep:step} = this.doc;
    if (!graph.functions.some(Boolean)) {
      node.innerHTML = `<div class="empty-table">${button('graph','Add a graph function')}</div>`;
      return;
    }
    const results = await this.plotData(graph,start,step,6);
    if (!node.isConnected) return;
    node.innerHTML = `<table><thead><tr><th>x</th>${results.map((data,i) =>
      data.length ? `<th style="color:${graphColors[i]}">f${i+1}(x)</th>`:'').join('')}</tr></thead>
      <tbody>${Array.from({length:6},(_,i)=>`<tr><td>${format(start+i*step,6)}</td>${results.map(data=>
        data.length?`<td>${format(data[i],6)}</td>`:'').join('')}</tr>`).join('')}</tbody></table>`;
  }
  toolHTML() {
    const state = this.doc[this.page];
    const type = this.page === 'geometry' ? shapes[state.type].label :
      this.page === 'science' ? conversions[state.type][0] : '';
    const hint = this.page === 'geometry' ? shapes[state.type].fields : this.page === 'stats' ? 'List, e.g. 2, 4, 6, 8' : 'Value';
    let rows = '';
    try {
      rows = toolResults(this.page,state).map(([label,v]) =>
        `<div><span>${label}</span><strong>${format(v,this.work.settings.digits)}</strong></div>`).join('');
    } catch (error) { rows = `<p>${escape(error.message)}</p>`; }
    return `<div class="tool-view">${type ? button('type',escape(type)+' ▾') : ''}
      ${this.editor(hint)}<div id="tool-results">${rows}</div></div>`;
  }
  render() {
    if (this.#disposed) return;
    const display = $('display');
    let html = this.page === 'home' ? home(this.selected) : this.bar();
    if (this.page === 'calculate') html += this.calcHTML();
    else if (this.page === 'graph') html += this.graphHTML();
    else if (this.page === 'table') html += this.tableHTML();
    else if (this.page === 'notes') html += `<textarea id="notes" aria-label="Notes" placeholder="Write a note…" maxlength="12000" spellcheck="false">${escape(this.doc.notes)}</textarea>`;
    else if (this.page !== 'home') html += this.toolHTML();
    if (this.popup) {
      const p = this.popup;
      html += `<div class="lcd-popup"><h3>${escape(p.title)}</h3><div>${p.rows.map(([label],i)=>
        `<button class="${p.index === i ? 'highlight':''}" data-cmd="option:${i}"><small>${i<9 ? i+1:''}</small>${escape(label)}</button>`).join('')}</div></div>`;
    }
    if (this.error) html += `<div role="alert" class="lcd-error">${escape(this.error)}</div>`;
    display.innerHTML = html;
    const tape = display.querySelector('.tape');
    if (tape) tape.scrollTop = tape.scrollHeight;
    const entry = display.querySelector('.entry');
    if (entry) entry.scrollLeft = Math.max(0,entry.querySelector('.caret').offsetLeft-entry.clientWidth+8);
    const selected = display.querySelector('.lcd-popup .highlight');
    if (selected) selected.parentElement.scrollTop = selected.offsetTop-selected.parentElement.clientHeight+selected.offsetHeight;
    const notes = $('notes');
    if (notes) {
      notes.value = this.doc.notes;
      notes.oninput = () => { this.input = notes.value; this.cursor = notes.selectionStart; this.touch(); };
      notes.onselect = () => { this.cursor = notes.selectionStart; };
      notes.setSelectionRange(this.cursor,this.cursor);
      if (!this.popup && !$('dialog').open) notes.focus({preventScroll:true});
    }
    const draw = this.page === 'graph' ? this.drawPlot() : this.page === 'table' ? this.drawTable() : null;
    draw?.catch(error => notice(error.message,true));
  }
}
