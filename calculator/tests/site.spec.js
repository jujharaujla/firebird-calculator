import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const button = (page,key) => page.locator('[data-key="'+key+'"]');
const act = (page,name) => page.locator('[data-action="'+name+'"]:visible').last().click();
const key = (page,k) => button(page,k).click();
const output = page => page.locator('output').last();
const submit = page => page.locator('dialog button[type=submit]').click();
const ready = page => expect(page.locator('body')).toHaveClass(/ready/);

async function expression(page,expr,result) {
  await page.keyboard.type(expr);
  await page.keyboard.press('Enter');
  await expect(output(page)).toHaveText(result);
}
async function createProfile(page,remember=true) {
  await act(page,'profile');
  await act(page,'create');
  await page.locator('input[name=profile]').fill('Orion');
  await page.locator('[name=passphrase]').fill('placeholder test words');
  await page.locator('[name=confirmation]').fill('placeholder test words');
  if (remember) await page.locator('[name=remember]').check();
  await page.locator('[name=agree]').check();
  await submit(page);
  await expect(page.locator('dialog')).not.toBeVisible();
  await ready(page);
  await expect(page.locator('#profile')).toHaveText('Orion');
}

test.beforeEach(async ({page})=>{
  await page.goto('./');
  await ready(page);
  await expect(page.locator('.home-menu')).toBeVisible();
});

test('instant numeric boot, expressions, history, recovery and reload',async ({page})=>{
  await expression(page,'2+3*4','14');
  await expression(page,'a:=sqrt(64)','8');
  await expression(page,'a^2+ans','72');
  await page.keyboard.type('1/0');
  await page.keyboard.press('Enter');
  await expect(page.locator('.lcd-error')).toContainText('divide by zero');
  await key(page,'Control');
  await key(page,'Backspace');
  await expression(page,'cos(0)','1');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.entry-text')).toHaveText('cos(0)');
  await act(page,'save');
  await expect(page.locator('#notice')).toContainText('saved in this browser');
  await page.reload();
  await ready(page);
  await expect(output(page)).toHaveText('1');
  await expect(page.locator('.entry-text')).toHaveText('cos(0)');
  await page.keyboard.press('Enter');
  await expression(page,'a+2','10');
  await act(page,'power');
  await expect(page.locator('#mode')).toHaveText('Powered off');
  await key(page,'Home');
  await ready(page);
  await expect(output(page)).toHaveText('10');
});

test('editing, undo and natural notation work together at the entry limit',async ({page})=>{
  await page.keyboard.type('38');
  await page.keyboard.press('Control+z');
  await expect(page.locator('.entry-text')).toHaveText('3');
  await expression(page,'/7','3/7');
  await expect(page.locator('.ratio')).toHaveCount(2);
  await expression(page,'2^3+sqrt(16','12');
  await expect(page.locator('.history sup')).toHaveText('3');
  await expect(page.locator('.history .radical span')).toHaveText('16');
  await page.evaluate(()=>{
    const clip = new DataTransfer();
    clip.setData('text/plain','3'.repeat(240));
    const paste = new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(paste,'clipboardData',{value:clip});
    document.body.dispatchEvent(paste);
  });
  await expect(page.locator('.entry-text')).toHaveText('3'.repeat(240));
  await key(page,'Backspace');
  await expect(page.locator('.entry-text')).toHaveText('3'.repeat(239));
  await key(page,'Control');
  await key(page,'Escape');
  await expect(page.locator('.entry-text')).toHaveText('3'.repeat(240));
});

