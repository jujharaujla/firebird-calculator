import { $, layout, close, insertIcons, notice, showError } from './ui.js';
import { Storage, cookie } from './storage.js';
import { readDraft } from './recovery.js';
import { Emulator, saveStatus } from './emulator.js';
import { Panels, confirm } from './panels.js';
import { connectInput } from './input.js';
import { Controller } from './controller.js';
import { capture } from './capture.js';
import { addSetup } from './boot-options.js';
import { emptySheet } from './sheet.js';
import { hasMacSkin, toggleSkin } from './artwork.js';

insertIcons();
const storage = new Storage();
const emu = new Emulator(storage, action);
const panels = new Panels(emu);
const release = connectInput(emu);
let initialized = false;
let controller;
const landscape = window.matchMedia('(min-width:560px) and (max-height:500px)');
const syncLayout = () => layout(controller?.view==='desk' || controller?.view!=='lcd' &&
  (cookie.get('view') === 'large' || landscape.matches));
landscape.addEventListener('change',syncLayout);

async function activate(mode) {
  release();
  if (mode === 'builtin' && emu.on && !emu.personal) return close();
  if (mode === 'saved' && emu.on && emu.personal) return close();
  saveStatus('Starting…');
  await emu.start(mode);
  close();
}

async function run(cmd) {
  if (!initialized && !['help','shortcuts','reload','cancel','builtin'].includes(cmd)) return;
  if ($('dialog').querySelector('[aria-busy="true"]')) return;
  if (cmd === 'cancel') { close(); return; }
  if (emu.busy) return;
  if (emu.importing && !['cancel-import','expand','capture'].includes(cmd)) throw Error('Finish or cancel the transfer first.');
  if (cmd.startsWith('open:')) {
    const index = +cmd.slice(5);
    close();
    emu.calc.documents.open(index);
    return;
  }
  if (cmd.startsWith('column:')) {
    const list = cmd.slice(7);
    if (emu.work.active) {
      const source=emu.calc.doc;
      emu.calc.documents.add('stats');
      if (emu.calc.doc===source && emu.calc.page!=='stats') return;
      emu.calc.doc.stats.input=list;
      emu.calc.show('stats');
      return;
    }
    const fill = () => {
      Object.assign(emu.calc.doc.stats,{input:list,y:'',plot:'auto',regression:false,mean:false,residual:false});
      emu.calc.show('stats');
    };
    if (!emu.calc.doc.stats.input || emu.calc.doc.stats.input === list) return fill();
    return confirm('Use column data?','Replace the list in Statistics with numbers from the selected column. The spreadsheet stays in place.','Use column',fill);
  }
  switch (cmd) {
    case 'reload': location.reload(); return;
    case 'open-update':
      if (!document.documentElement.classList.contains('update-ready')) return;
      if (!storage.available) return panels.storagePanel();
      return confirm('Calculator Update',
        'Save your work in this browser and open the downloaded version?'+
        (storage.signedIn&&!storage.remembered?' Sign in again after restarting.':''),
        'Save &amp; Restart',async()=>{
          release();
          await emu.save();
          location.reload();
        });
    case 'pair-controller': return controller?.open();
    case 'unpair-controller': return controller?.disconnect();
    case 'shortcuts': return panels.shortcuts();
    case 'help': return panels.help();
    case 'game-1': case 'game-2':
      if (emu.personal||!emu.on) throw Error('Start the built-in calculator first.');
      close();
      return emu.calc.enqueue(()=>emu.calc.play(Number(cmd.slice(-1))));
    case 'profile': return panels.profile();
    case 'create': return panels.profile(true);
    case 'signout':
      await emu.save();
      await storage.signOut();
      await emu.loadProfile();
      close();
      if (emu.startup==='ask') return panels.boot();
      notice('Signed out. Guest workspace reopened.');
      break;
    case 'storage': case 'save-options': return panels.storagePanel();
    case 'recover-guest': return panels.recoverGuest();
    case 'erase': return panels.erase();
    case 'export': return panels.export();
    case 'add-copies': case 'restore':
      $('backup').dataset.mode=cmd;
      return $('backup').click();
    case 'persist': {
      const granted = await navigator.storage?.persist?.();
      if (!granted) throw Error('The browser did not grant persistent storage. Export a backup to keep your work.');
      close();
      notice('Persistent storage granted. Clearing site data still deletes your work.');
      break;
    }
    case 'forget':
      await storage.forget();
      cookie.remove('view');
      controller?.resetSize();
      layout(controller?.view==='desk');
      close();
      notice('Preferences cleared. Your saved work stays in this browser.');
      break;
    case 'settings-menu': return panels.settingsMenu();
    case 'device-settings': return panels.deviceSetup();
    case 'status': return panels.deviceStatus();
    case 'reset-settings': return panels.resetSettings();
    case 'settings': return panels.settings();
    case 'analysis': return panels.analysis();
    case 'analysis:intersection': return panels.analysis('intersection');
    case 'save':
      if (!storage.available) return panels.storagePanel();
      await emu.save();
      notice('Calculator saved in this browser.');
      break;
    case 'capture':
      if (!emu.on) throw Error('Turn on the calculator first.');
      return capture(emu.personal);
    case 'expand': {
      const wide = !document.body.classList.contains('wide');
      layout(wide);
      if (wide) cookie.set('view','large',180);
      else cookie.remove('view');
      break;
    }
    case 'brighter': case 'dimmer':
      emu.work.settings.brightness=Math.max(40,Math.min(120,emu.work.settings.brightness+(cmd==='brighter'?10:-10)));
      emu.applyDevice(); emu.changed();
      break;
    case 'power':
      release();
      await emu.power();
      break;
    case 'restart':
      return confirm('Restart calculator?',emu.personal ?
        'Save flash and start your personal firmware from power-on. Unsaved RAM will be discarded.' :
        'Reboot the built-in ARM calculator and return to Home. Your calculations and documents will stay saved.',
        'Restart',async()=>{
          if (!emu.personal) emu.calc.show('home');
          await emu.start(emu.personal && emu.kit ? 'cold':'builtin');
        });
    case 'builtin': return activate('builtin');
    case 'cold': return activate('cold');
    case 'resume': return activate('saved');
    case 'boot-options': return panels.boot();
    case 'os-versions': return panels.versions();
    case 'add-setup': return addSetup(panels);
    case 'setup': return panels.setup();
    case 'os-update': return panels.update();
    case 'mac-display': return panels.macDisplay();
    case 'mac-files': return panels.macFiles();
    case 'clear-artwork': return panels.clearArtwork();
    case 'restore-flash': return confirm('Restore previous flash?',
      'Replace the current firmware and its documents with the copy saved just before the last OS transfer. This consumes that copy.',
      'Restore',()=>emu.restoreFlash(),'danger');
    case 'legacy': return panels.migrate();
    case 'remove-kit': return panels.removeKit();
    case 'flash-export': return panels.flashExport();
    case 'firmware': return panels.firmware();
    case 'documents': case 'browse': case 'recent':
      if (!emu.on) return panels.firmware();
      return panels.documents(cmd === 'recent');
    case 'close-draft': return panels.closeDraft();
    case 'name-draft': case 'new': case 'copy': case 'rename': return panels.editDocument(cmd);
    case 'clear-history': return panels.clearHistory();
    case 'clear-text': return confirm('Clear text?','Delete all text in this application?','Clear',()=>{
      if (emu.calc.page==='notes') {
        emu.calc.doc.notes='';
        emu.calc.doc.boxes=[];
        emu.calc.doc.noteStyle.template='plain';
      } else emu.calc.input='';
      if (emu.calc.page==='program') emu.calc.doc.program.output='';
      emu.calc.show(emu.calc.page);
    },'danger');
    case 'clear-sheet': return confirm('Clear spreadsheet?','Remove all cells and formulas in the current spreadsheet. Other documents and pages stay in place.','Clear sheet',()=>{
      emu.calc.doc.sheet = emptySheet();
      emu.calc.show('sheet');
    },'danger');
    case 'import': return $('document').click();
    case 'cancel-import':
      emu.machine?.send('cancel');
      break;
  }
}

