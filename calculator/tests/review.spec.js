import { test, expect } from '@playwright/test';

const key = (page,k)=>page.locator('[data-key="'+k+'"]').click();
const press = (page,k)=>page.keyboard.press(k);
const output = page=>page.locator('.history output').last();
const home = (page,i)=>page.locator('[data-home="'+i+'"]');
async function expression(page,q,result,enter='Enter') {
  await page.keyboard.type(q);
  await press(page,enter);
  await expect(output(page)).toHaveText(result);
}
async function withinScreen(page,selector) {
  const item = page.locator(selector);
  await expect(item).toBeVisible();
  const outer = await page.locator('#screen').boundingBox(), box = await item.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(outer.x-1);
  expect(box.y).toBeGreaterThanOrEqual(outer.y-1);
  expect(box.x+box.width).toBeLessThanOrEqual(outer.x+outer.width+1);
  expect(box.y+box.height).toBeLessThanOrEqual(outer.y+outer.height+1);
}
test.beforeEach(async ({page})=>{
  await page.goto('./');
  await expect(page.locator('.home-menu')).toBeVisible();
});

test('Home uses the visible highlight after a shortcut, closing Settings and switching columns',async ({page})=>{
  await press(page,'ArrowRight');
  await press(page,'ArrowDown');
  await expect(home(page,3)).toHaveClass(/highlight/);
  await press(page,'5');
  await withinScreen(page,'#screen #dialog');
  await page.locator('#close-dialog').click();
  await expect(home(page,6)).toHaveClass(/highlight/);
  await key(page,'Enter');
  await expect(page.locator('[data-panel=settings-menu]')).toBeVisible();
  await key(page,'Escape');
  await key(page,'ArrowUp');
  await expect(home(page,5)).toHaveClass(/highlight/);
  await key(page,'ArrowLeft');
  await expect(home(page,1)).toHaveClass(/highlight/);
  await key(page,'Enter');
  await expect(page.locator('#plot')).toBeVisible();
  await key(page,'Home');
  await expect(home(page,1)).toHaveClass(/highlight/);
  await key(page,'Enter');
  await expect(page.locator('#plot')).toBeVisible();
});

test('Auto, decimal inputs, temporary approximation and exact storage survive a reload',async ({page})=>{
  await home(page,0).click();
  await expression(page,'1/2+1/3','5/6');
  await expect(output(page).locator('.ratio')).toBeVisible();
  await expression(page,'ans+1/6','1');
  await expression(page,'1.0/3','0.3333333333');
  await expression(page,'ans+1/6','0.5');
  await expression(page,'1/2+1/3','0.8333333333','Control+Enter');
  await expression(page,'x:=1/3','1/3');
  await page.reload();
  await expect(output(page)).toHaveText('1/3');
  await expression(page,'x+1/2','5/6');
  await expression(page,'x:=0.5','0.5');
  await expression(page,'x+1/3','0.8333333333');
});

test('Settings and its list boxes stay in the display and support the handheld keypad',async ({page})=>{
  await home(page,6).click();
  await key(page,'2');
  await withinScreen(page,'#screen #dialog');
  await page.locator('[name=mode]').click();
  await withinScreen(page,'.device-picker');
  await key(page,'ArrowDown');
  await key(page,'Enter');
  await expect(page.locator('[name=mode]')).toHaveValue('approximate');
  await page.locator('[name=degrees]').click();
  await page.locator('.device-picker button').nth(1).click();
  await page.locator('[name=digits]').click();
  await withinScreen(page,'.device-picker');
  await page.locator('.device-picker button').filter({hasText:/^Float 6$/}).click();
  await page.locator('dialog button[type=submit]').click();
  await home(page,0).click();
  await expression(page,'1/2+1/3','0.833333');
  await expression(page,'sin(90)','1');
  await page.reload();
  await expect(output(page)).toHaveText('1');
  await expression(page,'1/7','0.142857');
});

test('answers keep a clear right margin while the tape scrolls',async ({page})=>{
  for (const [q,a] of [['2^3^2','512'],['2(3+4)','14'],['x:=5','5'],['x+2','7'],['x+3','8'],['x+2','7']]) {
    await expression(page,q,a);
  }
  // Fill the available space even when input and output fit on the same row.
  await page.evaluate(()=>document.fonts.ready);
  const rows=page.locator('.history');
  let count=await rows.count();
  for (let i=0;i<14;i++) {
    if (await page.locator('.tape').evaluate(el=>el.scrollHeight>el.clientHeight)) break;
    await expression(page,'x+2','7');
    // Repeated answers have the same text. Wait for the new saved row.
    await expect(rows).toHaveCount(++count);
  }
  await expression(page,'x+2','7');
  await expect(rows).toHaveCount(++count);
  const {margin,overflow,visible}=await page.locator('.tape').evaluate(el=>{
    const last=el.querySelector('.history:last-child output').getBoundingClientRect();
    const box=el.getBoundingClientRect();
    return {margin:box.right-last.right,overflow:el.scrollHeight>el.clientHeight,visible:last.bottom<=box.bottom+1};
  });
  expect(overflow).toBe(true);
  expect(visible).toBe(true);
  expect(margin).toBeGreaterThanOrEqual(10);
});
