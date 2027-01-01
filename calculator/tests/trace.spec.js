import {test,expect} from '@playwright/test';
const press=async(p,...keys)=>{for (const k of keys) await p.keyboard.press(k);};
const enter=async(p,q)=>{await p.keyboard.type(q);await press(p,'Enter');};
const tap=async(p,...keys)=>{for(const k of keys) await p.locator('[data-key="'+k+'"]').click();};
const trace=p=>p.locator('#trace');
const mark=p=>p.locator('#plot [data-point]');
const begin=async p=>press(p,'F4','5','1');
const open=async(p,expression)=>{
  await p.goto('./');
  await p.locator('.home-menu').waitFor();
  await press(p,'b');
  await enter(p,expression);
  await expect(p.locator('#plot [data-cmd="plot:edit:0"]')).toBeVisible();
};
test('trace an exact x, pin and delete its point, keep marks after exit, panning, reload and edits',async({page:p})=>{
  await open(p,'(x+1)^2-1');
  await begin(p);
  await expect(trace(p)).toHaveText('f1: ( 0 , 0 )');
  await expect(p.locator('[aria-label="Exit Graph Trace"]')).toBeVisible();
  await press(p,'1','/','2');
  await expect(p.locator('.trace-entry')).toHaveText('x = 1/2');
  await press(p,'Enter');
  await expect(trace(p)).toHaveText('f1: ( 0.5 , 1.25 )');
  await press(p,'Enter','Escape');
  await expect(mark(p)).toHaveText('(0.5, 1.25)');
  await p.reload();
  await expect(mark(p)).toHaveText('(0.5, 1.25)');
  await press(p,'Control+g','Control+Backspace');
  await enter(p,'x^2');
  await expect(mark(p)).toHaveText('(0.5, 0.25)');
  await begin(p);
  await enter(p,'11');
  await expect(trace(p)).toHaveText('f1: ( 11 , 121 )');
  await expect(p.locator('#plot [data-trace]')).toBeInViewport();
  await press(p,'Escape','F4','4','4');
  await mark(p).locator('circle').click();
  await expect(p.locator('#screen #dialog-title')).toHaveText('Trace Points');
  await p.locator('#dialog [type=submit]').click();
  await expect(mark(p)).toHaveCount(0);
  await p.reload();
  await expect(mark(p)).toHaveCount(0);
});

test('direct bound entry, keypad shortcuts and upper-bound feedback do not edit the formula',async({page:p})=>{
  await p.setViewportSize({width:375,height:667});
  await open(p,'(x+1)^2-1');
  await tap(p,'menu','6','1','neg','3','Enter');
  await expect(p.locator('.bounds-overlay')).toContainText('upper bound');
  await expect(p.locator('.bound-range')).toBeVisible();
  await tap(p,'neg','1','Enter');
  await expect(trace(p)).toHaveText('Zero ≈ (−2, 0)');
  await press(p,'Escape','F4','6','1');
  await enter(p,'-30');
  await expect(p.locator('.lcd-error')).toContainText('displayed window');
  await press(p,'Escape','Escape','Control+g');
  await expect(p.locator('.entry')).toHaveAttribute('aria-valuetext','(x+1)^2-1');
});

test('typed graph bounds include exact endpoints without admitting a nearby zero outside',async({page:p})=>{
  await open(p,'x*(x-2)');
  await tap(p,'menu','6','1','0','.','1','Enter','2','Enter');
  await expect(trace(p)).toHaveText('Zero ≈ (2, 0)');
  await tap(p,'Escape','menu','6','1','0','.','1','Enter','1','.','9','Enter');
  await expect(p.locator('.lcd-error')).toContainText('No zero found');
});

test('trace reports holes, refuses to pin undefined points and uses the underlying function between samples',async({page:p})=>{
  await open(p,'1/x');
  await begin(p);
  await expect(trace(p)).toContainText('undef');
  await press(p,'Enter');
  await expect(p.locator('.lcd-error')).toContainText('undefined point');
  await expect(mark(p)).toHaveCount(0);
  await enter(p,'0.03');
  await expect(trace(p)).toContainText('33.33333333');
  await expect(p.locator('#plot [data-trace]')).toBeVisible();
  await press(p,'Enter','Escape','F4','5','4');
  await p.locator('#dialog [type=submit]').click();
  await expect(mark(p)).toHaveCount(0);
});

test('the zero function keeps its label and supports touch selection while tracing',async({page:p})=>{
  await open(p,'0');
  await begin(p);
  await expect(trace(p)).toHaveText('f1: ( 0 , 0 )');
  const point=await p.locator('#plot').boundingBox();
  await p.mouse.move(point.x+point.width*.75,point.y+point.height*.56);
  await expect(trace(p)).toHaveText('f1: ( 5 , 0 )');
  await expect(p.locator('#plot [data-cmd="plot:edit:0"]')).toBeVisible();
  await press(p,'Escape');
  await expect(trace(p)).toBeHidden();
});
