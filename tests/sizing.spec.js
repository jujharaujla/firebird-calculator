import {test,expect} from '@playwright/test';

const f=(p,s)=>p.frameLocator('iframe').locator(s);
async function device(p) {
  await expect(f(p,'body')).toHaveAttribute('data-pane','device');
  await expect(f(p,'#open-studio')).toBeVisible();
  await expect(p.locator('.nav')).toBeHidden();
}
async function studio(p) {
  await f(p,'#open-studio').click();
  await expect(f(p,'body')).toHaveAttribute('data-pane','desk');
  await expect(p.locator('.nav')).toBeVisible();
}
const size=(p,which)=>f(p,'[data-size='+which+']');
const width=async p=>(await f(p,'.device').boundingBox()).width;
const checkScale=(p,actual,scale)=>expect.poll(async()=>Math.abs((await width(p))/actual-scale)).toBeLessThan(.015);

test('a single Firebird bar controls two sizes independently across a reload',async({page:p,context})=>{
  await p.goto('./');
  await device(p);
  await expect(p).toHaveTitle('Firebird · Calculator');
  await expect(f(p,'.brand')).toHaveText('Firebird');
  await expect(f(p,'.home-menu')).toBeVisible();
  const initial=await width(p);
  await size(p,'larger').click();
  await expect(size(p,'fit')).toHaveText('110%');
  await checkScale(p,initial,1.1);
  await f(p,'[data-key="a"]').click();
  await p.keyboard.type('1/2+1/3');
  await p.keyboard.press('Enter');
  await expect(f(p,'output')).toHaveText('5/6');
  await studio(p);
  await expect(p).toHaveTitle('Firebird · Studio');
  await expect(p.locator('.nav .brand')).toHaveText('Firebird');
  const wide=await width(p);
  await p.locator('[data-size=smaller]').click();
  await expect(p.locator('[data-size=fit]')).toHaveText('90%');
  await checkScale(p,wide,.9);
  await p.reload();
  await expect(f(p,'body')).toHaveAttribute('data-pane','desk');
  await checkScale(p,wide,.9);
  await expect(p.locator('[data-size=fit]')).toHaveText('90%');
  await expect(f(p,'output')).toHaveText('5/6');
  await p.locator('[data-size=fit]').click();
  await checkScale(p,wide,1);
  await p.locator('.links a[href="#calculator"]').click();
  await device(p);
  await checkScale(p,initial,1.1);
  await size(p,'fit').click();
  await checkScale(p,initial,1);
  await expect.poll(async()=>(await context.cookies()).filter(c=>c.name.endsWith('_size'))).toHaveLength(0);
  await expect(f(p,'output')).toHaveText('5/6');
});
test('keyboard slider has a ceiling, a floor and a visible fit button',async({page:p})=>{
  await p.goto('./');
  await device(p);
  const slider=f(p,'.scale-tools input');
  await slider.focus();
  const initial=await width(p);
  await slider.press('End');
  await checkScale(p,initial,1.8);
  await expect(size(p,'larger')).toBeDisabled();
  await expect(f(p,'#workspace')).toBeInViewport();
  await f(p,'[data-key="Enter"]').scrollIntoViewIfNeeded();
  await expect(size(p,'fit')).toBeInViewport();
  await slider.press('Home');
  await checkScale(p,initial,.6);
  await expect(size(p,'smaller')).toBeDisabled();
  await expect(f(p,'.home-menu')).toBeVisible();
  await size(p,'fit').click();
  await checkScale(p,initial,1);
});
test('phone zoom leaves reset, Studio and the full keypad reachable',async({page:p})=>{
  await p.setViewportSize({width:320,height:568});
  await p.goto('./');
  await device(p);
  for(let n=0;n<5;n++)await size(p,'larger').click();
  await expect(size(p,'fit')).toHaveText('150%');
  for(const k of ['2','+','3','Enter'])await f(p,'[data-key="'+k+'"]').click();
  await expect(f(p,'output')).toHaveText('5');
  await expect(size(p,'fit')).toBeInViewport();
  await size(p,'fit').click();
  await expect(f(p,'[data-key="Enter"]')).toBeInViewport();
  await studio(p);
  await expect(p.locator('[data-size=smaller]')).toBeInViewport();
  await p.locator('[data-size=smaller]').click();
  await expect(p.locator('[data-size=fit]')).toHaveText('90%');
  await expect(f(p,'output')).toHaveText('5');
});
test('changing scale and view preserves the plotted coordinates',async({page:p})=>{
  await p.goto('./');
  await device(p);
  await f(p,'[data-key=b]').click();
  await p.keyboard.type('x');
  await p.keyboard.press('Enter');
  const plot=f(p,'#plot svg');
  await expect(f(p,'#plot [data-cmd="plot:edit:0"]')).toBeVisible();
  const labels=await plot.locator('text:not([data-cmd])').allTextContents();
  await expect(plot).toHaveAttribute('viewBox','0 0 320 213');
  for(const key of ['End','Home']){
    await f(p,'.scale-tools input').press(key);
    await expect(plot).toHaveAttribute('viewBox','0 0 320 213');
    await expect(plot.locator('text:not([data-cmd])')).toHaveText(labels);
  }
  await studio(p);
  await f(p,'[data-key=Control]').click();
  await f(p,'[data-key=t]').click();
  await expect(f(p,'#values tbody tr').nth(4).locator('td')).toHaveText(['4','4']);
  await expect(plot).toHaveAttribute('viewBox','0 0 160 213');
  await expect(plot.locator('text:not([data-cmd])')).toHaveText(labels);
  await p.locator('[data-size=larger]').click();
  await expect(plot.locator('text:not([data-cmd])')).toHaveText(labels);
});
test('the old site cookie path remains valid after choosing an optional profile',async({page:p,context,baseURL})=>{
  await p.goto('./');
  await device(p);
  await f(p,'#profile').click();
  await f(p,'[data-action=create]').click();
  await f(p,'[name=profile]').fill('Study session');
  for(const key of ['passphrase','confirmation'])await f(p,'[name='+key+']').fill('test account only');
  for(const key of ['agree','remember'])await f(p,'[name='+key+']').check();
  await f(p,'dialog [type=submit]').click();
  await expect(f(p,'#profile')).toHaveText('Study session');
  await size(p,'smaller').click();
  const cookies=await context.cookies(baseURL);
  for(const key of ['fb_resume','fb_size']){
    expect(cookies.filter(c=>c.name===key).map(c=>c.path)).toEqual(['/firebird-calculator/']);
  }
  await p.reload();
  await device(p);
  await expect(f(p,'#profile')).toHaveText('Study session');
  await expect(size(p,'fit')).toHaveText('90%');
  await expect(f(p,'#save-alert')).toBeHidden();
});

