import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// This server intentionally mixes two releases. It serves only the explicit
// offline allowlist and is not needed when exercising a published site.
if (!process.env.FIREBIRD_TEST_URL) test('partial release cannot replace a working offline calculator',async({page,context,browserName})=>{
  test.skip(browserName!=='chromium','Uses Chromium service worker update interception.');
  test.setTimeout(90000);
  const worker=await readFile('dist/sw.js','utf8');
  const names=JSON.parse(worker.match(/^const FILES = (.+);$/m)[1]);
  const files=new Map(await Promise.all(names.map(async name=>[name,await readFile('dist/'+name)])));
  const hash=body=>'sha256-'+createHash('sha256').update(body).digest('base64');
  const original=files.get('index.html');
  const next=original.toString().replace(/data-release="[a-f0-9]+"/,'data-release="next"');
  expect(next).not.toEqual(original.toString());
  const update=worker.replace(/^const VERSION = .+;/,'const VERSION = "next";').replace(hash(original),hash(next));
  let stage='original',faults=0;
  const server=createServer((req,res)=>{
    const name=req.url.slice(1).split('?')[0]||'index.html';
    let body=files.get(name);
    if (name==='sw.js') body=stage==='original'?worker:update;
    if (name==='index.html'&&stage!=='original') body=next;
    if (!body) return res.writeHead(404).end();
    if (stage==='mixed' && name.endsWith('/calculator.bin')) {
      body=body.subarray(1);
      faults++;
    }
    const mime={js:'text/javascript',html:'text/html',css:'text/css',woff2:'font/woff2',png:'image/png',
      svg:'image/svg+xml',wasm:'application/wasm',webmanifest:'application/manifest+json'};
    res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
  });
  await new Promise(ready=>server.listen(0,'127.0.0.1',ready));
  const change=()=>page.evaluate(async()=>{
    const reg=await navigator.serviceWorker.ready;
    const status=new Promise(resolve=>reg.addEventListener('updatefound',()=>{
      const worker=reg.installing;
      worker.addEventListener('statechange',()=>{
        if (['activated','redundant'].includes(worker.state)) resolve(worker.state);
      });
    },{once:true}));
    await reg.update();
    return status;
  });
  try {
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    await expect(page.locator('.home-menu')).toBeVisible();
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const open=page.locator('#screen [data-action="open-update"]:visible');
    await expect(open).toHaveCount(0);
    await page.keyboard.type('1/2+1/3');
    await page.keyboard.press('Enter');
    await expect(page.locator('output')).toHaveText('5/6');
    stage='mixed';
    expect(await change()).toBe('redundant');
    expect(faults).toBeGreaterThan(0);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('output')).toHaveText('5/6');
    await context.setOffline(false);
    await page.keyboard.type('ans+1/6');
    stage='complete';
    expect(await change()).toBe('activated');
    await expect(page.locator('html')).toHaveClass(/update-ready/);
    await expect(page.locator('.entry')).toHaveAttribute('aria-valuetext','ans+1/6');
    await page.locator('[data-action=help]').click();
    await open.click();
    await expect(page.locator('#screen #dialog-title')).toHaveText('Calculator Update');
    await page.keyboard.press('Escape');
    await expect(page.locator('.entry')).toHaveAttribute('aria-valuetext','ans+1/6');
    await page.keyboard.press('F1');
    await expect(open).toHaveText('Update ready');
    await page.keyboard.press('a');
    await expect(page.locator('.entry')).toHaveAttribute('aria-valuetext','ans+1/6');
    await page.locator('[data-action=help]').click();
    await open.click();
    await context.setOffline(true);
    await page.locator('#dialog button[type=submit]').click();
    await expect(page.locator('html')).toHaveAttribute('data-release','next');
    await expect(open).toHaveCount(0);
    await expect(page.locator('output')).toHaveText('5/6');
    await expect(page.locator('.entry')).toHaveAttribute('aria-valuetext','ans+1/6');
    await page.keyboard.press('Enter');
    await expect(page.locator('output').last()).toHaveText('1');
  } finally {
    await context.setOffline(false);
    server.closeAllConnections();
    server.close();
  }
});
