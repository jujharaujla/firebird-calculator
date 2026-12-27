import { $, icon, notice, showError } from './ui.js';
import { readBinary } from './binary.js';
import { Machine } from './machine.js';
import { validatePair, validateDocument } from './engine.js';
import { readUpdate } from './updates.js';
import { blankWorkspace, restore } from './workspace.js';
import { Calculator } from './calculator.js';
import { prepareArtwork, useArtwork, showFirebird } from './artwork.js';

export function modelName(product) {
  return ({12:'CAS+',13:'Lab Cradle',14:'Touchpad',15:'CX CAS',16:'CX',17:'CM CAS',18:'CM',
    28:'CX II CAS',29:'CX II',30:'CX II-T'})[product >> 4] || 'Custom';
}

export function saveStatus(label, bad = false) {
  $('save-state').textContent = label;
  $('save').toggleAttribute('data-bad',bad);
  $('save-icon').innerHTML = icon(bad ? 'warning' : 'saved');
  $('save').title = label + ' · Save now';
}

export class Emulator {
  machine = null;
  personal = false;
  busy = false;
  on = false;
  kit = null;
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
    this.action = action;
    this.useWork(this.work);
  }
  useWork(work) {
    this.calc?.dispose();
    this.work = work;
    this.calc = new Calculator(work,{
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
  async loadProfile() {
    const [kit,stored,mode] = await Promise.all(['kit','workspace','mode'].map(key=>this.storage.get(key)));
    const work = stored ? restore(stored) : blankWorkspace();
    let art=null;
    try { art=await prepareArtwork(await this.storage.get('artwork')); }
    catch { notice('Could not restore personal artwork. Using the built-in display.',true); }
    this.stop();
    useArtwork(art);
    this.#version = this.#saved = 0;
    const profile = this.storage.profile;
    $('profile').querySelector('span').textContent = this.storage.signedIn ? profile.name : 'Sign in';
    this.kit = kit;
    this.personal = false;
    this.useWork(work);
    if (this.kit && mode === 'personal') {
      try { await this.start('saved',null,false); return; }
      catch { notice('Could not resume the saved firmware. Open the model menu to try a cold boot.',true); }
    }
    await this.start('builtin',null,mode === 'personal');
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
  async start(mode, files, saveMode = true) {
    if (this.busy || this.importing) throw Error('Finish the current operation first.');
    if (files) validatePair(...files);
    this.busy = true;
    const personal = mode !== 'builtin';
    let next;
    try {
      await this.flush();
      if (this.on && this.personal) await this.saveFirmware(mode !== 'cold');
      if (!this.on) {
        $('display').innerHTML = '<div class="startup"><img src="./assets/firebird.svg" alt="">Starting Firebird…</div>';
      }
      const options = {};
      if (personal) {
        options.rom = files ? await files[0].arrayBuffer() : await this.storage.get('rom');
        options.flash = files ? await readBinary(files[1]) : await this.storage.get('flash');
        if (!options.rom || !options.flash) throw Error('This profile has no saved firmware.');
        validatePair({size: options.rom.byteLength}, {size: options.flash.byteLength});
        if (!files && mode !== 'cold') options.snapshot = await this.storage.get('snapshot');
      }
      next = new Machine((event,data)=>this.#event(next,event,data));
      const transfer = Object.values(options).filter(buffer=>buffer instanceof ArrayBuffer);
      const product = await next.run('boot', options, transfer);
      if (saveMode && this.storage.available) {
        const changes = {mode:personal ? 'personal':'builtin'};
        if (files) {
          // Commit a replacement only after the candidate started. Keep the
          // previous kit intact if either booting or saving fails.
          changes.kit = {product, size: files[1].size, date: Date.now()};
          changes.rom = await files[0].arrayBuffer();
          changes.flash = await readBinary(files[1]);
          changes.snapshot = null;
          changes.recovery = null;
        } else if (mode === 'cold') changes.snapshot = null;
        await this.storage.save(changes);
        if (files) this.kit = changes.kit;
      }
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
      else this.calc.render();
      $('mode').textContent = personal ? 'Personal firmware' : 'Built-in calculator';
      $('model-label').textContent = 'TI-Nspire ' + modelName(product);
      document.querySelector('.badge b').textContent = modelName(product);
      document.querySelector('.device').ariaLabel = $('model-label').textContent + ' calculator';
      $('power').dataset.tip = $('power').ariaLabel = 'Power off';
      document.body.classList.toggle('personal',personal);
      document.body.classList.remove('off');
      document.body.classList.add('ready');
      saveStatus(this.storage.available ? 'Saved locally' : 'Temporary session',!this.storage.available);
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
    const machine = this.machine;
    this.#flashSave = (async () => {
      if (snapshot) saveStatus('Saving…');
      const result = await machine.run('save',{snapshot});
      if (result.flash || result.snapshot) {
        // Never resume old RAM on top of newer NAND contents.
        if (!result.snapshot) result.snapshot = null;
        await this.storage.save(result);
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
    await this.flush();
    if (this.storage.available) {
      await this.saveFirmware(true);
      saveStatus('Saved locally');
    }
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
      await readUpdate(file,this.kit.product);
      await this.save();
      const recovery=await this.storage.get('flash');
      if (!recovery) throw Error('Could not back up the current flash.');
      const kit={...this.kit,backup:Date.now()};
      await this.storage.save({recovery,kit});
      this.kit=kit;
      this.importing=true;
    } finally { this.busy=false; }
    try { await this.machine.run('import',{file,os:true}); }
    finally { this.importing=false; }
    await this.saveFirmware();
    notice('Update sent. Check the calculator for installation status.');
  }
  async restoreFlash() {
    const [rom,flash]=await Promise.all(['rom','recovery'].map(k=>this.storage.get(k)));
    if (!rom || !flash) throw Error('The previous flash could not be loaded.');
    await this.start('files',[new File([rom],'boot1.img'),new File([flash],'previous.img')]);
    notice('Previous flash restored. Wait for the calculator to start.');
  }
}
