import { test, expect, chromium } from '@playwright/test';

const action = (page,name) => page.locator('[data-action="'+name+'"]:visible').last().click();
const submit = page => page.locator('dialog [type=submit]').click();
const ready = page => expect(page.locator('body')).toHaveClass(/ready/);
const result = page => page.locator('output').last();

async function signIn(page,{create=false,remember=false,copy=false}={}) {
  await action(page,'profile');
  if (create) await action(page,'create');
  await page.locator('[name=profile]').fill('Visible name');
  await page.locator('[name=passphrase]').fill('temporary example password');
  if (create) {
    await page.locator('[name=confirmation]').fill('temporary example password');
    await page.locator('[name=agree]').check();
    if (copy) await page.locator('[name=copy]').check();
  }
  if (remember) await page.locator('[name=remember]').check();
  await submit(page);
  await expect(page.locator('dialog')).not.toBeVisible();
  await expect(page.locator('#profile')).toHaveText('Visible name');
  await ready(page);
}
async function calculate(page,text,answer) {
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await expect(result(page)).toHaveText(answer);
}
async function save(page) {
  await action(page,'save');
  await expect(page.locator('#notice')).toHaveText('Calculator saved in this browser.');
}

async function stored(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve,reject)=>{
      const request = indexedDB.open('firebird-calculator-v2');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const data = await new Promise((resolve,reject)=>{
      const store = db.transaction('files').objectStore('files');
      const items = store.getAll(), names = store.getAllKeys();
      names.onsuccess = () => resolve(Object.fromEntries(names.result.map((key,i)=>[key,items.result[i]])));
      names.onerror = () => reject(names.error);
    });
    db.close();
    const w = data['visible name:workspace'];
    const session = data['remembered-session'];
    return {
      containsPassphrase: JSON.stringify(data).includes('temporary example password'),
      hasProfile: !!data['profile:visible name'],
      remembered: !!session,
      sessionCanExport: session?.key.extractable,
      isEncrypted: w?.iv?.byteLength === 12 && w.data instanceof ArrayBuffer,
      guestAnswer: data['guest:workspace']?.data?.documents[0].history.at(-1)?.v,
    };
  });
}

test('remembered and signed-out profiles survive a full browser restart',async ({baseURL,browserName},info)=>{
  test.skip(browserName !== 'chromium','Exercise a complete process restart with Chromium.');
  test.setTimeout(100000);
  const path = info.outputPath('fresh-browser-data');
  const launch = () => chromium.launchPersistentContext(path,{
    channel:info.project.use.channel,baseURL,headless:true,viewport:{width:1366,height:850},
  });
  let context = await launch();
  async function openPage() {
    const page = context.pages()[0] || await context.newPage();
    await page.goto('./');
    await ready(page);
    return page;
  }
  try {
    let page = await openPage();
    await expect(page.locator('.home-menu')).toBeVisible();
    expect((await context.cookies()).filter(c=>c.name.startsWith('fb_'))).toEqual([]);
    await calculate(page,'3*3','9');
    await signIn(page,{create:true,remember:true,copy:true});
    await expect(result(page)).toHaveText('9');
    await calculate(page,'ans*5','45');
    await action(page,'expand');
    await save(page);
    const data = await stored(page);
    expect(data).toEqual({containsPassphrase:false,hasProfile:true,remembered:true,
      sessionCanExport:false,isEncrypted:true,guestAnswer:9});
    const url = new URL(page.url());
    const cookies = (await context.cookies()).filter(c=>c.name.startsWith('fb_'));
    expect(cookies.map(c=>c.name).sort()).toEqual(['fb_resume','fb_view']);
    for (const c of cookies) {
      expect(c.path).toBe(new URL('.',url).pathname);
      expect(c.sameSite).toBe('Strict');
      expect(c.secure).toBe(url.protocol==='https:');
      expect(c.expires).toBeGreaterThan(Date.now()/1000);
    }
    await context.close();
    context = await launch();
    page = await openPage();
    await expect(page.locator('#profile')).toHaveText('Visible name');
    await expect(page.locator('body')).toHaveClass(/wide/);
    await expect(result(page)).toHaveText('45');
    await action(page,'profile');
    await action(page,'signout');
    await expect(result(page)).toHaveText('9');
    expect((await stored(page)).remembered).toBe(false);
    await context.close();
    context = await launch();
    page = await openPage();
    await expect(page.locator('#profile')).toHaveText('Sign in');
    await expect(result(page)).toHaveText('9');
    await signIn(page);
    await expect(result(page)).toHaveText('45');
    await page.reload();
    await ready(page);
    await expect(page.locator('#profile')).toHaveText('Sign in');
    await expect(result(page)).toHaveText('9');
  } finally { await context.close(); }
});

