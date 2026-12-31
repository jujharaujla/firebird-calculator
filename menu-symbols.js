import { glyph } from './artwork.js';
import { icon } from './ui.js';

// Map each operation to its own glyph. The compact vectors are the built-in
// version. A personal resource table can replace them without changing rows.
const groups={
  doc:'doc edit view insert layout refresh settings login save erase',
  docSettings:'help settings keyboard help login save lock refresh',
  file:'insert folder closeDark save saveAs refresh download settings rename',
  calculate:'calcAction calcNumber calcAlgebra calcCalculus calcChance calcStats calcMatrix calcFinance calcProgram',
  graph:'pointer view curve zoom trace analyze table settings',
  graphView:'axis grid curve text',
  graphActions:'edit erase curve variable equation',
  graphTable:'layout closeDark table',
  tracing:'trace closeDark segment erase',
  valueMenu:'pointer table graph',
  valueActions:'arrow arrow arrow erase',
  valueTable:'closeDark erase folder edit settings',
  analyze:'root minimum maximum intersect tangent integral edit',
  relations:'curve equation vector polar edit edit',
  equation:'line minimum circle ellipse hyperbola',
  geometry:'pointer view trace onPoint triangle length perpendicular reflect settings',
  geoActions:'pointer pointer view settings undo trash text scratch erase',
  geoView:'grid text length scratch length',
  geoPoints:'point onPoint intersect line segment ray tangent vector arc',
  geoShapes:'circle triangle rectangle polygon regular ellipse minimum hyperbola conic',
  geoTrace:'trace erase closeDark',
  geoBuild:'perpendicular parallel bisector angleBisector midpoint locus circle segment',
  geoTransform:'symmetry reflect translate rotate dilate',
  geoMeasure:'length area slope angle directed radius scratch',
  stats:'scatter settings pointer analyze',
  plotType:'dotPlot boxPlot histogram scatter joined',
  dataActions:'edit table erase settings',
  sheet:'edit histogram download erase text analyze',
  data:'point analyze undo download units',
  table:'graph arrow arrow shrink expand',
  notes:'pointer templates insert text settings download erase',
  noteActions:'check approx variable closeDark closeDark check check refresh',
  noteTemplates:'help doc paper',
  noteInsert:'math templates symbols text text',
  noteOptions:'settings warning erase arrow',
  science:'units erase settings',
  program:'arrow text variable closeDark download erase',
};
const fallback={paper:'context',math:'template',symbols:'keyboard',doc:'save',edit:'context',view:'expand',insert:'plus',layout:'template',refresh:'restart',
  login:'user',closeDark:'close',saveAs:'save',rename:'context',templates:'template',units:'fraction',
  erase:'trash',paste:'context',undo:'restart',zoom:'expand',text:'keyboard',integral:'template',
  table:'scratch',length:'fraction',curve:'graph',equation:'graph',analyze:'graph',locus:'graph'};
