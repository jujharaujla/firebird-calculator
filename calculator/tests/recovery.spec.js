import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const open=async(page,path='./')=>{
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/ready/);
};
const calc=async(page,q,result)=>{
  await page.keyboard.type(q);
  await page.keyboard.press('Enter');
  await expect(page.locator('output').last()).toHaveText(result);
};
const run=(p,a)=>p.locator('[data-action="'+a+'"]:visible').last().click();
const submit=p=>p.locator('dialog [type=submit]').click();
const exportWork=async p=>{
  const downloading=p.waitForEvent('download');
  await run(p,'export');
  return JSON.parse(await readFile(await (await downloading).path(),'utf8'));
};
const cached=p=>p.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('fb.tab-recovery:')));
const banner=p=>p.locator('#save-alert');

test('second tab warns, recovers the draft on reload and saves alongside the original Guest',async({page,context})=>{
  await open(page);
  await calc(page,'54+2','56');
  await expect(banner(page)).toBeHidden();
  const tab=await context.newPage();
  await tab.setViewportSize({width:375,height:812});
  await open(tab,'./index.html');
  await expect(banner(tab)).toContainText('Another tab');
  await expect(banner(tab).locator('button')).toBeInViewport();
  await calc(tab,'3+4','7');
  await tab.keyboard.type('9+');
  expect(await cached(tab)).toHaveLength(1);
  await tab.reload();
  await expect(tab.locator('.entry')).toHaveAttribute('aria-valuetext','9+');
  await expect(banner(tab)).toContainText('Reopened');
  await run(tab,'save-options');
  await run(tab,'recover-guest');
  await submit(tab);
  await expect(tab.locator('.form-error')).toContainText('other calculator tab');
  await page.close();
  await submit(tab);
  await expect(tab.locator('dialog')).toBeHidden();
  await expect(banner(tab)).toBeHidden();
  expect(await cached(tab)).toEqual([]);
  await tab.reload();
  await expect(tab.locator('output').last()).toHaveText('7');
  await expect(tab.locator('.entry')).toHaveAttribute('aria-valuetext','9+');
  await run(tab,'settings'); await run(tab,'storage');
  const work=await exportWork(tab);
  expect(work.documents[0].history[0].v).toBe(56);
  expect(work.documents[1].title).toBe('Recovered Scratchpad');
  expect(work.documents).toHaveLength(2);
});

test('add as copies imports a backup twice without overwriting Scratchpad',async({page:p})=>{
  await open(p);
  await calc(p,'9*8','72');
  await run(p,'settings'); await run(p,'storage');
  const first=await exportWork(p);
  await p.locator('#close-dialog').click();
  await calc(p,'6*8','48');
  for (let i=0;i<2;i++) {
    await run(p,'settings'); await run(p,'storage');
    const chooser=p.waitForEvent('filechooser');
    await run(p,'add-copies');
    await (await chooser).setFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(first))});
    await expect(p.locator('#dialog-title')).toHaveText('Add as copies?');
    await submit(p);
    await expect(p.locator('dialog')).toBeHidden();
  }
  await p.reload();
  await expect(p.locator('output').last()).toHaveText('72');
  await run(p,'settings'); await run(p,'storage');
  const result=await exportWork(p);
  expect(result.documents[0].history.at(-1).v).toBe(48);
  expect(result.documents.map(d=>d.title)).toEqual(['Scratchpad','Recovered Scratchpad','Recovered Scratchpad (2)']);
});

test('unavailable storage keeps the warning and offers a download without any reload button',async({page:p})=>{
  await p.addInitScript(()=>{
    for (const key of ['indexedDB','sessionStorage']) Object.defineProperty(window,key,{get(){throw new DOMException('Disabled','SecurityError');}});
  });
  await open(p);
  await calc(p,'4+1','5');
  await expect(banner(p)).toContainText('reloading');
  await run(p,'save-options');
  await expect(p.locator('dialog [data-action=reload]')).toHaveCount(0);
  expect((await exportWork(p)).documents[0].history[0].v).toBe(5);
});
test('scrolling past tall fractions keeps an error above the last answer on a phone',async({page:p})=>{
  await p.setViewportSize({width:320,height:568});
  await open(p);
  for(const q of ['25/6','17/3','92/7','53/9','44/13'])await calc(p,q,q);
  await p.keyboard.type('44/(13-13)');
  await p.keyboard.press('Enter');
  await expect(p.locator('.lcd-error')).toContainText('Cannot divide by zero');
  const error=await p.locator('.lcd-error').boundingBox();
  const scroll=await p.locator('.tape').boundingBox();
  const answer=await p.locator('output').last().boundingBox();
  const rail=await p.locator('.history-rail').boundingBox();
  expect(scroll.y).toBeGreaterThanOrEqual(error.y+error.height-1);
  expect(answer.y).toBeGreaterThanOrEqual(scroll.y-1);
  expect(answer.y+answer.height).toBeLessThanOrEqual(scroll.y+scroll.height+1);
  expect(answer.x+answer.width).toBeLessThan(rail.x);
  await p.locator('[data-key=Control]').click();
  await p.locator('[data-key=Backspace]').click();
  await calc(p,'44/(13-5)','11/2');
  await expect(p.locator('.lcd-error')).toHaveCount(0);
});

test('a calculation error leaves the entire editable fraction visible and clears on correction',async({page:p})=>{
  await open(p);
  await p.keyboard.type('1/0');
  await p.keyboard.press('Enter');
  await expect(p.locator('.lcd-error')).toContainText('Cannot divide by zero');
  const error=await p.locator('.lcd-error').boundingBox();
  const entry=await p.locator('.entry').boundingBox();
  expect(entry.y).toBeGreaterThanOrEqual(error.y+error.height-1);
  await p.keyboard.press('Backspace');
  await p.keyboard.press('2');
  await expect(p.locator('.lcd-error')).toHaveCount(0);
  await expect(p.locator('.entry')).toHaveAttribute('aria-valuetext','1/2');
});
