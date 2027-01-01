import {test,expect} from '@playwright/test';

const press=async(p,...keys)=>{for(const k of keys) await p.keyboard.press(k);};
const tap=async(p,...keys)=>{for(const k of keys) await p.locator('[data-key="'+k+'"]').click();};
const tab=p=>p.locator('[data-cmd="book:sorter"]');
const answer=p=>p.locator('output').last();
const plotted=p=>p.locator('#plot [data-cmd="plot:edit:0"]');
const form=p=>p.locator('form[data-panel=save-scratch]');
async function evaluate(p,q,result) {
  await p.keyboard.type(q);
  await press(p,'Enter');
  await expect(answer(p)).toHaveText(result);
}
async function fits(p) {
  const screen=await p.locator('#screen').boundingBox();
  const panel=await p.locator('#dialog').boundingBox();
  for(const [axis,dim] of [['x','width'],['y','height']]) {
    expect(panel[axis]).toBeGreaterThanOrEqual(screen[axis]-.5);
    expect(panel[axis]+panel[dim]).toBeLessThanOrEqual(screen[axis]+screen[dim]+.5);
  }
  expect(await p.locator('#dialog-body').evaluate(d=>d.scrollWidth<=d.clientWidth+1 && d.scrollHeight<=d.clientHeight+1)).toBe(true);
}
test.beforeEach(async({page:p})=>{
  await p.goto('./');
  await p.locator('.home-menu').waitFor();
});
test('doc A creates two Scratchpad pages, doc B clears just the originals, Save As and Current survive reload',async({page:p})=>{
  await press(p,'a');
  await evaluate(p,'n:=1/3','1/3');
  await tap(p,'scratch');
  await p.keyboard.type('x^2');
  await press(p,'Enter');
  await expect(plotted(p)).toBeVisible();
  await tap(p,'doc');
  await expect(p.locator('[data-menu=doc] small')).toHaveText(['1','2','3','4','5','6','7','8','A','B']);
  await tap(p,'a');
  await expect(form(p)).toBeVisible();
  await expect(form(p).locator('[value=current]')).toBeDisabled();
  await fits(p);
  await tap(p,'Enter');
  await expect(tab(p)).toHaveText('1.1');
  await expect(answer(p)).toHaveText('1/3');
  await evaluate(p,'n+1/2','5/6');
  await press(p,'Control+ArrowRight');
  await expect(tab(p)).toHaveText('1.2');
  await expect(plotted(p)).toBeVisible();
  await press(p,'Control+s');
  await p.locator('[name=title]').fill('Scratchpad pages');
  await p.locator('dialog [type=submit]').click();
  await expect(p.locator('.app-bar')).toContainText('Scratchpad pages');
  await tap(p,'scratch');
  await expect(answer(p)).toHaveText('1/3');
  await press(p,'F3','b','Escape');
  await expect(answer(p)).toHaveText('1/3');
  await tap(p,'doc','b');
  await expect(p.locator('#dialog-title')).toContainText('Clear Scratchpad');
  await fits(p);
  await tap(p,'Enter');
  await expect(p.locator('.history')).toHaveCount(0);
  await tap(p,'scratch');
  await expect(p.locator('.graph-input')).toBeVisible();
  await expect(plotted(p)).toHaveCount(0);
  await tap(p,'Home');
  await p.locator('[data-home="5"]').click();
  await expect(tab(p)).toHaveText('1.2');
  await p.reload();
  await expect(plotted(p)).toBeVisible();
  await press(p,'Control+ArrowLeft');
  await expect(answer(p)).toHaveText('5/6');
  await evaluate(p,'n+1','4/3');
});
test('Current preserves variables in another problem, selective controls and Settings & Status work with keyboard',async({page:p})=>{
  await press(p,'ArrowRight','1','1');
  await evaluate(p,'n:=7','7');
  await press(p,'F3','7','4');
  await expect(p.locator('#dialog-title')).toHaveText('Handheld Status');
  await press(p,'Enter');
  await expect(p.locator('#dialog')).toBeHidden();
  await tap(p,'Home');
  await p.locator('[data-home="0"]').click();
  await evaluate(p,'n:=9','9');
  await press(p,'F3','a');
  await expect(form(p).locator('[value=current]')).toBeChecked();
  await form(p).locator('[name=graph]').uncheck();
  await form(p).locator('[name=calculate]').uncheck();
  await expect(form(p).locator('[type=submit]')).toBeDisabled();
  await press(p,'Space');
  await expect(form(p).locator('[name=calculate]')).toBeChecked();
  await form(p).locator('[value=new]').focus();
  await tap(p,'Enter');
  await expect(form(p).locator('[value=new]')).toBeChecked();
  await press(p,'ArrowDown','Enter','Tab','Enter');
  await expect(tab(p)).toHaveText('2.1');
  await expect(p.locator('.lcd-tabs button[aria-label="Next page"]')).toBeDisabled();
  await evaluate(p,'n+1','10');
  await press(p,'Control+ArrowLeft');
  await evaluate(p,'n+1','8');
  await p.reload();
  await expect(tab(p)).toHaveText('1.1');
  await press(p,'Control+ArrowRight');
  await expect(answer(p)).toHaveText('10');
});