async function action(cmd) {
  try { await run(cmd); }
  catch (error) { showError(error); }
}

document.addEventListener('click',event=>{
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  if (event.detail > 0) button.blur();
  action(button.dataset.action);
});
$('close-dialog').onclick = () => {
  if (emu.importing) return action('cancel-import');
  const stop=$('dialog').querySelector('[aria-busy="true"] [data-stop]');
  if (stop) return stop.click();
  if ($('dialog').querySelector('[aria-busy="true"]') || emu.busy) return;
  close();
};
$('dialog').addEventListener('cancel',event => {
  event.preventDefault();
  $('close-dialog').click();
});
$('dialog').addEventListener('click',event => {
  if (event.target !== $('dialog')) return;
  const bounds = $('dialog').getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) $('close-dialog').click();
});

async function start() {
  const draft=readDraft();
  try {
    syncLayout();
    if (draft) emu.temporary='Reopened this tab’s draft. Export or save to Guest.';
    else await storage.init();
  } catch (error) {
    storage.close();
    emu.temporary=error.message?.startsWith('Another tab') ?
      'Another tab has local saves open. Save here before closing.' :
      'Local saves unavailable. Export before closing.';
  }
  try {
    try {
      await emu.loadProfile();
      if (draft) emu.useWork(draft);
    }
    catch (error) {
      if (!storage.signedIn) throw error;
      // A damaged remembered session must not lock its owner out of Guest.
      await storage.signOut();
      await emu.loadProfile();
      notice('Could not restore the signed-in profile. Opened Guest without replacing your work.',true);
    }
  } catch {
    // Never overwrite a damaged or inaccessible profile with an empty workspace.
    storage.close();
    emu.temporary='Saved work unavailable. Export this tab before closing.';
    await emu.loadProfile();
  }
  const view=new URLSearchParams(location.search).get('view');
  if (['mac','firebird','handheld'].includes(view)) {
    if (view==='mac' && !hasMacSkin()) panels.macDisplay();
    else {
      emu.work.settings.firebird=view==='firebird';
      if (view==='handheld') emu.work.settings.white=true;
      if (view!=='firebird') await toggleSkin(storage,view==='mac').catch(showError);
      await emu.changed();
      emu.applyDevice();
    }
    // A one-time link can select the view. A later choice in Handheld
    // Setup must still take effect when the page is reloaded.
    if (location.protocol!=='file:') {
      const url=new URL(location.href);
      url.searchParams.delete('view');
      history.replaceState(null,'',url);
    }
  }
  initialized = true;
  if (!$('dialog').open && emu.startup==='ask') panels.boot();
  controller=new Controller(emu,cookie);
  controller.initialLayout=syncLayout;
  setInterval(()=>{
    if (emu.on && emu.personal && !emu.busy && !emu.importing && !document.hidden) {
      emu.saveFirmware().catch(showError);
    }
  },12000);
}

window.addEventListener('pagehide',()=>{ release(); });
window.addEventListener('pageshow',event=>{ if (event.persisted) location.reload(); });
start().catch(error => {
  initialized = true;
  emu.fault(error.message);
  saveStatus('Offline',true);
});

if ('serviceWorker' in navigator && document.documentElement.hasAttribute('data-release')) {
  const sw=navigator.serviceWorker,root=document.documentElement;
  // Ask the active controller too. A fast activation can precede startup
  // and first-time installation should never announce a spurious update.
  const identify=()=>sw.controller?.postMessage('firebird-version');
  sw.addEventListener('message',event=>{
    if (event.source!==sw.controller||event.data?.type!=='firebird-version') return;
    const actual=event.data.version;
    if (typeof actual!=='string') return;
    const ready=actual!==root.dataset.release;
    if (ready&&!root.classList.contains('update-ready')&&!$('dialog').open&&!document.querySelector('.home-menu'))
      notice('Update ready in Help.');
    root.classList.toggle('update-ready',ready);
  });
  sw.addEventListener('controllerchange',identify);
  sw.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(identify).catch(()=>{
    notice('Offline mode is unavailable. The calculator still works while online.');
  });
}
