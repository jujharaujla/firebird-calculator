// Local-only profile storage. Keep secrets, work and firmware out of cookies.
const bytes = new TextEncoder();
const text = new TextDecoder();
const random = n => crypto.getRandomValues(new Uint8Array(n));
const cookiePath = new URL('.', location.href).pathname;
const day = 86400;
const guest = { id: 'guest', name: 'Guest' };
const rememberKey = 'remembered-session';
const configKey = 'view';
const rounds = 600000;

export const cookie = {
  get(key) {
    try {
      return document.cookie.split(/;\s*/).find(row => row.startsWith('fb_' + key + '='))?.split('=')[1];
    } catch { return undefined; }
  },
  set(key, value, days = 30) {
    try {
      document.cookie = 'fb_' + key + '=' + value + '; Path=' + cookiePath +
        '; Max-Age=' + days * day + '; SameSite=Strict' + (location.protocol === 'https:' ? '; Secure' : '');
      return this.get(key) === (days ? value : undefined);
    } catch { return false; }
  },
  remove(key) { this.set(key, '', 0); },
};

async function derive(password, salt) {
  const material = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {name: 'PBKDF2', salt, iterations: rounds, hash: 'SHA-256'}, material,
    {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}

async function pack(key, name, value) {
  const raw = value instanceof ArrayBuffer;
  if (!key) return { raw, data: value };
  const iv = random(12);
  const data = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: bytes.encode(name)},
    key, raw ? value : bytes.encode(JSON.stringify(value)));
  return { raw, iv, data };
}
async function unpack(key, name, record) {
  if (!record) return null;
  if (!key && !record.iv) return record.data;
  if (!record.iv || !key) throw Error('Incompatible saved profile.');
  const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: record.iv,
    additionalData: bytes.encode(name)}, key, record.data);
  return record.raw ? plain : JSON.parse(text.decode(plain));
}

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('firebird-calculator-v2', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Close other Firebird tabs, then reload.'));
    request.onsuccess = () => resolve(request.result);
  });
}

export class Storage {
  profile = guest;
  #db;
  #key = null;
  #release;