test('answers are saved before presentation even with slow writes and immediate reloads',async ({page})=>{
  await page.addInitScript(()=>{
    // Delay encryption completion to expose premature "saved" states.
    const original = SubtleCrypto.prototype.encrypt;
    SubtleCrypto.prototype.encrypt = async function(...args) {
      const result = await original.apply(this,args);
      await new Promise(resolve=>setTimeout(resolve,80));
      return result;
    };
  });
  await page.goto('./');
  await ready(page);
  await calculate(page,'6*7','42');
  await page.reload();
  await ready(page);
  await expect(result(page)).toHaveText('42');
  await signIn(page,{create:true,remember:true});
  for (const [expr,answer] of [['3*5','15'],['ans+20','35']]) {
    await calculate(page,expr,answer);
    await page.reload();
    await ready(page);
    await expect(result(page)).toHaveText(answer);
  }
  await page.locator('[data-key=Home]').click();
  await expect(page.locator('.home-menu')).toBeVisible();
  await page.reload();
  await expect(page.locator('.home-menu')).toBeVisible();
  await action(page,'firmware');
  await action(page,'device-settings');
  await page.locator('select[name=face]').selectOption('firebird');
  await submit(page);
  await expect(page.locator('.firebird')).toBeVisible();
  await page.reload();
  await expect(page.locator('.firebird .home-menu')).toBeVisible();
  await page.keyboard.press('a');
  await expect(result(page)).toHaveText('35');
  // These keystrokes arrive before the delayed settings write completes.
  await action(page,'settings');
  await page.locator('select[name=mode]').selectOption('approximate');
  await submit(page);
  await calculate(page,'1/4','0.25');
  await page.reload();
  await expect(result(page)).toHaveText('0.25');
});

test('browser blocking cookies still saves locally without leaving a remembered key',async ({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(document,'cookie',{configurable:true,
      get(){throw new DOMException('Cookies unavailable','SecurityError');},
      set(){throw new DOMException('Cookies unavailable','SecurityError');}});
  });
  await page.goto('./');
  await ready(page);
  await calculate(page,'2+2','4');
  await signIn(page,{create:true,remember:true});
  await expect(page.locator('#notice')).toContainText('cookies are disabled');
  await calculate(page,'5*2','10');
  await save(page);
  expect((await stored(page)).remembered).toBe(false);
  await page.reload();
  await ready(page);
  await expect(page.locator('#profile')).toHaveText('Sign in');
  await expect(result(page)).toHaveText('4');
  await signIn(page);
  await expect(result(page)).toHaveText('10');
});

test('without IndexedDB, the calculator boots and offers a workspace download',async ({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('No IndexedDB','SecurityError');}});
  });
  await page.goto('./');
  await ready(page);
  await expect(page.locator('#save-state')).toHaveText('Temporary session');
  await calculate(page,'5^2','25');
  await action(page,'save');
  await expect(page.locator('#dialog-title')).toHaveText('Temporary session');
  await expect(page.locator('dialog [data-action=erase]')).toHaveCount(0);
  const file = page.waitForEvent('download');
  await action(page,'export');
  expect((await file).suggestedFilename()).toBe('Firebird-workspace.json');
});

test('clearing a remember cookie retires its key on the next launch',async ({page,context})=>{
  await page.goto('./');
  await ready(page);
  await signIn(page,{create:true,remember:true});
  await calculate(page,'15+5','20');
  await save(page);
  await context.clearCookies({name:'fb_resume'});
  await page.reload();
  await ready(page);
  await expect(page.locator('#profile')).toHaveText('Sign in');
  expect((await stored(page)).remembered).toBe(false);
  await signIn(page);
  await expect(result(page)).toHaveText('20');
});

test('recovering a second tab adds only to Guest and keeps the remembered profile separate',async({page,context})=>{
  await page.goto('./');
  await ready(page);
  await calculate(page,'13*4','52');
  await signIn(page,{create:true,remember:true});
  await calculate(page,'7*8','56');
  await save(page);
  expect(await page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('fb.tab-recovery:')))).toEqual([]);
  const second=await context.newPage();
  await second.goto('./');
  await ready(second);
  await calculate(second,'5*5','25');
  await page.close();
  await action(second,'save-options');
  await action(second,'recover-guest');
  await submit(second);
  await expect(second.locator('dialog')).toBeHidden();
  await expect(second.locator('#profile')).toHaveText('Sign in');
  await expect(result(second)).toHaveText('25');
  await second.reload();
  await ready(second);
  await expect(second.locator('#profile')).toHaveText('Visible name');
  await expect(result(second)).toHaveText('56');
  await action(second,'profile');
  await action(second,'signout');
  await expect(second.locator('#profile')).toHaveText('Sign in');
  await expect(result(second)).toHaveText('25');
  await second.keyboard.press("Home"); await second.keyboard.press("a");
  await expect(result(second)).toHaveText('52');
});

test('failed writes remain visible until a real save succeeds',async({page})=>{
  await page.goto('./');
  await ready(page);
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    window.resumeWrites=()=>{IDBObjectStore.prototype.put=put;};
    IDBObjectStore.prototype.put=function(value,name){
      if(name==='guest:workspace') throw new DOMException('Full','QuotaExceededError');
      return put.call(this,value,name);
    };
  });
  await calculate(page,'34*2','68');
  await expect(page.locator('#save-head')).toHaveText('Changes unsaved');
  await action(page,'save');
  await expect(page.locator('#save-alert')).toBeVisible();
  await page.evaluate(()=>window.resumeWrites());
  await save(page);
  await expect(page.locator('#save-alert')).toBeHidden();
  await page.reload();
  await expect(result(page)).toHaveText('68');
});
