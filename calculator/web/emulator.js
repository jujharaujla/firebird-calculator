import { $, icon, notice, showError } from './ui.js';
import { readBinary } from './binary.js';
import { Machine } from './machine.js';
import { validatePair, validateDocument } from './engine.js';
import { readUpdate } from './updates.js';
import { releaseNumber } from './versions.js';
import { primary, fields, systemId, systemKey, systemData, systemInfo, startupValue, loadSystems } from './systems.js';
import { blankWorkspace, restore } from './workspace.js';
import { addCopies, keepDraft, clearDraft } from './recovery.js';
import { Calculator } from './calculator.js';
import { prepareArtwork, useArtwork, showFirebird } from './artwork.js';

export function modelName(product) {
  return ({12:'CAS+',13:'Lab Cradle',14:'Touchpad',15:'CX CAS',16:'CX',17:'CM CAS',18:'CM',
    28:'CX II CAS',29:'CX II',30:'CX II-T'})[product >> 4] || 'Custom';
}

export function saveStatus(label, bad = false, detail = '') {
  $('save-state').textContent = label;
  $('save').toggleAttribute('data-bad',bad);
  $('save-icon').innerHTML = icon(bad ? 'warning' : 'saved');
  $('save').title = label + ' · Save now';
  // Keep the prominent warning through retries. Only a completed write
  // can dismiss it. The small toolbar status is hidden at phone widths.
  if (bad) {
    const temporary = label === 'Temporary session';
    $('save-head').textContent = temporary ? 'Temporary session' : label==='Offline' ? 'Calculator offline' : 'Changes unsaved';
    $('save-detail').textContent = detail || (temporary ?
      'Local saves unavailable. Export before closing.' : 'Export a backup before leaving.');
    $('save-alert').hidden = false;
  } else if (label === 'Saved locally') $('save-alert').hidden = true;
  document.body.classList.toggle('save-warning',!$('save-alert').hidden);
}

export class Emulator {
  machine = null;
  personal = false;
  busy = false;
  on = false;
  slot = primary;
  kits = new Map();
  startup = 'last';
  get kit() { return this.kits.get(this.slot); }
  getSystem(name,id=this.slot) { return this.storage.get(systemKey(id,name)); }
  async setStartup(value) {
    if (startupValue(value,this.kits)!==value) throw Error('Choose a saved calculator.');
    await this.storage.save({startup:value});
    this.startup=value;
  }
  async labelSystem(id,info) {
    const kit=this.kits.get(id);
    if (!kit) throw Error('Choose a saved calculator.');
    const updated=systemInfo({...kit,name:info.name,ndless:info.ndless,version:info.version});
    await this.storage.save(systemData(id,{kit:updated}));
    this.kits.set(id,updated);
  }
  async removeSystem(id) {
    if (!this.kits.has(id)) throw Error('Choose a saved calculator.');
    if (this.personal && id===this.slot) await this.start('builtin');
    const changes=systemData(id,Object.fromEntries(fields.map(k=>[k,null])));
    if (id===this.slot) changes.slot=[...this.kits.keys()].find(k=>k!==id)??primary;
    if (this.startup===id) changes.startup='last';
    await this.storage.save(changes);
    this.kits.delete(id);
    this.slot=changes.slot??this.slot;
    this.startup=changes.startup??this.startup;
  }
  importing = false;
  work = blankWorkspace();
  #tail = Promise.resolve();
  #version = 0;
  #saved = 0;
  #pending = false;
  #flashSave = null;
  #lcd = $('lcd').getContext('2d',{alpha:false});

