import {real} from './answer-data.js';
import {parseSummary,summaryRows} from './descriptive.js';
import {field,form} from './calc-panels.js';
import {linkFunctions,expandFunctions} from './functions.js';
import { $, dialog, close, escape } from './ui.js';
import { columns, rows, cellKey, evaluateSheet, validListName } from './sheet.js';
import { format, mathOptions, toolResults } from './workspace.js';
import { parseRegression, regressionCommand, snapshot, fitOf, modelEquation, parseList } from './regression.js';
import {plotStatistics,plotTypes} from './data-plot.js';

const labels=[['x','X List'],['y','Y List'],['save','Save RegEqn to'],['frequency','Frequency List'],
  ['category','Category List'],['include','Include Categories']];
const modelName=mode=>mode==='mx'?'mx+b':'a+bx';
const title=mode=>'Linear Regression ('+modelName(mode)+')';
const panes=scope=>scope.pages?scope.pages.flatMap(page=>page.panes):[scope];
const graphs=scope=>panes(scope).filter(p=>!scope.pages||['graph','table'].includes(p.last)).map(p=>p.graph);
const getTitle=key=>key==='r2'?'r²':key;
const savePlot=(g,name,pair)=>{
  const index=+name.slice(1)-1;
  const fn=modelEquation(pair);
  while (g.functions.length<=index) {g.functions.push('');g.drafts.push('');}
  g.functions[index]=g.drafts[index]=fn;
  g.index=index;
  g.entry=false;
  g.relation=-1;
};
export function previewModels(graph,scope) {
  linkFunctions(graph,scope);
  for (const [name,pair] of Object.entries(scope.models??{})) savePlot(graph,name,pair);
}
export function regressionTable(data,settings,index) {
  const fit=fitOf(data);
  const rows=[['Title',title(data.mode)],['RegEqn',modelName(data.mode).replace('mx','m·x').replace('bx','b·x')],
    ...Object.entries(fit.coefficients),['r2',fit.r2],['r',fit.r],['Resid','{…}']];
  return `<span class="regression-matrix">${rows.map(([key,v])=>{
    const cmd=index!=null&&key!=='Title'?`data-cmd="stat:value:${index}:${key}"`:'';
    return `<span>"${getTitle(key)}"</span><span ${cmd}>${v===null?'undef':typeof v==='string'?'"'+v+'"':format(v,settings)}</span>`;
  }).join('')}</span>`;
}
export function summaryTable(data,settings,index) {
  const title=data.y?'Two-Variable Statistics':'One-Variable Statistics';
  const rows=summaryRows(data).map(([key,label,v])=>{
    const cmd=index!=null&&v!=null?` data-cmd="stat:summaryValue:${index}:${key}"`:'';
    return `<span>${label}</span><span${cmd}>${v===null?'undef':format(v,settings)}</span>`;
  }).join('');
  return `<span class="regression-matrix"><span>"Title"</span><span>"${title}"</span>${rows}</span>`;
}
const sheetColumns=scope=>{
  const all=[];
  for (const pane of panes(scope)) {
    if (scope.pages&&pane.last!=='sheet') continue;
    pane.sheet.names.forEach((name,col)=>{
      if (name) all.push({pane,col,name});
    });
  }
  return all;
};

