// The Studio keypad, the detachable controller and the handheld share one LCD.
// All scenarios begin with a visible button or form in a real controller.
const scenario=(id,title,expected,run)=>({id,title,expected,run});
const view=async({page,lcd},name,pane)=>{
  if(name==='studio' && await page.locator('.nav').isHidden())await lcd('#open-studio').click();
  else await page.locator('.links [href="#'+name+'"]').click();
  await lcd('body[data-pane="'+pane+'"]').waitFor();
};
const studio=t=>view(t,'studio','desk');
const device=t=>view(t,'calculator','device');
async function keypad(t){
  await t.page.locator('#controller-tool').click();
  await t.lcd('body[data-pane=lcd]').waitFor();
}
const result=({lcd,expect},value)=>expect(lcd('.history output').last()).toHaveText(value);
const draft=({lcd,expect},value)=>expect(lcd('.entry')).toHaveAttribute('aria-valuetext',value);
async function fit({page,lcd,expect},width){
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  const box=await lcd('#screen').boundingBox();
  const area=await page.locator('#viewport').boundingBox();
  expect(Math.abs(box.width/box.height-4/3)).toBeLessThan(.025);
  expect(box.width).toBeLessThanOrEqual(area.width+1);
  expect(box.height).toBeLessThanOrEqual(area.height+1);
}

