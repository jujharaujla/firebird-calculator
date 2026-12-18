import { $, icon, layout, escape, dialog, close, notice, download, showError } from './ui.js';
import { legacyKit } from './storage.js';
import { modelName } from './emulator.js';
import { validatePair, validateDocument, MiB } from './engine.js';
import { newSheet, restore, pretty } from './workspace.js';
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
        dialog('Import document',`<p>${escape(file.name)}</p><p id="transfer-status">Waiting for the calculator…</p>${btn('cancel-import','Cancel transfer')}`);
        await emu.sendDocument(file);
        if ($('transfer-status')) close();
      } catch (error) { showError(error); }
    });
    $('backup').addEventListener('change',async event=>{
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      try {
        if (file.size > 24*MiB) throw Error('This backup is too large.');
        const work = restore(JSON.parse(await file.text()));
        confirm('Restore workspace?',`This replaces the built-in workspace for ${escape(this.storage.profile.name)} with ${work.documents.length} saved sheet(s). Your firmware stays in place.`,
          'Restore', async()=>{
            await emu.flush();
            if (this.storage.available) await this.storage.save({workspace:work});
            emu.useWork(work);
            notice('Workspace restored.');
          });
      } catch { showError(Error('Choose a valid Firebird workspace backup.')); }
    });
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
  analysis() {
    const calc = this.emu.calc;
    const g = calc.doc.graph;
    const curves = g.functions.map((fn,i)=>fn?i:-1).filter(i=>i>=0);
    if (!curves.length) throw Error('Enter a function and press Enter to plot it first.');
    const primary = curves.includes(g.index) ? g.index : curves[0];
    const pick = selected => curves.map(i=>`<option value="${i}" ${selected===i?'selected':''}>f${i+1}(x) = ${escape(pretty(g.functions[i]))}</option>`).join('');
    const numeric = v => Number(v.toPrecision(12));
    dialog('Analyze graph',`<form>
      <label>Calculation<select name="kind">${Object.entries(tools).map(([kind,label])=>
        `<option value="${kind}" ${kind==='intersection' && curves.length===1?'disabled':''}>${label}</option>`).join('')}</select></label>
      <label>Function<select name="curve">${pick(primary)}</select></label>
      <label hidden>Second function<select name="other">${pick(curves.find(i=>i!==primary))}</select></label>
      <div class="row bounds">
        <label><span id="lower-label">Lower bound</span><input name="from" type="number" step="any" required value="${numeric(coord(g,0))}"></label>
        <label>Upper bound<input name="to" type="number" step="any" required value="${numeric(coord(g,320))}"></label>
      </div>
      <p id="analysis-tip"></p>
      ${submit('Calculate')}
    </form>`,async(data,form)=>{
      const params = Object.fromEntries(data);
      const caption = form.querySelector('[type=submit]');
      caption.textContent = 'Calculating…';
      try {
        const result = await analyze(calc.request,calc.doc,calc.work.settings,{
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
    fields.kind.onchange();
  }
  settings() {
    const {settings:s} = this.emu.work;
    dialog('Settings',`<form>
      <label>Angle mode<select name="degrees">
        <option value="rad" ${s.degrees?'':'selected'}>Radians</option>
        <option value="deg" ${s.degrees?'selected':''}>Degrees</option></select></label>
      <label>Significant digits<select name="digits">${[6,8,10,12,14].map(n=>
        `<option ${s.digits===n?'selected':''}>${n}</option>`).join('')}</select></label>
      <label>Faceplate<select name="face">
        <option value="dark" ${s.white?'':'selected'}>Charcoal &amp; blue</option>
        <option value="white" ${s.white?'selected':''}>White &amp; blue</option></select></label>
      ${check('sound','Play a soft click on each keypress',s.sound?'checked':'')}
      ${this.emu.personal ? '<p>Angle mode and digits apply to the built-in calculator. Personal firmware uses its own calculation settings.</p>' : ''}
      ${submit('Apply settings')}</form>
      <hr class="rule">
      ${row('storage','save','Storage & backups')}
      ${row('firmware','folder','Calculator & firmware')}
      <p>${terms} · ${privacy} · <a href="./licenses.html" target="_blank" rel="noopener">Source</a></p>`,
      data=>{
        Object.assign(s,{degrees:data.get('degrees')==='deg',digits:+data.get('digits'),white:data.get('face')==='white',sound:data.has('sound')});
        document.body.classList.toggle('white',s.white);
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
      ${kit ? btn('remove-kit','Remove saved firmware','link delete') : ''}
      <p>The built-in calculator uses original ARM software. A compatible TI OS is required for .tns documents. All firmware stays in your browser.</p>
      <p>${terms} · ${privacy}</p>`);
  }
  setup() {
    const {emu} = this;
    if (!this.storage.available) return this.profile();
    dialog('Use my firmware',`
      <p>Choose files from a compatible Firebird setup. A TI OS update (.tco or .tco2) alone cannot start a calculator.</p>
      <form>
        <label>Boot1 ROM<input type="file" name="boot1" id="boot1" required></label>
        <label>Prepared flash image<input type="file" name="flash" id="flash" required></label>
        <p>Use a nonempty Boot1 ROM up to 512 KiB and a matching 33 or 132 MiB flash. Boot can take several minutes.</p>
        ${check('agree',`I have permission to use these files and agree to the ${terms}.`,'required')}
        ${emu.kit ? check('replace','Replace my saved firmware and its documents. I have a backup.','required'):''}
        ${submit('Start calculator')}
      </form>
      ${!emu.kit ? btn('legacy','Look for a previous Firebird save','link'):''}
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
        await this.storage.save({kit:null,rom:null,flash:null,snapshot:null,mode:'builtin'});
        emu.kit = null;
        notice('Personal firmware removed.');
      },'danger');
  }
  personalDocuments() {
    dialog('Calculator documents',`
      <p>Wait for the TI home screen. Send a compatible file, then open it in <strong>My Documents</strong>. Support depends on the calculator OS and model.</p>
      ${btn('import',icon('upload')+'Import .tns','primary')}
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
    const rename = !copy && kind === 'rename';
    const title = rename?'Rename document':copy?'Save a copy':'New document';
    const base = rename ? documents[active].title : copy ? (documents[active].title+' copy').slice(0,42) : 'Document '+documents.length;
    dialog(title,`<form>
      <label>Document name<input name="title" required value="${escape(base)}" maxlength="42" autofocus></label>
      <p>Calculations, functions, variables and notes are saved together on this browser.</p>
      ${submit(rename?'Rename':copy?'Save copy':'Create document')}
    </form>`,data=>{
      const title = data.get('title').trim();
      if (!title) throw Error('Enter a name.');
      if (!rename && documents.length >= 51) throw Error('The workspace is full. Remove an old document first.');
      if (rename) documents[active].title = title;
      else {
        const doc = copy ? structuredClone(documents[active]) : newSheet(title);
        doc.title = title;
        documents.push(doc);
        emu.work.active = documents.length-1;
      }
      close();
      emu.calc.show(emu.calc.doc.last);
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
        <div><h3>Graph</h3><p>Press B from Home. Enter <strong>sin(x)</strong>, then Enter. Tap the graph to trace. Tap f1(x) to add another function, or the grid to see values.</p></div>
        <div><h3>Analyze a curve</h3><p>Choose <strong>Analyze</strong> to estimate a zero, extremum, intersection, derivative or integral. Use a continuous interval and verify results. Esc clears the marker.</p></div>
        <div><h3>Use the keys</h3><p>Press ctrl once, then the key under a blue label. For √, press ctrl then x². Use the touchpad arrows and center key to select menu items.</p></div>
        <div><h3>Open TI documents</h3><p>In the model menu, choose your own compatible firmware. After it boots, use Documents to send a .tns file. The built-in software supports numeric math and graphing, without TI OS or symbolic CAS.</p></div>
      </div>
      ${row('shortcuts','keyboard','Keyboard shortcuts')}
      ${row('storage','save','Storage & backups')}
      <p>Independent software powered by Firebird. ${terms} · ${privacy}</p>`);
  }
  shortcuts() {
    const items = [['Calculate / Graph','A','B'],['Evaluate or select','Enter'],['Close menu or return home','Esc'],['Move or recall history','←','↑','↓','→'],['Home / On','F1'],['Scratchpad','F2'],['Documents','F3'],['Menu','F4'],['Catalog / Variables','F5','F6'],['Save','Ctrl / ⌘','S'],['Clear input','Ctrl','Backspace'],['Power or square root','^','sqrt(']];
    dialog('Keyboard shortcuts',`<div class="shortcut-list">${items.map(([label,...keys])=>`<div><span>${label}</span><span>${keys.map(key=>`<kbd>${key}</kbd>`).join(' ')}</span></div>`).join('')}</div>
      <p>Type expressions directly or paste them into the built-in calculator. On some keyboards, hold Fn to use the function keys.</p>${btn('help','Open help','link')}`);
  }
}
export { confirm };
