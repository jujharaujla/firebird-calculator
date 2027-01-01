import {distributions} from './distributions.js';
import {distributionForm,linear} from './calc-panels.js';
import { $, escape, dialog, close } from './ui.js';
import { personalCatalog, glyph } from './artwork.js';
import { templates, palette, templateIcon } from './math-layout.js';
import { constants, unitRows, validUnit } from './units.js';

const tabs=[
  ['All','dictionary','☷'],['Math','math','∫Σ'],['Units','units','°F'],
  ['Symbols','symbols','∞β'],['Math templates','templates','▯|▯'],['Libraries','toolbox','▤'],
];
// Keep the portable directory limited to operations usable in this engine.
const groups=[
  ['Number','abs ceil floor fPart gcd int intDiv iPart lcm max min mod remain round sign'],
  ['Angle','deg rad dms'],
  ['Logic','piecewise system when not'],
  ['Trigonometry','acos acot acsc asec asin atan atan2 cos cot csc sec sin tan'],
  ['Hyperbolic','acosh acoth acsch asech asinh atanh cosh coth csch sech sinh tanh'],
  ['Powers & Roots','cbrt exp hypot ln log log2 root sqrt'],
  ['Fraction Tools','approx approxFraction approxRational denominator factor numerator properFrac'],
  ['Complex','angle conj imag real'],
  ['Probability','nCr nPr rand randBin randInt randMat randNorm randSamp'],
  ['Distributions',distributions.map(row=>row[1]).join(' ')],
  ['Algebra','nSolve linSolve polyRoots cPolyRoots'],
  ['Calculus','nDerivative nInt sumSeq prodSeq nfMax nfMin'],
  ['Matrix & Vector','det diag identity inverse transpose ref rref simult rowDim colDim rowNorm colNorm trace newMat augment colAugment list2mat mat2list dotP crossP norm unitV mRow mRowAdd rowAdd rowSwap'],
  ['List Math','cumSum deltaList dim mean median newList product seq sortA sortD stdDevPop stdDevSamp sum varPop varSamp'],
  ['Finance','tvmN tvmI tvmPV tvmPmt tvmFV npv irr eff nom'],
  ['Variables','getLockInfo'],
];
const argumentsFor={
  seq:['Expression','Variable','Low','High'],
  when:['Condition','If true','If false'],not:['Condition'],piecewise:['Expression 1','Condition 1','Expression 2','Condition 2'],system:['Equation 1','Equation 2'],dms:['Degrees','Minutes','Seconds'],
  nSolve:['Equation','Variable or guess'],linSolve:['Equations','Variables'],
  polyRoots:['Polynomial','Variable'],cPolyRoots:['Polynomial','Variable'],
  nfMax:['Expression','Variable','Lower bound','Upper bound'],nfMin:['Expression','Variable','Lower bound','Upper bound'],
  det:['Square matrix'],identity:['Number of rows'],inverse:['Square matrix'],newMat:['Rows','Columns'],
  randInt:['Lower bound','Upper bound'],randMat:['Rows','Columns'],randNorm:['Mean','Standard deviation'],
  randBin:['Trials','Probability'],randSamp:['List','Trials'],newList:['Length'],
  simult:['Coefficient matrix','Right side'],dotP:['Vector 1','Vector 2'],crossP:['Vector 1','Vector 2'],
  rowAdd:['Matrix','Source row','Target row'],rowSwap:['Matrix','Row 1','Row 2'],mRow:['Factor','Matrix','Row'],
  mRowAdd:['Factor','Matrix','Source row','Target row'],augment:['First','Second'],colAugment:['First','Second'],
  tvmN:['I%','PV','Pmt','FV'],tvmI:['N','PV','Pmt','FV'],tvmPV:['N','I%','Pmt','FV'],
  tvmPmt:['N','I%','PV','FV'],tvmFV:['N','I%','PV','Pmt'],npv:['Rate','First flow','Other flows'],
  irr:['First flow','Other flows'],eff:['Nominal rate','CpY'],nom:['Effective rate','CpY'],
  ...Object.fromEntries(distributions.map(([,cmd,labels])=>[cmd,labels.split(',')])),
  atan2:['y','x'],gcd:['Integer 1','Integer 2'],lcm:['Integer 1','Integer 2'],min:['Value 1','Value 2'],
  max:['Value 1','Value 2'],log:['Value','Base'],root:['Value','Index'],hypot:['Leg 1','Leg 2'],
  mod:['Dividend','Divisor'],remain:['Dividend','Divisor'],intDiv:['Dividend','Divisor'],
  nCr:['Items','Chosen'],nPr:['Items','Chosen'],
  sumSeq:['Expression','Variable','Lower bound','Upper bound'],
  prodSeq:['Expression','Variable','Lower bound','Upper bound'],
  nInt:['Expression','Variable','Lower bound','Upper bound'],
  nDerivative:['Expression','Variable','Value','Order (1 or 2)'],
};
const definition={
  abs:'Absolute value',ceil:'Ceiling',floor:'Floor',gcd:'Greatest common divisor',lcm:'Least common multiple',
  min:'Minimum',max:'Maximum',mod:'Modulo',remain:'Remainder',round:'Round',int:'Greatest integer ≤ value',
  intDiv:'Integer division',iPart:'Integer part',fPart:'Fractional part',sign:'Sign',
  deg:'Radians to degrees',rad:'Degrees to radians',root:'Nth root',cbrt:'Cube root',sqrt:'Square root',
  ln:'Natural logarithm',log:'Logarithm',log2:'Binary logarithm',exp:'Exponential',hypot:'Hypotenuse',
  det:'Determinant',identity:'Identity matrix',ref:'Row-echelon form',rref:'Reduced row-echelon form',
  seq:'Sequence of values',
  when:'Choose a value by condition',not:'Logical negation',system:'Group equations',piecewise:'Evaluate a piecewise function',dms:'Degrees, minutes, seconds',
  linSolve:'Solve a linear system',polyRoots:'Real polynomial roots',cPolyRoots:'Complex polynomial roots',
  nfMax:'Numerical function maximum',nfMin:'Numerical function minimum',randBin:'Random binomial',
  randInt:'Random integer',tvmPmt:'Payment',tvmN:'Payment periods',tvmI:'Annual rate',
  tvmFV:'Future value',tvmPV:'Present value',...Object.fromEntries(distributions.map(([title,cmd])=>[cmd,title])),
  nSolve:'Numerical solve',nCr:'Combinations',nPr:'Permutations',
  nDerivative:'Numerical derivative',nInt:'Definite integral',sumSeq:'Sum of a sequence',prodSeq:'Product of a sequence',
};
const examples={det:'det([[1,2][3,4]]) = −2',polyRoots:'polyRoots(x²−4,x) = {−2,2}',
  linSolve:'linSolve({x+y=3,x−y=1},{x,y}) = {2,1}',mean:'mean({4,6,7}) = 17/3',
  rand:'rand() or rand(Trials)',nSolve:'nSolve(3x−7=5x−1,x) = −3.',gcd:'gcd(27,18) = 9',nCr:'nCr(5,2) = 10',root:'root(27,3) = 3',abs:'abs(−4) = 4',
  log:'log(8,2) = 3',sqrt:'sqrt(25) = 5',cos:'cos(0) = 1',sin:'sin(0) = 0',hypot:'hypot(3,4) = 5'};
