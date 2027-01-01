// All boot and catalogue screens are calculator panels. No network request
// is needed to list, compare, change or resume a setup.
import {dialog, $, close, escape, notice, showError} from './ui.js';
import {modelName} from './emulator.js';
import {MiB} from './engine.js';
import {newSystemId, primary} from './systems.js';
import {families, extFor, versions, ndlessVersions, releaseNumber} from './versions.js';

const opt=(key,title,selected)=>`<option value="${escape(key)}" ${selected?'selected':''}>${escape(title)}</option>`;
const button=(id,title,kind='secondary')=>`<button type="button" id="${id}" class="${kind}">${title}</button>`;
const setupName=kit=>kit.name||'TI-Nspire '+modelName(kit.product);
const fullName=kit=>[setupName(kit),kit.version,kit.ndless?'Ndless':''].filter(Boolean).join(' · ');
const typeOf=kit=>kit?.ndless?'ndless':'standard';
const modeName={builtin:'Built-in',standard:'Standard',ndless:'Ndless'};
const startups={last:'Resume last calculator',builtin:'Built-in calculator',ask:'Ask every time'};
const versionPattern='[0-9]{1,4}([.][0-9]{1,6}){2,3}';
export const identityFields=({name='',version='',ndless=false}={})=>`
  <label>Name<input name="label" maxlength="32" placeholder="e.g. Math class" value="${escape(name)}"></label>
  <label>OS version<input name="version" maxlength="24" pattern="${versionPattern}" title="Enter the version number, e.g. 6.4.0.74" placeholder="Optional" value="${escape(version)}"></label>
  <label class="check"><input type="checkbox" name="ndless" ${ndless?'checked':''}><span>This setup already has Ndless.</span></label>`;
export const readIdentity=data=>({name:data.get('label'),version:releaseNumber(data.get('version')?.trim()),ndless:data.has('ndless')});
export function addSetup(panels,info={}) {
  panels.setup(null,{id:panels.emu.kits.size?newSystemId():primary, ...info});
}

function defaultPanel(panels) {
  const {emu}=panels;
  const options=Object.entries(startups).map(([key,value])=>opt(key,value,emu.startup===key)).join('')+
    [...emu.kits].map(([id,kit])=>opt(id,fullName(kit),id===emu.startup)).join('');
  dialog('On startup',`<form data-panel="boot">
    <label>When I open or sign in<select name="startup">${options}</select></label>
    <p>This applies to ${escape(emu.storage.profile.name)} on this browser. You can always change calculators from Boot options.</p>
    <div class="row">${button('start-back','Back')}<button type="submit" class="primary">Save</button></div>
    </form>`,async data=>{
      await emu.setStartup(data.get('startup'));
      bootOptions(panels);
      notice('Startup preference saved.');
    });
  $('start-back').onclick=()=>bootOptions(panels);
}

export function progressText(form) {
  const label=form.querySelector('[role=status]');
  return text=>{
    if (!label) return;
    label.hidden=false;
    label.textContent=text;
    label.scrollIntoView({block:'nearest'});
  };
}
async function switchTo(emu,id,form,cold=false) {
  const personal=id!=='builtin';
  if (!cold && emu.on && (personal?emu.personal&&id===emu.slot:!emu.personal)) return close();
  const progress=progressText(form);
  try {
    await emu.start(personal?cold?'cold':'saved':'builtin',null,true,{id:personal?id:emu.slot,progress});
    close();
    if (personal) notice('Firebird started. The OS may take a few minutes.');
  } finally {const el=form.querySelector('[role=status]');if(el)el.hidden=true;}
}

function manage(panels,id) {
  const {emu}=panels,kit=emu.kits.get(id);
  if (!kit) return bootOptions(panels);
  const host=dialog('Saved calculator',`<form data-panel="boot" class="panel-form">
    <p>${modelName(kit.product)} · ${kit.size/MiB} MiB · ${new Date(kit.date).toLocaleDateString()}</p>
    ${identityFields(kit)}
    <div class="row">${button('manage-back','Back')}<button class="primary" type="submit">Save labels</button></div>
    <p>Labels identify your setup. They do not change the OS or install Ndless.${kit.sent?' Last update sent was '+escape(kit.sent)+'. Check installation on the LCD.':''}</p>
    <div class="row">${button('sys-export','Export flash')}${button('sys-cold','Cold boot…')}</div>
    ${button('sys-remove','Remove this calculator…','danger')}
    </form>`,async data=>{
      await emu.labelSystem(id,readIdentity(data));
      bootOptions(panels,typeOf(emu.kits.get(id)),id);
    });
  $('manage-back').onclick=()=>bootOptions(panels,typeOf(kit),id);
  $('sys-export').onclick=async()=>{
    if (emu.busy) return;
    const form=host.querySelector('form');
    if (form.ariaBusy==='true') return;
    form.ariaBusy='true';
    try { await panels.flashExport(id); } catch(error) {showError(error);}
    finally {form.ariaBusy='false';}
  };
  $('sys-remove').onclick=()=>panels.removeKit(id);
  $('sys-cold').onclick=()=>{
    dialog('Cold boot?',`<form data-panel="boot">
      <p>Start ${escape(setupName(kit))} from power-on. This discards its saved RAM session. Files in flash stay in place.</p>
      <p role="status" hidden></p>
      <div class="row">${button('cold-back','Cancel')}<button class="primary" type="submit">Cold boot</button></div>
      </form>`,(_,form)=>switchTo(emu,id,form,true));
    $('cold-back').onclick=()=>manage(panels,id);
  };
}

