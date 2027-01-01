// Local-only profile storage. Keep secrets, work and firmware out of cookies.
const bytes = new TextEncoder();
const text = new TextDecoder();
const random = n => crypto.getRandomValues(new Uint8Array(n));
const fileMode=location.protocol==='file:';
// The hosted handheld moved one level below the existing site. Use the
// original path for preferences so Remember me and sign-out still agree.
const cookiePath = new URL('.', location.href).pathname.replace(/^\/firebird-calculator\/handheld\/$/,'/firebird-calculator/');
const day = 86400;
const guest = { id: 'guest', name: 'Guest' };
const rememberKey = 'remembered-session';
const configKey = 'view';
const rounds = 600000;

export const cookie = {
  get(key) {
    try {
      if (fileMode) {
        const pref=JSON.parse(localStorage.getItem('firebird:'+key));
        if (pref?.expiry>Date.now()) return pref.value;
        return;
      }
      return document.cookie.split(/;\s*/).find(row => row.startsWith('fb_' + key + '='))?.split('=')[1];
    } catch { return undefined; }
  },
  set(key, value, days = 30) {
    try {
      if (fileMode) {
        if (days) localStorage.setItem('firebird:'+key,JSON.stringify({value,expiry:Date.now()+days*day*1000}));
        else localStorage.removeItem('firebird:'+key);
        return this.get(key)===(days?value:undefined);
      }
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

// Large binary fields are stored as bounded records in a single IndexedDB
// transaction. This also works in ephemeral WebKit stores without Blob support.
const chunkSize = 8 * 1024 * 1024;
const chunkKeys = name => IDBKeyRange.bound([name,0],[name,255]);
async function pack(key, name, value) {
  const raw = value instanceof ArrayBuffer;
  if (!key) return { raw, data:value };
  const iv = random(12);
  const data = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: bytes.encode(name)},
    key, raw ? value : bytes.encode(JSON.stringify(value)));
  return { raw, iv, data };
}
async function unpack(key, name, record) {
  if (!record) return null;
  const data=record.data;
  if (!key && !record.iv) return data;
  if (!record.iv || !key) throw Error('Incompatible saved profile.');
  const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: record.iv,
    additionalData: bytes.encode(name)}, key, data);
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

  async init({guestOnly=false}={}) {
    if (this.available || this.#release) throw Error('Local storage is already open.');
    if (navigator.locks) {
      const acquire = () => new Promise((resolve, reject) => {
        navigator.locks.request('firebird-web-v2', {ifAvailable: true}, lock => {
          resolve(!!lock);
          if (lock) return new Promise(release => { this.#release = release; });
        }).catch(reject);
      });
      if (!await acquire()) {
        // A document being reloaded may still be releasing its Web Lock.
        await new Promise(resolve=>setTimeout(resolve,150));
        if (!await acquire()) throw Error('Another tab has your saves open. This tab is temporary.');
      }
    }
    this.#db = await open();
    const disconnect = () => {
      if (!this.#db) return;
      this.close();
      this.onDisconnect?.();
    };
    this.#db.onversionchange = disconnect;
    this.#db.onclose = disconnect;
    if (guestOnly) return;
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
    this.#release = null;
  }

  #read(id) {
    return new Promise((resolve, reject) => {
      const store=this.#db.transaction('files').objectStore('files');
      const req = store.get(id);
      req.onsuccess = () => {
        const record=req.result;
        if (!record?.chunks) return resolve(record);
        const {chunks,length}=record;
        const invalid=()=>reject(Error('Incomplete local save.'));
        if (!Number.isInteger(length) || length<1 || length>256*1024*1024 ||
            chunks!==Math.ceil(length/chunkSize)) return invalid();
        const result=new Uint8Array(length);
        let remaining=chunks;
        for (let i=0;i<chunks;i++) {
          const part=store.get([id,i]);
          part.onerror=()=>reject(part.error);
          part.onsuccess=()=>{
            const start=i*chunkSize;
            if (!(part.result instanceof ArrayBuffer) || part.result.byteLength!==Math.min(chunkSize,length-start)) return invalid();
            result.set(new Uint8Array(part.result),start);
            if (!--remaining) resolve({...record,data:result.buffer});
          };
        }
      };
      req.onerror = () => reject(req.error);
    });
  }

  // Encrypt before opening a transaction. IndexedDB will auto-commit if an
  // async task (e.g. WebCrypto) yields in the middle of a transaction.
  #commit(changes,progress) {
    return new Promise((resolve, reject) => {
      const tx = this.#db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error('Local save interrupted.'));
      try {
        for (const [name, value] of changes) {
          // Replace chunks and their metadata atomically, including on
          // rollback, a smaller subsequent snapshot, and profile deletion.
          if (name instanceof IDBKeyRange) { store.delete(name); continue; }
          if (value===null || /:(flash|recovery|snapshot|workspace)$/.test(name)) store.delete(chunkKeys(name));
          if (value === null) store.delete(name);
          else if (value.data instanceof ArrayBuffer && value.data.byteLength>chunkSize) {
            const {data,...meta}=value;
            const length=data.byteLength, chunks=Math.ceil(length/chunkSize);
            store.put({...meta,chunks,length},name);
            for (let i=0;i<chunks;i++) {
              const request=store.put(data.slice(i*chunkSize,(i+1)*chunkSize),[name,i]);
              if (progress && name.endsWith(':flash'))request.onsuccess=()=>
                progress(Math.min(100,Math.round((i+1)*chunkSize*100/length)));
            }
          } else store.put(value, name);
        }
        // Submit all queued changes immediately, including a navigation
        // followed by a reload. Complete and abort still decide the result.
        tx.commit?.();
      } catch (err) {
        try { tx.abort(); } catch { /* Some storage failures already aborted it. */ }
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
      profile = { name, salt, check: await pack(key, id, id), terms: '2026-12-30' };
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

  async systemIds() {
    if (!this.#db) return [];
    const prefix=this.profile.id+':systems:';
    const keys=await new Promise((resolve,reject)=>{
      const store=this.#db.transaction('files').objectStore('files');
      const req=store.getAllKeys(IDBKeyRange.bound(prefix,prefix+'\uffff'));
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    return keys.map(k=>k.slice(prefix.length)).filter(k=>/^[a-f0-9]{24}:kit$/.test(k)).map(k=>k.slice(0,-4));
  }

  async get(file) {
    if (!this.#db) return null;
    const name = this.profile.id + ':' + file;
    return unpack(this.#key, name, await this.#read(name));
  }

  async save(files,progress) {
    if (!this.#db) throw Error('Storage unavailable. Export a copy before leaving.');
    const { id } = this.profile;
    const key = this.#key;
    const changes = [];
    for (const [file, value] of Object.entries(files)) {
      const name = id + ':' + file;
      changes.push([name, value === null ? null : await pack(key, name, value)]);
    }
    await this.#commit(changes,progress);
  }

  async erase() {
    const { id } = this.profile;
    const changes = ['workspace','kit','rom','flash','snapshot','mode','recovery','artwork','slot','startup'].map(file => [id + ':' + file, null]);
    // Remove every additional machine, including all array-keyed chunks.
    // Use two separators so this cannot overlap the profile:NAME records.
    const prefix=id+':systems:';
    changes.push([IDBKeyRange.bound(prefix,prefix+'\uffff'),null],
      [IDBKeyRange.bound([prefix],[prefix+'\uffff']),null]);
    changes.push([rememberKey, null], ['profile:' + id, null]);
    await this.#commit(changes);
    cookie.remove('resume');
    cookie.remove(configKey);
    cookie.remove('size');
    cookie.remove('studio_size');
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
