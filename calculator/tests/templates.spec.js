import {test,expect} from '@playwright/test';
const press=async(p,...keys)=>{for (const k of keys) await p.keyboard.press(k);};
const key=async(p,...keys)=>{for (const k of keys) await p.locator('[data-key="'+k+'"]').click();};
const output=p=>p.locator('output').last();
const entry=p=>p.locator('.entry');
const act=(p,name)=>p.locator('[data-action="'+name+'"]:visible').last().click();
async function check(p,selector) {
  const item=p.locator(selector), screen=p.locator('#screen');
  await expect(item).toBeVisible();
  const area=await screen.boundingBox(), rect=await item.boundingBox();
  expect(rect.x).toBeGreaterThanOrEqual(area.x-1);
  expect(rect.y).toBeGreaterThanOrEqual(area.y-1);
  expect(rect.x+rect.width).toBeLessThanOrEqual(area.x+area.width+1);
  expect(rect.y+rect.height).toBeLessThanOrEqual(area.y+area.height+1);
}
test.beforeEach(async({page:p})=>{
  await p.goto('./');
  await expect(p.locator('.home-menu')).toBeVisible();
  await press(p,'a');
});

test('fraction template fields, arrows, Tab, raw shortcuts and stacked history',async({page:p})=>{
  await key(p,'template');
  await check(p,'[data-menu=template]');
  await p.getByRole('button',{name:'Fraction',exact:true}).click();
  await expect(p.locator('.placeholder')).toHaveCount(2);
  await expect(p.locator('.math-field').first().locator('.caret')).toHaveCount(1);
  await key(p,'1','ArrowDown','2','ArrowRight','+');
  await press(p,'Control+/','1','Tab','3');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','(1)/(2)+(1)/(3)');
  await expect(p.locator('.entry .ratio')).toHaveCount(2);
  const [top,bottom]=await p.locator('.entry .ratio').first().locator('.math-field').evaluateAll(fields=>
    fields.map(field=>field.getBoundingClientRect().top));
  expect(bottom).toBeGreaterThan(top);
  await press(p,'ArrowUp');
  await expect(p.locator('.entry .ratio').last().locator('.math-field').first().locator('.caret')).toHaveCount(1);
  await key(p,'Enter');
  await expect(output(p)).toHaveText('5/6');
  await expect(p.locator('.history .ratio')).toHaveCount(3);
  await p.keyboard.type('1/2+1/3');
  await press(p,'Control+Enter');
  await expect(output(p)).toHaveText('0.8333333333');
  await expect(p.locator('.history').last().locator('.ratio')).toHaveCount(2);
});

test('nested radicals, exponent, deletion, undo and parameter templates',async({page:p})=>{
  await press(p,'2','Control+/');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','(2)/()');
  await press(p,'Backspace');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','2');
  await press(p,'Control+z');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','(2)/()');
  await key(p,'Control','square');
  await press(p,'9','ArrowRight','ArrowRight','+','2');
  await key(p,'template','4','3');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','(2)/(sqrt(9))+2^(3)');
  await expect(entry(p).locator('.radical')).toBeVisible();
  await expect(entry(p).locator('sup')).toHaveText('3');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('26/3');
  await key(p,'Control','^','2','7','Tab','3','Enter');
  await expect(output(p)).toHaveText('3');
  await key(p,'template','6','8','Tab','2','Enter');
  await expect(output(p)).toHaveText('3');
  await key(p,'menu','5','3','7',',','2','Enter');
  await expect(output(p)).toHaveText('21');
});

