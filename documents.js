import {notePreview} from './notes.js';
import { mathHTML } from './math-layout.js';
import { PageSorter } from './sorter.js';
import { $, escape, notice, dialog, close } from './ui.js';
import { currentPage, currentProblem, activeSheet, newBook, newPage, newProblem, newPane, changeLayout,
  groupPages, format, clamp, titles, pages } from './workspace.js';
import { graphSVG, sampleCount, coord } from './plot.js';
import { previewModels } from './statistics.js';
import { geometrySVG } from './geometry-view.js';

const apps = [
  ['Calculator','calculate'],['Graphs','graph'],['Geometry','geometry'],
  ['Lists & Spreadsheet','sheet'],['Data & Statistics','stats'],['Notes','notes'],
  ['Data Collection','data'],['Widget…','widget'],['Program Editor','program'],
];
const appTitle=app=>apps.find(([,key])=>key===app)?.[0] ?? titles[pages.indexOf(app)];
const layouts=Array.from({length:8},(_,i)=>'Layout '+(i+1));
const actions = [
  ['Open page','book:open'],['Move left','book:earlier'],['Move right','book:later'],
  ['Duplicate page','book:duplicate'],['Delete page…','book:delete'],['Rename problem…','book:rename'],
  ['Duplicate problem','book:copy-problem'],['Delete problem…','book:delete-problem'],['Insert page','book:page'],
];
const menu=(title,rows)=>({title,rows});
const options=(labels,cmd)=>labels.map((text,i)=>[text,'book:'+cmd+':'+i]);
const piece=(page,pane,i)=>`style="grid-area:${'abcd'[i]}" data-app="${pane.last}"${page.active===i?' class="active"':''}`;
const pageName=(p,i)=>(p+1)+'.'+(i+1);
const grid=(page,body,style='')=>`<div class="sheet-layout layout-${page.layout} ${style}" style="--split-x:${page.x}fr;--rest-x:${100-page.x}fr;--split-y:${page.y}fr;--rest-y:${100-page.y}fr">${body}</div>`;
const control=(cmd,label,title)=>`<button data-cmd="book:${cmd}" aria-label="${title}" title="${title}">${label}</button>`;
const finish=(caption='OK',kind='primary')=>`<div class="row"><button type="button" data-action="cancel" class="secondary">Cancel</button><button type="submit" class="${kind}">${caption}</button></div>`;

function smallGrid(sheet) {
  const start=clamp(sheet.row-2,0,25);
  const cell=(tag,v,selected=false)=>`<${tag}${selected?' class="selected"':''}>${escape(v)}</${tag}>`;
  const cells=Array.from({length:5},(_,n)=>{
    const i=start+n;
    return cell('b',String(i+1))+['A','B','C'].map((key,j)=>cell('span',String(sheet.cells[key+(i+1)]||''),i===sheet.row&&j===sheet.col)).join('');
  }).join('');
  return `<span class="tiny-sheet"><b></b><b>A</b><b>B</b><b>C</b>${cells}</span>`;
}
function preview(pane,index=0,settings={}) {
  const {last,history}=pane;
  if (last==='blank') return '<em>Press menu</em>';
  if (last==='geometry'&&pane.geometry.canvas)
    return `<span class="other-graph geometry-preview">${geometrySVG(pane.geometry,settings)}</span>`;
  if (last==='stats' && pane.stats.input && pane.stats.plot!=='auto')
    return `<span class="other-graph" data-graph-pane="${index}"></span>`;
  if (last==='graph' || last==='table') {
    return `<span class="other-graph" data-graph-pane="${index}"></span>`;
  }
  if (last==='calculate') return history.slice(-3).map(row=>
    `<span class="small-equation"><span>${mathHTML(row.q)}</span><b>${row.done?'Done':row.exact?mathHTML(row.exact.replace(/\/1$/,'')):format(row.v,8)}</b></span>`).join('')+mathHTML(pane.input);
  if (last==='notes') return notePreview(pane,settings);
  if (last==='program') return escape(pane.program.source.slice(0,250));
  if (last==='data') return escape(pane.data.points.slice(-6).join(', '));
  if (last==='sheet') return smallGrid(pane.sheet);
  return escape(pane[last]?.input ?? '');
}

export class Documents {
  constructor(calc) {
    this.calc=calc;
    this.sorting=new PageSorter(this);
  }
  get book() { return this.calc.book; }
  get problem() { return currentProblem(this.book); }
  get page() { return currentPage(this.book); }
  get number() { return pageName(this.book.problem,this.problem.page); }
  get sorter() { return this.calc.page==='sorter'; }

