import { $, icon, layout, escape, dialog, close, notice, download, showError } from './ui.js';
import { legacyKit } from './storage.js';
import { modelName } from './emulator.js';
import { Machine } from './machine.js';
import { readUpdate } from './updates.js';
import { validatePair, validateDocument, MiB } from './engine.js';
import { blankWorkspace, newBook, restore, pretty } from './workspace.js';
import { analyze, tools } from './analysis.js';
import { coord } from './plot.js';

const terms = '<a target="_blank" rel="noopener" href="./terms.html">Terms &amp; Conditions</a>';
const privacy = '<a target="_blank" rel="noopener" href="./privacy.html">Privacy &amp; cookies</a>';
const check = (name,label,attrs='') => `<label class="check"><input type="checkbox" name="${name}" ${attrs}><span>${label}</span></label>`;
const submit = (name,kind='primary') => `<button type="submit" class="${kind}">${name}</button>`;
const btn = (cmd,label,kind='secondary') => `<button type="button" data-action="${cmd}" class="${kind}">${label}</button>`;
const row = (cmd,ico,label,info='',active=false) => `<button type="button" class="btn-row ${active?'active':''}" data-action="${cmd}">
  ${icon(ico)}<span><strong>${escape(label)}</strong>${info ? `<small>${escape(info)}</small>`:''}</span>${icon(active?'check':'arrow')}</button>`;
const tabs = (list,current) => `<div class="tabs">${list.map(([cmd,label]) => btn(cmd,label,cmd===current?'active':'')).join('')}</div>`;
const confirm = (title,desc,caption,next,kind='primary') => dialog(title,
  `<form><p>${desc}</p><div class="row">${btn('cancel','Cancel')}${submit(caption,kind)}</div></form>`,
  async () => { await next(); close(); });
const backupText = 'This file includes built-in documents, history, variables, graphs, notes and preferences. Keep it private. It is unencrypted and excludes firmware.';

