import { $, icon, layout, escape, dialog, close, notice, download, showError } from './ui.js';
import { legacyKit } from './storage.js';
import { modelName } from './emulator.js';
import { Machine } from './machine.js';
import { readUpdate } from './updates.js';
import { matchUpdate, releaseNumber, families } from './versions.js';
import { primary, newSystemId } from './systems.js';
import { bootOptions, catalogue, identityFields, readIdentity, progressText } from './boot-options.js';
import { importArtwork } from './resources.js';
import { importMac } from './desktop.js';
import { macPackage } from './mac-package.js';
import { prepareArtwork, useArtwork, artworkLabel, artworkStatus, hasSkin, usingSkin, toggleSkin, hasMacSkin, macTheme } from './artwork.js';
import { validatePair, validateDocument, MiB } from './engine.js';
import { blankWorkspace, newBook, restore, pretty } from './workspace.js';
import { browse, saveAs } from './library.js';
import { addCopies } from './recovery.js';
import { analyze, tools } from './analysis.js';
import { coord } from './plot.js';

const terms = '<a target="_blank" rel="noopener" href="./terms.html">Terms &amp; Conditions</a>';
const privacy = '<a target="_blank" rel="noopener" href="./privacy.html">Privacy &amp; cookies</a>';
const check = (name,label,attrs='') => `<label class="check"><input type="checkbox" name="${name}" ${attrs}><span>${label}</span></label>`;
const submit = (name,kind='primary') => `<button type="submit" class="${kind}">${name}</button>`;
const themeField=(selected=1)=>`<label>Theme<select name="theme">${['Original','Light','Outline'].map(
  (name,i)=>`<option value="${i}" ${selected===i?'selected':''}>${name}</option>`).join('')}</select></label>`;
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
        const copies=event.target.dataset.mode==='add-copies';
        const work = restore(JSON.parse(await file.text()));
        if (copies) return confirm('Add as copies?',
          'Add this backup to '+escape(this.storage.profile.name)+'. Scratchpad becomes a new document. Existing work, settings and firmware stay in place.',
          'Add copies',async()=>{
            await emu.flush();
            const combined=addCopies(emu.work,work);
            await this.storage.save({workspace:combined});
            emu.useWork(combined);
            notice('Copies saved in My Documents.');
          });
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

  recoverGuest() {
    return confirm('Save to Guest?',
      'Anyone using this browser can open Guest. This tab’s work will be added as new documents. Existing documents and Scratchpad stay in place.',
      'Save copies',async()=>{
        await this.emu.recoverGuest();
        notice('Saved in Guest. Open My Documents for copies.');
      });
  }

  profile(create = false) {
    const {storage,emu} = this;
    if (!storage.available) return dialog(emu.temporary?'Temporary session':'Storage disconnected',
      `<p>${emu.temporary?'Close the other calculator tab or allow site storage, then save to Guest.':'Export your work before leaving this tab.'}</p>
       <p>Export downloads a private, unencrypted copy of your built-in workspace. Firmware is excluded.</p>
       <div class="row">${btn('export','Export workspace')}${emu.temporary?btn('recover-guest','Save to Guest…','primary'):''}</div>`);
    if (storage.signedIn) {
      return dialog('Local profile',`<div class="panel"><h3>${escape(storage.profile.name)}</h3>
        <p>${storage.remembered ? 'This browser will remember you for up to 30 days.' : 'Sign in again after closing or reloading this page.'}</p></div>
        ${row('storage','save','Storage & backups','Export, restore or delete local work')}
        ${row('boot-options','power','Boot options','Choose the calculator that opens at sign-in.')}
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
          if (emu.startup==='ask') return bootOptions(this);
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
      <p>${emu.work.documents.length-1} documents plus Scratchpad${emu.kits.size?' · '+emu.kits.size+' saved '+(emu.kits.size===1?'calculator':'calculators'):''}</p>
      <p>${signed?'Your profile is encrypted on this device.':'Guest data can be opened by anyone using this browser.'}</p></div>
      <p>${backupText}</p>
      <div class="row">${btn('export',icon('download')+'Export')}${btn('restore',icon('upload')+'Restore')}</div>
      ${row('add-copies','plus','Import as copies','Keep your workspace and add a backup as new documents.')}
      ${emu.kits.size?row('boot-options','power','Saved calculators','Manage or export each flash separately.'):''}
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
    if (document.documentElement.classList.contains('update-ready')) items.push(['open-update','Calculator Update…']);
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
      ${artworkStatus()?`<p>Artwork &nbsp; ${artworkStatus()}</p>`:''}
      <p>Documents &nbsp; ${count}</p>
      <p>Login &nbsp; ${escape(emu.storage.profile.name)}</p>
      <p>Storage &nbsp; ${emu.storage.available?'This browser':'Temporary'}</p>
      </div><div class="row">${btn('storage','Storage','link')}${btn('firmware','Firmware','link')}<button class="primary" data-action="cancel" autofocus>OK</button></div>`);
  }
  resetSettings() {
    const {emu}=this;
    return confirm('Restore Factory Defaults','Reset display and calculation preferences for new documents, Scratchpad and the current document? Your work will remain saved.','Restore',async()=>{
      await toggleSkin(emu.storage,false);
      const defaults=blankWorkspace().settings;
      Object.assign(emu.work.settings,defaults);
      if (emu.work.active) emu.calc.book.settings=newBook('',defaults).settings;
      await emu.changed();
      emu.applyDevice();
      if (!emu.personal && emu.on) emu.calc.render();
    });
  }
  deviceSetup() {
    const {emu}=this;
    const device=emu.work.settings;
    dialog('Handheld Setup',`<form class="panel-form" data-panel="device">
      <label>Faceplate<select name="face">
        <option value="white" ${device.white && !device.firebird && !usingSkin()?'selected':''}>White &amp; blue</option>
        <option value="dark" ${!device.white && !device.firebird && !usingSkin()?'selected':''}>Charcoal &amp; blue</option>
        <option value="firebird" ${device.firebird?'selected':''}>Firebird for Mac</option>
        ${hasSkin()?`<option value="original" ${usingSkin()?'selected':''}>${artworkLabel()}</option>`:''}</select></label>
      ${hasMacSkin()?themeField(macTheme()):''}
      <label>Brightness<select name="brightness">${Array.from({length:9},(_,i)=>40+10*i).map(n=>`<option value="${n}" ${n===device.brightness?'selected':''}>${n}%</option>`).join('')}</select></label>
      <label>Pointer speed<select name="pointerSpeed">${[[.6,'Slow'],[1,'Normal'],[1.5,'Fast']].map(([n,label])=>`<option value="${n}" ${n===device.pointerSpeed?'selected':''}>${label}</option>`).join('')}</select></label>
      ${check('sound','Key click',device.sound?'checked':'')}
      <div class="row">${btn('status','Status','link')}${btn('firmware','Firmware','link')}${submit('OK')}${btn('cancel','Cancel')}</div>
      </form>`,async data=>{
        await toggleSkin(emu.storage,data.get('face')==='original',data.has('theme')?+data.get('theme'):undefined);
        const face=data.get('face');
        Object.assign(device,{white:['original','firebird'].includes(face)?device.white:face==='white',
          firebird:face==='firebird',sound:data.has('sound'),brightness:+data.get('brightness'),pointerSpeed:+data.get('pointerSpeed')});
        await emu.changed();
        emu.applyDevice();
        close();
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
        // Dismiss synchronously. While a modal is open the keyboard belongs
        // to it, so an encrypted write must not swallow the next expression.
        const written=this.emu.changed();
        close();
        if (this.emu.on && !this.emu.personal) this.emu.calc.render();
        return written;
      });
  }
  boot() { bootOptions(this); }
  versions() { catalogue(this); }
  firmware() {
    const {personal,on,kit} = this.emu;
    dialog('Calculator & firmware',`
      ${row('builtin','home','Built-in calculator','Calculate and graph without any TI files.',on&&!personal)}
      ${row('boot-options','power','Boot options','Switch calculators, choose OS versions or set startup.')}
      ${kit?row('resume','save',kit.name||'Saved TI-Nspire '+modelName(kit.product),kit.size/MiB+' MiB · Resume this browser’s saved calculator',on&&personal):''}
      ${kit?`<div class="row">${btn('cold','Cold boot')}${btn('flash-export','Export flash')}</div>`:''}
      ${kit?row('add-setup','folder','Add another calculator','Keep separate flash and documents.'):''}
      ${row('setup','upload',kit?'Replace firmware':'Use my firmware','Choose a matching Boot1 ROM and prepared flash.')}
      ${row('os-update','upload','CX II OS update','Use original artwork, prepare flash or send an update.')}
      ${row('mac-display','keyboard','Mac software','Use an original keypad, Catalog or OS update.')}
      ${row('device-settings','settings','Faceplate & display','CX II, Firebird for Mac or your original artwork.')}
      ${artworkLabel()?row('clear-artwork','trash','Remove display artwork',artworkLabel()+' · Return to the standard display.'):''}
      ${kit?.backup?row('restore-flash','save','Restore previous flash',new Date(kit.backup).toLocaleString()):''}
      ${kit ? btn('remove-kit','Remove saved firmware','link delete') : ''}
      <p>The built-in calculator uses original ARM software. A compatible TI OS is required for .tns documents. All firmware stays in your browser.</p>
      <p>${terms} · ${privacy}</p>`);
  }
  update(expected) {
    dialog('CX II OS update',`<form>
      ${expected?`<p>Choose ${families[expected.ext]} ${expected.version} (.${expected.ext})</p>`:btn('os-versions','Browse OS versions…','link')}
      <label>Original TI update<input id="os-update" name="update" type="file" accept="${expected?'.'+expected.ext:'.tco2,.tcc2,.tct2'}" required></label>
      <p>Select .tco2 for CX II, .tcc2 for CX II CAS or .tct2 for CX II-T. The file stays on this device.</p>
      <p>Version 6.4.0.74 also lets you use original display artwork without starting the OS.</p>
      <div class="row">${btn('firmware','Back')}${submit('Check file')}</div></form>`,
      async data=>{
        const file=data.get('update');
        const update=await readUpdate(file);
        this.updateOptions(file,update,await matchUpdate(update,expected));
      });
  }
  updateOptions(file,update,checkResult) {
    const {family,version,base,ext,bootloader,installer,resources,embedded}=update;
    const {emu}=this;
    const model=modelName(family<<4);
    const matching=emu.on && emu.personal && emu.kit?.product>>4===family;
    const host=dialog('TI-Nspire '+model,`<p><strong>OS ${releaseNumber(version)} · .${ext}</strong><br>Manifest ${version} · Minimum ${base}</p>
      ${checkResult?.match==null?'':`<p class="version-match">${checkResult.match?'Matches the TI-Planet file fingerprint.':'File differs from the TI-Planet copy. Verify its source before use.'}</p>`}
      ${resources && embedded ? '<button type="button" class="primary" id="artwork">Use display artwork…</button>':''}
      ${matching ? '<button type="button" class="primary" id="send-os">Send original update</button>':
        `<p>Start matching ${model} firmware to send this update.</p>`}
      ${bootloader && installer ? '<button type="button" class="secondary" id="prepare">Prepare new flash…</button>':''}
      <p>Package structure and checksums match. The calculator checks authenticity. Starting the OS requires a separate Boot1 ROM.</p>
      ${btn('os-update','Choose another file','link')}`);
    const prepare=host.querySelector('#prepare'), send=host.querySelector('#send-os');
    const artwork=host.querySelector('#artwork');
    if (artwork) artwork.onclick=()=>this.artwork(update);
    if (prepare) prepare.onclick=()=>this.prepare(file,model,releaseNumber(version));
    if (send) send.onclick=()=>dialog('Send OS '+version+'?',`<form>
      <p>Send the original file to the running ${model} when it is ready for an update. Leave this tab open through installation.</p>
      <p>Firebird saves a recovery copy of the current flash first.${emu.kit.backup?' This replaces the previous recovery copy.':''}</p>
      ${check('agree',`I have permission to use this file and agree to the ${terms}.`,'required')}
      <div class="row">${btn('cancel','Cancel')}${submit('Send update')}</div></form>`,async()=>{
        await this.transfer(file,true);
      });
  }
  macDisplay() {
    const body=dialog('Mac Software',`<form data-panel="mac-source" class="panel-form">
      <p>TI-Nspire CX Premium Teacher 6.4.0.74 for Mac</p>
      <label class="installer">Choose a .dmg or .pkg<input id="mac-installer" name="installer" type="file" accept=".dmg,.pkg" required></label>
      <label>Calculator<select name="family">
        <option value="29">CX II</option><option value="28">CX II CAS</option><option value="30">CX II-T</option></select></label>
      <label>Use<select name="mode">
        <option value="display">Keypad &amp; Catalog</option>
        <option value="update">Original OS update</option></select></label>
      <div class="row">${btn('mac-files','Installed files…','link')}${submit('Next')}</div>
    </form>`,async data=>this.macOptions(data.get('installer'),+data.get('family'),data.get('mode')==='update'));
    const field=body.querySelector('#mac-installer');
    body.querySelector('form').ondragover=e=>{e.preventDefault();};
    body.querySelector('form').ondrop=e=>{
      e.preventDefault();
      if (e.dataTransfer.files.length!==1) return showError(Error('Drop one disk image or installer.'));
      field.files=e.dataTransfer.files;
      field.focus();
    };
  }
  macOptions(file,family,os) {
    const model=modelName(family<<4);
    const body=dialog((os?'OS Update · ':'Mac Display · ')+model,`<form data-panel="mac-options" class="panel-form">
      ${os?'<p>Read the original update for this model. You will choose what to do with it next. No installation starts here.</p>':`
        ${themeField()}
        ${this.storage.available?check('remember','Save artwork with this profile','checked'):'<p>Temporary session</p>'}
        <p>The drawing, keys and Catalog change. The calculator engine stays the same.</p>`}
      <p>Read locally. No upload or installer launch.</p>
      ${check('agree',`I have permission to use these resources and agree to the ${terms}.`,'required')}
      <div class="row">${btn('mac-display','Back')}${submit(os?'Read update':'Apply')}</div>
      </form>`,async(data,form)=>{
        const progress=form.querySelector('[type=submit]');
        const back=form.querySelector('[data-action=mac-display]');
        const original=progress.textContent;
        const controller=new AbortController();
        back.dataset.stop='true';
        back.textContent='Cancel';
        back.onclick=e=>{
          e.stopPropagation();
          controller.abort();
          close();
        };
        const report=p=>{
          controller.signal.throwIfAborted();
          progress.textContent=p===100?'Checking…':'Reading '+p+'%';
        };
        report(0);
        try {
          const {update,jar,zip}=await macPackage(file,family,os,report);
          if (os) {
            const info=await readUpdate(update);
            if (!controller.signal.aborted) this.updateOptions(update,info);
          } else {
            const bytes=await importMac(jar,zip,+data.get('theme'));
            if (!controller.signal.aborted) await this.applyArtwork(bytes,data.has('remember'),controller.signal);
          }
        } catch(e) {
          if (!controller.signal.aborted) throw e;
        } finally {
          delete back.dataset.stop;
          back.disabled=false;
          back.onclick=null;
          back.textContent='Back';
          progress.textContent=original;
        }
      });
    body.querySelector('[type=submit]').setAttribute('aria-live','polite');
  }
  macFiles() {
    dialog('Mac Application Files',`<form data-panel="mac-display">
      <p>In Finder, choose Show Package Contents on your authorized TI-Nspire CX Premium Teacher 6.4.0.74 app. Open Contents.</p>
      <label>Java / docfw.jar<input id="mac-jar" name="jar" type="file" accept=".jar" required></label>
      <label>Resources / res / res.zip (optional)<input id="mac-res" name="resources" type="file" accept=".zip"></label>
      ${themeField()}
      <p>res.zip adds icons and the Catalog. Only the artwork and selected references are used. No Java code runs. The calculator engine stays the same.</p>
      ${this.storage.available?check('remember','Save artwork with this profile','checked'):'<p>Temporary session</p>'}
      ${check('agree',`I have permission to use these resources and agree to the ${terms}.`,'required')}
      <div class="row">${btn('mac-display','Back')}${submit('Apply')}</div></form>`,async data=>{
        const bytes=await importMac(data.get('jar'),data.get('resources'),+data.get('theme'));
        await this.applyArtwork(bytes,data.has('remember'));
      });
  }
  artwork(update) {
    const {storage}=this;
    const model=update.family===28?'CX CAS':'CX';
    dialog('Display Artwork',`<form data-panel="artwork">
      <label>Display<select name="appearance">
        <option value="case">Original ${model} skin and icons</option>
        <option value="icons">CX II shell with original icons</option>
      </select></label>
      <p>This changes the display. Your calculator engine stays the same.</p>
      ${check('catalog','Include the original Catalog and syntax help','checked')}
      ${storage.available?check('remember','Save artwork with this profile','checked'):'<p>Temporary session</p>'}
      ${check('agree',`I have permission to use these resources and agree to the ${terms}.`,'required')}
      <div class="row">${btn('cancel','Cancel')}${submit('Apply')}</div></form>`,async data=>{
        const bytes=await importArtwork(update,data.get('appearance')==='case',data.has('catalog'));
        await this.applyArtwork(bytes,data.has('remember'));
      });
  }
  async applyArtwork(bytes,remember,signal) {
    const {emu,storage}=this;
    const next=await prepareArtwork(bytes);
    if (signal?.aborted) return;
    const stop=$('dialog').querySelector('[data-stop]');
    if (stop) stop.disabled=true;
    next.temporary=!remember;
    if (storage.available && remember) await storage.save({artwork:bytes});
    emu.work.settings.firebird=false;
    await emu.changed();
    useArtwork(next);
    emu.applyDevice();
    if (emu.calc?.popup?.kind==='catalog') emu.calc.popup=null;
    close();
    if (emu.on && !emu.personal) emu.calc.render();
  }
  async clearArtwork() {
    if (this.storage.available) await this.storage.save({artwork:null});
    useArtwork(null);
    if (this.emu.calc?.popup?.kind==='catalog') this.emu.calc.popup=null;
    close();
    if (this.emu.on && !this.emu.personal) this.emu.calc.render();
  }
  prepare(file,model,version) {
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
          this.setup(new File([flash],'Firebird-'+model.replaceAll(' ','-')+'.img'),
            {id:this.emu.kits.size?newSystemId():primary,name:model+' setup',version});
        } finally { worker.close(); submit.textContent='Prepare flash'; }
      });
  }
  setup(prepared,target={}) {
    const {emu} = this;
    if (!this.storage.available) return this.profile();
    const replacing=!target.id&&emu.kit;
    dialog(replacing?'Replace firmware':'Add calculator',`
      <p>${prepared?'Flash prepared. Choose the matching Boot1. Use CX II OS update again to send the original file when prompted.':'Choose files from a compatible Firebird setup. An OS update alone cannot start a calculator.'}</p>
      <form data-panel="add-system">
        <label>Boot1 ROM<input type="file" name="boot1" id="boot1" required></label>
        <label>Prepared flash image<input type="file" name="flash" id="flash" required></label>
        <p>Boot1 up to 512 KiB · 33 or 132 MiB flash. Booting can take a few minutes.</p>
        <div class="panel-form">${identityFields(target)}</div>
        <p>Enter labels for these files. Firebird does not install Ndless.</p>
        ${check('agree',`I have permission to use these files and agree to the ${terms}.`,'required')}
        ${replacing ? check('replace','Replace my saved firmware and its documents. I have a backup.','required'):''}
        <p role="status" hidden></p>${submit('Start calculator')}
      </form>
      ${!prepared ? btn('os-update','Prepare flash from a CX II update','link'):''}
      ${!emu.kit && !prepared ? btn('legacy','Look for a previous Firebird save','link'):''}
      <p>Files are read on this device. ${privacy}</p>`,async(data,form)=>{
        const pair = [data.get('boot1'),data.get('flash')];
        validatePair(...pair);
        const button = form.querySelector('[type=submit]');
        button.textContent = 'Starting…';
        try {
          await emu.start('files',pair,true,{id:target.id,...readIdentity(data),progress:progressText(form)});
          close();
          notice('Firebird started. Wait for the calculator’s home screen.');
        } finally { form.querySelector('[role=status]').hidden=true; button.textContent = 'Start calculator'; }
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
  async flashExport(id=this.emu.slot) {
    if (this.emu.personal && this.emu.on) await this.emu.save();
    const image = await this.emu.getSystem('flash',id);
    if (!image) throw Error('No flash image saved.');
    download(image,'flash.img');
  }
  async removeKit(id=this.emu.slot) {
    const emu = this.emu;
    const kit=emu.kits.get(id);
    if (!kit) throw Error('Choose a saved calculator.');
    confirm('Remove firmware?', 'Delete the saved Boot1 ROM, flash, session and all files inside <strong>'+escape(kit.name||modelName(kit.product))+'</strong>. Your built-in workspace and other setups will stay intact.', 'Remove firmware',
      async()=>{
        await emu.removeSystem(id);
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
    return browse(emu,recent);
  }
  closeDraft() {
    const {emu}=this, {work,calc}=emu;
    const draft=calc.book;
    if (!work.active || !draft.draft) return;
    const finish=()=>{
      close();
      work.current=0;
      return calc.show('home',0);
    };
    const host=dialog('Save Document?',`<form data-panel="close-draft">
      <p>Save changes to this document before closing?</p>
      <div class="row">
        <button type="submit" autofocus>Save</button>
        <button type="button" class="danger" id="discard-draft">Discard</button>
        ${btn('cancel','Cancel')}
      </div></form>`,()=>{
      saveAs(emu,'name-draft',work.active,doc=>doc.draft?this.closeDraft():finish());
    });
    host.querySelector('#discard-draft').onclick=()=>{
      if (draft!==calc.book || !draft.draft) return;
      work.documents.splice(work.active,1);
      finish();
    };
  }
  editDocument(kind) { return saveAs(this.emu,kind); }
  clearHistory() {
    confirm('Clear history?', 'Remove the calculations on this sheet. Stored variables will stay in place.', 'Clear history',()=>{
      this.emu.calc.clearHistory();
    },'danger');
  }
  export() {
    download(JSON.stringify(this.emu.work), 'Firebird-workspace.json', 'application/json');
  }
  help() {
    dialog('Using Firebird',`
      ${row('open-update','restart','Update ready','Save your work and restart')}
      ${location.origin!=='null' && window.parent===window && !this.emu.personal?
        row('pair-controller','keyboard','Open Firebird keypad','Connect a separate keypad window on this browser.'):''}
      ${this.emu.on&&!this.emu.personal?
        row('game-1','grab','Beam Grove','Turn mirrors to light a star. Esc returns.')+
        row('game-2','arrow','Number Hop','Collect a target sum. Esc returns.'):''}
      <div class="stack">
        <div><h3>Calculate</h3><p>Press A from Home, or start typing. Try <strong>2(3+4)</strong> and Enter. Press ↑ to reuse a calculation. Store a value with <strong>a:=3</strong>, then enter <strong>2a</strong>.</p></div>
        <div><h3>Exact fractions</h3><p>In Auto, enter <strong>1/2+1/3</strong> for 5/6. Ctrl+Enter approximates once. Ctrl+÷ builds a fraction. Tab moves to its next field. Choose Home → Settings → 2 to change modes.</p></div>
        <div><h3>Functions</h3><p>Enter <strong>f(x):=x^2+1/3</strong> then <strong>f(1/2)</strong> for 7/12. Press var to reuse a definition. Use f1(x) through f99(x) to plot in Graphs. Menu → 1 includes Define and DelVar.</p></div>
        <div><h3>Systems and matrices</h3><p>Use Menu → 3 → 2 for a linear system. Enter 2x+y=1, press Tab, enter x−y=0, then Enter. Menu → 7 → 1 → 1 creates a matrix. Move with the arrows or Tab.</p></div>
        <div><h3>Piecewise functions</h3><p>Use the template key and choose the two-piece brace. Enter each value and condition with Tab. Ctrl+= opens comparisons. Leave the last condition blank for otherwise.</p></div>
        <div><h3>Lists and statistics</h3><p>Try <strong>sum(seq(1/n,n,1,3))</strong>. Menu → 5 → 5 opens distributions. Use Menu → 6 → 1 to summarize a list.</p></div>
        <div><h3>Finance Solver</h3><p>Open Menu → 8 → 1. Include a negative sign for cash paid out. Press Enter in the field you want to solve. Use tvm.pmt in Calculate to recall a solved payment.</p></div>
        <div><h3>Notes</h3><p>Type text, press Ctrl+M and enter a math expression. Enter shows the result and Ctrl+Enter gives a decimal. Tap a math box to edit it. Menu → 2 offers Q &amp; A and Proof templates.</p></div>
        <div><h3>Documents</h3><p>Home → New opens an application picker. Ctrl+S names a draft. Use doc → 4 to insert a page or problem and doc → 5 → 2 for layouts. Ctrl+Tab changes panes. Ctrl+4 groups pages, Ctrl+6 separates them. In Ctrl+Up Page Sorter press Ctrl+Enter to move a page and Enter to place it.</p></div>
        <div><h3>Graph</h3><p>Press B from Home. Enter <strong>sin(x)</strong>, then Enter. Tap a curve label to edit it, or the graph to trace. Tab adds a function, Ctrl+G toggles entry and Ctrl+T shows a table.</p></div>
        <div><h3>Equations</h3><p>Use <strong>menu → 3</strong> for lines, conics, parametric or polar curves. Choose Equation → Circle and fill in the center and radius. Drag the circle, or use Ctrl+G to edit its values. In Trace use Up or Down to change curves.</p></div>
        <div><h3>Trace &amp; table</h3><p>Choose Menu → 5 → 1. Type an x value and press Enter to jump there, then Enter to leave a point. In a split table choose Menu → 2 → 5 for start, step and Ask options.</p></div>
        <div><h3>Analyze a curve</h3><p>Use <strong>menu → 6</strong>, then move with the arrows and Enter to set bounds. The small graph icon also lets you enter bounds to estimate a zero, extremum, intersection, derivative or integral. Use a continuous interval and verify results. Esc clears the marker.</p></div>
        <div><h3>Lists &amp; Spreadsheet</h3><p>Tap the grid tile on Home. Enter numbers in A1 and A2. In B1, try <strong>=sum(A1:A2)</strong>. Tap the cell name to edit, Enter to save, or Esc to discard an edit. Menu opens column statistics and CSV export.</p></div>
        <div><h3>Geometry</h3><p>Choose <strong>menu → 5 → 2</strong> and place three vertices. For area, choose <strong>menu → 6 → 2</strong> and select the triangle. Drag a corner or select one with Tab, press Ctrl+Enter, move it with the arrows and press Enter.</p></div>
        <div><h3>Data &amp; Statistics</h3><p>Tap column headers to name two lists. Insert Data &amp; Statistics in the same problem. Tap the bottom axis, then the left axis to plot the lists. Choose <strong>menu → Analyze → Regression</strong> for a fitted line.</p></div>
        <div><h3>Linear regression</h3><p>Open Catalog in Calculator. Turn Wizards On and choose <strong>LinRegMx</strong>. Try X List {1,2,3} and Y List {5,8,11}. Save to f1, choose OK and press Enter. Try f1(6) for 20. Tap a coefficient to reuse it.</p></div>
        <div><h3>Use the keys</h3><p>Press ctrl once, then the key under a blue label. For √, press ctrl then x². Slide across the center touchpad to move the pointer. Tap the center or press Enter to select. Esc hides the pointer. Handheld Setup adjusts the pointer speed.</p></div>
        <div><h3>Firebird for Mac</h3><p>In Home → Settings → Handheld Setup, choose Firebird for Mac to use the Qt keypad. With your own firmware, a mouse press lasts until release. Right-click a key to hold it and right-click again to let go. On a touchscreen, tap Ctrl or Shift before the next key.</p></div>
        <div><h3>Mac software</h3><p>Choose Mac software in the model menu. Select an authorized Premium Teacher 6.4.0.74 disk image or package, then choose a model. The desktop drawings and references load locally. Use Original OS update for the handheld package included with the app.</p></div>
        <div><h3>Catalog</h3><p>Press F5 and a number from 1 to 6. Jump with a letter, use Tab to highlight help or Wizards On, and press Enter. For unit conversions, choose tab 3 and Conversion Assistant.</p></div>
        <div><h3>Original artwork</h3><p>Choose CX II OS update in the model menu. Check your authorized 6.4.0.74 update and select Use display artwork. Apply its icons and optional Catalog to the CX II shell or use its original CX or CX CAS skin. The engine stays the same.</p></div>
        <div><h3>Open TI documents</h3><p>In the model menu, choose your own compatible firmware. After it boots, use Documents to send a .tns file. The built-in software supports numeric math and graphing, without TI OS or symbolic CAS.</p></div>
      </div>
      ${row('shortcuts','keyboard','Keyboard shortcuts')}
      ${row('storage','save','Storage & backups')}
      <p>Independent software powered by Firebird. ${terms} · ${privacy}</p>`);
  }
  shortcuts() {
    const items = [['Calculate / Graph','A','B'],['Evaluate or select','Enter'],['Close menu or return home','Esc'],['Move or recall history','←','↑','↓','→'],['Home / On','F1'],['Scratchpad','F2'],['Documents','F3'],['Menu','F4'],['Catalog / Variables','F5','F6'],['Save','Ctrl / ⌘','S'],['Fraction','Ctrl','/'],['Approximate','Ctrl','Enter'],['Notes math box','Ctrl','M'],['New page','Ctrl','I'],['Page Sorter','Ctrl','↑'],['Change page','Ctrl','← →'],['Next pane','Ctrl','Tab'],['Graph entry','Ctrl','G'],['Split table','Ctrl','T'],['Clear input','Ctrl','Backspace'],['Undo typing','Ctrl / ⌘','Z'],['Power or square root','^','sqrt(']];
    dialog('Keyboard shortcuts',`<div class="shortcut-list">${items.map(([label,...keys])=>`<div><span>${label}</span><span>${keys.map(key=>`<kbd>${key}</kbd>`).join(' ')}</span></div>`).join('')}</div>
      <p>Type expressions directly or paste them into the built-in calculator. On some keyboards, hold Fn to use the function keys.</p>${btn('help','Open help','link')}`);
  }
}
export { confirm };
