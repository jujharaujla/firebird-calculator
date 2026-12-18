// Firmware never leaves this worker except for explicit local saves.
import { boot, validateDocument } from './engine.js';

let engine, loop, transfer, lastFrame = 0, visible = true, needsFlash = false;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function tick() {
  const { f } = engine;
  try {
    if (visible || transfer) {
      if (f._fb_run(8) < 0) throw Error();
      if (performance.now() - lastFrame > 32) {
        const base = f._fb_frame();
        const data = f.HEAPU8.slice(base, base + 320 * 240 * 4);
        postMessage({ event: 'frame', data }, [data.buffer]);
        lastFrame = performance.now();
      }
    }
    loop = setTimeout(tick, visible || transfer ? 1 : 250);
  } catch {
    postMessage({event: 'fault', data: 'Firmware stopped responding. Check the image pair or return to the built-in calculator.'});
  }
}

async function importFile(file) {
  if (transfer) throw Error('Finish the current import first.');
  validateDocument(file);
  const { f } = engine;
  const path = '/' + file.name;
  if (['/boot', '/session', '/flash'].includes(path)) throw Error('Invalid filename.');
  f.FS.writeFile(path, new Uint8Array(await file.arrayBuffer()), {canOwn: true});
  try {
    if (!f.ccall('fb_import', 'number', ['string'], [path])) throw Error('Could not start the transfer.');
    transfer = true;
    let percent = -1, deadline = 0;
    while (transfer) {
      const now = f._fb_progress();
      if (now === 100) {
        await wait(1200);
        return;
      }
      if (now < 0) throw Error('The calculator rejected the document.');
      if (now !== percent) {
        deadline = performance.now() + 60000;
        percent = now;
        postMessage({event: 'progress', data: now});
      }
      if (performance.now() > deadline) throw Error('No response. Wait for the TI home screen and try again.');
      await wait(125);
    }
    throw Error('Transfer cancelled.');
  } finally {
    if (f._fb_progress() !== 100) f._fb_cancel();
    transfer = false;
    f.FS.unlink(path);
  }
}

async function command(op, data) {
  const f = engine?.f;
  switch (op) {
    case 'boot': {
      engine = await boot(data);
      if (!engine.calculate) {
        // Catch early guest faults before offering to replace a saved image.
        if (engine.f._fb_run(25) < 0) throw Error('The guest stopped during boot.');
      }
      return engine.product;
    }
    case 'begin':
      visible = data;
      if (!loop) tick();
      break;
    case 'calculate': return engine.calculate(data.expr, data.options);
    case 'key': f._fb_key(data.id, +data.down); break;
    case 'touch': f._fb_touch(data.x, data.y, +data.contact, +data.down); break;
    case 'visibility': visible = data; break;
    case 'import': return importFile(data);
    case 'cancel': transfer = false; break;
    case 'save': {
      if (transfer) throw Error('Wait for the transfer to finish.');
      const dirty = f._fb_save();
      if (dirty < 0) throw Error('Could not save the emulated flash.');
      if (dirty || data.full) needsFlash = true;
      const result = {};
      // Keep retrying a dirty flash until the page confirms IndexedDB committed.
      if (needsFlash) result.flash = f.FS.readFile('/flash').buffer;
      if (data.snapshot) {
        if (!f._fb_snapshot()) throw Error('Could not create a session snapshot.');
        result.snapshot = f.FS.readFile('/session').buffer;
        f.FS.unlink('/session');
      }
      return result;
    }
    case 'committed': needsFlash = false; break;
    case 'stop': clearTimeout(loop); break;
    default: throw Error('Unknown emulator command.');
  }
}

self.onmessage = async ({ data: { id, op, data } }) => {
  try {
    const result = await command(op, data);
    if (id) postMessage({ id, result }, [result?.flash, result?.snapshot].filter(Boolean));
  } catch (error) {
    const message = error instanceof WebAssembly.RuntimeError ?
      'The processor stopped. Check the firmware or restart Firebird.' : error.message;
    if (id) postMessage({ id, error: message || 'Emulator failure.' });
    else postMessage({event: 'fault', data: message});
  }
};