const drawings={
  point:['','8 8'],onPoint:['M1 11L15 5','8 8'],line:['M0 11L16 4','4 9 12 6'],
  segment:['M2 11L14 5','2 11 14 5'],ray:['M2 11L16 4','2 11'],
  vector:['M2 12L14 4H10M14 4L12.5 8','2 12'],intersect:['M1 2Q6 12 16 14M0 14Q10 11 15 2','8 9'],
  circle:['M1.5 8A6.5 6.5 0 1 0 14.5 8A6.5 6.5 0 1 0 1.5 8Z','8 8'],
  triangle:['M2 14L5 2L14 14Z','2 14 5 2 14 14'],rectangle:['M3 2L15 4L13 14L1 12Z','3 2 15 4 13 14 1 12'],
  polygon:['M1 9L5 3L10 6L15 2L13 14H3Z','1 9 5 3 10 6 15 2 13 14 3 14'],
  regular:['M8 1L15 6L12 14H4L1 6Z','8 1 15 6 12 14 4 14 1 6'],
  minimum:['M1 1Q8 27 15 1','8 14'],maximum:['M1 15Q8 -11 15 15','8 2'],
  ellipse:['M1 8A7 4.5 0 1 0 15 8A7 4.5 0 1 0 1 8Z','4 8 12 8'],
  hyperbola:['M1 1Q10 8 1 15M15 1Q6 8 15 15','4 8 12 8'],
  conic:['M1 11Q5 0 15 4','1 11 3 7 6 4 10 3 15 4'],arc:['M2 12A6.5 6.5 0 1 1 14 12','2 12 8 3 14 12'],
  angle:['M8 2L2 14H16M5 8Q10 10 10 14'],directed:['M8 2L2 14H16M5 8Q10 10 10 14L8 11M10 14L12 11'],
  radius:['M1.5 8A6.5 6.5 0 1 0 14.5 8A6.5 6.5 0 1 0 1.5 8ZM8 8L13 4','8 8'],
  tangent:['M2 15Q3 3 14 6M1 9L15 3','9 5.6'],perpendicular:['M1 10H15M8 0V16M11 10V7H8','8 3'],
  parallel:['M0 7L16 1M0 15L16 9','7 4.5'],midpoint:['M2 14L14 2','2 14 14 2','8 8'],
  bisector:['M2 8H14M8 1V15','2 8 14 8'],angleBisector:['M8 1L1 14H16M1 14L15 6'],
  reflect:['M8 1V15','3 8','13 8'],symmetry:['','8 8 3 13','13 3'],translate:['M3 8L13 3H9M13 3L12 7','4 14','14 9'],
  rotate:['M3 12Q0 3 11 4L9 2M11 4L8 6','8 9 3 13','12 4'],dilate:['M1 15L15 1','2 14 7 9','13 3'],
  root:['M1 1Q7 22 15 4M1 10H15','5 10'],slope:['M1 14L15 2M4 11H12V5'],axis:['M2 1V14H16'],
  area:['M2 3V14H15ZM5 7V14M8 9V14M11 11V14'],grid:['M2 1V15M8 1V15M14 1V15M1 2H15M1 8H15M1 14H15'],
  trace:['M1 2Q7 23 15 2M10 7V15M6 11H14','10 11'],
  scatter:['M2 1V14H16','','5 10 10 8 13 3 12 11 6 5'],
  dotPlot:['M1 14H16','','4 10 8 10 12 10 8 6 8 2 12 6'],
  boxPlot:['M1 5V11M1 8H5M5 3H11V13H5ZM8 3V13M11 8H15M15 5V11'],
  histogram:['M2 14V8H6V2H10V6H14V14ZM6 8V14M10 6V14'],
  joined:['M2 13L6 7L10 9L14 2','2 13 6 7 10 9 14 2'],
  polar:['M1 8H15M8 1V15M8 8C-2 -4 -2 20 8 8C18 -4 18 20 8 8'],
  length:['M1 7L5 3L15 12L11 15ZM4 5L6 7M7 6L9 8M10 8L12 10'],
};
const calculatorGlyphs={
  calcAction:'<path d="M4 1v4h3V1a4 4 0 0 1 0 7v7H4V8a4 4 0 0 1 0-7Z" fill="#c3d5e5" stroke="#607985"/><path d="M10 9l5 6m0-6-5 6" stroke="#186fad"/>',
  calcChance:'<path d="M1 4 8 1 15 4V12L8 15 1 12Z" fill="#7296b0" stroke="#416780"/><path d="M1 4 8 7 15 4M8 7V15" fill="none" stroke="#496f88"/><g fill="#fff"><circle cx="8" cy="4" r="1"/><circle cx="4.5" cy="9" r="1"/><circle cx="11" cy="11" r="1"/><circle cx="13" cy="7" r="1"/></g>',
  calcMatrix:'<path d="M4 1H1V15H4M12 1H15V15H12M4 4H7V7H4ZM9 4H12V7H9ZM4 9H7V12H4ZM9 9H12V12H9Z" fill="none" stroke="#1376af"/>',
  calcProgram:'<path fill="#ddebfa" stroke="#166b98" d="M1 1H15V15H1Z"/><path stroke="#166b98" stroke-width="1.4" fill="none" d="M4 3v4m4-4h4v4H8zM5 9v4m-2-4h4v4H3zM11 9v4"/>',
};
const letters={calcNumber:'½.5',calcAlgebra:'x=',calcCalculus:'ƒ(x)',calcStats:'x̄',calcFinance:'$€',integers:'123',approx:'≈',variable:'x=',text:'Ab',area:'cm²',equation:'y='};
function builtIn(key) {
  if (calculatorGlyphs[key])return `<svg viewBox="0 0 16 16" aria-hidden="true">${calculatorGlyphs[key]}</svg>`;
  if (!letters[key]&&!drawings[key]) return icon(fallback[key]||key);
  const [d,black,blue]=drawings[key]??[];
  const dots=(pairs='',color)=>pairs?pairs.split(' ').map((p,i,a)=>i%2?'':`<rect x="${p-1.5}" y="${a[i+1]-1.5}" width="3" height="3" fill="${color}"/>`).join(''):'';
  const image=letters[key]?`<text x="8" y="12" text-anchor="middle" font-family="Arial" fill="#2673be" font-size="${letters[key].length>2?9:12}">${letters[key]}</text>`:
    (d?`<path d="${d}" stroke="#347ed2" stroke-width="1.3" fill="none"/>`:'')+dots(black,'#222')+dots(blue,'#1871c2');
  return `<svg viewBox="0 0 16 16" aria-hidden="true">${image}</svg>`;
}
export function operationIcon(p,i) {
  const group=p.kind==='menu'?p.title==='Lists & Spreadsheet'&&p.page==='graph'?'valueMenu':p.page:p.kind;
  const key=groups[group]?.split(' ')[i];
  return key?glyph(key,builtIn(key)):'';
}
