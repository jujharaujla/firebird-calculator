import {validRatio,numeric} from './rational.js';
import {validUnit} from './units.js';

export const maxBoxes=24;
export const emptyBox=(at,q='')=>({at,q,evaluated:false,approximate:false,paused:false,view:'both',angle:'document'});
// Keep text in the existing notes field. Each expression is anchored to a
// character boundary. Adjacent boxes share an offset and retain their order.
export function readBoxes(raw,text) {
  if (!Array.isArray(raw)) return [];
  const boxes=[];
  for (const item of raw.slice(0,maxBoxes)) {
    if (!item||!Number.isInteger(item.at)||item.at<0||item.at>text.length||typeof item.q!=='string') continue;
    const b=emptyBox(item.at,item.q.slice(0,240));
    for (const key of ['evaluated','paused','approximate']) b[key]=item[key]===true;
    if (['input','output'].includes(item.view)) b.view=item.view;
    if (['degrees','radians','gradians'].includes(item.angle)) b.angle=item.angle;
    const row=item.result;
    if (b.evaluated&&row&&Number.isFinite(row.v)) {
      b.result={v:row.v};
      if (validUnit(row.unit)) b.result.unit=row.unit;
      else if (validRatio(row.exact)&&numeric(row.exact)===row.v) b.result.exact=row.exact;
    }
    boxes.push(b);
  }
  return boxes.sort((a,b)=>a.at-b.at);
}
export function part(doc,i) {
  const start=i?doc.boxes[i-1].at:0,end=doc.boxes[i]?.at??doc.notes.length;
  return {start,end,text:doc.notes.slice(start,end)};
}
export function changePart(doc,i,value) {
  const {start,end}=part(doc,i);
  const next=value.slice(0,12000-doc.notes.length+end-start);
  doc.notes=doc.notes.slice(0,start)+next+doc.notes.slice(end);
  for (let k=i;k<doc.boxes.length;k++) doc.boxes[k].at+=next.length-(end-start);
  return next;
}
export function noteText(doc) {
  if (!doc.boxes?.length) return doc.notes;
  let text='';
  for (let i=0;i<doc.boxes.length;i++) {
    const {q,result,approximate}=doc.boxes[i];
    text+=part(doc,i).text+q;
    if (result) {
      text+=(approximate?' ≈ ':' = ')+(result.exact?.replace(/\/1$/,'')??String(result.v));
      if (result.unit) text+=' '+result.unit;
    }
  }
  return text+part(doc,doc.boxes.length).text;
}