async function palette(p,embedded) {
  const toolbar=embedded?f(p,'.topbar'):p.locator('.nav');
  const bar=await toolbar.evaluate(node=>{
    const paint=el=>{
      const css=getComputedStyle(el);
      return [css.backgroundColor,css.color,css.borderBottomColor,css.fontFamily,css.fontSize];
    };
    const read=selector=>paint(node.querySelector(selector));
    return [paint(node),read('.brand'),read('.views'),read('[aria-current]'),
      read('.scale-tools'),read('.fit'),getComputedStyle(node.querySelector('input')).accentColor];
  });
  const screen=await f(p,'#workspace').evaluate(node=>{
    const workspace=getComputedStyle(node);
    const plate=node.querySelector('.face');
    return [workspace.backgroundColor,workspace.backgroundImage,workspace.backgroundSize,
      getComputedStyle(plate,'::after').backgroundImage,getComputedStyle(plate).getPropertyValue('--plate'),
      getComputedStyle(node.querySelector('[data-key="7"]')).backgroundColor];
  });
  return {bar,screen,theme:await p.locator('meta[name="theme-color"]').getAttribute('content')};
}

test('Calculator and Studio keep the same colors, including the chosen faceplate',async({page:p})=>{
  await p.goto('./');
  await device(p);
  for(const mode of ['white','dark']){
    if(mode==='dark'){
      await f(p,'[data-home="6"]').click();
      await f(p,'[data-key="3"]').click();
      await f(p,'[name=face]').selectOption('dark');
      await f(p,'dialog button[type=submit]').click();
      await expect(f(p,'body')).not.toHaveClass(/\bwhite\b/);
    }
    await p.mouse.move(1,1);
    const original=await palette(p,true);
    expect(original.bar[0][0]).toBe('rgb(255, 255, 255)');
    expect(original.screen[0]).toBe('rgb(243, 246, 250)');
    expect(original.screen[1]).toContain('radial-gradient');
    await studio(p);
    await p.mouse.move(1,1);
    expect(await palette(p,false)).toEqual(original);
    for (const id of ['#desk','#album']) await expect(p.locator(id)).toHaveCSS('background-color',original.bar[0][0]);
    await expect(f(p,'.display-frame')).toHaveCSS('background-image',original.screen[3]);
    await p.locator('.links a[href="#calculator"]').click();
    await device(p);
    await p.mouse.move(1,1);
    expect(await palette(p,true)).toEqual(original);
  }
});

test('phone Studio uses the same tab colors after reload and while presenting',async({page:p})=>{
  await p.setViewportSize({width:390,height:844});
  await p.goto('./');
  await device(p);
  const initial=await palette(p,true);
  await studio(p);
  await p.reload();
  await expect(f(p,'body')).toHaveAttribute('data-pane','desk');
  await p.mouse.move(0,0);
  expect(await palette(p,false)).toEqual(initial);
  await p.locator('#present').click();
  await expect(f(p,'body')).toHaveAttribute('data-pane','lcd');
  await expect(f(p,'#workspace')).toHaveCSS('background-color',initial.screen[0]);
  await p.locator('#present').click();
  await expect(f(p,'body')).toHaveAttribute('data-pane','desk');
  await expect(p.locator('.nav')).toBeVisible();
});