test('bounded templates, typed commands and the Catalog agree on the same expression',async({page:p})=>{
  const pick=async name=>{
    await key(p,'template');
    await p.getByRole('button',{name,exact:true}).click();
    await expect(entry(p).locator('.caret')).toHaveCount(1);
  };
  await pick('Sum');
  await expect(entry(p).locator('.placeholder')).toHaveCount(4);
  await press(p,'n','Tab','n','Tab','3','ArrowUp','7');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','sumSeq(n,n,3,7)');
  const fields=entry(p).locator('.limits > span');
  expect((await fields.first().boundingBox()).y).toBeLessThan((await fields.last().boundingBox()).y);
  await press(p,'Enter');
  await expect(output(p)).toHaveText('25');
  await pick('Product');
  await press(p,'n','Tab','n','Tab','5','Tab','2','Enter');
  await expect(output(p)).toHaveText('1/12');
  await pick('Definite integral');
  await p.keyboard.type('sin(x)');
  await press(p,'Tab','x','Tab','0','Tab','p','i','Enter');
  await expect(output(p)).toHaveText('2');
  await pick('Second derivative');
  await p.keyboard.type('x^3');
  await press(p,'Tab','x','Tab','3');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','nDerivative(x^3,x=3,2)');
  await expect(entry(p).locator('.caret')).toHaveCount(1);
  await press(p,'Enter');
  await expect(output(p)).toHaveText('18');
  await press(p,'F5','5');
  await p.getByRole('option',{name:'Derivative',exact:true}).click();
  await p.keyboard.type('x^2');
  await press(p,'Tab','x','=','4','Enter');
  await expect(output(p)).toHaveText('8');
  await p.reload();
  await expect(p.locator('.history .bounded')).toHaveCount(3);
  await expect(p.locator('.history .diff')).toHaveCount(2);
  await expect(p.locator('.history-rail')).toBeVisible();
  await p.getByRole('button',{name:'Earlier calculations'}).click();
  await expect.poll(()=>p.locator('.tape').evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight)).toBeGreaterThan(2);
});

test('copying a result preserves a draft, partial selections and Clear History can be undone',async({page:p})=>{
  await p.keyboard.type('x:=1/2');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('1/2');
  await press(p,'2','/','ArrowUp','ArrowRight');
  await expect(p.locator('output.recalled')).toHaveText('1/2');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','2/');
  await press(p,'Enter');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','2/(1/2)');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('4');
  await p.keyboard.type('1234');
  await press(p,'Shift+ArrowLeft','Shift+ArrowLeft');
  await expect(entry(p).locator('mark')).toHaveText('34');
  await key(p,'Control','x');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','12');
  await key(p,'Control','v');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','1234');
  await press(p,'Control+Backspace');
  await key(p,'menu','1','5');
  await p.locator('dialog [type=submit]').click();
  await expect(p.locator('output')).toHaveCount(0);
  await press(p,'Control+z');
  await expect(p.locator('output')).toHaveCount(2);
  await press(p,'x','Enter');
  await expect(output(p)).toHaveText('1/2');
});

test('gradians, fixed decimals, engineering notation and graph values use the same settings',async({page:p})=>{
  await act(p,'settings');
  await p.locator('[name=degrees]').selectOption('grad');
  await p.locator('[name=digits]').selectOption('fix3');
  await p.locator('[name=mode]').selectOption('approximate');
  await p.locator('dialog [type=submit]').click();
  await p.keyboard.type('sin(100)');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('1.000');
  await expect(p.locator('[data-cmd=angle]')).toHaveText('GRAD');
  await p.keyboard.type('atan(1)');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('50.000');
  await key(p,'Home','b');
  await p.keyboard.type('sin(100)+x');
  await press(p,'Enter');
  await p.locator('[data-cmd=table]').click();
  await expect(p.locator('#values tbody tr').nth(3).locator('td').last()).toHaveText('1.000');
  await key(p,'Home','a');
  await act(p,'settings');
  await p.locator('[name=exponent]').selectOption('engineering');
  await p.locator('dialog [type=submit]').click();
  await p.keyboard.type('12345');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('12.345ᴇ3');
  await p.reload();
  await expect(output(p)).toHaveText('12.345ᴇ3');
});

for (const [width,height] of [[320,568],[390,844],[844,390],[1366,768]]) {
  test(`all panels and lists stay within the handheld at ${width} × ${height}`,async({page:p})=>{
    await p.setViewportSize({width,height});
    await act(p,'settings');
    await check(p,'#screen #dialog');
    await p.locator('[name=digits]').click();
    await check(p,'.device-picker');
    await press(p,'Escape','Escape');
    await act(p,'profile');
    await act(p,'create');
    await check(p,'#screen #dialog');
    await press(p,'Escape');
    await act(p,'documents');
    await act(p,'new');
    await check(p,'#screen #dialog');
    await press(p,'Escape');
    await key(p,'template');
    await check(p,'.lcd-popup');
    await press(p,'Escape');
    await key(p,'Home','b');
    await p.keyboard.type('x^2');
    await press(p,'Enter');
    await p.locator('[data-cmd=analysis]').click();
    await check(p,'#screen #dialog');
    await p.locator('[name=kind]').click();
    await check(p,'.device-picker');
    await press(p,'Escape','Escape');
    await key(p,'Home','a');
    await expect(p.locator('.entry')).toBeVisible();
  });
}