test('on-screen math keys, modifiers, settings, menus and screenshots',async ({page})=>{
  for (const k of ['7','*','8','Enter']) await key(page,k);
  await expect(output(page)).toHaveText('56');
  for (const k of ['Control','square','9',')','Enter']) await key(page,k);
  await expect(output(page)).toHaveText('3');
  await act(page,'settings');
  await page.locator('[name=degrees]').selectOption('deg');
  await submit(page);
  await act(page,'settings');
  await act(page,'device-settings');
  await page.locator('[name=face]').selectOption('dark');
  await submit(page);
  await expect(page.locator('body')).not.toHaveClass(/white/);
  await act(page,'settings');
  await act(page,'device-settings');
  await page.locator('[name=face]').selectOption('white');
  await submit(page);
  await expect(page.locator('body')).toHaveClass(/white/);
  for (const k of ['trig','1','3','0',')','Enter']) await key(page,k);
  await expect(output(page)).toHaveText('0.5');
  await key(page,'Home');
  await key(page,'ArrowDown');
  await key(page,'select');
  await expect(page.locator('#plot svg')).toBeVisible();
  const dl = page.waitForEvent('download',{timeout:9000});
  await act(page,'capture');
  const file = await dl;
  expect(file.suggestedFilename()).toBe('Firebird-screen.png');
  const png = await readFile(await file.path());
  expect(png.subarray(1,4).toString()).toEqual('PNG');
  expect(png.length).toBeGreaterThan(3000);
});

test('graphs, trace, multiple curves and table values',async({page})=>{
  await act(page,'expand');
  await page.keyboard.press('b');
  await page.keyboard.type('x^2');
  await page.keyboard.press('Enter');
  await expect(page.locator('#plot svg path[stroke="#0824ed"]')).toBeVisible();
  await expect(page.locator('.graph-input')).toHaveCount(0);
  await page.keyboard.press('Control+g');
  const box = await page.locator('.graph-input').boundingBox();
  const editor = await page.locator('.entry-text').boundingBox();
  expect(editor.y + editor.height/2).toBeLessThan(box.y + box.height);
  await page.locator('#plot').click();
  await expect(page.locator('#trace')).toHaveAttribute('aria-label',/f1, x = .*y = /);
  await page.locator('[aria-label="Exit Graph Trace"]').click();
  await page.locator('[data-cmd=next]').click();
  await page.keyboard.type('cos(x)');
  await page.keyboard.press('Enter');
  await expect(page.locator('#plot svg path[stroke="#c31727"]')).toBeVisible();
  await page.locator('[data-cmd=table]').click();
  await expect(page.locator('tbody tr').nth(3).locator('td')).toHaveText(['0','0','1']);
  await page.locator('[data-cmd=more]').click();
  await expect(page.locator('tbody tr').first().locator('td').first()).toHaveText('2');
});

test('graph analysis plots a tangent, integral and zero on the emulated screen',async({page})=>{
  await page.keyboard.press('b');
  await page.keyboard.type('x^2');
  await page.keyboard.press('Enter');
  const analyze = async (kind,from,to) => {
    await page.locator('[data-cmd=analysis]').click();
    await page.locator('[name=kind]').selectOption(kind);
    await page.locator('[name=from]').fill(String(from));
    if (to != null) await page.locator('[name=to]').fill(String(to));
    await submit(page);
    await expect(page.locator('dialog')).not.toBeVisible();
  };
  await analyze('slope',2);
  await expect(page.locator('#trace')).toContainText('dy/dx ≈ 4');
  await expect(page.locator('#plot svg circle')).toBeVisible();
  await analyze('area',0,3);
  await expect(page.locator('#trace')).toContainText('≈ 9');
  await expect(page.locator('#plot svg path[fill-opacity]')).toBeVisible();
  await analyze('zero',-1,1);
  await expect(page.locator('#trace')).toContainText('(0, 0)');
  await page.keyboard.press('Escape');
  await expect(page.locator('#trace')).not.toBeVisible();
  await expect(page.locator('#plot svg')).toBeVisible();
});