  menu(kind) {
    if (kind==='doc') return menu('Documents',[
      ['File','menu:file'],['Edit','menu:edit'],['View','menu:view'],['Insert','menu:insert'],
      ['Page Layout','menu:layout'],['Refresh','book:refresh'],['Settings…','settings'],['Login…','profile'],
    ]);
    if (kind==='file') return menu('File',[
      ['New…','book:new'],['Open…','browse'],['Close','book:close'],['Save',this.book.draft?'name-draft':'save'],['Save As…','copy'],
      ['Recent…','recent'],['Export workspace','export'],['Storage & backups…','storage'],['Rename…','rename'],
    ]);
    if (kind==='edit') return menu('Edit',[
      ['Undo typing','undo'],['Clear entry','clear-entry'],['Variables','menu:var'],
    ]);
    if (kind==='view') return menu('View',[
      ['Page Sorter','book:sorter'],['Previous page','book:prev'],['Next page','book:next'],
      ['Current document','book:current'],['Home','home'],
    ]);
    if (kind==='insert') return menu('Insert',[
      ['Problem','book:problem'],['Page','book:page','Ctrl+I'],...apps.map(([name,key])=>[name,'book:add:'+key]),
    ]);
    if (kind==='apps') return menu('Add Application',apps.map(([name,key])=>['Add '+name,'book:add:'+key]));
    if (kind==='layout') {
      const count=this.page?.panes.length??0;
      const next=this.problem?.pages[this.problem.page+1];
      return menu('Page Layout',[
        ['Custom Split','book:resize'],['Select Layout','menu:layouts'],['Select App','menu:panes','Ctrl+K'],
        ['Swap Applications',count===2?'book:swap:'+(1-this.page.active):'menu:swap','',count<2],
        ['Delete Application','book:clear-pane'],['Delete Page','book:delete'],
        ['Group','book:group','Ctrl+4',!next||count+next.panes.length>4],
        ['Ungroup','book:ungroup','Ctrl+6',count<2||this.problem.pages.length+count-1>50],
      ]);
    }
    if (kind==='layouts') return menu('Select Layout',options(layouts,'layout'));
    if (kind==='panes' || kind==='swap') {
      const panes=this.page?.panes ?? [this.calc.doc];
      return menu(kind==='panes'?'Select Application':'Swap Application',options(panes.map(p=>appTitle(p.last)),kind));
    }
    if (kind==='sorter') return menu('Page Sorter',actions);
  }
  open(index=this.calc.work.active) {
    const book=this.calc.work.documents[index];
    if (book) this.calc.show(activeSheet(book).last,index);
  }
  create(app='blank') {
    const work=this.calc.work;
    if (work.documents.length>=51) return this.fail('Save a backup and remove a document first.');
    let i=1;
    while (work.documents.some(book=>book.title==='Document '+i)) ++i;
    const doc=newBook('Document '+i, work.settings);
    doc.draft=true;
    doc.problems[0].pages[0]=newPage(app);
    work.documents.push(doc);
    this.open(work.documents.length-1);
  }
  homeApp(app) {
    const {work}=this.calc;
    if (!work.current) return this.create(app);
    work.active=work.current;
    return this.add(app);
  }
  // An application selected from the Home strip goes onto a new page if
  // the current pane is already occupied. Scratchpad never gets overwritten.
  add(app) {
    if (app==='widget') {
      this.calc.render();
      return dialog('Add Widget',`<p>TI widgets run in a compatible TI operating system. Start your firmware, then import the .tns file from Documents.</p>
        <button type="button" class="primary" data-action="firmware">Calculator &amp; firmware</button>`);
    }
    if (!this.page) return this.calc.show(app,0);
    if (this.calc.doc.last==='blank') {
      if (app==='graph') previewModels(this.calc.doc.graph,this.problem);
      return this.calc.show(app);
    }
    return this.insert(app);
  }
  insert(app='blank',copy=false) {
    const problem=this.problem;
    if (problem.pages.length>=50) return this.fail('A problem can hold 50 pages.');
    const data=copy?structuredClone(this.page):newPage(app);
    if (!copy&&app==='graph') previewModels(data.panes[0].graph,problem);
    problem.pages.splice(++problem.page,0,data);
    if (copy && this.sorter) return this.refresh();
    this.open();
  }
  addProblem(copy=false) {
    const book=this.book;
    if (book.problems.length>=30) return this.fail('A document can hold 30 problems.');
    const problem=copy?structuredClone(this.problem):newProblem();
    if (copy && problem.name) problem.name=(problem.name+' copy').slice(0,42);
    book.problems.splice(++book.problem,0,problem);
    if (copy && this.sorter) return this.refresh();
    this.open();
  }
  fail(message) {
    this.calc.render();
    notice(message,true);
  }
  refresh() { this.calc.touch(); this.calc.render(); }
  move(n) {
    const i=this.problem.page+n;
    if (i>=0 && i<this.problem.pages.length) this.problem.page=i;
    else if (this.book.problems[this.book.problem+n]) {
      this.book.problem+=n;
      this.problem.page=n<0 ? this.problem.pages.length-1:0;
    } else return this.fail(n<0?'First page':'Last page');
    if (this.sorter) return this.refresh();
    this.open();
  }
  select(n) {
    if (!this.page?.panes[n]) return;
    this.page.active=n;
    this.open();
  }
  cycle(backward=false) {
    const {active,panes}=this.page;
    this.select((active+panes.length+(backward?-1:1))%panes.length);
  }
  shift(n) {
    const i=this.problem.page, j=i+n, pages=this.problem.pages;
    if (j<0 || j>=pages.length) return this.fail('Cannot move past the end of this problem.');
    [pages[i],pages[j]]=[pages[j],pages[i]];
    this.problem.page=j;
    this.refresh();
  }
  setLayout(layout) {
    const moved=changeLayout(this.problem,layout);
    this.open();
    if (moved) notice('Extra applications moved to the following pages.');
  }
  confirm(title,details,apply) {
    this.calc.render();
    dialog(title,`<form><p>${details}</p>${finish('Delete','danger')}</form>`,()=>{
      close();
      apply();
      if (this.sorter) this.refresh();
      else this.open();
    });
  }
  resize() {
    const page=this.page;
    if (page.layout===1) return this.calc.openMenu('layouts');
    const slider=(name,label)=>`<label>${label}<select name="${name}">${Array.from({length:11},(_,i)=>25+5*i)
      .map(n=>`<option value="${n}" ${page[name]===n?'selected':''}>${n}%</option>`).join('')}</select></label>`;
    this.calc.render();
    dialog('Custom Split',`<form class="panel-form">
      ${page.layout!==3?slider('x','Left width'):''}${page.layout!==2?slider('y','Top height'):''}${finish()}</form>`,data=>{
      for (const k of ['x','y']) if (data.has(k)) page[k]=clamp(+data.get(k),25,75);
      close();
      this.open();
    });
  }
  rename() {
    const problem=this.problem;
    this.calc.render();
    dialog('Rename Problem',`<form><label>Problem ${this.book.problem+1}<input autofocus name="name" maxlength="42" value="${escape(problem.name)}"></label>${finish()}</form>`,data=>{
      problem.name=data.get('name').trim();
      close();
      this.refresh();
    });
  }
  command(command) {
    const [cmd,a,b]=command.split(':');
    const calc=this.calc, {work}=calc;
    if (cmd==='new') return this.create();
    if (cmd==='refresh') return this.calc.render();
    if (cmd==='close') {
      work.current=0;
      return calc.show('home',0);
    }
    if (cmd==='current') return this.open(work.current || work.active);
    if (!this.page) {
      if (cmd==='sorter' && work.current) return calc.show('sorter',work.current);
      if (cmd==='add') return this.add(a);
      calc.render();
      return calc.action('new');
    }
    switch (cmd) {
      case 'open': return this.open();
      case 'sorter': return calc.show('sorter');
      case 'fold': return this.sorting.fold(+a);
      case 'thumb': return this.sorting.go(+a,+b);
      case 'goto':
        if (!this.book.problems[+a]?.pages[+b]) return;
        this.book.problem=+a;
        this.problem.page=+b;
        return this.open();
      case 'prev': case 'next': return this.move(cmd==='prev'?-1:1);
      case 'earlier': case 'later': return this.shift(cmd==='earlier'?-1:1);
      case 'problem': case 'copy-problem': return this.addProblem(cmd==='copy-problem');
      case 'page': case 'duplicate': return this.insert('blank',cmd==='duplicate');
      case 'add': return this.add(a);
      case 'layout': return this.setLayout(+a+1);
      case 'group': case 'ungroup':
        try { groupPages(this.problem,cmd==='ungroup'); }
        catch (error) { return this.fail(error.message); }
        return this.open();
      case 'resize': return this.resize();
      case 'rename': return this.rename();
      case 'panes': return this.select(+a);
      case 'swap': {
        const {panes,active}=this.page;
        if (!panes[+a]) return;
        [panes[active],panes[+a]]=[panes[+a],panes[active]];
        return this.select(+a);
      }
      case 'clear-pane': return this.confirm('Delete Application?',`Delete ${appTitle(calc.doc.last)} from page ${this.number}? Other panes and shared variables will stay.`,()=>{
        this.page.panes[this.page.active]=newPane();
      });
      case 'delete': return this.confirm('Delete Page?',`Delete page ${this.number} and all its applications?`,()=>{
        const p=this.problem;
        p.pages.splice(p.page,1);
        if (!p.pages.length) p.pages.push(newPage());
        p.page=Math.min(p.page,p.pages.length-1);
      });
      case 'delete-problem': return this.confirm('Delete Problem?',`Delete problem ${this.book.problem+1}, all of its pages and its variables?`,()=>{
        const book=this.book;
        book.problems.splice(book.problem,1);
        if (!book.problems.length) book.problems.push(newProblem());
        book.problem=Math.min(book.problem,book.problems.length-1);
      });
    }
  }
  tab() {
    if (!this.page) return '';
    const {page,pages}=this.problem;
    const prev=this.book.problems[this.book.problem-1];
    const hasNext=this.book.problem<this.book.problems.length-1;
    const start=clamp(page-1,0,Math.max(0,pages.length-3));
    const arrow=(cmd,label,enabled)=>`<button class="arrow" data-cmd="book:${cmd}" aria-label="${label}" ${enabled?'':'disabled'}></button>`;
    const tabs=pages.slice(start,start+3).map((_,i)=>{
      const n=start+i, label=pageName(this.book.problem,n);
      return page===n?`<button class="active" data-cmd="book:sorter" aria-label="Page Sorter">${label}</button>`:
        control('goto:'+this.book.problem+':'+n,label,'Page '+label);
    });
    if (tabs.length<3 && page===0 && prev) {
      const i=this.book.problem-1,j=prev.pages.length-1,name=pageName(i,j);
      tabs.unshift(control('goto:'+i+':'+j,name,'Page '+name));
    }
    if (tabs.length<3 && page===pages.length-1 && hasNext) {
      const i=this.book.problem+1,name=pageName(i,0);
      tabs.push(control('goto:'+i+':0',name,'Page '+name));
    }
    return {count:tabs.length, html:`<div class="lcd-tabs">${arrow('prev','Previous page',page||this.book.problem)}${tabs.join('')}${arrow('next','Next page',page<pages.length-1||hasNext)}</div>`};
  }
  panels(html) {
    const page=this.page;
    if (!page || page.layout===1 || this.sorter || this.calc.page==='home') return html;
    return grid(page,page.panes.map((pane,i)=>{
      if (i===page.active) return `<section ${piece(page,pane,i)}>${html}</section>`;
      return `<button ${piece(page,pane,i)} data-cmd="book:panes:${i}" aria-label="Switch to pane ${i+1}, ${appTitle(pane.last)}"><span>${preview(pane,i,this.calc.settings)}</span></button>`;
    }).join(''),'split');
  }
  stopPreviews() {
    this.observer?.disconnect();
    this.observer=null;
  }
  drawPreviews() {
    const display=$('display'), graphs=display.querySelectorAll('[data-graph-pane]');
    if (!graphs.length) return;
    const area=display.querySelector('.page-sorter');
    if (!area || !globalThis.IntersectionObserver) {
      for (const el of graphs) this.drawPreview(el);
      return;
    }
    // A large document may have hundreds of graphs. Only ask the ARM
    // calculator for samples when the thumbnail actually scrolls into view.
    const observer=this.observer=new IntersectionObserver(entries=>{
      for (const {target,isIntersecting} of entries) {
        if (!isIntersecting || !target.isConnected) continue;
        observer.unobserve(target);
        this.drawPreview(target);
      }
    },{root:area});
    for (const el of graphs) observer.observe(el);
  }
  async drawPreview(el) {
    const slot=el.closest('[data-problem]');
    const problem=slot?this.book.problems?.[+slot.dataset.problem]:this.problem;
    const page=slot?problem?.pages[+slot.dataset.page]:this.page;
    const pane=page?.panes[+el.dataset.graphPane];
    if (!pane || !el.isConnected) return;
    const g=pane.graph;
    try {
      if (pane.last==='stats') return await this.calc.statistics.draw(el,pane.stats,problem,true);
      const samples=await this.calc.plotData(g,coord(g,0),g.width/(sampleCount-1),sampleCount,undefined,pane,problem,el);
      const rows=el.isConnected?await this.calc.graphs.equations.data(g,pane,problem):[];
      if (el.isConnected) el.innerHTML=graphSVG(g,samples,null,null,320*el.clientHeight/(el.clientWidth||320),rows);
    } catch { if (el.isConnected) el.textContent='Graphs'; }
  }
  sorterHTML() {
    return this.sorting.html((page,i,j)=>{
      const text=pageName(i,j)+' '+appTitle(page.panes[page.active].last);
      const body=grid(page,page.panes.map((pane,k)=>`<span ${piece(page,pane,k)}>${preview(pane,k,this.calc.settings)}</span>`).join(''),'thumbnail');
      return {text,body};
    });
  }

}
