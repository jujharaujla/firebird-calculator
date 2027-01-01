// These two built-in activities work completely offline. Only calculator
// expressions go to the ARM numeric engine. No script evaluation is used.
import { escape, notice, download } from './ui.js';
import { complete, parseLine, format, mathOptions } from './workspace.js';
import { exactValue, numeric } from './rational.js';

const button=(cmd,label)=>`<button data-cmd="activity:${cmd}">${label}</button>`;

export async function runLines(request,source,options,ratios) {
  const lines=source.split('\n');
  if (lines.length>100) throw Error('Use up to 100 lines.');
  const output=[], vars={...options.vars}, exact={...ratios};
  let ans=options.ans, last=null;
  for (const [i,line] of lines.entries()) {
    const text=line.trim();
    if (!text || text.startsWith('©') || text.startsWith('//')) continue;
    const print=text.match(/^disp\s+(.+)/i);
    if (print && /^"[^"]*"$/.test(print[1])) {
      output.push(print[1].slice(1,-1));
      continue;
    }
    try {
      const {expr,saveAs}=parseLine(complete(print?.[1] ?? text));
      const [value]=await request(expr,{...options,vars,ans});
      last=options.mode==='approximate'?null:exactValue(expr,exact,last);
      ans=last?numeric(last):value;
      if (!Number.isFinite(ans)) throw Error('Result out of range.');
      if (saveAs) {
        vars[saveAs]=ans;
        if (last) exact[saveAs]=last;
        else delete exact[saveAs];
      }
      if (print || !saveAs) output.push(last?last.replace(/\/1$/,''):format(ans,options));
    } catch (err) {
      throw Error('Line '+(i+1)+' · '+err.message);
    }
  }
  return {vars,exact,output:(output.join('\n') || 'Done').slice(0,6000)};
}

function dataChart(points) {
  if (!points.length) return '<em>Type a measurement, then press Enter.</em>';
  const max=Math.max(...points), min=Math.min(...points);
  const xy=points.map((value,i)=>{
    const x=points.length===1?159:35+275*i/(points.length-1);
    const y=min===max?75:136-119*((value/2-min/2)/(max/2-min/2));
    return [x.toFixed(2),Number.isFinite(y)?y.toFixed(2):75];
  });
  return `<svg viewBox="0 0 320 155" role="img" aria-label="Measurements by sample number" preserveAspectRatio="none">
    <path d="M32 5V140H318" stroke="#54697c" fill="none"/>
    <g fill="#223344" font-size="10" font-family="Arial"><text x="28" y="15" text-anchor="end">${format(max,3)}</text>
      <text x="28" y="138" text-anchor="end">${format(min,3)}</text><text x="33" y="152">1</text>
      <text x="315" y="152" text-anchor="end">${points.length}</text></g>
    <polyline points="${xy.join(' ')}" stroke="#0d56a8" stroke-width="1.5" fill="none"/>
    ${xy.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.5" fill="#045eaa"/>`).join('')}</svg>`;
}

export function activityHTML(calc) {
  if (calc.page==='program') {
    const {output}=calc.doc.program;
    return `<div class="program-view"><div class="activity-bar"><span>Numeric program</span>${button('run','Run ▸')}</div>
      <textarea id="notes" aria-label="Program editor" maxlength="12000" placeholder="a:=2&#10;Disp a^2" spellcheck="false"></textarea>
      ${output?`<pre>${escape(output)}</pre>`:''}</div>`;
  }
  const points=calc.doc.data.points;
  return `<div class="data-view"><div class="activity-bar"><span>Manual · ${points.length} samples</span>${button('stats','Analyze')}</div>
    <div class="data-chart">${dataChart(points)}</div><div class="data-entry">${calc.editor('Measurement')}${button('record','Add')}</div></div>`;
}

export async function activityCommand(calc,cmd) {
  if (calc.page==='program') {
    const prog=calc.doc.program;
    if (cmd==='run') {
      const source=prog.source, scope=calc.scope;
      const result=await runLines(calc.request,source,
        {...mathOptions(calc.doc,calc.settings,scope),...calc.settings},scope.ratios);
      if (prog.source!==source || calc.doc.program!==prog) return;
      if (scope.locks?.some(k=>result.vars[k]!==scope.vars[k])) throw Error('The program tried to change a locked variable.');
      for(const k of Object.keys(result.vars))delete scope.collections[k];
      Object.assign(scope,{vars:result.vars,ratios:result.exact});
      prog.output=result.output;
    }
    if (cmd==='hide') prog.output='';
    if (cmd==='text') download(prog.source,'program.txt','text/plain');
  } else if (calc.page==='data') {
    const {points}=calc.doc.data;
    if (cmd==='record') {
      if (points.length>=300) throw Error('This run contains 300 measurements.');
      const [value]=await calc.request(complete(calc.input),mathOptions(calc.doc,calc.settings,calc.scope));
      if (!Number.isFinite(value)) throw Error('Enter a finite measurement.');
      points.push(value);
      calc.input='';
      calc.cursor=0;
    }
    if (cmd==='pop') points.pop();
    if (cmd==='csv') download('Sample,Value\r\n'+points.map((v,i)=>(i+1)+','+v+'\r\n').join(''),'measurements.csv','text/csv');
    if (cmd==='stats') {
      const list=points.join(',');
      if (!list) return notice('Record a measurement first.');
      if (list.length>240) return notice('Export to CSV to analyze longer runs.',true);
      return calc.action('column:'+list);
    }
  }
  await calc.touch();
  calc.render();
}