const functions=groups.flatMap(([category,list])=>list.split(' ').map(name=>{
  const token=name+'(', args=argumentsFor[name];
  const syntax=name==='rand'?'rand([Trials])':name==='log'?'log(Value [, Base])':name==='round'?'round(Value [, Digits])':
    name==='nSolve'?'nSolve(Eqn, Var [= Guess] [, Lower, Upper])':
    name==='nDerivative'?'nDerivative(Expr, Var=Value [, Order])':token+(args?.join(', ')??'Expr')+')';
  return {label:token,category,token,help:syntax+'\n'+(examples[name]??definition[name]??category)};
}));
const regressions=['LinRegMx','LinRegBx'].map(name=>({
  label:name,category:'Statistics',token:name+' ',wizard:true,
  help:name+' X List, Y List [, Frequency [, Category, Include]]',
}));
const basic=[
  {label:'Ans',token:'ans',help:'Last answer on this page'},
  {label:'Define',token:'Define ',help:'Define f(x)=x²'},
  {label:'DelVar',token:'DelVar ',help:'DelVar f'},
  {label:'e',token:'e',help:'Base of natural logarithms'},
  {label:'π',token:'π',help:'Ratio of circumference to diameter'},
  ...functions,...regressions,
].sort((a,b)=>a.label.localeCompare(b.label,'en'));
const math=[...functions,...regressions].map(r=>({...r,label:definition[r.token.slice(0,-1)]??r.label}));
const aliases={'ceiling(':'ceil(','√(':'sqrt(',Ans:'ans','∑(':'sumSeq(','Σ(':'sumSeq(','∏(':'prodSeq(',
  'Π(':'prodSeq(', '∫(':'nInt(','integral(':'nInt(','derivative(':'nDerivative(','d/dx(':'nDerivative('};
