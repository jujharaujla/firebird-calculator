import {test,expect} from '@playwright/test';

const direct='?view=firebird';
const tap=async(p,...keys)=>{for(const k of keys) await p.locator('[data-key="'+k+'"]').click();};
async function checkKeys(p) {
  const result=await p.locator('.firebird').evaluate(async el=>{
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const misses=[];
    for (const key of el.querySelectorAll('button[data-key]')) {
      const {x,y,width,height}=key.getBoundingClientRect();
      const hit=document.elementFromPoint(x+width/2,y+height/2);
      if (!width || !height || hit?.closest('button[data-key]')!==key) misses.push(key.dataset.key);
    }
    const panel=el.querySelector('#keypad');
    const screen=el.querySelector('#screen').getBoundingClientRect();
    const image=new Image();
    image.src=getComputedStyle(panel).backgroundImage.split('"')[1];
    await image.decode();
    return {misses,keys:el.querySelectorAll('[data-matrix]').length,
      width:image.naturalWidth,ratio:screen.width/screen.height,
      clipped:screen.left<0||screen.right>innerWidth||screen.top<0||screen.bottom>innerHeight};
  });
  expect(result.misses).toEqual([]);
  expect(result.keys).toBe(70);
  expect(result.width).toBe(1060);
  expect(result.ratio).toBeCloseTo(4/3,2);
  expect(result.clipped).toBe(false);
}

test('Firebird for Mac uses the Qt key map, persists and returns to the CX II face',async({page:p})=>{
  await p.goto('./'+direct);
  await expect(p.locator('.firebird .home-menu')).toBeVisible();
  await checkKeys(p);
  await tap(p,'1','/','2','+','1','/','3','Enter');
  await expect(p.locator('output')).toHaveText('5/6');
  await tap(p,'Control');
  await expect(p.locator('[data-key=Control]')).toHaveCSS('background-image',/qt-active/);
  await tap(p,'square','9','Enter');
  await expect(p.locator('output').last()).toHaveText('3');
  await p.reload();
  await expect(p.locator('.firebird output')).toHaveText(['5/6','3']);
  await tap(p,'Home');
  await p.locator('[data-home="6"]').click();
  await tap(p,'3');
  const face=p.locator('select[name=face]');
  await expect(face).toHaveValue('firebird');
  await face.selectOption('white');
  await p.locator('dialog [type=submit]').click();
  await expect(p.locator('.firebird')).toHaveCount(0);
  await expect(p.locator('.badge')).toBeVisible();
  await p.reload();
  await expect(p.locator('.home-menu')).toBeVisible();
  await expect(p.locator('.firebird')).toHaveCount(0);
});

test('both layouts leave every Firebird control reachable on phones and desktops',async({page:p})=>{
  await p.goto('./'+direct);
  await expect(p.locator('.firebird .home-menu')).toBeVisible();
  for (const [width,height] of [[320,568],[390,844],[844,390],[1280,720],[1440,900]]) {
    await p.setViewportSize({width,height});
    await p.evaluate(()=>window.scrollTo(0,0));
    await checkKeys(p);
    if (height>500) {
      await p.locator('[data-action=expand]').click();
      await p.evaluate(()=>window.scrollTo(0,0));
      await checkKeys(p);
    }
  }
});
