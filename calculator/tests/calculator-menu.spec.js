import {test,expect} from '@playwright/test';

const press=async(p,...keys)=>{for(const key of keys)await p.keyboard.press(key);};
const tap=async(p,...keys)=>{for(const k of keys)await p.locator('[data-key="'+k+'"]').click();};
const menu=(p,...keys)=>press(p,'F4',...keys);
const entry=p=>p.locator('.entry');
const output=p=>p.locator('.history output').last();
const field=(p,n)=>p.locator('#dialog [name="'+n+'"]');
const edit=(p,q)=>expect(entry(p)).toHaveAttribute('aria-valuetext',q);
const answer=async(p,q,value)=>{
  const before=await p.locator('.history').count();
  if(q)await p.keyboard.type(q);
  await press(p,'Enter');
  await expect(p.locator('.history')).toHaveCount(before+1);
  if (value!=null)await expect(output(p)).toHaveText(value);
};
const inScreen=async(p,selector)=>{
  const lcd=await p.locator('#screen').boundingBox(),rect=await p.locator(selector).boundingBox();
  expect(rect.x).toBeGreaterThanOrEqual(lcd.x-1);
  expect(rect.y).toBeGreaterThanOrEqual(lcd.y-1);
  expect(rect.x+rect.width).toBeLessThanOrEqual(lcd.x+lcd.width+1);
  expect(rect.y+rect.height).toBeLessThanOrEqual(lcd.y+lcd.height+1);
};
test.beforeEach(async({page:p})=>{
  await p.goto('./');
  await expect(p.locator('.home-menu')).toBeVisible();
  await press(p,'a');await edit(p,'');
});
test('nine groups, a tapped ancestor, back and numerical solve share the LCD and the cursor',async({page:p})=>{
  await tap(p,'menu');
  const root=p.locator('[data-menu=menu]');
  await expect(root.locator('button')).toHaveCount(9);
  await expect(root.locator('.menu-symbol')).toHaveCount(9);
  await inScreen(p,'[data-menu=menu]');
  await press(p,'2');
  await inScreen(p,'[data-menu=number]');
  await root.locator('button').nth(2).click({position:{x:10,y:8}});
  await expect(p.locator('[data-menu=algebra]')).toBeVisible();
  await press(p,'ArrowLeft');
  await expect(root.locator('.highlight')).toContainText('Algebra');
  await tap(p,'Enter','1');
  await edit(p,'nSolve()');
  await answer(p,'3x-7=5x-1,x','−3.');
  await menu(p,'2','2');
  await edit(p,'ans▶approxFraction');
  await answer(p,'','−3');
  await answer(p,'1/2+1/3','5/6');
  await menu(p,'2','1');
  await answer(p,'','0.8333333333');
  await menu(p,'2','2');await answer(p,'','5/6');
  await menu(p,'2','3');await answer(p,'72');
  await expect(output(p).locator('sup')).toHaveCount(2);
});
test('equation assistant creates stacked fields, takes keypad navigation and gives exact solutions',async({page:p})=>{
  await tap(p,'menu','3','2');
  await inScreen(p,'#screen [data-panel=linear]');
  await expect(field(p,'letters')).toHaveValue('x,y');
  await tap(p,'ArrowUp');
  await expect(field(p,'letters')).toHaveValue('x,y,z');
  await field(p,'letters').fill('x,x,z');
  await tap(p,'Enter');await expect(p.locator('.form-error')).toContainText('different');
  await field(p,'letters').fill('x,y');await field(p,'equations').fill('2');
  await tap(p,'Enter');await edit(p,'linSolve({,},{x,y})');
  await expect(entry(p).locator('.math-system .placeholder')).toHaveCount(2);
  await p.keyboard.type('2x+y=1');
  await press(p,'Tab');
  await p.keyboard.type('x-y=0');
  await edit(p,'linSolve({2x+y=1,x-y=0},{x,y})');
  await answer(p,'');
  await expect(output(p).locator('.ratio')).toHaveCount(2);
  await answer(p,'ans[2]','1/3');
  await p.reload();await expect(output(p)).toHaveText('1/3');
  await expect(p.locator('.history .math-system')).toHaveCount(1);
});
test('polynomial wizard and complex numbers use template notation and reload as structured answers',async({page:p})=>{
  await menu(p,'3','3');
  await inScreen(p,'[data-menu=polynomials]');
  await press(p,'1');await inScreen(p,'#dialog');
  await press(p,'Enter');
  await field(p,'a1').fill('-6');await field(p,'a0').fill('-16');
  await press(p,'Enter');
  await edit(p,'cPolyRoots(x^2-6x-16,x)');
  await answer(p,'','{−2,8}');
  await p.keyboard.type('z:=3+4');
  await menu(p,'2','9','6');await answer(p,'');
  await p.reload();await expect(output(p)).toContainText('ⅈ');
  await answer(p,'abs(z)','5');
  await answer(p,'imag(z)','4');
  await answer(p,'conj(z)*z','25');
});
test('matrix cursor moves in two dimensions, exact inverse and stored values survive a reload',async({page:p})=>{
  await p.keyboard.type('m:=');
  await menu(p,'7','1','1');await inScreen(p,'#dialog');
  await press(p,'Enter');
  await edit(p,'m:=[[,][,]]');
  await expect(entry(p).locator('.math-matrix .placeholder')).toHaveCount(4);
  await press(p,'1','ArrowDown','3','Tab','4','ArrowUp','2');
  await edit(p,'m:=[[1,2][3,4]]');
  await answer(p,'');
  await expect(output(p).locator('.math-row')).toHaveCount(2);
  await menu(p,'7','3');await answer(p,'m','−2');
  await answer(p,'m^(-1)');
  await expect(output(p).locator('.ratio')).toHaveCount(2);
  await p.reload();await expect(output(p).locator('.math-row')).toHaveCount(2);
  await answer(p,'m[2,1]','3');
  await menu(p,'7','c','3');
  await edit(p,'dotP()');
  await answer(p,'{1,2,3},{4,5,6}','32');
  await answer(p,'m:=5','5');await answer(p,'m+3','8');
});
test('definitions, lock state, comments and clearing letters respect the current problem',async({page:p})=>{
  await answer(p,'x:=5','5');
  await menu(p,'1','8','1');await answer(p,'x','Done');
  await p.reload();await expect(output(p)).toHaveText('Done');
  await answer(p,'getLockInfo(x)','1');
  await p.keyboard.type('x:=0');await press(p,'Enter');
  await expect(p.locator('.lcd-error')).toContainText('locked');
  await press(p,'Control+Backspace');await answer(p,'y:=3','3');
  await menu(p,'1','4');await inScreen(p,'#dialog');
  await press(p,'Enter');await expect(output(p)).toHaveText('Done');
  await answer(p,'x+1','6');
  await menu(p,'1','6');await answer(p,'test','Done');
  await answer(p,'ans+1','7');
  await menu(p,'1','8','2');await answer(p,'x','Done');
  await menu(p,'1','2');await press(p,'Tab','Enter');
  await edit(p,'x:=5');
  await press(p,'Control+Backspace');await answer(p,'x:=1','1');
});
test('probability shortcuts insert commands, share the statistics menu and support the LCD picker',async({page:p})=>{
  await menu(p,'5','5');await inScreen(p,'[data-menu=distributions]');
  await press(p,'2');await inScreen(p,'#dialog');
  await field(p,'arg0').fill('-1');await field(p,'arg1').fill('1');
  await press(p,'Enter');await edit(p,'normCdf(-1,1,0,1)');
  await answer(p,'','0.6826894921');
  await menu(p,'6','5','d');
  await expect(p.locator('#dialog-title')).toHaveText('Binomial Pdf');
  await field(p,'arg0').fill('4');await field(p,'arg1').fill('.5');await field(p,'arg2').fill('2');
  await press(p,'Enter');await answer(p,'','0.375');
  await menu(p,'4','5');await answer(p,'(x-3)^2,x','3');
});
test('statistics support lists and frequencies, saved results and tapping a summary cell',async({page:p})=>{
  await answer(p,'l:={1,3,4}','{1,3,4}');
  await menu(p,'6','1','1');await inScreen(p,'#dialog');
  await expect(field(p,'x')).toHaveValue('l');
  await field(p,'w').fill('2,1,2');await press(p,'Enter');
  await expect(output(p).locator('.regression-matrix')).toContainText('2.6');
  await output(p).locator('[data-cmd$=":medx"]').click();
  await edit(p,'3');await press(p,'Control+Backspace');
  await answer(p,'stat.xbar','2.6');
  await p.reload();await expect(output(p)).toHaveText('2.6');
  await menu(p,'6','2');
  await expect(p.locator('#dialog [data-panel=stat-results]')).toContainText('2.6');
  await press(p,'Escape');await answer(p,'stat.n','5');
  await answer(p,'TwoVar {1,2,3},{3,4,5}');
  await expect(output(p)).toContainText('Two-Variable');
  await answer(p,'stat.sumxy','26');
});
test('Finance Solver computes the selected field, retains settings, and connects to tvm variables',async({page:p})=>{
  // A completed calculation may still be writing to IndexedDB. A slow
  // commit must not swallow Escape and redirect keys into the Pmt field.
  await p.evaluate(()=>{
    const d=Object.getOwnPropertyDescriptor(IDBTransaction.prototype,'oncomplete');
    Object.defineProperty(IDBTransaction.prototype,'oncomplete',{...d,set(fn) {
      return d.set.call(this,function(e){setTimeout(()=>fn.call(this,e),300);});
    }});
  });
  await menu(p,'8','1');await inScreen(p,'#dialog');
  await field(p,'n').fill('60');await field(p,'i').fill('6');
  await field(p,'pv').fill('12000');await press(p,'Tab','Enter');
  await expect(field(p,'pmt')).toHaveValue(/^-231\.9936/);
  await expect(p.locator('.tvm-prompt')).toHaveText('Stored tvm.pmt');
  await press(p,'Escape');await expect(p.locator('#dialog')).toBeHidden();
  await answer(p,'round(tvm.pmt,2)','−231.99');
  await p.reload();await expect(output(p)).toHaveText('−231.99');
  await menu(p,'8','1');await expect(field(p,'pv')).toHaveValue('12000');
  await press(p,'Escape');await answer(p,'tvmPV(12,0,-100,0)','1200');
});

test('wide matrices have their own horizontal range, the history rail never covers answers',async({page:p})=>{
  await answer(p,'randMat(10,10)');
  await answer(p,'newMat(2,10)+12345');
  const answerCell=output(p);
  const outside=await answerCell.evaluate(el=>{
    const paper=el.closest('.paper'),tape=el.closest('.tape'),rect=el.getBoundingClientRect();
    return {wide:el.scrollWidth>el.clientWidth,overflow:tape.scrollWidth-tape.clientWidth,
      overlap:rect.right-paper.querySelector('.history-rail').getBoundingClientRect().left};
  });
  expect(outside.wide).toBe(true);expect(outside.overflow).toBeLessThan(2);expect(outside.overlap).toBeLessThanOrEqual(1);
  await press(p,'ArrowUp','ArrowRight','ArrowRight');
  await expect.poll(()=>answerCell.evaluate(el=>el.scrollLeft)).toBeGreaterThan(1);
  await press(p,'Escape');await edit(p,'');
});