for (const name of ['sin','cos','tan','sec','cot','csc']) for (const suffix of ['','h']) {
  const fn=name+suffix;
  aliases['arc'+fn+'(']=aliases[fn+'⁻¹(']='a'+fn+'(';
}
const shapes={'\uf000':'ᴇ','\uf001':'²','\uf002':'ᵀ','\uf003':'x̄','\uf005':'⁻¹','\uf008':'d/dx','\uf021':'χ²',
  '\uf03f':'e','\uf040':'⁻¹','\uf041':'i','\uf042':'n','\uf043':'₂','\uf113':'✳'};
const displayText=s=>s.replace(/[\ue000-\uf8ff]/g,c=>shapes[c]??'□');
const symbolList=[
  ['π','π','Pi'],['e','e','Euler’s number'],['√','sqrt(','Square root'],['²','^2','Square'],['³','^3','Cube'],
  ['×','*','Multiply'],['÷','/','Divide'],['−','-','Subtract'],['!','!','Factorial'],['%','%','Percent'],
  [':=',':=','Store value'],['→','→','Store to variable'],['▶','▶','Convert units'],['ᴇ','E','Scientific notation'],
  ['(', '(', 'Open parenthesis'],[')',')','Close parenthesis'],['+','+','Add'],['^','^','Power'],[',',',','Argument separator'],
  ['=','=','Equals'],['ⅈ','ⅈ','Imaginary unit'],['{','{','Begin list'],['}','}','End list'],['[','[','Begin matrix'],[']',']','End matrix'],['°','°','Degree'],['≤','≤','Less than or equal'],['≥','≥','Greater than or equal'],
  ['≠','≠','Not equal'],['<','<','Less than'],['>','>','Greater than'],['|','|','Substitute'],['∞','∞','Infinity'],
  ...Array.from('αβγδεζηθικλμνξοπρστυφχψωΔΣΩ').map(name=>[name,name,'Greek letter '+name]),
].map(([label,token,help],i)=>({label,token,help,textOnly:i>=32}));
const portableTemplates=palette.map(index=>{
  const [name,token]=templates[index];
  return {label:name,token,help:name,index};
});
const templateMap={182:0,181:3,196:1,190:2,179:8,186:5,172:4,198:12,193:13,183:14,178:15,261:16,259:17,
  192:18,189:19,180:20,188:21,255:22,171:23,169:24,170:25,191:26};
const arithmetic=new Set(['Define ','DelVar ','π','e','ans','^','!','%','▶','+','-','*','/','→',':=','=',...functions.map(r=>r.token)]);
const unitList=[{label:'Conversion Assistant',token:'',help:'Choose compatible units'},...unitRows()];
function prepare(row,tab) {
  const raw=displayText(row.token);
  const token=/^define$/i.test(raw.trim())?'Define ':/^delvar$/i.test(raw.trim())?'DelVar ':Object.hasOwn(aliases,raw)?aliases[raw]:raw;
  const index=tab===4?(row.index??templateMap[row.id]):undefined;
  const help=displayText(row.help);
  const label=displayText(row.label).trim()||token.trim()||help.split('\n')[0];
  const assistant=tab===2 && token==='';
  const typed=assistant?true:tab===3?!row.textOnly:tab===4?Number.isInteger(index):
    arithmetic.has(token)||validUnit(token)||Object.hasOwn(constants,token);
  const args=token.endsWith('(')?argumentsFor[token.slice(0,-1)]:undefined;
  const regression=/^linreg(mx|bx)$/i.exec(token.trim())?.[1].toLowerCase();
  return {...row,index,label,help,token,typed:typed||!!regression,args,assistant,regression};
}