export class Statistics {
  selected=-1;
  constructor(calc) {this.calc=calc;}
  get scope() {return this.calc.scope;}
  names() {
    return [...sheetColumns(this.scope).map(({name})=>name),
      ...Object.keys(this.scope.collections??{}).filter(k=>this.scope.collections[k].list)];
  }
  async lists(scope=this.scope) {
    const {calc}=this;
    const lookup=Object.create(null);
    for (const [name,row] of Object.entries(scope.collections??{})) {
      if (row.list)lookup[name]=row.list.map(real);
    }
    const cache=new Map();
    for (const {name,pane,col} of sheetColumns(scope)) {
      if (Object.hasOwn(lookup,name)) {lookup[name]=null;continue;}
      const {cells}=pane.sheet;
      if (!cache.has(pane)) cache.set(pane,await evaluateSheet((q,o)=>calc.engine(expandFunctions(q,scope),o),cells,mathOptions(pane,calc.settings,scope)));
      const grid=cache.get(pane),list=[];
      for (let row=0;row<rows;row++) list.push(grid[cellKey(row,col)]);
      while (list.length&&list.at(-1)===undefined) list.pop();
      // Do not compact missing cells. That could silently pair different rows.
      lookup[name]=list.length&&list.every(Number.isFinite)?list:null;
    }
    return lookup;
  }
  column(col) {
    const {calc}=this;
    const sheet=calc.doc.sheet;
    calc.render();
    const old=sheet.names[col];
    dialog('Column '+columns[col],`<form class="panel-form" data-panel="column-name">
      <label>List name<input name="list" maxlength="15" value="${escape(old)}" spellcheck="false" autocapitalize="off" autofocus></label>
      <div class="row"><button type="submit" class="primary">OK</button><button type="button" data-action="cancel">Cancel</button></div></form>`,data=>{
      const next=data.get('list').trim().toLowerCase();
      if (next&&!validListName(next)) throw Error('Begin with a letter. Use letters, numbers and underscores.');
      if (next&&old!==next&&this.names().includes(next)) throw Error('That list name is already in use.');
      sheet.names[col]=next;
      sheet.col=col;
      sheet.input=sheet.cells[cellKey(sheet.row,col)]??'';
      sheet.editing=false;
      calc.cursor=sheet.input.length;
      close();calc.touch();calc.render();
    });
  }
  slot() {
    const plots=graphs(this.scope);
    for (let i=0;i<99;i++) {
      if (!this.scope.models['f'+(i+1)]&&!this.scope.functions['f'+(i+1)]&&!plots.some(g=>g.functions[i]||g.drafts[i])) return 'f'+(i+1);
    }
    return '';
  }
  async evaluate(text) {
    const lists=/\b[a-z][a-z0-9_]*\b/i.test(text.slice(8).split(':')[0])?await this.lists():{};
    return parseRegression(text,lists);
  }
  store({fit,name}) {
    const scope=this.scope;
    scope.stat=snapshot(fit);scope.summary=null;
    if (!name) return;
    delete scope.functions[name];
    const pair=scope.models[name]=[fit.slope,fit.intercept];
    for (const graph of graphs(scope)) savePlot(graph,name,pair);
  }
  async recordSummary(q,summary) {
    this.scope.stat=null;
    this.scope.summary=summary;
    return this.calc.record({q,summary,v:summaryRows(summary)[0][2]});
  }
  async summarize(q) {
    return this.recordSummary(q,parseSummary(q,await this.lists()));
  }
  summaryForm(two) {
    const {calc}=this;
    calc.render();
    const [x='',y='']=this.names();
    form('descriptive',two?'Two-Variable Statistics':'One-Variable Statistics',
      field('x',two?'X List':'List',x,'maxlength="120"')+(two?field('y','Y List',y,'maxlength="120"'):'')+
      field('w','Frequency List','1','maxlength="100"')+
      '<p>Enter a list name or numbers separated by commas.</p>',async(data,el)=>{
        const asList=name=>{
          const value=data.get(name).trim();
          if(!value)throw Error('Enter a list.');
          return /^[a-z][a-z0-9_]*(?:\[\])?$/i.test(value)||value.startsWith('{')?value:'{'+value+'}';
        };
        const w=data.get('w').trim();
        const q=(two?'TwoVar ':'OneVar 1,')+asList('x')+(two?','+asList('y'):'')+(w&&w!=='1'?','+asList('w'):'')+': stat.results';
        if(q.length>240)throw Error('Use shorter lists or named columns.');
        const summary=parseSummary(q,await this.lists());
        if (!el.isConnected)return;
        close();return this.recordSummary(q,summary);
      });
  }
  wizard(mode='mx') {
    const {calc}=this;
    if (!calc.popup) calc.render();
    const names=this.names(), calculate=calc.page==='calculate';
    const state=calc.page==='stats'?this.state:null;
    const initial={x:state?.input||(calculate?'':names[0]),y:state?.y||(calculate?'':names[1]),save:this.slot(),frequency:'1'};
    const fields=labels.map(([key,label])=>{
      const items=key==='save'?Array.from({length:99},(_,i)=>'f'+(i+1)):names;
      const required=['x','y'].includes(key);
      return `<div class="reg-field"><label for="reg-${key}">${label}:</label>
        <input id="reg-${key}" name="${key}" autocapitalize="off" spellcheck="false" autocomplete="off"
          maxlength="${key==='save'?3:240}" value="${escape(initial[key]??'')}" ${required?'required':''}>
        <select tabindex="-1" aria-label="Choose ${label}" data-partner="reg-${key}">
          <option value="">${key==='save'?'None':names.length?'Enter a list':'Enter values'}</option>
          ${items.map(item=>`<option ${item===initial[key]?'selected':''}>${escape(item)}</option>`).join('')}
        </select></div>`;
    }).join('');
    const host=dialog(title(mode),`<form data-panel="regression">${fields}
      <div class="row"><button class="primary" type="submit">OK</button><button type="button" data-action="cancel">Cancel</button></div>
    </form>`,async(data,form)=>{
      const args=Object.fromEntries([...data].map(([k,v])=>[k,v.trim()]));
      const command=regressionCommand(mode,args);
      if (calculate&&command.length+calc.input.length>240) throw Error('Clear the entry or use shorter named lists.');
      const result=await this.evaluate(command);
      if (!form.isConnected) return;
      if (result.name && !form.dataset.confirmed && (this.scope.models[result.name] ||this.scope.functions[result.name]||
          graphs(this.scope).some(g=>g.drafts[+result.name.slice(1)-1]||g.functions[+result.name.slice(1)-1]))) {
        form.dataset.confirmed='1';
        throw Error('Replace '+result.name+'? Press OK again to confirm.');
      }
      close();
      calc.popup=null;
      if (calculate) return calc.insert(command);
      this.store(result);
      await calc.touch();
      calc.render();
      this.showResults();
    });
    host.querySelector('form').oninput=e=>{delete e.currentTarget.dataset.confirmed;};
    for (const select of host.querySelectorAll('select')) {
      const input=$(select.dataset.partner);
      select.onchange=()=>{
        input.value=select.value;
        input.dispatchEvent(new Event('input',{bubbles:true}));
      };
      input.onkeydown=event=>{
        if (event.key==='ArrowRight' && input.selectionStart===input.value.length) {
          event.preventDefault();
          select.click();
        }
      };
    }
    $('dialog').panelKey=(key,shift,ctrl,input)=>{
      if (key!=='ArrowRight'||!input?.matches('input')||input.selectionStart!==input.value.length) return false;
      input.nextElementSibling.click();
      return true;
    };
  }
  showResults(data=this.scope.stat) {
    if (this.scope.summary) return dialog('stat.results',`<div data-panel="stat-results">${summaryTable(this.scope.summary,this.calc.settings)}</div>`);
    if (!data) throw Error('Run a regression first.');
    dialog('stat.results',`<div data-panel="stat-results">${regressionTable(data,this.calc.settings)}</div>`);
  }
  get state() {return this.calc.doc.stats;}
  menu(kind) {
    const s=this.state,paired=!!s.y;
    const menu=(title,rows)=>({title,rows});
    const chart=!!s.input && s.plot!=='auto';
    if (kind==='menu') return menu('Data & Statistics',[
      ['Plot Type','menu:plotType'],['Plot Properties','menu:plotProperties'],
      ['Actions','menu:dataActions'],['Analyze','menu:statsAnalyze'],
    ]);
    if (kind==='plotType') return menu('Plot Type',[
      ['Dot Plot','stat:type:dot',null,paired],['Box Plot','stat:type:box',null,paired],
      ['Histogram','stat:type:histogram',null,paired],['Scatter Plot','stat:type:scatter',null,!paired],
      ['X-Y Line Plot','stat:type:line',null,!paired],
    ]);
    if (kind==='plotProperties') return menu('Plot Properties',[
      ['Horizontal variable…','stat:axis:input'],['Vertical variable…','stat:axis:y',null,!s.input],
      ['Remove Y variable','stat:remove',null,!paired],['Bin Settings…','stat:bins',null,s.plot!=='histogram'],
    ]);
    if (kind==='dataActions') return menu('Actions',[
      ['Edit list…','stat:edit:input'],['Summary statistics','stat:summary',null,!s.input],
      ['Clear plot…','stat:clear'],['Document Settings…','settings'],
    ]);
    if (kind==='statsAnalyze') return menu('Analyze',[
      ['Regression','menu:regressions',null,!paired],['Linear Regression…','stat:reg:mx'],
      [s.residual?'Hide Residual Plot':'Show Residual Plot','stat:residual',null,!paired],
      [s.mean?'Hide Mean':'Show Mean','stat:mean',null,paired||!s.input],
      ['Plot Trace','stat:point:0',null,!chart],
    ]);
    if (kind==='regressions') return menu('Regression',[
      [s.regression?'Hide Linear (mx+b)':'Show Linear (mx+b)','stat:linear'],
      ['Save Regression…','stat:reg:mx'],['Show stat.results','stat:results',null,!this.scope.stat],
    ]);
    if (kind==='axisInput'||kind==='axisY') {
      const axis=kind==='axisInput'?'input':'y';
      const rows=this.names().map(name=>[name,'stat:use:'+axis+':'+name]);
      rows.push(['Enter values…','stat:edit:'+axis]);
      if (axis==='y'&&s.y) rows.push(['Remove Variable','stat:remove']);
      return menu('Variable',rows);
    }
  }
  html() {
    const s=this.state;
    if (s.input&&s.plot==='auto') return `<div class="tool-view">
      <button data-cmd="stat:type:dot">Plot data ▸</button>${this.calc.editor('List')}
      <div id="tool-results"></div></div>`;
    const name=(source,other)=>!source?'Click to add variable':validListName(source)?escape(source):other;
    return `<div class="statistics-view">
      <button data-cmd="stat:axis:y" aria-label="Vertical variable" class="vertical-axis">${s.residual?'Residual':name(s.y,'y')}</button>
      <div id="stats-chart"></div>
      <button data-cmd="stat:axis:input" aria-label="Horizontal variable" class="horizontal-axis">${name(s.input,'x')}</button>
    </div>`;
  }
  async draw(el,state=this.state,scope=this.scope,preview=false) {
    const summary=state.plot==='auto';
    el??=$(summary?'tool-results':'stats-chart');
    if (!el||!state.input) return;
    try {
      const lists=[state.input,state.y].some(v=>validListName(v))?await this.lists(scope):{};
      if (!el.isConnected) return;
      if (summary) {
        const values=parseList(state.input,lists);
        const rows=toolResults('stats',{input:values.join(',')});
        el.innerHTML=rows.map(([name,v])=>`<div><span>${name}</span><strong>${format(v,this.calc.settings)}</strong></div>`).join('');
      } else {
        const graph=plotStatistics(state,lists,preview?-1:this.selected,preview);
        el.innerHTML=graph.svg;
        el.dataset.count=graph.info.length;
      }
    } catch (error) {if (el.isConnected) el.innerHTML=`<p>${escape(error.message)}</p>`;}
  }
  key(key) {
    const s=this.state;
    const enter=['select','Enter','Return'].includes(key);
    if (!s.input && (enter||key==='Tab')) {this.command('axis:input');return true;}
    if (s.plot==='auto') {
      if (enter) {this.command('type:'+(s.y?'scatter':'dot'));return true;}
      return false;
    }
    if (key==='Tab') {this.command('axis:y');return true;}
    if (key==='Escape'&&this.selected>=0) {this.change();return true;}
    if (enter) {this.command(this.selected>=0?'axis:input':'point:0');return true;}
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key)) return false;
    const step=key==='ArrowLeft'||key==='ArrowUp'?-1:1;
    const n=+$('stats-chart')?.dataset.count||0;
    if (n) this.command('point:'+((this.selected<0?(step===1?0:n-1):this.selected+n+step)%n));
    return true;
  }
  change(patch={}) {
    Object.assign(this.state,patch);
    this.selected=-1;
    this.calc.cursor=this.state.input.length;
    this.calc.touch();this.calc.render();
  }
  assign(axis,source) {
    const s=this.state;
    const paired=axis==='y'||!!s.y;
    const plot=paired?s.plot==='line'?'line':'scatter':['histogram','box'].includes(s.plot)?s.plot:'dot';
    this.change({[axis]:source,plot,residual:false,regression:false,mean:false});
  }
  edit(axis) {
    this.calc.render();
    const title=axis==='y'?'Y List':'X List';
    dialog(title,`<form class="panel-form" data-panel="stat-list">
      <label>List<input name="values" maxlength="240" value="${escape(this.state[axis])}" placeholder="2, 4, 6, 8" required></label>
      <div class="row"><button type="submit" class="primary">OK</button><button type="button" data-action="cancel">Cancel</button></div></form>`,
    async(data,form)=>{
      const value=data.get('values').trim().toLowerCase(),lists=await this.lists();
      const x=parseList(value,lists);
      const other=this.state[axis==='input'?'y':'input'];
      if (other&&x.length!==parseList(other,lists).length) throw Error('Use equal length lists for X and Y.');
      if (!form.isConnected) return;
      close();this.assign(axis,value);
    });
  }
  command(text) {
    const {calc}=this;
    const [cmd,arg,key]=text.split(':');
    if (cmd==='column') return this.column(+arg);
    if (cmd==='one'||cmd==='two')return this.summaryForm(cmd==='two');
    if (cmd==='summaryValue') {
      const summary=calc.doc.history[+arg]?.summary;
      const v=summary&&summaryRows(summary).find(row=>row[0]===key)?.[2];
      if(Number.isFinite(v)) {calc.tape.cancel();return calc.insert(String(v));}
      return;
    }
    if (cmd==='reg') return this.wizard(arg);
    if (cmd==='results') {calc.render();return this.showResults();}
    const s=this.state;
    if (cmd==='axis') {
      const axis=arg==='y'&&s.input?'y':'input';
      if (!this.names().length) return this.edit(axis);
      return calc.openMenu(axis==='input'?'axisInput':'axisY');
    }
    if (cmd==='edit') return this.edit(arg);
    if (cmd==='use') return this.assign(arg,key);
    if (cmd==='type'&&plotTypes.includes(arg)) {
      if (!s.input) return this.edit('input');
      if (s.y&&!['scatter','line'].includes(arg)) return this.change({plot:'scatter'});
      return this.change({plot:arg});
    }
    if (cmd==='remove') return this.change({y:'',plot:'dot',regression:false,residual:false});
    if (cmd==='summary') return this.change({plot:'auto'});
    if (cmd==='mean') return this.change({mean:!s.mean,plot:s.plot==='auto'?'dot':s.plot});
    if (cmd==='linear') return this.change({plot:s.plot==='auto'?'scatter':s.plot,regression:!s.regression,residual:false});
    if (cmd==='residual') return this.change({plot:'scatter',regression:true,residual:!s.residual});
    if (cmd==='point') {this.selected=+arg;return calc.render();}
    if (cmd==='bins') {
      calc.render();
      return dialog('Histogram',`<form class="panel-form">
        <label>Number of bins<input name="bins" type="number" min="1" max="30" step="1" required value="${s.bins||5}"></label>
        <div class="row"><button type="submit" class="primary">OK</button><button type="button" data-action="cancel">Cancel</button></div>
        </form>`,data=>{close();this.change({bins:+data.get('bins')});});
    }
    if (cmd==='clear') {
      calc.render();
      return dialog('Clear Plot',`<form><p>Clear this plot? Spreadsheet columns stay in place.</p>
        <div class="row"><button type="submit" class="danger">Clear</button><button type="button" data-action="cancel">Cancel</button></div>
        </form>`,()=>{close();this.change({input:'',y:'',plot:'auto',bins:0,regression:false,residual:false,mean:false});});
    }
    if (cmd==='value') {
      const data=calc.doc.history[+arg]?.fit;
      if (!data) return;
      const fit=fitOf(data);
      calc.tape.cancel();
      if (key==='Resid') {
        const host=dialog('stat.Resid',`<div data-panel="residuals">${fit.resid.map((value,i)=>
          `<button class="btn-row" data-row="${i}">${i+1}   ${format(value,calc.settings)}</button>`).join('')}</div>`);
        host.querySelector('[data-panel=residuals]').onclick=event=>{
          const row=event.target.closest('[data-row]');
          if (!row) return;
          close();
          calc.insert(String(fit.resid[+row.dataset.row]));
        };
        return;
      }
      if (key==='RegEqn') return calc.insert(modelEquation([fit.slope,fit.intercept]));
      const value={...fit.coefficients,r:fit.r,r2:fit.r2}[key];
      if (Number.isFinite(value)) return calc.insert(String(value));
    }
  }
}