export const cases=[
  scenario(76,'Start calculating directly from Home','7 × 8 evaluates to 56 without a preliminary app selection.',async t=>{
    await t.key('7','*','8','Enter');
    await result(t,'56');
  }),
  scenario(77,'Repeat a calculation with a blank entry','Enter repeats the most recent expression and appends another answer.',async t=>{
    await t.send('3+4');
    await result(t,'7');
    await t.key('Enter');
    await t.expect(t.lcd('.history output')).toHaveText(['7','7']);
  }),
  scenario(78,'Insert Ans with Ctrl and the negative key','The keypad recalls 25 and adds 2 to return 27.',async t=>{
    await t.key('5','square','Enter');
    await result(t,'25');
    await t.key('Control','neg','+','2','Enter');
    await result(t,'27');
  }),
  scenario(79,'Caps lock and one-letter Shift override','Ctrl+Shift lights CAPS. Shift inverts one letter, and turning caps off yields Mnz.',async t=>{
    await t.key('a','Control','Shift');
    await t.expect(t.lcd('.key-status')).toHaveText('CAPS');
    await t.key('m','Shift','n','Control','Shift','z');
    await draft(t,'Mnz');
    await t.expect(t.lcd('.key-status')).toBeHidden();
  }),
  scenario(80,'Store with the keypad arrow','Ctrl+Var stores 9 in q. Squaring q gives 81.',async t=>{
    await t.key('9','Control','var','q','Enter');
    await result(t,'9');
    await t.key('q','square','Enter');
    await result(t,'81');
  }),
  scenario(81,'Redo and replace an undone edit','Redo restores the last digit until a new branch replaces it.',async t=>{
    await t.key('3','1','4','Control','z');
    await draft(t,'31');
    await t.key('Control','y');
    await draft(t,'314');
    await t.key('Control','z','5','Control','y');
    await draft(t,'315');
  }),
  scenario(82,'Handheld undo and redo shortcuts','Ctrl+Esc removes the final digit. Shift+Esc restores it.',async t=>{
    await t.key('8','1','Control','Escape');
    await draft(t,'8');
    await t.key('Shift','Escape');
    await draft(t,'81');
  }),
  scenario(83,'Move to the ends of the current line','Ctrl+8 and Ctrl+2 place new digits on either side of 23.',async t=>{
    await t.key('2','3','Control','8','1','Control','2','4','Enter');
    await result(t,'1234');
  }),
  scenario(84,'Open the document browser by shortcut','Ctrl+O opens the browser on the LCD and closing it preserves the draft.',async t=>{
    await t.key('4','2','Control','o');
    await t.expect(t.lcd('#screen [data-panel=browser]')).toBeVisible();
    await t.lcd('#close-dialog').click();
    await draft(t,'42');
  }),
  scenario(85,'Reject an unsupported expression and recover','A rejected line leaves the draft intact. Clearing it and sending a valid formula still works.',async t=>{
    await t.key('8');
    await t.send('1;2');
    await t.expect(t.page.locator('#feedback')).toContainText('Unsupported');
    await draft(t,'8');
    await t.key('Control','Backspace');
    await t.send('6*7');
    await result(t,'42');
    await t.expect(t.page.locator('#feedback')).toBeHidden({timeout:1200});
  }),
  scenario(86,'Consecutive identical key presses','Four quick taps and a subtraction reach the LCD in order without coalescing.',async t=>{
    await t.key('1','1','1','1','-','1','Enter');
    await result(t,'1110');
  }),
  scenario(87,'Continue a keypad entry on the calculator','The handheld keys complete an expression started on the controller without resetting it.',async t=>{
    await t.key('9','*');
    await draft(t,'9*');
    await device(t);
    for(const k of ['6','Enter'])await t.lcd('#keypad [data-key="'+k+'"]').click();
    await result(t,'54');
    await t.expect(t.page.locator('iframe')).toHaveCount(1);
  }),
  scenario(88,'Keep a draft through all three display sizes','The same 12+ draft is visible in Calculator and Studio. The keypad completes it to 21.',async t=>{
    await t.key('1','2','+');
    await device(t);
    await draft(t,'12+');
    await studio(t);
    await draft(t,'12+');
    await keypad(t);
    await t.key('9','Enter');
    await result(t,'21');
    await t.expect(t.lcd('#save-alert')).toBeHidden();
  }),
  scenario(89,'Recover exact variable values after reload','Both the answer and the variable 5/7 survive reloading the website in this browser.',async t=>{
    await t.key('scratch');
    await t.send('u:=5/7');
    await result(t,'5/7');
    await t.page.reload();
    await t.expect(t.page.locator('#pair-state')).toHaveText('Connected');
    await result(t,'5/7');
    await t.key('7','*','u','Enter');
    await result(t,'5');
  }),
  scenario(90,'Pin a calculation with visible consent','Approval on the LCD creates a single 960 × 720 PNG in Studio.',async t=>{
    await t.key('6','square','Enter');
    await result(t,'36');
    await studio(t);
    await t.page.locator('#pin').click();
    await t.expect(t.lcd('#screen #dialog-title')).toHaveText('Pin to Studio?');
    await t.expect(t.page.locator('.thumb')).toHaveCount(0);
    await t.lcd('dialog [type=submit]').click();
    const img=t.page.locator('.thumb img');
    await t.expect(img).toHaveCount(1);
    await t.expect.poll(()=>img.evaluate(i=>[i.naturalWidth,i.naturalHeight])).toEqual([960,720]);
  }),
  scenario(91,'Cancel screen sharing','Closing the LCD prompt without approval creates no thumbnail and leaves the answer visible.',async t=>{
    await t.key('6','-','1','Enter');
    await result(t,'5');
    await studio(t);
    await t.page.locator('#pin').click();
    await t.lcd('#close-dialog').click();
    await t.expect(t.lcd('dialog')).toBeHidden();
    await t.expect(t.page.locator('.thumb')).toHaveCount(0);
    await result(t,'5');
  }),
  scenario(92,'Project a result and return to Studio','The stacked fraction 2/9 stays on screen when entering and leaving presentation mode.',async t=>{
    await t.key('2','/','9','Enter');
    await result(t,'2/9');
    await studio(t);
    for(const pane of ['lcd','desk']){
      await t.page.locator('#present').click();
      await t.expect(t.lcd('body')).toHaveAttribute('data-pane',pane);
      await t.expect(t.lcd('output .ratio')).toBeVisible();
      await result(t,'2/9');
    }
  }),
  scenario(93,'Pass a draft to the detached keypad','A second window finishes 12 × 7 on the same calculator and disconnects cleanly.',async t=>{
    await t.key('1','2','*');
    const popup=t.page.waitForEvent('popup');
    await t.page.locator('#detach').click();
    const remote=await popup;
    await t.expect(remote.locator('#pair-state')).toHaveText('Connected');
    for(const k of ['7','Enter'])await remote.locator('#keys [data-key="'+k+'"]').click();
    await result(t,'84');
    await t.page.locator('#detach').click();
    await t.expect(remote.locator('#pair-state')).toHaveText('Disconnected');
    await remote.close();
  }),
  scenario(94,'Type list punctuation on the computer keyboard','Physical-key input routed through the controller handles braces, commas and Enter for mean({1,3,8}).',async t=>{
    await t.key('scratch');
    await t.page.keyboard.type('mean({1,3,8})');
    await t.page.keyboard.press('Enter');
    await result(t,'4');
  }),
  scenario(95,'Protect an open on-screen dialog','A controller key cannot accept a settings prompt or change an open field.',async t=>{
    await t.key('ArrowRight','5');
    await t.expect(t.lcd('[data-panel=settings-menu]')).toBeVisible();
    await t.key('Enter');
    await t.expect(t.page.locator('#feedback')).toContainText('dialog');
    await t.expect(t.lcd('[data-panel=settings-menu]')).toBeVisible();
    await t.lcd('#close-dialog').click();
    await t.expect(t.lcd('.home-menu')).toBeVisible();
    await t.expect(t.page.locator('#feedback')).toBeHidden({timeout:1200});
  }),
  scenario(96,'Protect work from a second tab','Another tab receives a save warning and can calculate without replacing the first answer.',async t=>{
    await t.key('2','+','8','Enter');
    await result(t,'10');
    const next=await t.page.context().newPage();
    await next.goto(t.page.url());
    const frame=next.frameLocator('iframe');
    await t.expect(next.locator('#pair-state')).toHaveText('Connected');
    await t.expect(frame.locator('#save-alert')).toContainText('Another tab');
    for(const k of ['3','*','6','Enter'])await next.locator('#keys [data-key="'+k+'"]').click();
    await t.expect(frame.locator('output').last()).toHaveText('18');
    await result(t,'10');
    await next.close();
  }),
  scenario(97,'Phone portrait with an expanded keypad','At 320 × 640 the letters and digits remain reachable, the LCD stays 4:3 and 10 × 6 evaluates to 60.',async t=>{
    await t.page.setViewportSize({width:320,height:640});
    await t.key('a','1','0','*','6','Enter');
    await result(t,'60');
    await fit(t,320);
  }),
  scenario(98,'Small tablet with a rotated controller','An unfinished expression survives rotation, stays within the viewport and returns 13.',async t=>{
    await t.page.setViewportSize({width:768,height:1024});
    await t.key('4','+');
    await fit(t,768);
    await t.page.setViewportSize({width:1024,height:768});
    await t.key('9','Enter');
    await result(t,'13');
    await fit(t,1024);
  }),
  scenario(99,'Ten significant digits on a landscape phone','The last digit of 1/7 remains inside the LCD and the controller fits at 844 × 390.',async t=>{
    await t.page.setViewportSize({width:844,height:390});
    await t.key('1','/','7','Control','Enter');
    await result(t,'0.1428571429');
    await fit(t,844);
    const screen=await t.lcd('#screen').boundingBox();
    const out=await t.lcd('output').last().boundingBox();
    t.expect(out.x+out.width).toBeLessThan(screen.x+screen.width);
    t.expect(out.x).toBeGreaterThanOrEqual(screen.x);
  }),
  scenario(100,'Select a typeset fraction in the TI guide example','Shift+Left selects the whole fraction inside approx while retaining a stacked numerator, a raised power and a denominator.',async t=>{
    await t.key('a');
    await t.send('approx((2^8*12)/(42))',false);
    await t.key('ArrowLeft','Shift','ArrowLeft');
    await t.expect(t.lcd('.entry mark .ratio')).toBeVisible();
    await t.expect(t.lcd('.entry mark sup')).toHaveText('8');
    await t.expect(t.lcd('.entry mark .ratio > span').last()).toHaveText('42');
  }),
];