test('select a complete inner fraction on the entry line and reuse it from history',async({page:p})=>{
  const inner='(2^8*12)/(42)',source='approx('+inner+')';
  await p.keyboard.type(source);
  await press(p,'ArrowLeft','Shift+ArrowLeft');
  await expect(entry(p).locator('mark .ratio')).toBeVisible();
  await expect(entry(p).locator('mark sup')).toHaveText('8');
  const brackets=entry(p).locator('.math-fenced > .math-delimiter');
  await expect(brackets).toHaveCount(2);
  await expect(brackets).toHaveText(['(',')']);
  const selected=await entry(p).locator('mark .ratio').boundingBox();
  for(const side of await brackets.all()){
    const fence=await side.boundingBox();
    expect(fence.y).toBeLessThanOrEqual(selected.y+1);
    expect(fence.y+fence.height).toBeGreaterThanOrEqual(selected.y+selected.height-1);
  }
  await expect(entry(p).locator('.caret')).toHaveCount(1);
  await press(p,'Shift+ArrowRight');
  await expect(entry(p).locator('mark')).toHaveCount(0);
  await expect(entry(p)).toHaveAttribute('aria-valuetext',source);
  await press(p,'Enter');
  await expect(output(p)).toHaveText('73.14285714');
  await press(p,'ArrowUp','Shift+ArrowLeft');
  await expect(p.locator('.recalled mark .ratio')).toBeVisible();
  await expect(p.locator('.recalled mark sup')).toHaveText('8');
  await press(p,'Enter');
  await expect(entry(p)).toHaveAttribute('aria-valuetext',inner);
  await press(p,'Enter');
  await expect(output(p)).toHaveText('512/7');
});

test('a square root spans the full fraction and preserves its editable slots',async({page:p})=>{
  await p.keyboard.type('sqrt((9)/(16))');
  const root=entry(p).locator('.tall-root');
  const fraction=root.locator('.ratio');
  await expect(fraction).toBeVisible();
  const stem=await root.locator('.root-stem > svg').boundingBox();
  const body=await fraction.boundingBox();
  expect(stem.y).toBeLessThanOrEqual(body.y+1);
  expect(stem.y+stem.height).toBeGreaterThanOrEqual(body.y+body.height-1);
  await fraction.locator('.math-field').last().click();
  await expect(fraction.locator('.math-field').last().locator('.caret')).toHaveCount(1);
  await press(p,'ArrowUp');
  await expect(fraction.locator('.math-field').first().locator('.caret')).toHaveCount(1);
  await press(p,'Enter');
  await expect(output(p)).toHaveText('3/4');
  await expect(p.locator('.history .root-stem')).toHaveText('√');
});

test('row vectors display as one row and subscripts stay editable',async({page:p})=>{
  for(const [q,value] of [['dotp([1,-2,3],[-4,5,6])','4'],['crossp([1,2],[3,4])',null],['[7,8][1,2]','8']]){
    await p.keyboard.type(q);
    await expect(entry(p)).toHaveAttribute('aria-valuetext',q);
    await expect(entry(p).locator('.math-matrix')).toHaveCount(value==='8'?1:2);
    await press(p,'Enter');
    if(value)await expect(output(p)).toHaveText(value);
    else await expect(output(p).locator('.math-row > span')).toHaveText(['0','0','−2']);
  }
});

test('multi-letter values, logical results and direct list indexing survive reload',async({page:p})=>{
  for(const [q,wanted] of [['5/6→alpha','5/6'],['ALPHA+1/6','1'],['scores2:={2,7,9}','{2,7,9}'],
    ['scores2[2]','7'],['2+3=5','true'],['1/10+2/10>3/10','false']]){
    if(q.includes('→')){
      await p.keyboard.type('5/6');await key(p,'Control','var');await p.keyboard.type('alpha');
    }else await p.keyboard.type(q);
    await press(p,'Enter');
    await expect(output(p)).toHaveText(wanted);
  }
  await p.reload();
  await expect(output(p)).toHaveText('false');
  await p.keyboard.type('alpha*scores2[3]');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('15/2');
});