  constructor(storage, action) {
    this.storage = storage;
    storage.onDisconnect = () => {
      // Do not make this workspace eligible for Guest auto-recovery.
      saveStatus('Unsaved',true,'Storage disconnected. Export a backup before closing.');
    };
    this.action = action;
    this.useWork(this.work);
  }
  useWork(work) {
    this.calc?.dispose();
    this.work = work;
    this.calc = new Calculator(work,{
      game: (title,key) => this.machine.run('game',{title,key}),
      request: (expr,options) => this.machine.run('calculate',{expr,options}),
      action: this.action,
      changed: () => this.changed(),
    });
    this.applyDevice();
    if (this.on && !this.personal) this.calc.render();
  }
  applyDevice() {
    const {white,brightness,firebird}=this.work.settings;
    showFirebird(firebird);
    document.body.classList.toggle('white',white);
    $('screen').style.filter=brightness===100?'none':'brightness('+brightness+'%)';
  }
  changed() {
    ++this.#version;
    if (this.temporary) {
      const ok=keepDraft(this.work);
      if (ok!==this.canRecover) {
        this.canRecover=ok;
        saveStatus('Temporary session',true,ok?this.temporary:'Export before closing or reloading this tab.');
      }
      return;
    }
    if (!this.storage.available) return;
    if (this.#pending) return this.#tail;
    if ($('save-state').textContent !== 'Saving…') saveStatus('Saving…');
    this.#pending = true;
    this.#tail = this.#tail.then(async () => {
      this.#pending = false;
      await this.#write();
    }).catch(error => {
      saveStatus('Unsaved',true);
      showError(error);
    });
    return this.#tail;
  }
  async #write() {
    if (!this.storage.available) return;
    const version = this.#version;
    if (this.#saved === version) return;
    await this.storage.save({workspace: structuredClone(this.work)});
    this.#saved = version;
    if (this.#version === version && !this.#flashSave) saveStatus('Saved locally');
  }
  async flush() {
    await this.#tail.catch(()=>{});
    await this.#write();
    await this.#flashSave;
  }
  async recoverGuest() {
    if (!this.temporary || this.busy || this.storage.available || this.personal)
      throw Error('Export this workspace to keep a copy.');
    this.busy=true;
    let work,systems;
    try {
      await this.storage.init({guestOnly:true});
      const stored=await this.storage.get('workspace');
      const saved=stored?restore(stored):blankWorkspace();
      systems=await loadSystems(this.storage);
      work=addCopies(saved,this.work);
      await this.storage.save({workspace:work});
    } catch (error) {
      this.storage.close();
      if (error.message?.startsWith('Another tab'))
        throw Error('Close the other calculator tab first, then retry. Your work stays here.');
      throw error;
    } finally { this.busy=false; }
    clearDraft();
    this.temporary=null;
    Object.assign(this,systems);
    this.#version=this.#saved=0;
    this.useWork(work);
    saveStatus('Saved locally');
  }
  async loadProfile() {
    const [systems,stored,mode]=await Promise.all([
      loadSystems(this.storage),this.storage.get('workspace'),this.storage.get('mode'),
    ]);
    const work = stored ? restore(stored) : blankWorkspace();
    let art=null;
    try { art=await prepareArtwork(await this.storage.get('artwork')); }
    catch { notice('Could not restore personal artwork. Using the built-in display.',true); }
    this.stop();
    useArtwork(art);
    this.#version = this.#saved = 0;
    const profile = this.storage.profile;
    $('profile').querySelector('span').textContent = this.storage.signedIn ? profile.name : 'Sign in';
    Object.assign(this,systems);
    this.personal = false;
    this.useWork(work);
    const requested=this.kits.has(this.startup)?this.startup:this.startup==='last'&&mode==='personal'?this.slot:null;
    if (requested && this.kits.has(requested)) {
      try { await this.start('saved',null,false,{id:requested}); return; }
      catch { notice('Could not resume the saved firmware. Open Boot options to try a cold boot.',true); }
    }
    await this.start('builtin',null,false);
  }

  #event(source, event, data) {
    if (this.machine !== source || !this.on) return;
    if (event === 'frame' && this.personal) {
      this.#lcd.putImageData(new ImageData(new Uint8ClampedArray(data.buffer),320,240),0,0);
    } else if (event === 'progress') {
      const el = $('transfer-status');
      if (el) el.textContent = data ? 'Sending… ' + data + '%' : 'Waiting for the calculator…';
    } else if (event === 'fault') {
      this.fault(data);
    }
  }
  fault(reason) {
    this.stop();
    const screen = $('display');
    screen.hidden = false;
    screen.innerHTML = '<div class="startup fault"><span></span><button data-action="builtin">Start built-in calculator</button></div>';
    screen.querySelector('span').textContent = reason;
    $('mode').textContent = 'Boot failed';
  }
  stop() {
    this.machine?.close();
    this.machine = null;
    this.on = false;
    document.body.classList.add('off');
    document.body.classList.remove('ready');
    $('display').hidden = false;
    $('display').replaceChildren();
    $('display').style.backgroundColor = '#161b1f';
    $('lcd').hidden = true;
    this.#lcd.clearRect(0,0,320,240);
    $('mode').textContent = 'Powered off';
    $('power').dataset.tip = $('power').ariaLabel = 'Power on';
  }
  async start(mode, files, saveMode = true, target = {}) {
    const {id=this.slot,progress=()=>{}}=target;
    if (!systemId(id)) throw Error('Choose a saved calculator.');
    if (mode!=='builtin'&&!files&&!this.kits.has(id)) throw Error('No saved calculator here.');
    if (this.busy || this.importing) throw Error('Finish the current operation first.');
    if (files) validatePair(...files);
    this.busy = true;
    const personal = mode !== 'builtin';
    let next;
    try {
      progress('Saving your current work…');
      await this.flush();
      if (this.on && this.personal) await this.saveFirmware(mode !== 'cold' || this.slot!==id);
      if (!this.on) {
        $('display').innerHTML = '<div class="startup"><img src="./assets/firebird.svg" alt="">Starting Firebird…</div>';
      }
      const options = {};
      if (personal) {
        progress('Reading Boot1 and flash…');
        options.rom = files ? await files[0].arrayBuffer() : await this.getSystem('rom',id);
        options.flash = files ? await readBinary(files[1],percent=>progress('Reading flash… '+percent+'%'))
          : await this.getSystem('flash',id);
        if (!options.rom || !options.flash) throw Error('This profile has no saved firmware.');
        validatePair({size: options.rom.byteLength}, {size: options.flash.byteLength});
        if (!files && mode !== 'cold') {
          progress('Restoring saved session…');
          options.snapshot = await this.getSystem('snapshot',id);
        }
      }
      progress('Starting Firebird…');
      next = new Machine((event,data)=>this.#event(next,event,data));
      // On first import keep the exact bytes we just validated until the
      // candidate has booted. The worker owns its copy. No second disk
      // read, even if the selected file changes or goes away during boot.
      const keep=files&&saveMode&&this.storage.available;
      const transfer = keep?[]:Object.values(options).filter(buffer=>buffer instanceof ArrayBuffer);
      const product = await next.run('boot', options, transfer);
      if (saveMode && this.storage.available) {
        const changes = {mode:personal ? 'personal':'builtin',slot:personal?id:this.slot};
        const data={};
        if (files) {
          // Save only after the candidate boots. Large data, the active
          // system and its label are committed in one local transaction.
          progress('Saving this calculator locally…');
          const {name,version,ndless}=target;
          data.kit=systemInfo({product,name,version,ndless,size:files[1].size,date:Date.now()});
          data.rom=options.rom;
          data.flash=options.flash;
          data.snapshot=null;
          data.recovery=null;
        } else if (mode==='cold') data.snapshot=null;
        await this.storage.save({...changes,...systemData(id,data)},files?percent=>
          progress(percent<100?'Saving flash… '+percent+'%':'Finishing local save…'):undefined);
        if (files) this.kits.set(id,data.kit);
      }
      if (personal) this.slot=id;
      this.machine?.close();
      this.machine = next;
      this.personal = personal;
      this.on = true;
      $('display').style.backgroundColor = '';
      $('display').hidden = personal;
      $('lcd').hidden = !personal;
      if (personal) {
        $('display').replaceChildren();
        next.send('begin',!document.hidden);
      }
      else {
        // A new worker has no guest game state.
        this.calc.sample=null;
        this.calc.render();
      }
      $('mode').textContent = personal ? 'Personal firmware' : 'Built-in calculator';
      $('model-label').textContent = 'TI-Nspire ' + modelName(product);
      document.querySelector('.badge b').textContent = modelName(product);
      document.querySelector('.device').ariaLabel = $('model-label').textContent + ' calculator';
      $('power').dataset.tip = $('power').ariaLabel = 'Power off';
      document.body.classList.toggle('personal',personal);
      document.body.classList.remove('off');
      document.body.classList.add('ready');
      if (this.storage.available) {
        if (this.#saved===this.#version) saveStatus('Saved locally');
      } else if (this.temporary) saveStatus('Temporary session',true,this.temporary);
    } catch (error) {
      next?.close();
      if (!this.on) this.fault(error.message);
      throw error;
    } finally { this.busy = false; }
  }

  async saveFirmware(snapshot = false) {
    if (!this.personal || !this.on || !this.storage.available || this.importing) return;
    if (this.#flashSave) {
      await this.#flashSave;
      if (!snapshot) return;
    }
    const machine = this.machine, id=this.slot;
    this.#flashSave = (async () => {
      if (snapshot) saveStatus('Saving…');
      const result = await machine.run('save',{snapshot});
      if (result.flash || result.snapshot) {
        // Never resume old RAM on top of newer NAND contents.
        if (!result.snapshot) result.snapshot = null;
        await this.storage.save(systemData(id,result));
        machine.send('committed');
      }
      saveStatus('Saved locally');
    })();
    try { await this.#flashSave; }
    catch (error) { saveStatus('Unsaved',true); throw error; }
    finally { this.#flashSave = null; }
  }

  async save() {
    if (this.importing) throw Error('Wait for the transfer to finish first.');
    try {
      await this.flush();
      if (this.storage.available) {
        await this.saveFirmware(true);
        saveStatus('Saved locally');
      }
    } catch (error) { saveStatus('Unsaved',true); throw error; }
  }
  async power() {
    if (!this.on) return this.start(this.personal && this.kit ? 'saved' : 'builtin');
    await this.save();
    this.stop();
  }
  async sendDocument(file) {
    if (!file || !this.on || !this.personal) throw Error('Start your own compatible firmware first.');
    validateDocument(file);
    if (this.importing) throw Error('Finish the current import first.');
    this.importing = true;
    try { await this.machine.run('import',{file}); }
    finally { this.importing = false; }
    await this.saveFirmware(true);
    notice('Document imported. Open it in My Documents.');
  }
  async sendOS(file) {
    if (!this.on || !this.personal || !this.kit) throw Error('Start your own matching firmware first.');
    if (this.importing || this.busy) throw Error('Finish the current operation first.');
    this.busy = true;
    try {
      const update=await readUpdate(file,this.kit.product);
      await this.save();
      const recovery=await this.getSystem('flash');
      if (!recovery) throw Error('Could not back up the current flash.');
      const {name,version,ndless}=this.kit;
      const kit={...this.kit,backup:Date.now(),previous:{name,version,ndless},sent:releaseNumber(update.version)};
      await this.storage.save(systemData(this.slot,{recovery,kit}));
      this.kits.set(this.slot,kit);
      this.importing=true;
    } finally { this.busy=false; }
    try { await this.machine.run('import',{file,os:true}); }
    finally { this.importing=false; }
    await this.saveFirmware();
    notice('Update sent. Check the calculator for installation status.');
  }
  async restoreFlash() {
    const [rom,flash]=await Promise.all(['rom','recovery'].map(k=>this.getSystem(k)));
    if (!rom || !flash) throw Error('The previous flash could not be loaded.');
    await this.start('files',[new File([rom],'boot1.img'),new File([flash],'previous.img')],true,this.kit?.previous||{});
    notice('Previous flash restored. Wait for the calculator to start.');
  }
}
