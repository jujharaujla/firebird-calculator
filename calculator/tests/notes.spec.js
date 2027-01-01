import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const press=async(p,...keys)=>{for(const k of keys) await p.keyboard.press(k);};
const tap=async(p,...keys)=>{for(const k of keys) await p.locator('[data-key="'+k+'"]').click();};
const math=(p,i)=>p.locator('#note-page [data-box="'+i+'"]');
const value=(p,i)=>math(p,i).locator('output');
const text=(p,i)=>p.locator('#note-page [data-part="'+i+'"]');
const act=(p,name)=>p.locator('[data-action="'+name+'"]:visible').last().click();
async function evaluate(p,input,key='Enter') {
  await p.keyboard.type(input);
  await press(p,key);
}
async function box(p,q,key='Enter') {
  await press(p,'Control+m');
  await expect(p.locator('.note-math.editing')).toBeVisible();
  await evaluate(p,q,key);
}
test.beforeEach(async({page:p})=>{
  await p.goto('./');
  await p.locator('[data-home="12"]').click();
  await expect(p.locator('#notes')).toBeFocused();
});

test('Notes edits text on both sides of stacked fractions and restores a second line and a decimal',async({page:p})=>{
  await p.keyboard.type('Fraction ');
  await box(p,'1/2+1/3');
  await expect(value(p,0)).toHaveText('= 5/6');
  await expect(math(p,0).locator('.ratio')).toHaveCount(3);
  await p.keyboard.type(' of the total.');
  await press(p,'Enter');
  await p.keyboard.type('Decimal ');
  await box(p,'1/4','Control+Enter');
  await expect(value(p,1)).toHaveText('≈ 0.25');
  await p.keyboard.type(' after.');
  await expect(text(p,2)).toHaveText('after.');
  await p.reload();
  await expect(text(p,1)).toHaveJSProperty('textContent',' of the total.\nDecimal ');
  await expect(value(p,0)).toHaveText('= 5/6');
  await expect(value(p,1)).toHaveText('≈ 0.25');
  await text(p,0).click();
  await press(p,'Home');
  await p.keyboard.type('Exact ');
  await expect(text(p,0)).toHaveText('Exact Fraction');
  const preview=await text(p,1).textContent();
  expect(preview).toContain('\nDecimal');
});

test('Math Box on the on-screen keypad, template fields and text export',async({page:p})=>{
  await p.setViewportSize({width:320,height:568});
  await p.keyboard.type('Test = ');
  await tap(p,'menu','3','1','Control','/','1','Tab','3','Enter');
  await expect(value(p,0)).toHaveText('= 1/3');
  await expect(math(p,0).locator('.ratio')).toHaveCount(2);
  await tap(p,' ','a');
  await expect(text(p,1)).toHaveText('a');
  await tap(p,'Control','m','4','square','Enter');
  await expect(value(p,1)).toHaveText('= 16');
  await tap(p,'menu');
  const file=p.waitForEvent('download');
  await tap(p,'6');
  const saved=await readFile(await (await file).path(),'utf8');
  expect(saved).toContain('Test = (1)/(3) = 1/3 a4^2 = 16');
  await press(p,'Control+ArrowUp');
  await expect(p.locator('.thumbnail .small-equation')).toHaveCount(2);
});

test('Notes refreshes references across pages and does not replay saved assignments',async({page:p})=>{
  await box(p,'a:=3');
  await expect(value(p,0)).toHaveText('= 3');
  await box(p,'a^2');
  await expect(value(p,1)).toHaveText('= 9');
  await press(p,'Control+i','1');
  await evaluate(p,'a:=5');
  await expect(p.locator('.history output').last()).toHaveText('5');
  await press(p,'Control+ArrowLeft');
  await expect(value(p,1)).toHaveText('= 25');
  await expect(value(p,0)).toHaveText('= 3');
  // A restored result is visible while the background recheck is still
  // running. Simulate a slow worker. Navigation and typing must not wait.
  await p.addInitScript(()=>{
    const send=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(message,...rest) {
      if (message.op==='calculate'&&message.data.expr==='a^2') {
        window.noteRecheck=true;
        return setTimeout(()=>send.call(this,message,...rest),900);
      }
      return send.call(this,message,...rest);
    };
  });
  await p.reload();
  await expect(value(p,1)).toHaveText('= 25');
  await p.waitForFunction(()=>window.noteRecheck);
  await press(p,'Control+ArrowRight');
  await evaluate(p,'a+1');
  await expect(p.locator('.history output').last()).toHaveText('6');
  await press(p,'Control+ArrowLeft');
  await expect(text(p,2)).toHaveText('');
  await expect(value(p,1)).toHaveText('= 25');
});

test('selected text becomes a box, angle and display options, deactivate, activate, remove and clear',async({page:p})=>{
  await p.locator('#notes').fill('sin(30)');
  await p.locator('#notes').selectText();
  await press(p,'Control+m','Enter');
  await expect(value(p,0)).toContainText('−0.988');
  await math(p,0).click();
  await press(p,'F4','5','1');
  const panel=p.locator('#screen [data-panel=note-box]');
  await expect(panel).toBeVisible();
  await panel.locator('[name=angle]').selectOption('degrees');
  await panel.locator('[name=view]').selectOption('output');
  await panel.locator('[type=submit]').click();
  await expect(math(p,0)).toHaveText('0.5');
  await math(p,0).click();
  await press(p,'F4','1','4');
  await expect(math(p,0)).toHaveClass(/paused/);
  await expect(value(p,0)).toHaveCount(0);
  await expect(math(p,0)).not.toHaveText('');
  await math(p,0).click();
  await press(p,'F4','1','6');
  await expect(math(p,0)).toHaveText('0.5');
  await math(p,0).click();
  await press(p,'Control+Backspace');
  await expect(p.locator('#notes')).toHaveValue('');
  await box(p,'9');
  await expect(value(p,0)).toHaveText('= 9');
  await press(p,'F4','7');
  await p.locator('dialog [type=submit]').click();
  await expect(p.locator('#notes')).toHaveValue('');
  await p.reload();
  await expect(p.locator('#notes')).toHaveValue('');
});

test('Q & A template supports Tab, hiding answers and local-only round trip',async({page:p})=>{
  await press(p,'F4','2','1');
  await p.keyboard.type('What is 4 squared?');
  await press(p,'Tab');
  await p.keyboard.type('It is ');
  await box(p,'4^2');
  await expect(value(p,0)).toHaveText('= 16');
  await p.locator('[data-cmd="note:toggle"]').click();
  await expect(math(p,0)).toHaveCount(0);
  await p.reload();
  await expect(p.locator('#note-page')).toContainText('What is 4 squared?');
  await expect(p.locator('#note-page')).not.toContainText('It is');
  await press(p,'Control+ArrowUp');
  await expect(p.locator('.thumbnail')).toContainText('What is 4 squared?');
  await expect(p.locator('.thumbnail')).not.toContainText('It is');
  await expect(p.locator('.thumbnail .small-equation')).toHaveCount(0);
  await press(p,'Enter');
  await p.locator('[data-cmd="note:toggle"]').click();
  await expect(value(p,0)).toHaveText('= 16');
  await act(p,'settings');await act(p,'storage');
  const pending=p.waitForEvent('download');await act(p,'export');
  const saved=JSON.parse(await readFile(await (await pending).path(),'utf8'));
  const doc=saved.documents[1].problems[0].pages[0].panes[0];
  expect(doc.notes).toBe('What is 4 squared?\nIt is ');
  expect(doc.boxes[0]).toMatchObject({q:'4^2',result:{v:16},at:doc.notes.length});
});