export class Panels {
  constructor(emu) {
    this.emu = emu;
    this.storage = emu.storage;
    $('document').addEventListener('change', async event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      try {
        validateDocument(file);
        await this.transfer(file);
      } catch (error) { showError(error); }
    });
    $('backup').addEventListener('change',async event=>{
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      try {
        if (file.size > 24*MiB) throw Error('This backup is too large.');
        const work = restore(JSON.parse(await file.text()));
        confirm('Restore workspace?',`This replaces the built-in workspace for ${escape(this.storage.profile.name)} with ${work.documents.length} workspace item(s). Your firmware stays in place.`,
          'Restore', async()=>{
            await emu.flush();
            if (this.storage.available) await this.storage.save({workspace:work});
            emu.useWork(work);
            notice('Workspace restored.');
          });
      } catch { showError(Error('Choose a valid Firebird workspace backup.')); }
    });
  }

  async transfer(file,os=false) {
    close();
    $('notice').hidden=true;
    const bar=$('transfer-bar');
    bar.hidden=false;
    bar.innerHTML=`<span role="status" id="transfer-status">${os?'Saving recovery copy…':'Waiting for the calculator…'}</span>
      <button data-action="cancel-import" aria-label="Cancel transfer">Cancel</button>`;
    try {
      if (os) await this.emu.sendOS(file);
      else await this.emu.sendDocument(file);
    } finally {
      bar.hidden=true;
      bar.replaceChildren();
    }
  }

  profile(create = false) {
    const {storage,emu} = this;
    if (!storage.available) return dialog('Temporary session',
      `<p>This tab cannot save changes. If Firebird is open elsewhere, close that tab and reload here. Otherwise, allow site storage in this browser.</p>
       ${btn('export','Export workspace')}${btn('reload','Reload','primary')}`);
    if (storage.signedIn) {
      return dialog('Local profile',`<div class="panel"><h3>${escape(storage.profile.name)}</h3>
        <p>${storage.remembered ? 'This browser will remember you for up to 30 days.' : 'Sign in again after closing or reloading this page.'}</p></div>
        ${row('storage','save','Storage & backups','Export, restore or delete local work')}
        <p>Signing out saves this profile and reopens the guest workspace on this browser.</p>
        ${btn('signout','Save & sign out','primary')}`);
    }
    dialog(create?'Create a local profile':'Sign in on this browser',`
      ${tabs([['profile','Sign in'],['create','Create profile']],create?'create':'profile')}
      <p>${create?'Use a unique passphrase. It cannot be recovered if you forget it.':'Open a profile saved on this browser. Your guest work stays separate.'} No email or cloud account is needed.</p>
      <form>
        <label>Profile name<input name="profile" maxlength="32" autocomplete="username" required autofocus placeholder="Your local name"></label>
        <label>Passphrase<input name="passphrase" type="password" required autocomplete="${create?'new':'current'}-password" minlength="${create?10:1}" maxlength="256" placeholder="${create?'At least 10 characters':'Enter your passphrase'}"></label>
        ${create?`<label>Confirm passphrase<input name="confirmation" type="password" required autocomplete="new-password" maxlength="256"></label>
          ${check('copy','Copy my current guest workspace into this profile. The guest copy will remain accessible.') }`:''}
        ${check('remember','Remember me for 30 days on this device. Anyone using this browser could open my work.')}
        ${create?check('agree',`I agree to the ${terms} and have read ${privacy}.`,'required'):''}
        ${submit(create?'Create profile':'Sign in')}
      </form>
      <p>Clearing site data deletes local profiles. Export a backup to move your work. ${privacy}</p>`,
      async (data,form)=>{
        if (create && data.get('confirmation') !== data.get('passphrase')) throw Error('The passphrases do not match.');
        form.querySelector('[type=submit]').textContent = create ? 'Creating…':'Unlocking…';
        try {
          await emu.save();
          const remembered = await storage.signIn(data.get('profile'), data.get('passphrase'), {
            create,remember:data.has('remember'),work:data.has('copy') ? emu.work : null,
          });
          try { await emu.loadProfile(); }
          catch {
            await storage.signOut();
            await emu.loadProfile();
            throw Error('Could not open this profile. Saved work has been left in place.');
          }
          close();
          notice(remembered ? 'Signed in as ' + storage.profile.name + '.' : 'Signed in for this page. Browser cookies are disabled.');
        } finally {
          form.querySelector('[type=submit]').textContent = create ? 'Create profile' : 'Sign in';
        }
      });
  }

  storagePanel() {
    const {storage,emu} = this;
    if (!storage.available) return this.profile();
    const signed = storage.signedIn;
    dialog('Storage & backups',`
      <div class="panel"><strong>${escape(storage.profile.name)} · This browser</strong>
      <p>${emu.work.documents.length-1} documents plus Scratchpad${emu.kit?' · '+emu.kit.size/MiB+' MiB flash':''}</p>
      <p>${signed?'Your profile is encrypted on this device.':'Guest data can be opened by anyone using this browser.'}</p></div>
      <p>${backupText}</p>
      <div class="row">${btn('export',icon('download')+'Export')}${btn('restore',icon('upload')+'Restore')}</div>
      ${emu.kit ? row('flash-export','download','Export personal flash','Keep your original boot ROM with the backup.') : ''}
      ${row('persist','lock','Keep local data','Ask this browser to protect saves from automatic cleanup.')}
      ${btn('forget','Clear preferences and remembered sign-in','link')}
      <hr class="rule">
      ${btn('erase', signed?'Delete this profile':'Clear guest data','link delete')}
      <p>${privacy}</p>`);
  }
  erase() {
    const {storage,emu} = this;
    const label = storage.signedIn?'Delete this profile':'Clear guest data';
    confirm(label + '?',`Permanently remove all built-in documents, history, settings and any saved firmware for <strong>${escape(storage.profile.name)}</strong> from this browser. Other profiles are unaffected. Export anything you need first.`,
      label,async()=>{
        await emu.flush();
        await storage.erase();
        layout(false);
        await emu.loadProfile();
        notice('Local data cleared.');
      },'danger');
  }
  analysis(initial) {
    const calc = this.emu.calc;
    const g = calc.doc.graph;
    const curves = g.functions.map((fn,i)=>fn?i:-1).filter(i=>i>=0);
    if (!curves.length) throw Error('Enter a function and press Enter to plot it first.');
    const primary = curves.includes(g.index) ? g.index : curves[0];
    const pick = selected => curves.map(i=>`<option value="${i}" ${selected===i?'selected':''}>f${i+1}(x) = ${escape(pretty(g.functions[i]))}</option>`).join('');
    const numeric = v => Number(v.toPrecision(12));
    dialog('Analyze Graph',`<form data-panel="analysis" class="panel-form">
      <label>Calculation<select name="kind">${Object.entries(tools).map(([kind,label])=>
        `<option value="${kind}" ${kind==='intersection' && curves.length===1?'disabled':''}>${label}</option>`).join('')}</select></label>
      <label>Function<select name="curve">${pick(primary)}</select></label>
      <label hidden>Second function<select name="other">${pick(curves.find(i=>i!==primary))}</select></label>
      <div class="row bounds">
        <label><span id="lower-label">Lower bound</span><input name="from" type="number" step="any" required value="${numeric(coord(g,0))}"></label>
        <label>Upper bound<input name="to" type="number" step="any" required value="${numeric(coord(g,320))}"></label>
      </div>
      <div class="row">${btn('cancel','Cancel')}${submit('Calculate')}</div>
      <p id="analysis-tip"></p>
    </form>`,async(data,form)=>{
      const params = Object.fromEntries(data);
      const caption = form.querySelector('[type=submit]');
      caption.textContent = 'Calculating…';
      try {
        const result = await analyze(calc.request,{...calc.doc,vars:calc.scope.vars},calc.settings,{
          kind:params.kind, curve:+params.curve, other:+params.other, from:+params.from, to:+params.to,
        });
        close();
        calc.mark(result);
      } finally { caption.textContent = 'Calculate'; }
    });
    const fields = $('dialog').querySelector('form').elements;
    const tips = {
      zero: 'Find a zero between these bounds. Use a smaller interval to isolate a specific zero.',
      min: 'Estimate the lowest point in the interval, including the endpoints.',
      max: 'Estimate the highest point in the interval, including the endpoints.',
      intersection: 'Choose a continuous interval around one crossing.',
      slope: 'Estimate the slope of the tangent at this x-coordinate.',
      area: 'Estimate the signed area under a continuous curve. Area below the x-axis counts as negative.',
    };
    fields.kind.onchange = () => {
      const kind = fields.kind.value;
      fields.other.parentElement.hidden = kind !== 'intersection';
      fields.to.parentElement.hidden = fields.to.disabled = kind === 'slope';
      if (kind === 'slope') fields.from.value = numeric(coord(g,calc.trace ?? 160));
      else if ($('lower-label').textContent === 'x-coordinate') fields.from.value = numeric(coord(g,0));
      $('lower-label').textContent = kind === 'slope' ? 'x-coordinate' : 'Lower bound';
      $('analysis-tip').textContent = tips[kind]+' Results are approximate.';
    };
    if (initial) fields.kind.value=initial;
    fields.kind.onchange();
  }
  settingsMenu() {
    const items=[
      ['help','Help…'],['settings','Document Settings…'],['device-settings','Handheld Setup…'],['status','Status…'],
      ['profile','Login…'],['storage','Storage & backups…'],['firmware','Calculator & firmware…'],['reset-settings','Restore Factory Defaults…'],
    ];
    dialog('Settings',`<div class="number-list" data-panel="settings-menu">${items.map(([cmd,label],i)=>
      `<button data-number="${i+1}" data-action="${cmd}"><span>${i+1}</span>${label}</button>`).join('')}</div>`);
  }
  deviceStatus() {
    const {emu}=this;
    const count=emu.work.documents.length-1;
    dialog('Handheld Status',`<div class="system-info">
      <p>Calculator &nbsp; ${escape($('model-label').textContent)}</p>
      <p>System &nbsp; ${escape($('mode').textContent)}</p>
      <p>Display &nbsp; 320 × 240</p>
      <p>Documents &nbsp; ${count}</p>
      <p>Login &nbsp; ${escape(emu.storage.profile.name)}</p>
      <p>Storage &nbsp; ${emu.storage.available?'This browser':'Temporary'}</p>
      </div><div class="row">${btn('storage','Storage','link')}${btn('firmware','Firmware','link')}${btn('cancel','OK','primary')}</div>`);
  }
  resetSettings() {
    const {emu}=this;
    return confirm('Restore Factory Defaults','Reset display and calculation preferences for new documents, Scratchpad and the current document? Your work will remain saved.','Restore',()=>{
      const defaults=blankWorkspace().settings;
      Object.assign(emu.work.settings,defaults);
      if (emu.work.active) emu.calc.book.settings=newBook('',defaults).settings;
      emu.applyDevice(); emu.changed();
      if (!emu.personal && emu.on) emu.calc.render();
    });
  }
  deviceSetup() {
    const {emu}=this;
    const device=emu.work.settings;
    dialog('Handheld Setup',`<form class="panel-form" data-panel="device">
      <label>Faceplate<select name="face">
        <option value="white" ${device.white?'selected':''}>White &amp; blue</option>
        <option value="dark" ${device.white?'':'selected'}>Charcoal &amp; blue</option></select></label>
      <label>Brightness<select name="brightness">${Array.from({length:9},(_,i)=>40+10*i).map(n=>`<option value="${n}" ${n===device.brightness?'selected':''}>${n}%</option>`).join('')}</select></label>
      ${check('sound','Key click',device.sound?'checked':'')}
      <div class="row">${btn('status','Status','link')}${btn('firmware','Firmware','link')}${submit('OK')}${btn('cancel','Cancel')}</div>
      </form>`,data=>{
        Object.assign(device,{white:data.get('face')==='white',sound:data.has('sound'),brightness:+data.get('brightness')});
        emu.applyDevice(); emu.changed(); close();
      });
  }
  settings() {
    const s = this.emu.calc.settings;
    if (this.emu.personal) return this.deviceSetup();
    const digitOptions=Array.from({length:Math.max(12,s.digits)},(_,i)=>[i+1,'Float '+(i+1)]);
    digitOptions.unshift([0,'Float']);
    for (let i=0;i<=12;i++) digitOptions.push(['fix'+i,'Fix '+i]);
    const selected=s.fixed==null?s.digits:'fix'+s.fixed;
    dialog('Document Settings',`<form data-panel="settings" class="panel-form">
      <label>Display Digits<select name="digits">${digitOptions.map(([value,label])=>
        `<option value="${value}" ${selected===value?'selected':''}>${label}</option>`).join('')}</select></label>
      <label>Angle<select name="degrees">
        <option value="rad" ${s.degrees||s.gradians?'':'selected'}>Radian</option>
        <option value="deg" ${s.degrees?'selected':''}>Degree</option>
        <option value="grad" ${s.gradians?'selected':''}>Gradian</option></select></label>
      <label>Exponential Format<select name="exponent">
        ${['Normal','Scientific','Engineering'].map(label=>`<option value="${label.toLowerCase()}" ${s.exponent===label.toLowerCase()?'selected':''}>${label}</option>`).join('')}</select></label>
      <label>Calculation Mode<select name="mode">
        <option value="auto" ${s.mode==='auto'?'selected':''}>Auto</option>
        <option value="approximate" ${s.mode==='approximate'?'selected':''}>Approximate</option></select></label>
      ${this.emu.work.active?check('default','Make default for new documents'):''}
      <div class="row">${btn('storage','Storage','link')}${btn('device-settings','Setup','link')}${submit('OK')}${btn('cancel','Cancel')}</div>
      </form>`,
      data=>{
        const digits=data.get('digits'), fixed=digits.startsWith('fix');
        Object.assign(s,{degrees:data.get('degrees')==='deg',gradians:data.get('degrees')==='grad',
          mode:data.get('mode'),digits:fixed?12:+digits,fixed:fixed?+digits.slice(3):null,exponent:data.get('exponent')});
        if (data.has('default')) Object.assign(this.emu.work.settings,s);
        this.emu.calc.marker = null;
        this.emu.changed();
        if (this.emu.on && !this.emu.personal) this.emu.calc.render();
        close();
      });
  }
  firmware() {
    const {personal,on,kit} = this.emu;
    dialog('Calculator & firmware',`
      ${row('builtin','home','Built-in calculator','Calculate and graph without any TI files.',on&&!personal)}
      ${kit?row('resume','save','Saved TI-Nspire '+modelName(kit.product),kit.size/MiB+' MiB · Resume this browser’s saved calculator',on&&personal):''}
      ${kit?`<div class="row">${btn('cold','Cold boot')}${btn('flash-export','Export flash')}</div>`:''}
      ${row('setup','upload',kit?'Replace firmware':'Use my firmware','Choose a matching Boot1 ROM and prepared flash.')}
      ${row('os-update','upload','CX II OS update','Check an update, prepare flash or send it to the calculator.')}
      ${kit?.backup?row('restore-flash','save','Restore previous flash',new Date(kit.backup).toLocaleString()):''}
      ${kit ? btn('remove-kit','Remove saved firmware','link delete') : ''}
      <p>The built-in calculator uses original ARM software. A compatible TI OS is required for .tns documents. All firmware stays in your browser.</p>
      <p>${terms} · ${privacy}</p>`);
  }
  update() {
    dialog('CX II OS update',`<form>
      <label>Original TI update<input id="os-update" name="update" type="file" accept=".tco2,.tcc2,.tct2" required></label>
      <p>Select .tco2 for CX II, .tcc2 for CX II CAS or .tct2 for CX II-T. The file stays on this device.</p>
      <div class="row">${btn('firmware','Back')}${submit('Check file')}</div></form>`,
      async data=>{
        const file=data.get('update');
        const update=await readUpdate(file);
        this.updateOptions(file,update);
      });
  }
  updateOptions(file,{family,version,base,ext,bootloader,installer}) {
    const {emu}=this;
    const model=modelName(family<<4);
    const matching=emu.on && emu.personal && emu.kit?.product>>4===family;
    const host=dialog('TI-Nspire '+model,`<p><strong>OS ${version} · .${ext}</strong><br>Minimum version in file ${base}</p>
      ${matching ? '<button type="button" class="primary" id="send-os">Send original update</button>':
        `<p>Start matching ${model} firmware to send this update.</p>`}
      ${bootloader && installer ? '<button type="button" class="secondary" id="prepare">Prepare new flash…</button>':''}
      <p>Package structure and checksums match. The calculator checks authenticity. A separate Boot1 ROM is required.</p>
      ${btn('os-update','Choose another file','link')}`);
    const prepare=host.querySelector('#prepare'), send=host.querySelector('#send-os');
    if (prepare) prepare.onclick=()=>this.prepare(file,model);
    if (send) send.onclick=()=>dialog('Send OS '+version+'?',`<form>
      <p>Send the original file to the running ${model} when it is ready for an update. Leave this tab open through installation.</p>
      <p>Firebird saves a recovery copy of the current flash first.${emu.kit.backup?' This replaces the previous recovery copy.':''}</p>
      ${check('agree',`I have permission to use this file and agree to the ${terms}.`,'required')}
      <div class="row">${btn('cancel','Cancel')}${submit('Send update')}</div></form>`,async()=>{
        await this.transfer(file,true);
      });
  }
  prepare(file,model) {
    if (!this.storage.available) return this.profile();
    dialog('Prepare '+model+' flash',`<form>
      <label>Manufacturer image<input type="file" name="manuf" id="manuf" required></label>
      <label>Diagnostics (optional)<input type="file" name="diags" id="diags"></label>
      <p>Use matching images from your calculator. Firebird uses the original bootloader and installer. Select Boot1 on the next screen, then send the update when the calculator asks.</p>
      ${check('agree',`I have permission to use these files and agree to the ${terms}.`,'required')}
      <div class="row">${btn('cancel','Cancel')}${submit('Prepare flash')}</div></form>`,
      async (data,form)=>{
        const worker=new Machine(()=>{});
        const submit=form.querySelector('[type=submit]');
        submit.textContent='Preparing…';
        try {
          const {flash}=await worker.run('prepare',{file,manuf:data.get('manuf'),diags:data.get('diags')});
          this.setup(new File([flash],'Firebird-'+model.replaceAll(' ','-')+'.img'));
        } finally { worker.close(); submit.textContent='Prepare flash'; }
      });
  }
  setup(prepared) {
    const {emu} = this;
    if (!this.storage.available) return this.profile();
    dialog('Use my firmware',`
      <p>${prepared?'Flash prepared. Choose the matching Boot1. Use CX II OS update again to send the original file when prompted.':'Choose files from a compatible Firebird setup. An OS update alone cannot start a calculator.'}</p>
      <form>
        <label>Boot1 ROM<input type="file" name="boot1" id="boot1" required></label>
        <label>Prepared flash image<input type="file" name="flash" id="flash" required></label>
        <p>Use a nonempty Boot1 ROM up to 512 KiB and a matching 33 or 132 MiB flash. Boot can take several minutes.</p>
        ${check('agree',`I have permission to use these files and agree to the ${terms}.`,'required')}
        ${emu.kit ? check('replace','Replace my saved firmware and its documents. I have a backup.','required'):''}
        ${submit('Start calculator')}
      </form>
      ${!prepared ? btn('os-update','Prepare flash from a CX II update','link'):''}
      ${!emu.kit && !prepared ? btn('legacy','Look for a previous Firebird save','link'):''}
      <p>Files are read on this device. ${privacy}</p>`,async(data,form)=>{
        const pair = [data.get('boot1'),data.get('flash')];
        validatePair(...pair);
        const button = form.querySelector('[type=submit]');
        button.textContent = 'Starting…';
        try {
          await emu.start('files',pair);
          close();
          notice('Firebird started. Wait for the calculator’s home screen.');
        } finally { button.textContent = 'Start calculator'; }
      });
    if (prepared) {
      const items=new DataTransfer();
      items.items.add(prepared);
      $('flash').files=items.files;
    }
  }
  async migrate() {
    const files = await legacyKit();
    if (!files) throw Error('No previous Firebird setup found on this website and browser.');
    validatePair(...files);
    for (const [i,id] of ['boot1','flash'].entries()) {
      const input = $(id);
      if (!input) return;
      const items = new DataTransfer();
      items.items.add(files[i]);
      input.files = items.files;
    }
    notice('Previous images selected.');
  }
  async flashExport() {
    if (this.emu.personal && this.emu.on) await this.emu.save();
    const image = await this.storage.get('flash');
    if (!image) throw Error('No flash image saved.');
    download(image,'flash.img');
  }
  async removeKit() {
    const emu = this.emu;
    confirm('Remove firmware?', 'Delete the saved Boot1 ROM, flash, session and all files inside this calculator. Your built-in workspace will stay intact.', 'Remove firmware',
      async()=>{
        if (emu.personal) await emu.start('builtin');
        await this.storage.save({kit:null,rom:null,flash:null,snapshot:null,recovery:null,mode:'builtin'});
        emu.kit = null;
        notice('Personal firmware removed.');
      },'danger');
  }
  personalDocuments() {
    dialog('Calculator documents',`
      <p>Wait for the TI home screen. Send a compatible file, then open it in <strong>My Documents</strong>. Support depends on the calculator OS and model.</p>
      ${btn('import',icon('upload')+'Import .tns','primary')}
      ${btn('os-update','CX II OS update')}
      ${btn('flash-export',icon('download')+'Export flash')}
      <p>Imported documents live inside the saved flash image. Back it up before replacing or removing your firmware.</p>
      <hr class="rule">${row('builtin','home','Return to built-in calculator')}`);
  }
  documents(recent=false) {
    const {emu} = this;
    if (emu.personal && emu.on) return this.personalDocuments();
    const entries = emu.work.documents.map((doc,i)=>({doc,i}));
    if (recent) entries.sort((a,b)=>b.doc.modified-a.doc.modified);
    dialog(recent?'Recent documents':'Documents',`
      <div class="row">${btn('new',icon('plus')+'New document','primary')}${btn('copy','Save a copy')}</div>
      <div class="stack">${entries.map(({doc,i})=>`<div class="row compact">
        ${row('open:'+i,i?'folder':'home',doc.title,i?new Date(doc.modified).toLocaleDateString():'Built-in workspace',i===emu.work.active)}
        ${i ? `<button class="icon-button" aria-label="Delete ${escape(doc.title)}" data-action="delete:${i}">${icon('trash')}</button>` : ''}
      </div>`).join('')}</div>
      ${emu.work.active?btn('rename','Rename current document','link'):''}
      <hr class="rule">
      ${row('storage','save','Storage & backups')}
      ${row('firmware','upload','Import .tns with personal firmware')}`);
  }
  editDocument(kind) {
    const {emu} = this;
    const {documents,active} = emu.work;
    const copy = kind === 'copy' || (kind === 'rename' && active === 0);
    const rename = !copy && (kind === 'rename' || kind === 'name-draft');
    const title = kind==='name-draft'?'Save As…':rename?'Rename document':copy?'Save a copy':'New document';
    const base = rename ? documents[active].title : copy ? (documents[active].title+' copy').slice(0,42) : 'Document '+documents.length;
    dialog(title,`<form>
      <label>Document name<input name="title" required value="${escape(base)}" maxlength="42" autofocus></label>
      <p>Calculations, functions, variables and notes are saved together on this browser.</p>
      ${submit(kind==='name-draft'?'Save':rename?'Rename':copy?'Save copy':'Create document')}
    </form>`,data=>{
      const title = data.get('title').trim();
      if (!title) throw Error('Enter a name.');
      if (!rename && documents.length >= 51) throw Error('The workspace is full. Remove an old document first.');
      if (rename) { documents[active].title=title; delete documents[active].draft; }
      else {
        const doc = copy && active ? structuredClone(documents[active]) :
          newBook(title,emu.calc.settings,copy?documents[active]:null);
        doc.title = title;
        delete doc.draft;
        documents.push(doc);
        emu.work.active = documents.length-1;
      }
      close();
      emu.calc.documents.open();
    });
    $('dialog').querySelector('input').select();
  }
  deleteDocument(i) {
    const {emu} = this;
    if (!i || !emu.work.documents[i]) return;
    confirm('Delete document?', `Permanently delete <strong>${escape(emu.work.documents[i].title)}</strong> and all its pages from this profile?`,'Delete',()=>{
      emu.work.documents.splice(i,1);
      if (emu.work.active === i) emu.work.active = 0;
      else if (emu.work.active > i) --emu.work.active;
      if (emu.work.current===i) emu.work.current=emu.work.active || Math.max(0,emu.work.documents.length-1);
      else if (emu.work.current>i) --emu.work.current;
      emu.calc.show('home');
    },'danger');
  }
  clearHistory() {
    confirm('Clear history?', 'Remove the calculations on this sheet. Stored variables will stay in place.', 'Clear history',()=>{
      this.emu.calc.doc.history = [];
      this.emu.calc.show('calculate');
    },'danger');
  }
  export() {
    download(JSON.stringify(this.emu.work), 'Firebird-workspace.json', 'application/json');
  }
  help() {
    dialog('Using Firebird',`
      <div class="stack">
        <div><h3>Calculate</h3><p>Press A from Home, or start typing. Try <strong>2(3+4)</strong> and Enter. Press ↑ to reuse a calculation. Store a value with <strong>a:=3</strong>, then enter <strong>2a</strong>.</p></div>
        <div><h3>Exact fractions</h3><p>In Auto, enter <strong>1/2+1/3</strong> for 5/6. Ctrl+Enter approximates once. Ctrl+÷ builds a fraction. Tab moves to its next field. Choose Home → Settings → 2 to change modes.</p></div>
        <div><h3>Documents</h3><p>Home → New opens an application picker. Ctrl+S names a draft. Use doc → 4 to insert a page or problem and doc → 5 → 2 for layouts. Ctrl+Up opens Page Sorter. Ctrl+Tab changes panes.</p></div>
        <div><h3>Graph</h3><p>Press B from Home. Enter <strong>sin(x)</strong>, then Enter. Tap a curve label to edit it, or the graph to trace. Tab adds a function, Ctrl+G toggles entry and Ctrl+T shows a table.</p></div>
        <div><h3>Analyze a curve</h3><p>Use <strong>menu → 6</strong>, then move with the arrows and Enter to set bounds. The small graph icon also lets you enter bounds to estimate a zero, extremum, intersection, derivative or integral. Use a continuous interval and verify results. Esc clears the marker.</p></div>
        <div><h3>Lists &amp; Spreadsheet</h3><p>Tap the grid tile on Home. Enter numbers in A1 and A2. In B1, try <strong>=sum(A1:A2)</strong>. Tap the cell name to edit, Enter to save, or Esc to discard an edit. Menu opens column statistics and CSV export.</p></div>
        <div><h3>Use the keys</h3><p>Press ctrl once, then the key under a blue label. For √, press ctrl then x². Use the touchpad arrows and center key to select menu items.</p></div>
        <div><h3>Open TI documents</h3><p>In the model menu, choose your own compatible firmware. After it boots, use Documents to send a .tns file. The built-in software supports numeric math and graphing, without TI OS or symbolic CAS.</p></div>
      </div>
      ${row('shortcuts','keyboard','Keyboard shortcuts')}
      ${row('storage','save','Storage & backups')}
      <p>Independent software powered by Firebird. ${terms} · ${privacy}</p>`);
  }
  shortcuts() {
    const items = [['Calculate / Graph','A','B'],['Evaluate or select','Enter'],['Close menu or return home','Esc'],['Move or recall history','←','↑','↓','→'],['Home / On','F1'],['Scratchpad','F2'],['Documents','F3'],['Menu','F4'],['Catalog / Variables','F5','F6'],['Save','Ctrl / ⌘','S'],['Fraction','Ctrl','/'],['Approximate','Ctrl','Enter'],['New page','Ctrl','I'],['Page Sorter','Ctrl','↑'],['Change page','Ctrl','← →'],['Next pane','Ctrl','Tab'],['Graph entry','Ctrl','G'],['Split table','Ctrl','T'],['Clear input','Ctrl','Backspace'],['Undo typing','Ctrl / ⌘','Z'],['Power or square root','^','sqrt(']];
    dialog('Keyboard shortcuts',`<div class="shortcut-list">${items.map(([label,...keys])=>`<div><span>${label}</span><span>${keys.map(key=>`<kbd>${key}</kbd>`).join(' ')}</span></div>`).join('')}</div>
      <p>Type expressions directly or paste them into the built-in calculator. On some keyboards, hold Fn to use the function keys.</p>${btn('help','Open help','link')}`);
  }
}
export { confirm };
