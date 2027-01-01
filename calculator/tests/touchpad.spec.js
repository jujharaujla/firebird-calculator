import {test,expect} from '@playwright/test';

const key=(p,k)=>p.locator('[data-key="'+k+'"]').click();
const press=async(p,...keys)=>{for(const k of keys) await p.keyboard.press(k);};
const pointer=p=>p.locator('#lcd-pointer');

function pad(p) {
  let x=160,y=120;
  return async(selector,speed=1)=>{
    const area=await p.locator('#keypad .pad').boundingBox();
    const screen=await p.locator('#screen').boundingBox();
    const target=await p.locator(selector).boundingBox();
    const tx=(target.x+target.width/2-screen.x)*320/screen.width;
    const ty=(target.y+target.height/2-screen.y)*240/screen.height;
    const startX=area.x+area.width/2,startY=area.y+area.height/2;
    await p.mouse.move(startX,startY);
    await p.mouse.down();
    await p.mouse.move(startX+(tx-x)*area.width/320/speed,startY+(ty-y)*area.height/240/speed,{steps:7});
    await p.mouse.up();
    x=tx;y=ty;
    await expect(pointer(p)).toBeVisible();
    await expect(p.locator(selector)).toHaveAttribute('data-pointer','');
  };
}
for (const view of ['handheld','firebird']) {
  test(view+' center slide, Enter, touchpad selection and a document setting',async({page:p})=>{
    await p.goto('./?view='+view);
    await expect(p.locator('.home-menu')).toBeVisible();
    const move=pad(p);
    await move('[data-home="6"]');
    await expect(p.locator('[data-home="6"]')).toHaveClass(/highlight/);
    await expect(p.locator('#dialog')).not.toBeVisible();
    await key(p,'select');
    await expect(pointer(p)).toBeHidden();
    await expect(p.locator('[data-panel=settings-menu]')).toBeVisible();
    await move('[data-number="2"]');
    await key(p,'Enter');
    await expect(p.locator('[data-panel=settings]')).toBeVisible();
    await move('[name=degrees]');
    await key(p,'select');
    await expect(p.locator('.device-picker')).toBeVisible();
    await key(p,'ArrowDown');await key(p,'select');
    await expect(p.locator('[name=degrees]')).toHaveValue('deg');
    await p.locator('dialog [type=submit]').click();
    await expect(p.locator('[data-home="6"]')).toHaveClass(/highlight/);
    await move('[data-home="1"]');
    await key(p,'select');
    await expect(p.locator('#plot')).toBeVisible();
    await expect(p.locator('.app-bar')).toContainText('DEG');
  });
}

test('pointer nudges, Escape and saved speed work without changing the highlighted item',async({page:p})=>{
  await p.goto('./');
  await expect(p.locator('.home-menu')).toBeVisible();
  await p.locator('[data-home="6"]').click();
  await press(p,'3');
  await p.locator('[name=pointerSpeed]').selectOption('1.5');
  await p.locator('#dialog [type=submit]').click();
  await p.reload();
  await expect(p.locator('.home-menu')).toBeVisible();
  const move=pad(p);
  await move('[data-home="3"]',1.5);
  const start=await pointer(p).boundingBox();
  await key(p,'ArrowRight');
  const after=await pointer(p).boundingBox(),screen=await p.locator('#screen').boundingBox();
  expect(Math.abs((after.x-start.x)*320/screen.width-6)).toBeLessThan(.4);
  await key(p,'Escape');
  await expect(pointer(p)).toBeHidden();
  await expect(p.locator('[data-home="3"]')).toHaveClass(/highlight/);
  await press(p,'ArrowDown');
  await expect(p.locator('[data-home="4"]')).toHaveClass(/highlight/);
});
test('a zoomed LCD retains its pointer target when Enter scrolls into view',async({page:p})=>{
  await p.goto('./?view=handheld');
  await expect(p.locator('.home-menu')).toBeVisible();
  await p.addStyleTag({content:'.stage{--unit:656.2px!important;}body:not(.wide) #screen{width:480px;}'});
  await p.evaluate(()=>document.fonts.ready);
  await p.locator('[data-home="6"]').click();
  const move=pad(p);
  await move('[data-number="2"]');
  await key(p,'Enter');
  await expect(p.locator('[data-panel=settings]')).toBeAttached();
  await expect(pointer(p)).toBeHidden();
});