test('guest isolation, remember me, sign-out, wrong passphrase and deletion',async ({page,context})=>{
  const requests = [];
  page.on('request',request=>requests.push(request));
  await expression(page,'3+4','7');
  await createProfile(page);
  await expression(page,'7*7','49');
  await act(page,'save');
  await expect(page.locator('#notice')).toContainText('saved in this browser');
  expect((await context.cookies()).some(c=>c.name==='fb_resume' && c.value==='1')).toBe(true);
  await page.reload();
  await ready(page);
  await expect(page.locator('#profile')).toHaveText('Orion');
  await expect(output(page)).toHaveText('49');
  await act(page,'profile');
  await act(page,'signout');
  await expect(page.locator('#profile')).toHaveText('Sign in');
  await expect(output(page)).toHaveText('7');
  expect((await context.cookies()).some(c=>c.name==='fb_resume')).toBe(false);
  await act(page,'profile');
  await page.locator('input[name=profile]').fill('orion');
  await page.locator('[name=passphrase]').fill('wrong');
  await submit(page);
  await expect(page.locator('.form-error')).toContainText('did not unlock');
  await page.locator('[name=passphrase]').fill('placeholder test words');
  await submit(page);
  await expect(output(page)).toHaveText('49');
  await act(page,'profile');
  await act(page,'storage');
  await act(page,'erase');
  await submit(page);
  await expect(output(page)).toHaveText('7');
  const valid = new URL(page.url());
  for (const request of requests) {
    expect(request.method()).toBe('GET');
    const url = new URL(request.url());
    expect(url.origin).toBe(valid.origin);
    expect(url.search).toBe('');
    expect(request.url()).not.toMatch(/orion|placeholder|passphrase/i);
  }
});

test('documents, notes, workspace export, restore and safe display of text',async({page})=>{
  await act(page,'documents');
  await act(page,'new');
  await page.locator('input[name=title]').fill('Math <img>');
  await submit(page);
  await expect(page.locator('[data-menu=apps]')).toBeVisible();
  await page.keyboard.press('1');
  await expression(page,'4*8','32');
  await key(page,'Home');
  await page.getByRole('button',{name:'Notes',exact:true}).click();
  await page.locator('#notes').fill('Private work <script>alert(1)</script>');
  await act(page,'settings');
  await act(page,'storage');
  const download = page.waitForEvent('download');
  await act(page,'export');
  const json = await readFile(await (await download).path());
  const parsed = JSON.parse(json);
  const pages=parsed.documents[1].problems[0].pages;
  expect(pages[0].panes[0].history[0].v).toBe(32);
  expect(pages[1].panes[0].notes).toContain('Private work');
  expect(parsed.kit).toBeUndefined();
  await act(page,'erase');
  await submit(page);
  await expect(page.locator('.home-menu')).toBeVisible();
  await act(page,'settings');
  await act(page,'storage');
  await page.setInputFiles('#backup',{name:'backup.json',mimeType:'application/json',buffer:json});
  await expect(page.locator('#dialog-title')).toHaveText('Restore workspace?');
  await submit(page);
  await expect(page.locator('#notes')).toHaveValue('Private work <script>alert(1)</script>');
  await expect(page.locator('#display script, #display img')).toHaveCount(0);
  await act(page,'documents');
  await expect(page.locator('[data-action="open:1"]')).toContainText('Math <img>');
});

test('spreadsheet edits, recalculates, restores formulas, exports values and shares column data',async({page})=>{
  const cell = name=>page.locator('[data-cell="'+name+'"]');
  const enter = async value=>{
    await page.keyboard.type(value);
    await page.keyboard.press('Enter');
  };
  await page.locator('[data-home="10"]').click();
  await enter('3');
  await enter('5');
  await cell('B1').click();
  await enter('=sum(a1:a2)');
  await expect(cell('B1')).toHaveText('8');
  await cell('A1').click();
  await enter('10');
  await expect(cell('B1')).toHaveText('15');
  await page.reload();
  await ready(page);
  await expect(cell('B1')).toHaveText('15');
  await cell('B1').click();
  await expect(page.locator('.entry-text')).toHaveText('=sum(a1:a2)');
  await key(page,'menu');
  const download = page.waitForEvent('download');
  await page.getByRole('button',{name:/Export CSV/}).click();
  const file = await download;
  expect(await readFile(await file.path(),'utf8')).toBe('A,B,C\r\n10,15,\r\n5,,\r\n');
  await cell('A2').click();
  await key(page,'menu');
  await page.getByRole('button',{name:/Statistics for A/}).click();
  await expect(page.locator('#tool-results')).toContainText('Mean7.5');
});

