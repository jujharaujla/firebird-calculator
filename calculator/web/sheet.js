// A small numeric spreadsheet. Cell references are replaced only with
// finite numeric constants before evaluation by the ARM calculator.
export const columns = 'ABC';
export const rows = 30;
export const cellKey = (row,col) => columns[col] + (row+1);
export const validCell = key => /^[A-C](?:[1-9]|[12][0-9]|30)$/.test(key);
export const emptySheet = () => ({cells:{},names:['','',''],row:0,col:0,input:'',editing:false});
export const validListName = name=>typeof name==='string' && /^[a-z][a-z0-9_]{0,14}$/.test(name);

export function readSheet(source) {
  const s = emptySheet();
  if (!source || typeof source !== 'object') return s;
  const str = value=>typeof value==='string' ? value.slice(0,120) : '';
  s.names=s.names.map((_,i)=>validListName(source.names?.[i])?source.names[i]:'');
  for (const [k,v] of Object.entries(source.cells ?? {})) {
    if (validCell(k) && str(v).trim()) s.cells[k] = str(v);
  }
  if (Number.isInteger(source.row) && source.row>=0 && source.row<rows) s.row = source.row;
  if (Number.isInteger(source.col) && source.col>=0 && source.col<columns.length) s.col = source.col;
  s.editing = source.editing === true;
  s.input = s.editing ? str(source.input) : s.cells[cellKey(s.row,s.col)] ?? '';
  return s;
}

async function replaceAll(expr,pattern,substitute) {
  let text = '',end = 0;
  for (const match of expr.matchAll(pattern)) {
    text += expr.slice(end,match.index) + await substitute(...match);
    end = match.index+match[0].length;
  }
  return text+expr.slice(end);
}

function aggregate(kind,values) {
  const sum = values.reduce((total,v)=>total+v,0);
  if (kind==='count') return values.length;
  if (kind==='sum') return sum;
  if (!values.length) throw Error('#EMPTY');
  if (kind==='min') return Math.min(...values);
  if (kind==='max') return Math.max(...values);
  if (kind==='mean') return sum/values.length;
  throw Error('#NAME');
}
const number = n => {
  if (!Number.isFinite(n)) throw Error('#RANGE');
  return '('+n+')';
};
const plain = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

export async function evaluateSheet(request,cells,options) {
  const values = {}, open = new Set();
  async function read(key) {
    key = key.toUpperCase();
    if (!validCell(key)) throw Error('#REF');
    if (!Object.hasOwn(cells,key)) return 0;
    if (open.has(key)) throw Error('#LOOP');
    if (Object.hasOwn(values,key)) {
      if (typeof values[key]==='string') throw Error(values[key]);
      return values[key];
    }
    open.add(key);
    try {
      const raw = cells[key].trim().replace(/^=/,'');
      if (plain.test(raw) && Number.isFinite(Number(raw))) return values[key] = Number(raw);
      const ranges = /\b(sum|mean|count|min|max)\(\s*([a-c])(\d+)\s*:\s*([a-c])(\d+)\s*\)/gi;
      const prepared = await replaceAll(raw,ranges,async(_,op,a,first,b,last)=>{
        a = a.toUpperCase();
        b = b.toUpperCase();
        if (!validCell(a+first) || !validCell(b+last) || +last<+first || a>b) throw Error('#REF');
        const data = [];
        for (let row=+first;row<=+last;row++) {
          for (let col=columns.indexOf(a);col<=columns.indexOf(b);col++) {
            const id = columns[col]+row;
            if (Object.hasOwn(cells,id)) data.push(await read(id));
          }
        }
        return number(aggregate(op.toLowerCase(),data));
      });
      const expr = await replaceAll(prepared,/\b([a-c]\d+)\b/gi,async(_,ref)=>number(await read(ref)));
      const [v] = await request(expr,options);
      if (!Number.isFinite(v)) throw Error('#RANGE');
      return values[key] = v;
    } catch(error) {
      const reason = error.message?.startsWith('#') ? error.message : '#ERROR';
      values[key] = reason;
      throw Error(reason);
    } finally { open.delete(key); }
  }
  for (const id of Object.keys(cells)) if (validCell(id)) {
    try { await read(id); } catch { /* Show the error in its cell. */ }
  }
  return values;
}

export function columnData(values,col) {
  const result = [];
  for (let i=0;i<rows;i++) {
    const v = values[cellKey(i,col)];
    if (Number.isFinite(v)) result.push(v);
  }
  return result;
}

export function toCSV(values) {
  // Only computed numbers and fixed headers leave the app, never formula text.
  const lines = [Array.from(columns).join(',')];
  for (let row=0;row<rows;row++) {
    const valuesAtRow = Array.from(columns,letter=>values[letter+(row+1)]);
    if (valuesAtRow.some(v=>v !== undefined && !Number.isFinite(v))) {
      throw Error('Correct the spreadsheet errors before exporting.');
    }
    lines.push(valuesAtRow.join(','));
  }
  while (lines.at(-1)===',,') lines.pop();
  return lines.join('\r\n')+'\r\n';
}