  get available() { return !!this.#db; }
  get signedIn() { return this.profile.id !== 'guest'; }
  get remembered() { return this.signedIn && cookie.get('resume') === '1'; }

  async init() {
    if (navigator.locks) {
      const locked = await new Promise((resolve, reject) => {
        navigator.locks.request('firebird-web-v2', {ifAvailable: true}, lock => {
          resolve(!!lock);
          if (lock) return new Promise(release => { this.#release = release; });
        }).catch(reject);
      });
      if (!locked) throw Error('Another tab has your saves open. This tab is temporary.');
    }
    this.#db = await open();
    this.#db.onversionchange = () => this.close();
    const saved = await this.#read(rememberKey);
    if (saved) {
      if (cookie.get('resume') === '1' && saved.expires > Date.now()) {
        const profile = await this.#read('profile:' + saved.id);
        const valid = profile && await unpack(saved.key, saved.id, profile.check).catch(()=>null);
        if (valid === saved.id && valid) {
          this.profile = { name: profile.name, id: saved.id };
          this.#key = saved.key;
          return;
        }
      }
      await this.forget();
    }
  }

  close() {
    this.#db?.close();
    this.#db = null;
    this.#key = null;
    this.profile = guest;
    this.#release?.();
  }

  #read(id) {
    return new Promise((resolve, reject) => {
      const req = this.#db.transaction('files').objectStore('files').get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  // Encrypt before opening a transaction. IndexedDB will auto-commit if an
  // async task (e.g. WebCrypto) yields in the middle of a transaction.
  #commit(changes) {
    return new Promise((resolve, reject) => {
      const tx = this.#db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error('Local save interrupted.'));
      try {
        for (const [name, value] of changes) {
          if (value === null) store.delete(name);
          else store.put(value, name);
        }
      } catch (err) {
        tx.abort();
        reject(err);
      }
    });
  }

  async forget() {
    cookie.remove('resume');
    await this.#commit([[rememberKey, null]]);
  }

  async signIn(name, password, { create, remember, work } = {}) {
    if (!this.#db || !crypto.subtle) throw Error('Sign-in requires local storage and a secure browser.');
    name = name.trim();
    if (!/^[a-zA-Z0-9][a-zA-Z0-9 _.-]{0,31}$/.test(name) || name.toLowerCase() === 'guest') {
      throw Error('Choose a name beginning with a letter or number. Guest is reserved.');
    }
    const id = name.toLowerCase();
    let profile = await this.#read('profile:' + id);
    if (create && profile) throw Error('This profile already exists. Sign in to open it.');
    if (!create && !profile) throw Error('No such profile in this browser. Create a local profile first.');
    if (create && password.length < 10) throw Error('Use at least 10 characters for your passphrase.');
    const salt = profile?.salt ?? random(16);
    const key = await derive(password, salt);
    const changes = [];
    if (create) {
      profile = { name, salt, check: await pack(key, id, id), terms: '2026-12-17' };
      changes.push(['profile:' + id, profile]);
      if (work) changes.push([id + ':workspace', await pack(key, id + ':workspace', work)]);
    } else {
      try {
        if (await unpack(key, id, profile.check) !== id) throw Error();
      } catch {
        throw Error('That passphrase did not unlock this profile.');
      }
    }
    // A browser can support Web Crypto but not structured cloning of keys.
    let rememberHere = !!remember;
    if (rememberHere) {
      try { structuredClone(key); }
      catch { rememberHere = false; }
    }
    rememberHere = rememberHere && cookie.set('resume', '1');
    const session = rememberHere ? { id, key, expires: Date.now() + 30 * day * 1000 } : null;
    changes.push([rememberKey, session]);
    try { await this.#commit(changes); }
    catch (err) {
      if (rememberHere) cookie.remove('resume');
      throw err;
    }
    if (!rememberHere) cookie.remove('resume');
    this.#key = key;
    this.profile = {id, name: profile.name};
    return !remember || rememberHere;
  }

  async signOut() {
    await this.forget();
    this.#key = null;
    this.profile = guest;
  }

  async get(file) {
    if (!this.#db) return null;
    const name = this.profile.id + ':' + file;
    return unpack(this.#key, name, await this.#read(name));
  }

  async save(files) {
    if (!this.#db) throw Error('Storage unavailable. Export a copy before leaving.');
    const { id } = this.profile;
    const key = this.#key;
    const changes = [];
    for (const [file, value] of Object.entries(files)) {
      const name = id + ':' + file;
      changes.push([name, value === null ? null : await pack(key, name, value)]);
    }
    await this.#commit(changes);
  }

  async erase() {
    const { id } = this.profile;
    const changes = ['workspace','kit','rom','flash','snapshot','mode'].map(file => [id + ':' + file, null]);
    changes.push([rememberKey, null], ['profile:' + id, null]);
    await this.#commit(changes);
    cookie.remove('resume');
    cookie.remove(configKey);
    this.#key = null;
    this.profile = guest;
  }
}

// The original Qt port used IDBFS. Read previous images without writing to
// or deleting the old database, and only when the user requests migration.
export async function legacyKit() {
  const name = '/firebird-browser';
  if (!indexedDB.databases || !(await indexedDB.databases()).some(db => db.name === name)) return;
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open(name);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    const read = path => new Promise((resolve, reject) => {
      const req = db.transaction('FILE_DATA').objectStore('FILE_DATA').get(path);
      req.onsuccess = () => resolve(req.result?.contents);
      req.onerror = () => reject(req.error);
    });
    const saved = await read(name + '/active.json');
    if (!saved) return;
    const {directory} = JSON.parse(text.decode(saved));
    if (!/^\/firebird-browser\/kit-[0-9a-f-]+$/.test(directory)) return;
    const rom = await read(directory + '/boot1.img');
    const flash = await read(directory + '/flash.img');
    if (!rom || !flash) return;
    return [new File([rom], 'boot1.img'), new File([flash], 'flash.img')];
  } finally { db.close(); }
}
