export const pages = ['home','calculate','graph','geometry','table','stats','notes','science'];
export const titles = ['Home','Calculate','Graphs','Geometry','Table','Statistics','Notes','Convert'];
export const graphColors = ['#1453b6','#c02942','#13835b'];

export function newSheet(title = 'Scratchpad') {
  return {
    title, history: [], vars: {}, input: '', notes: '', last: 'calculate',
    graph: { functions: ['', '', ''], drafts: ['', '', ''], index: 0, cx: 0, cy: 0, width: 20 },
    geometry: {type: 0, input: ''}, stats: {input: ''}, science: {type: 0, input: ''},
    tableStart: -3, tableStep: 1, modified: Date.now(),
  };
}
export function blankWorkspace() {
  return {
    version: 2, screen: 'home', active: 0, documents: [newSheet()],
    settings: { degrees: false, digits: 10, white: false, sound: false },
  };
}

const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const string = (value, max = 240) => typeof value === 'string' ? value.slice(0,max) : '';
const index = (value, max) => Number.isInteger(value) && value >= 0 && value < max ? value : 0;

// Validate backups before mutating the current workspace. Reconstruct only
// expected fields. Restoring a workspace can never import executable images.
export function restore(raw) {
  const result = blankWorkspace();
  if (raw?.version !== 2 || !Array.isArray(raw.documents) || !raw.documents.length || raw.documents.length > 51) {
    throw Error('Choose a Firebird workspace backup from this version.');
  }
  const settings = raw.settings ?? {};
  result.settings = {
    degrees: settings.degrees === true, white: settings.white === true, sound: settings.sound === true,
    digits: [6,8,10,12,14].includes(settings.digits) ? settings.digits : 10,
  };
  result.screen = pages.includes(raw.screen) ? raw.screen : 'home';
  result.active = index(raw.active, raw.documents.length);
  result.documents = raw.documents.map((item,i) => {
    if (!item || !Array.isArray(item.history) || !item.graph) throw Error('The document is incomplete.');
    const doc = newSheet(i ? string(item.title, 42).trim() || 'Document ' + i : 'Scratchpad');
    doc.modified = finite(item.modified, Date.now());
    doc.input = string(item.input);
    doc.last = pages.slice(1).includes(item.last) ? item.last : 'calculate';
    doc.history = item.history.slice(-120).filter(row => row && typeof row.q === 'string' && Number.isFinite(row.v))
      .map(row => ({q:string(row.q),v:row.v}));
    for (const [name,value] of Object.entries(item.vars ?? {})) {
      if (/^[a-z]$/.test(name) && Number.isFinite(value)) doc.vars[name] = value;
    }
    doc.notes = string(item.notes, 12000);
    doc.graph.index = index(item.graph.index, 3);
    for (const field of ['functions','drafts']) {
      for (let j = 0; j < 3; ++j) doc.graph[field][j] = string(item.graph[field]?.[j]);
    }
    for (const axis of ['cx','cy']) doc.graph[axis] = clamp(finite(item.graph[axis], 0),-1e10,1e10);
    doc.graph.width = clamp(finite(item.graph.width,20), 1e-5, 1e9);
    for (const field of ['geometry','stats','science']) doc[field].input = string(item[field]?.input);
    doc.geometry.type = index(item.geometry?.type, shapes.length);
    doc.science.type = index(item.science?.type, conversions.length);
    doc.tableStart = clamp(finite(item.tableStart,-3),-1e12,1e12);
    doc.tableStep = clamp(finite(item.tableStep,1),1e-6,1e8);
    return doc;
  });
  return result;
}
export function clamp(x,lo,hi) { return Math.min(hi,Math.max(lo,x)); }
export function format(value, digits=10) {
  if (!Number.isFinite(value)) return '—';
  return String(Number(value.toPrecision(digits))).replaceAll('-', '−');
}
export function pretty(value) {
  return value.replaceAll('*','×').replaceAll('/','÷').replaceAll('-','−');
}
export function mathOptions(sheet, settings) {
  return { ans: sheet.history.at(-1)?.v ?? 0, vars: sheet.vars, degrees: settings.degrees };
}

export function parseLine(source) {
  let q = source.trim();
  const prefix = q.match(/^([a-z])\s*:?=(.+)$/i);
  const suffix = q.match(/^(.+?)\s*(?:→|->)\s*([a-z])$/i);
  let saveAs = prefix?.[1] ?? suffix?.[2];
  if (saveAs) {
    saveAs = saveAs.toLowerCase();
    if (saveAs === 'e') throw Error('e is a constant. Pick another letter.');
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