export function bootOptions(panels,mode,id) {
  const {emu}=panels;
  mode??=emu.personal?typeOf(emu.kit):'builtin';
  id??=emu.slot;
  const builtin=mode==='builtin',ndless=mode==='ndless';
  const list=[...emu.kits].filter(([,kit])=>typeOf(kit)===mode);
  const ready=builtin||list.length>0;
  const options=list.map(([key,kit])=>opt(key,fullName(kit),key===id)).join('');
  const description=builtin?'Calculate, graph and play instantly. No files required.':
    !ready?ndless?'Add your own setup that already runs Ndless. Firebird cannot install it.':'Add a matching Boot1 and prepared flash. An OS update alone cannot start a calculator.':'';
  const storage=emu.storage.available;
  const startup=startups[emu.startup]||fullName(emu.kits.get(emu.startup));
  const host=dialog('Boot options',`<form data-panel="boot" class="boot">
    <div class="tabs" role="group" aria-label="Calculator type">${Object.entries(modeName).map(([key,title])=>
      `<button type="button" data-system="${key}" aria-pressed="${key===mode}" ${key===mode&&!ready?'autofocus':''} class="${key===mode?'active':''}">${title}</button>`).join('')}</div>
    ${description?`<p>${description}</p>`:`<select aria-label="Saved calculator" name="system">${options}</select><p id="boot-detail"></p>`}
    <p role="status" hidden></p>
    <div class="row">${ready?'<button type="submit" autofocus class="primary" id="start-system">Start</button>':''}
      ${list.length?button('manage-system','Manage…'):''}
      ${!builtin||!emu.kits.size?button('add-system','Add setup…'):''}
      ${button('list-versions','OS versions…')}</div>
    ${storage?button('startup','On startup · '+escape(startup),'link'):'<p>Local saves are unavailable in this tab.</p>'}
    <button type="button" class="link" data-action="firmware">Firmware &amp; display settings…</button>
  </form>`,(_,form)=>ready?switchTo(emu,builtin?'builtin':form.elements.system.value,form):addSetup(panels,{ndless}));
  const field=host.querySelector('[name=system]');
  const form=host.querySelector('form');
  function whenIdle(fn) {
    return ()=>{if(!emu.busy && form.ariaBusy!=='true') fn();};
  }
  for (const b of host.querySelectorAll('[data-system]')) b.onclick=whenIdle(()=>bootOptions(panels,b.dataset.system));
  if (field) {
    field.onchange=()=>{
      const kit=emu.kits.get(field.value);
      $('boot-detail').textContent=modelName(kit.product)+' · '+kit.size/MiB+' MiB'+
        (emu.personal&&emu.on&&emu.slot===field.value?' · Running':'')+
        (ndless?' · User-labelled Ndless':'');
    };
    field.onchange();
    $('manage-system').onclick=whenIdle(()=>manage(panels,field.value));
  }
  if ($('add-system')) $('add-system').onclick=whenIdle(()=>addSetup(panels,{ndless}));
  $('list-versions').onclick=whenIdle(()=>catalogue(panels,extFor(emu.kits.get(field?.value)?.product)||'tco2',ndless));
  if (storage) $('startup').onclick=whenIdle(()=>defaultPanel(panels));
}

export function catalogue(panels,ext='tco2',ndless=false) {
  const host=dialog('CX II OS versions',`<form data-panel="versions" class="panel-form">
    <label>Model<select name="model">${Object.entries(families).map(([key,value])=>opt(key,value,key===ext)).join('')}</select></label>
    <label>Version<select name="release"></select></label>
    <label class="check"><input type="checkbox" name="compatible" ${ndless?'checked':''}><span>Only versions listed by Ndless</span></label>
    <p id="release-details"></p>
    <div class="row">${button('versions-back','Back')}<button type="submit" class="primary">Check my update…</button></div>
    <p>Reference list only. An update is not a bootable calculator. Check the license for your files before use.</p>
    <p><a id="release-info" target="_blank" rel="noopener noreferrer">TI-Planet entry ↗</a> · <a href="https://ndless.me/" target="_blank" rel="noopener noreferrer">Ndless list ↗</a></p>
    </form>`,()=>panels.update(selected()));
  const form=host.querySelector('form'),{model,release,compatible}=form.elements;
  let records;
  function selected() { return records[release.selectedIndex]; }
  function details() {
    const r=selected();
    $('release-info').href=r.info;
    $('release-details').textContent='.'+r.ext+' · '+(r.size/MiB).toFixed(1)+' MiB · '+
      (ndlessVersions.includes(r.version)?'Listed by Ndless':'Not listed by Ndless')+
      (r.id===5072607?' · No installer in file':'');
  }
  function refresh() {
    const version=release.value;
    records=versions(model.value,compatible.checked);
    release.innerHTML=records.map(r=>opt(r.version,r.version,r.version===version)).join('');
    details();
  }
  model.onchange=compatible.onchange=refresh;
  release.onchange=details;
  $('versions-back').onclick=()=>bootOptions(panels,ndless?'ndless':undefined);
  refresh();
}
