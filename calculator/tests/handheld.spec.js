import {test,expect} from '@playwright/test';
const key=(p,k)=>p.locator('[data-key="'+k+'"]').click();
const home=(p,n)=>p.locator('[data-home="'+n+'"]').click();
const press=async(p,...keys)=>{for(const k of keys) await p.keyboard.press(k);};
const enter=async(p,line)=>{await p.keyboard.type(line);await press(p,'Enter');};
const submit=p=>p.locator('dialog button[type=submit]').click();
const tab=p=>p.locator('.lcd-tabs button.active');

test.beforeEach(async({page:p})=>{
  await p.goto('./');
  await expect(p.locator('.home-menu')).toBeVisible();
});
test('Home uses CX II screen proportions and Scratchpad tabs share the keypad',async({page:p})=>{
  const lcd=await p.locator('#screen').boundingBox();
  const item=async(selector,x,y,w,h)=>{
    const box=await p.locator(selector).boundingBox();
    for(const [actual,wanted] of [[box.x-lcd.x,x],[box.y-lcd.y,y],[box.width,w],[box.height,h]]) {
      expect(Math.abs(actual*320/lcd.width-wanted)).toBeLessThan(2);
    }
  };
  await expect(p.locator('body')).toHaveClass(/white/);
  await item('[data-home="0"]',10,53,143,20);
  await item('[data-home="6"]',167,133,146,20);
  await item('[data-home="7"]',23,171,34,34);
  await item('[data-home="13"]',263,171,34,34);
  await press(p,'a');
  await enter(p,'1 / 2 + 1 / 3');
  await expect(p.locator('.history .ratio')).toHaveCount(3);
  await expect(p.locator('output')).toHaveText('5/6');
  const row=await p.locator('.history').evaluate(b=>Math.abs(b.firstElementChild.getBoundingClientRect().y-b.lastElementChild.getBoundingClientRect().y));
  expect(row).toBeLessThan(2);
  await p.locator('.lcd-tabs [data-cmd=graph]').click();
  await expect(p.locator('.graph-input')).toBeVisible();
  await key(p,'scratch');
  await expect(p.locator('output')).toHaveText('5/6');
});

test('Home icons insert document pages, draft naming and setup persist separately from Scratchpad',async({page:p})=>{
  await home(p,7);
  await expect(tab(p)).toHaveText('1.1');
  await enter(p,'x:=7');
  await press(p,'Control+s');
  await p.locator('[name=title]').fill('Rates');
  await submit(p);
  await expect(p.locator('.app-bar > span')).toHaveText('Rates');
  await key(p,'Home'); await home(p,0);
  await enter(p,'x:=100');
  await key(p,'Home'); await home(p,7);
  await expect(tab(p)).toHaveText('1.2');
  await enter(p,'x+1');
  await expect(p.locator('output')).toHaveText('8');
  await p.locator('.lcd-tabs [aria-label="Page 1.1"]').click();
  await expect(p.locator('output')).toHaveText('7');
  await key(p,'Home');await home(p,6);await key(p,'3');
  await p.locator('[name=brightness]').selectOption('70');
  await p.locator('[name=face]').selectOption('dark');
  await submit(p);
  await p.locator('#save').click();
  await expect(p.locator('#notice')).toContainText('saved');
  await p.reload();
  await expect(p.locator('#screen')).toHaveCSS('filter','brightness(0.7)');
  await expect(p.locator('body')).not.toHaveClass(/white/);
  await home(p,5);
  await expect(p.locator('.app-bar > span')).toHaveText('Rates');
});

test('numbered graph menus, Ctrl+G, trace, bounds, split table and window settings',async({page:p})=>{
  await press(p,'b');
  await enter(p,'x^2');
  await expect(p.locator('.graph-input')).toHaveCount(0);
  await press(p,'Control+g');
  await expect(p.locator('.entry')).toHaveAttribute('aria-valuetext','x^2');
  await press(p,'Control+g','F4','6','1');
  await expect(p.locator('.bounds-overlay')).toContainText('lower bound?');
  await press(p,'ArrowRight','Enter');
  await expect(p.locator('.bounds-overlay')).toContainText('upper bound?');
  await press(p,'Enter');
  await expect(p.locator('#trace')).toContainText('(0, 0)');
  await press(p,'Escape','F4','5','1','ArrowRight');
  await expect(p.locator('#trace')).toContainText('f1: ( 0.3125 , 0.09765625 )');
  await press(p,'Escape','F4','7','1');
  await expect(p.locator('.linked-table tbody tr')).toHaveCount(5);
  await expect(p.locator('.linked-table tbody tr').first().locator('td')).toHaveText(['0','0']);
  await press(p,'Control+t','F4','4','1');
  await expect(p.locator('.linked-table')).toHaveCount(0);
  await p.locator('[name=xMin]').fill('-3');
  await p.locator('[name=xMax]').fill('3');
  await p.locator('[name=yMin]').fill('-2');
  await p.locator('[name=yMax]').fill('8');
  await submit(p);
  await expect(p.locator('#plot text').filter({hasText:/^−3$/})).toBeVisible();
  await press(p,'F4','2','1');
  await expect(p.locator('#plot text').filter({hasText:/^−3$/})).toHaveCount(0);
  await press(p,'F4','2','1','Tab');
  await enter(p,'1');
  await press(p,'F4','6','4','Enter','Enter');
  await expect(p.locator('#trace')).toContainText('Intersection');
});

test('additional functions survive a reload and a pole is not accepted as a root',async({page:p})=>{
  await press(p,'b');
  await enter(p,'1/x');
  await press(p,'F4','6','1','Enter','Enter');
  await expect(p.locator('.lcd-error')).toContainText(/zero|undefined/);
  await press(p,'Escape');
  for(const fn of ['sin(x)','x^2','x+2']) {
    await press(p,'Tab'); await enter(p,fn);
  }
  await expect(p.locator('#plot path[stroke="#bc2784"]')).toBeVisible();
  await p.reload();
  await expect(p.locator('#plot path[stroke="#bc2784"]')).toBeVisible();
  await press(p,'Control+g');
  await expect(p.locator('.entry')).toHaveAttribute('aria-valuetext','x+2');
});
