import {test,expect} from '@playwright/test';

const press=async(p,...keys)=>{for(const k of keys) await p.keyboard.press(k);};
const tap=async(p,...keys)=>{for(const k of keys) await p.locator('[data-key="'+k+'"]').click();};
const entry=p=>p.locator('.entry');
const result=p=>p.locator('.tape output').last();
async function calc(p,q,answer) {
  await p.keyboard.type(q);
  await press(p,'Enter');
  await expect(result(p)).toHaveText(answer);
}
test.beforeEach(async({page:p})=>{
  await p.goto('./');
  await p.locator('.home-menu').waitFor();
  await press(p,'a');
});
test('nSolve keeps the value of the solve variable, allows guesses and records unsuccessful searches',async({page:p})=>{
  await calc(p,'x:=11','11');
  await calc(p,'nSolve(3x-7=5x-1,x)','−3.');
  await calc(p,'nSolve(5x-8=5x+1,x)','"No solution found"');
  await p.keyboard.type('ans+1');
  await press(p,'Enter');
  await expect(p.locator('.lcd-error')).toHaveText('Variable has no value.');
  await tap(p,'Control','Backspace');
  await calc(p,'nSolve(7x-4x+2=3x+2,x=3)','3.');
  await calc(p,'r:=nSolve(x+y=17,y)','6.');
  await calc(p,'x+r','17');
  await p.reload();
  await expect(p.locator('.tape output')).toHaveText(['11','−3.','"No solution found"','3.','6.','17']);
  await calc(p,'nSolve(1/(x-2)=0,x)','"No solution found"');
  await calc(p,'nSolve((y-1.11)^2=0,y)','1.11');
});
test('a named function solves in the same problem, and copying a negative solution keeps its sign',async({page:p})=>{
  await calc(p,'f(t):=t^2-16','Done');
  await calc(p,'nSolve(f(x)=0,x,-8,-1)','−4.');
  await p.keyboard.type('2*');
  await result(p).click();
  await expect(entry(p)).toHaveAttribute('aria-valuetext','2*(-4)');
  await press(p,'Enter');
  await expect(result(p)).toHaveText('−8');
});
