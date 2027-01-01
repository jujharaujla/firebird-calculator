// Each enumerated unit maps to a single dimension and SI scale. A scalar
// expression is still evaluated by the ARM program. Reject a compound unit
// or incompatible dimensions instead of silently dropping a unit.
const units=new Map();
const inch=.0254, foot=12*inch, mile=5280*foot, lb=.45359237;
const gallon=231*inch**3, gravity=9.80665;
function group(category,entries) {
  for (const [key,scale] of Object.entries(entries)) {
    const [factor,offset=0]=Array.isArray(scale)?scale:[scale];
    units.set('_'+key,{category,factor,offset});
  }
}
group('Length',{m:1,km:1e3,dm:.1,cm:.01,mm:1e-3,'µm':1e-6,nm:1e-9,fm:1e-15,
  ft:foot,in:inch,yd:3*foot,mi:mile,Nmi:1852,mil:inch/1000,fath:6*foot,rod:16.5*foot,'Å':1e-10,au:149597870700});
group('Area',{ha:1e4,are:100,acre:43560*foot**2});
group('Volume',{l:.001,ml:1e-6,gal:gallon,qt:gallon/4,pt:gallon/8,cup:gallon/16,
  floz:gallon/128,tbsp:gallon/256,tsp:gallon/768,galUK:.00454609,flozUK:.00454609/160});
group('Time',{s:1,ms:.001,'µs':1e-6,ns:1e-9,min:60,hr:3600,day:86400,week:604800});
group('Speed',{kph:1/3.6,mph:mile/3600,knot:1852/3600});
group('Temperature',{'°C':[1,273.15],'°F':[5/9,459.67*5/9],'°K':1,'°R':5/9});
group('Mass',{kg:1,gm:.001,mg:1e-6,'µg':1e-9,lb,oz:lb/16,ton:2000*lb,tonUK:2240*lb,tonne:1e3});
group('Force',{N:1,lbf:lb*gravity,kgf:gravity,dyne:1e-5});
group('Energy',{J:1,kJ:1e3,kWh:3.6e6,erg:1e-7,eV:1.602176634e-19,ftlb:foot*lb*gravity});
group('Power',{W:1,kW:1e3,hp:550*foot*lb*gravity});
group('Pressure',{Pa:1,kPa:1e3,hPa:100,bar:1e5,mbar:100,atm:101325,torr:101325/760,psi:lb*gravity/inch**2});
group('Frequency',{Hz:1,kHz:1e3,MHz:1e6,GHz:1e9});
group('Current',{A:1,mA:.001,kA:1e3,'µA':1e-6});
group('Voltage',{V:1,kV:1e3,mV:.001});
group('Resistance',{ohm:1,kohm:1e3,Mohm:1e6});
group('Angle',{rad:1,deg:Math.PI/180,grad:Math.PI/200});
export const constants={
  _c:[299792458,'Speed of light in m/s'],
  _g:[gravity,'Standard gravity in m/s²'],
  _h:[6.62607015e-34,'Planck constant in J·s'],
  _k:[1.380649e-23,'Boltzmann constant in J/K'],
  _q:[1.602176634e-19,'Elementary charge in C'],
  _Na:[6.02214076e23,'Avogadro constant in 1/mol'],
};
const names=[...units.keys()];
const known=name=>units.has(name)?name:names.find(k=>k.toLowerCase()===name?.toLowerCase());
export const validUnit=name=>typeof name==='string' && units.has(name);
export function unitRows() {
  return [
    {label:'▶',token:'▶',help:'Example  12_in▶_ft'},
    ...Object.entries(constants).map(([token,[value,label]])=>({label:token,token,category:'Constants',help:label+'\n'+value})),
    ...names.map(token=>({label:token,token,category:units.get(token).category,help:units.get(token).category+'   '+token})),
  ];
}
export function quantity(source,last) {
  if (!source.includes('_') && !source.includes('▶')) return null;
  // Accept the typed ASCII arrow as well as the handheld conversion symbol.
  const parts=source.trim().split(/\s*(?:▶|→|->)\s*/);
  if (parts.length>2) throw Error('Use one conversion per expression.');
  const match=parts[0].match(/^(.+?)?\s*(_[\p{L}°]+)$/u);
  const from=known(match?.[2] ?? (/^ans$/i.test(parts[0])?last?.unit:null));
  const to=parts.length===2?known(parts[1]):from;
  if (!from || !to) throw Error('Use a known unit, as in 12_in▶_ft.');
  const a=units.get(from),b=units.get(to);
  if (a.category!==b.category) throw Error('Incompatible units.');
  let expr=match?match[1]?.trim()||'1':'ans';
  if (expr.includes('_')) throw Error('Enter a single value with its unit.');
  expr=expr.replace(/[×*·]$/,'').trim();
  return {expr,unit:to,convert(x) {
    const value=x*a.factor+a.offset;
    if (a.category==='Temperature' && value < -1e-10) throw Error('Temperature below absolute zero.');
    if (from===to) return x;
    const result=(value-b.offset)/b.factor;
    return Math.abs(value-b.offset)<Number.EPSILON*Math.max(Math.abs(b.offset),Math.abs(value))*4?0:result;
  }};
}