test('geometry, data analysis and unit conversion',async({page})=>{
  await page.locator('[data-home="9"]').click();
  await page.keyboard.type('2');
  await expect(page.locator('#tool-results')).toContainText('12.56637');
  await key(page,'Home');
  await page.locator('[data-home="11"]').click();
  await page.keyboard.type('2,3,7');
  await expect(page.locator('#tool-results')).toContainText('Mean4');
  await key(page,'Home');
  await page.locator('[data-home="13"]').click();
  await expect(page.locator('.data-chart')).toBeVisible();
  await key(page,'menu');
  await page.getByRole('button',{name:/Unit conversion/}).click();
  await page.keyboard.type('2.54');
  await expect(page.locator('#tool-results')).toHaveText('in1');
});

test('second tab cannot overwrite active work',async({page,context})=>{
  await expression(page,'3*7','21');
  const second = await context.newPage();
  await second.goto(page.url());
  await ready(second);
  await expect(second.locator('#save-state')).toHaveText('Temporary session');
  await expression(second,'4*4','16');
  await second.close();
  await page.reload();
  await ready(page);
  await expect(output(page)).toHaveText('21');
});

test('terms, privacy, downloadable source and licenses are publicly reachable',async({page,request})=>{
  for (const href of ['terms.html','privacy.html','licenses.html']) {
    await expect(page.locator('footer a[href="./'+href+'"]')).toBeVisible();
    const result = await request.get('./'+href);
    expect(result.ok()).toBeTruthy();
    expect(await result.text()).toContain('Back to calculator');
  }
  const src = await request.get('./firebird-source.tar.gz');
  expect(src.ok()).toBeTruthy();
  expect((await src.body()).length).toBeGreaterThan(100000);
  const wasm = await request.get('./runtime/firebird.wasm');
  expect(wasm.headers()['content-type']).toContain('application/wasm');
  if (!process.env.FIREBIRD_TEST_URL) {
    expect((await request.post('./')).status()).toBe(405);
    expect((await request.get('./.env')).status()).toBe(404);
    expect((await request.get('./server.mjs')).status()).toBe(404);
  }
});

test('offline reload boots the ARM guest and restores local history',async({page,context,browserName})=>{
  test.skip(browserName !== 'chromium','Offline interception is tested with Chromium.');
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await expression(page,'9^2','81');
  await act(page,'save');
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await expect(output(page)).toHaveText('81');
  await expression(page,'ans+1','82');
});

test('all keypad controls fit the desktop and common phone viewports',async({page})=>{
  for (const [width,height] of [[1440,900],[1280,720],[1366,768],[390,844],[360,740],[375,667],[320,568],[844,390],[667,375],[568,320]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator('body')).toHaveClass(width>=560 && height<=500 ? /wide/ : /^(?!.*wide).*$/);
    const frame = await page.locator('.tool-rail').boundingBox();
    const keys = await page.locator('.key-panel').boundingBox();
    expect(frame.y+frame.height).toBeLessThanOrEqual(height);
    expect(keys.y+keys.height).toBeLessThanOrEqual(height);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('touch input does not double-enter keys', async ({browser,baseURL,browserName})=>{
  test.skip(browserName === 'firefox','Playwright touch emulation is checked on Chromium and WebKit.');
  const page = await browser.newPage({baseURL,viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await page.goto('./');
  await ready(page);
  for (const k of ['2','+','3','Enter']) await button(page,k).tap();
  await expect(output(page)).toHaveText('5');
  await page.context().close();
});