function makeList(tab,opened) {
  const directory=personalCatalog();
  const list=[directory?.all??basic,directory?.math??math,directory?.units??unitList,symbolList,
    directory?.templates??portableTemplates,[]][tab];
  const items=[],seen=new Set();
  for (const row of list) {
    const name=row.category;
    if (name && (tab===1 || tab===2)) {
      if (!seen.has(name)) {
        items.push({folder:true,label:displayText(name),help:displayText(name),category:name,open:opened.has(name)});
        seen.add(name);
      }
      if (!opened.has(name)) continue;
    }
    items.push(prepare(row,tab));
  }
  return items;
}

export class Catalog {
  kind='catalog';
  focus=0;
  expanded=false;
  message='';
  opened=new Set();
  constructor(calc,parent=null,tab=0,compact=false) {
    this.calc=calc;
    this.compact=compact;
    this.parent=parent;
    this.setTab(tab);
  }
  setTab(i) {
    this.top=0;
    this.tab=i;
    this.index=0;
    this.focus=0;
    this.message='';
    this.expanded=false;
    this.opened.clear();
    this.rows=makeList(i,this.opened);
  }
  get current() {return this.rows[this.index];}
  change(i) {
    if (this.rows.length) this.index=(i+this.rows.length)%this.rows.length;
    this.message='';
    this.focus=0;
    this.calc.render();
  }
  fold() {
    const {category,open}=this.current;
    if (open) this.opened.delete(category); else this.opened.add(category);
    this.rows=makeList(this.tab,this.opened);
    this.change(this.index);
  }
  insert(text) {
    const calc=this.calc;
    calc.popup=null;
    if (calc.page==='sheet' && !calc.doc.sheet.editing) text='='+text;
    return calc.insert(text);
  }
  wizard(row) {
    const derivative=row.token==='nDerivative(';
    const fields=row.args.map((label,i)=>`<label>${escape(label)}<input name="v${i}" maxlength="80" autocomplete="off" ${!i?'autofocus':''} ${derivative&&i===3?'value="1"':''} required></label>`).join('');
    dialog(row.label,`<form class="panel-form" data-panel="arguments">${fields}
      <div class="row"><button type="button" class="secondary" data-action="cancel">Cancel</button>
      <button type="submit" class="primary">OK</button></div></form>`,data=>{
      const args=row.args.map((_,i)=>data.get('v'+i).trim());
      if (!args.every(Boolean)) throw Error('Complete the arguments.');
      if (['nDerivative(','nInt(','sumSeq(','prodSeq(','nfMin(','nfMax('].includes(row.token) && !/^[a-df-z]$/i.test(args[1])) throw Error('Use one letter other than e.');
      if (derivative) {
        if (!/^[12]$/.test(args[3])) throw Error('Order must be 1 or 2.');
        if (args[3]==='1') args.pop();
        args.splice(1,2,args[1]+'='+args[2]);
      }
      const entry=row.token+args.join(',')+')';
      if (entry.length+this.calc.input.length>(this.calc.page==='sheet'?120:240)) throw Error('Entry limit reached.');
      close();
      this.insert(entry);
    });
  }
  conversion() {
    const categories=new Map();
    for (const {token,category} of unitList) {
      if (!validUnit(token)) continue;
      if (!categories.has(category)) categories.set(category,[]);
      categories.get(category).push(token);
    }
    const options=list=>list.map(v=>`<option>${escape(v)}</option>`).join('');
    const host=dialog('Conversion Assistant',`<form class="panel-form" data-panel="conversion">
      <label>Type<select name="category">${options([...categories.keys()])}</select></label>
      <label>From<select name="from"></select></label><label>To<select name="to"></select></label>
      <div class="row"><button type="button" class="secondary" data-action="cancel">Cancel</button>
      <button type="submit" class="primary">OK</button></div></form>`,data=>{
      const source=data.get('from'),target=data.get('to');
      if (!validUnit(source)||!validUnit(target)) throw Error('Choose two units.');
      close();
      this.insert(source+'▶'+target);
    });
    const fields=host.querySelector('form').elements;
    fields.category.onchange=()=>{
      const values=categories.get(fields.category.value);
      fields.to.innerHTML=fields.from.innerHTML=options(values);
      fields.to.selectedIndex=1;
    };
    fields.category.onchange();
  }
  choose() {
    const row=this.current;
    if (!row) return;
    if (row.folder) return this.fold();
    if (row.assistant) return this.conversion();
    if (row.regression && !this.calc.editingText) {
      if (this.calc.page==='calculate' && !this.calc.wizards) return this.insert(row.token.trim()+' ');
      if (['calculate','sheet','stats'].includes(this.calc.page)) return this.calc.statistics.wizard(row.regression);
      this.message='Run a regression in Calculator, Lists & Spreadsheet or Data & Statistics.';
      return this.calc.render();
    }
    if (!row.typed && !(this.calc.editingText && row.token)) {
      this.message=row.textOnly?'Use this symbol in Notes.':'Reference only. Calculation requires a compatible TI OS.';
      this.expanded=true;
      return this.calc.render();
    }
    if (row.index!=null) {
      this.calc.popup=null;
      return this.calc.addTemplate(row.index);
    }
    if (this.calc.wizards && row.args && !this.calc.editingText) {
      if(this.calc.page==='calculate') {
        const index=distributions.findIndex(([,name])=>row.token===name+'(');
        if(index!==-1||row.token==='linSolve(') {
          this.calc.popup=null;this.calc.render();
          return index!==-1?distributionForm(this.calc,index):linear(this.calc);
        }
      }
      return this.wizard(row);
    }
    const number=Object.hasOwn(constants,row.token)?constants[row.token][0]:null;
    this.insert(number!=null?'('+number+')':row.token);
  }
  command(command) {
    const [action,value]=command.split(':');
    if (action==='up' || action==='down') return this.key(action==='up'?'ArrowUp':'ArrowDown');
    if (action==='tab') this.setTab(+value);
    if (action==='item') {
      this.index=+value;
      this.focus=0;
      this.message='';
      return this.choose();
    }
    if (action==='help') this.expanded=!this.expanded;
    if (action==='wizard') this.calc.wizards=!this.calc.wizards;
    if (action==='close') this.calc.popup=this.parent;
    this.calc.render();
  }
  key(k,ctrl,shift) {
    if (k==='Home') return this.calc.show('home');
    if (k==='Escape' || k==='catalog' || k==='menu') return this.command('close');
    if (!this.compact && /^[1-6]$/.test(k)) return this.command('tab:'+(+k-1));
    if (this.compact && k==='Tab') return this.change(this.index+(shift?-1:1));
    if (k==='Tab') {
      this.focus=(this.focus+(shift?2:1))%3;
      return this.calc.render();
    }
    if (['Enter','Return','select',' '].includes(k)) {
      if (this.focus===1) return this.command('help');
      if (this.focus===2) return this.command('wizard');
      return this.choose();
    }
    const grid=this.compact?11:this.tab===3?10:this.tab===4?4:1;
    if (k==='ArrowUp'||k==='ArrowDown') {
      const step=k==='ArrowDown'?1:-1;
      if (this.focus===1 && this.expanded) return $('catalog-help')?.scrollBy(0,step*20);
      return this.change(this.index+grid*step*(ctrl?6:1));
    }
    if (k==='ArrowRight'||k==='ArrowLeft') {
      const step=k==='ArrowLeft'?-1:1;
      if (grid>1) return this.change(this.index+step);
      if (this.current?.folder && this.current.open===(step===-1)) return this.fold();
      if (step===-1 && this.current?.category && !this.current.folder)
        return this.change(this.rows.findIndex(row=>row.folder&&row.category===this.current.category));
      return this.command('tab:'+(this.tab+step+6)%6);
    }
    if (/^[a-z]$/i.test(k)) {
      const hit=row=>row.label.toLowerCase().replace(/^_/,'').startsWith(k.toLowerCase());
      const first=this.rows.findIndex(hit);
      if (first<0) return;
      const next=this.rows.findIndex((row,i)=>i>this.index && hit(row));
      return this.change(this.current&&hit(this.current)&&next>=0?next:first);
    }
  }
  html() {
    const tab=this.tab,row=this.current,grid=tab===3||tab===4;
    const tabsHTML=tabs.map(([name,symbol,sign],i)=>
      `<button data-cmd="catalog:tab:${i}" role="tab" aria-selected="${tab===i}" aria-label="${i+1} ${name}">${i+1}${glyph(symbol,`<span>${sign}</span>`)}</button>`).join('');
    const items=this.rows.map((r,i)=>{
      const template=tab===4;
      const label=escape(r.label);
      const marker=r.folder?(r.open?'−':'+'):'';
      const fallback=r.index!=null?templateIcon(r.index):label;
      const content=template?glyph('form'+r.id,fallback):label;
      const guide=r.args||r.wizard?glyph('wizard','✳'):'';
      return `<button data-cmd="catalog:item:${i}" aria-label="${label}" aria-selected="${i===this.index}" role="option"
        ${r.folder?`aria-expanded="${r.open}"`:''} class="${i===this.index?'highlight':''}${r.category&&!r.folder&&tab?' inner':''}${!r.typed&&!r.folder?' reference':''}" title="${label}">
        ${marker?`<i>${marker}</i>`:''}<span>${content}</span>${!grid&&guide?`<em>${guide}</em>`:''}</button>`;
    }).join('');
    if (this.compact) return `<div role="dialog" aria-label="${tabs[tab][0]}" class="compact-catalog" data-menu="${tab===3?'palette':'template'}">
      <div class="catalog-list" data-tab="${tab}" role="listbox">${items}</div>
      ${this.message?`<p role="alert">${escape(this.message)}</p>`:''}</div>`;
    const empty='No public library objects. Use your TI OS to run LibPub libraries.';
    const help=this.message || row?.help || 'Libraries';
    return `<div class="catalog${this.expanded?' expanded':''}" role="dialog" aria-label="Catalog" data-menu="catalog" data-focus="${this.focus}">
      <div class="catalog-tabs" role="tablist">${tabsHTML}</div>
      <div class="catalog-frame"><div class="catalog-list" role="listbox" data-tab="${tab}" aria-label="${tabs[tab][0]}">${items||`<p>${empty}</p>`}</div>
      <div class="catalog-scroll"><button data-cmd="catalog:up" aria-label="Previous item">▲</button><div><i></i></div><button data-cmd="catalog:down" aria-label="Next item">▼</button></div></div>
      <div class="catalog-buttons"><button data-cmd="catalog:help" aria-label="Syntax help" aria-expanded="${this.expanded}"><span></span></button>
      <button data-cmd="catalog:wizard" role="checkbox" aria-checked="${!!this.calc.wizards}"><i>${this.calc.wizards?'✓':''}</i>${glyph('wizard','✳')} Wizards On</button></div>
      <div id="catalog-help" class="catalog-help" aria-live="polite">${escape(help)}</div>
    </div>`;
  }
  scroll() {
    const list=document.querySelector('.catalog-list'),selected=list?.querySelector('.highlight');
    if (!selected) return;
    const visible=list.clientHeight,h=selected.offsetHeight,y=selected.offsetTop;
    if (y<this.top) this.top=y;
    else if (y+h>this.top+visible) this.top=Math.max(0,y+h-visible);
    list.scrollTop=this.top;
    if (this.compact) return;
    const frame=list.parentElement,rail=frame.querySelector('.catalog-scroll > div'),knob=rail.firstElementChild;
    const adjust=()=>{
      const max=list.scrollHeight-list.clientHeight;
      frame.classList.toggle('fit',max<2);
      this.top=list.scrollTop;
      if (max<2) return;
      const h=Math.max(rail.clientHeight*list.clientHeight/list.scrollHeight,rail.clientHeight*.13);
      knob.style.height=h+'px';
      knob.style.top=(rail.clientHeight-h)*list.scrollTop/max+'px';
    };
    list.addEventListener('scroll',adjust,{passive:true});
    rail.onpointerdown=event=>{
      event.preventDefault();
      rail.setPointerCapture(event.pointerId);
      const drag=e=>{
        const r=rail.getBoundingClientRect();
        const share=(e.clientY-r.top-knob.offsetHeight/2)/(r.height-knob.offsetHeight);
        list.scrollTop=share*(list.scrollHeight-list.clientHeight);
      };
      rail.onpointermove=drag;
      rail.onlostpointercapture=()=>{rail.onpointermove=null;};
      drag(event);
    };
    adjust();
  }
}
