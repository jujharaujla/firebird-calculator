// Every scenario starts in a fresh controller. Graph commands, bounds,
// trace positions and navigation go through its keypad. The LCD deals
// with dialogs because a remote keypad cannot approve them.
const scenario=(id,title,expected,run)=>({id,title,expected,run});
const caption=(lcd,i=0)=>lcd('#plot text[data-cmd="plot:edit:'+i+'"]');
const field=(lcd,name)=>lcd('#screen #dialog [name="'+name+'"]');
const row=(lcd,i)=>lcd('#values tbody tr').nth(i).locator('td');
const dialogOK=async({lcd,expect,page},close=true)=>{
  await lcd('#screen #dialog button[type=submit]').click();
  if(close){
    await expect(lcd('#dialog')).toBeHidden();
    await expect(page.locator('#pair-state')).toHaveText('Connected');
  }
};
const plot=async({key,send,lcd,expect},...curves)=>{
  await key('b');
  await expect(lcd('.graph-input')).toBeVisible();
  for(const [i,formula] of curves.entries()){
    if(i)await key('Tab');
    await send(formula);
    await expect(caption(lcd,i)).toBeVisible();
  }
};
const trace=async({key,lcd,expect})=>{
  await key('menu','5','1');
  await expect(lcd('#trace')).toBeVisible();
};
const bounds=async({key,lcd,expect},tool,lower,upper)=>{
  await key('menu','6',tool);
  const overlay=lcd('.bounds-overlay');
  await expect(overlay).toContainText(tool==='5'?'x?':'lower bound');
  await key(...lower,'Enter');
  if(upper){
    await expect(overlay).toContainText('upper bound');
    await key(...upper,'Enter');
  }
};
const table=async({key,lcd,expect})=>{
  await key('Control','t');
  await expect(lcd('.function-table.focused')).toBeVisible();
};
const tableSettings=async({key,lcd,expect})=>{
  await key('menu','2','5');
  await expect(lcd('#screen [data-panel=table-settings]')).toBeVisible();
};

export const cases=[
  scenario(26,'Graph a quadratic entirely from the keypad','Squaring x and subtracting 1 plots a curve. Calculate uses that same f1 and returns 8 at −3.',async({key,lcd,send,expect})=>{
    await key('b','x','square','-','1','Enter');
    await expect(caption(lcd)).toContainText('x²−1');
    await key('scratch');
    await send('f1(-3)');
    await expect(lcd('.history output').last()).toHaveText('8');
  }),
  scenario(27,'Find a double root between graph samples','The graph touches the axis at (1.23, 0) without crossing it.',async t=>{
    await plot(t,'(x-1.23)^2');
    await bounds(t,'1',['0'],['2']);
    await t.expect(t.lcd('#trace')).toHaveText('Zero ≈ (1.23, 0)');
  }),
  scenario(28,'Distinguish a shifted pole from a zero','The sign change of 1/(x−0.35) inside [0,1] must not produce a root.',async t=>{
    await plot(t,'1/(x-0.35)');
    await bounds(t,'1',['0'],['1']);
    await t.expect(t.lcd('.lcd-error')).toContainText(/no zero|undefined/i);
    await t.expect(t.lcd('#trace')).not.toContainText('Zero ≈');
  }),
  scenario(29,'Use bounds to choose one of two intersections','For x² and x+2 the intersection in [−3,0] is (−1, 1).',async t=>{
    await plot(t,'x^2','x+2');
    await bounds(t,'4',['neg','3'],['0']);
    await t.expect(t.lcd('#trace')).toHaveText('Intersection ≈ (−1, 1)');
  }),
  scenario(30,'Find the minimum of a translated parabola','The vertex in [0,4] is (1.5, −4).',async t=>{
    await plot(t,'(x-1.5)^2-4');
    await bounds(t,'2',['0'],['4']);
    await t.expect(t.lcd('#trace')).toHaveText('Min ≈ (1.5, −4)');
  }),
  scenario(31,'Find a maximum left of the y-axis','The peak in [−4,0] is (−2, 5).',async t=>{
    await plot(t,'5-(x+2)^2');
    await bounds(t,'3',['neg','4'],['0']);
    await t.expect(t.lcd('#trace')).toHaveText('Max ≈ (−2, 5)');
  }),
  scenario(32,'Reject a derivative at a cusp','The derivative of abs(x) at zero is undefined, even though a central difference is zero.',async t=>{
    await plot(t,'abs(x)');
    await bounds(t,'5',['0']);
    await t.expect(t.lcd('.lcd-error')).toContainText(/derivative|undefined/i);
    await t.expect(t.lcd('#trace')).not.toContainText('dy/dx');
  }),
  scenario(33,'Read a negative tangent slope','For x² at x=−2 the derivative is −4 and its marker sits on the graph.',async t=>{
    await plot(t,'x^2');
    await bounds(t,'5',['neg','2']);
    await t.expect(t.lcd('#trace')).toHaveText('dy/dx ≈ −4 at x = −2');
    await t.expect(t.lcd('#plot svg circle').first()).toBeVisible();
  }),
  scenario(34,'Integrate below the x-axis','The signed integral of −x² from 0 to 3 is −9, with shading in the graph.',async t=>{
    await plot(t,'0-x^2');
    await bounds(t,'6',['0'],['3']);
    await t.expect(t.lcd('#trace')).toContainText('≈ −9');
    await t.expect(t.lcd('#plot path[fill-opacity]')).toBeVisible();
  }),
  scenario(35,'Recover from reversed bounds','The upper limit must exceed the lower one. Exiting analysis recovers the original formula.',async t=>{
    await plot(t,'2*x-1');
    await bounds(t,'1',['2'],['1']);
    await t.expect(t.lcd('.lcd-error')).toContainText(/upper bound/i);
    await t.key('Escape','Control','g');
    await t.expect(t.lcd('.entry')).toHaveAttribute('aria-valuetext','2*x-1');
  }),
  scenario(36,'Trace a typed fraction on a cubic','Tracing x=−1/2 on x³+1 gives 0.875. Escape returns to the intact graph.',async t=>{
    await plot(t,'x^3+1');
    await trace(t);
    await t.key('neg','1','/','2','Enter');
    await t.expect(t.lcd('#trace')).toHaveText('f1: ( −0.5 , 0.875 )');
    await t.key('Escape');
    await t.expect(t.lcd('#trace')).toBeHidden();
    await t.expect(caption(t.lcd)).toBeVisible();
  }),
  scenario(37,'Pin once, edit, then delete a traced function','Two Enter presses at one position create one point. The point follows the edit and disappears on deletion.',async t=>{
    const {key,lcd,expect,send}=t;
    await plot(t,'x+1');
    await trace(t);await key('2','Enter','Enter','Enter','Escape');
    const points=lcd('#plot [data-point]');
    await expect(points).toHaveCount(1);
    await expect(points).toHaveText('(2, 3)');
    await key('Control','g','Control','Backspace');
    await send('x^2');
    await expect(points).toHaveText('(2, 4)');
    await key('menu','1','2');
    await expect(lcd('#dialog-title')).toContainText('Delete Function');
    await dialogOK(t);
    await expect(lcd('.graph-input')).toBeVisible();
    await send('x');
    await expect(caption(lcd)).toBeVisible();
    await expect(points).toHaveCount(0);
  }),
  scenario(38,'Trace a removable discontinuity','At x=1 the original quotient is undefined and cannot be pinned. At x=2 its value is 3.',async t=>{
    const {key,lcd,expect}=t;
    await plot(t,'(x^2-1)/(x-1)');
    await trace(t);await key('1','Enter');
    await expect(lcd('#trace')).toContainText('undef');
    await key('Enter');
    await expect(lcd('.lcd-error')).toContainText(/undefined point/i);
    await expect(lcd('#plot [data-point]')).toHaveCount(0);
    await key('2','Enter');
    await expect(lcd('#trace')).toHaveText('f1: ( 2 , 3 )');
  }),
  scenario(39,'Set a custom trace step','A negative step is rejected. Two right arrows with step 0.2 reach x=0.4 and f(x)=0.16.',async t=>{
    const {key,lcd,expect}=t;
    await plot(t,'x^2');
    await key('menu','5','3');
    await field(lcd,'step').fill('-1');await dialogOK(t,false);
    await expect(lcd('.form-error')).toContainText(/step/i);
    await field(lcd,'step').fill('0.2');await dialogOK(t);
    await trace(t);await key('ArrowRight','ArrowRight');
    await expect(lcd('#trace')).toHaveText('f1: ( 0.4 , 0.16 )');
  }),
  scenario(40,'Switch trace targets without losing x','Up and Down switch between the two functions at x=2. The y-values are 6 and 1.',async t=>{
    const {key,lcd,expect}=t;
    await plot(t,'3*x','x-1');
    await trace(t);await key('2','Enter');
    await expect(lcd('#trace')).toHaveText('f2: ( 2 , 1 )');
    await key('ArrowUp');
    await expect(lcd('#trace')).toHaveText('f1: ( 2 , 6 )');
    await key('ArrowDown');
    await expect(lcd('#trace')).toHaveText('f2: ( 2 , 1 )');
  }),
  scenario(41,'Step through a pole at a nonzero decimal','With a 0.1 step, 1/(x−0.3) at displayed x=0.3 must be undefined. Its neighbors are −10 and 10.',async t=>{
    const {lcd,expect}=t;
    await plot(t,'1/(x-0.3)');await table(t);await tableSettings(t);
    await field(lcd,'step').fill('0.1');await dialogOK(t);
    await expect(row(lcd,2)).toHaveText(['0.2','−10']);
    await expect(row(lcd,3)).toHaveText(['0.3','undef']);
    await expect(row(lcd,4)).toHaveText(['0.4','10']);
  }),
  scenario(42,'Scroll a descending table past zero','Start 1 and step −1/2 give −1 for x in row five. The next row reaches −1.5 and its cube −3.375.',async t=>{
    const {key,lcd,expect}=t;
    await plot(t,'x^3');await table(t);await tableSettings(t);
    await field(lcd,'start').fill('1');await field(lcd,'step').fill('-1/2');await dialogOK(t);
    await expect(row(lcd,2)).toHaveText(['0','0']);
    await expect(row(lcd,4)).toHaveText(['−1','−1']);
    await key('ArrowDown','ArrowDown','ArrowDown','ArrowDown','ArrowDown');
    await expect(row(lcd,4)).toHaveText(['−1.5','−3.375']);
  }),
  scenario(43,'Check the joining point in a piecewise table','The negative side uses −x, the covered boundary returns 2, and tapping the compact table header recovers both pieces.',async t=>{
    const {lcd,expect}=t;
    const formula='piecewise(-x,x<0,x^2+2,x>=0)';
    await plot(t,formula);await table(t);await tableSettings(t);
    await field(lcd,'start').fill('-1');await dialogOK(t);
    await expect(row(lcd,0)).toHaveText(['−1','1']);
    await expect(row(lcd,1)).toHaveText(['0','2']);
    await expect(row(lcd,2)).toHaveText(['1','3']);
    await lcd('.value-formula').click();
    await expect(field(lcd,'expression')).toHaveValue(formula);
  }),
  scenario(44,'Ask for an ordinate and change the input','A requested f(3) is 9. Replacing 3 with 4 conceals the stale result until requested again, then shows 16.',async t=>{
    const {key,lcd,expect}=t;
    await plot(t,'x^2');await table(t);await tableSettings(t);
    await field(lcd,'independent').selectOption('1');
    await field(lcd,'dependent').selectOption('1');
    await dialogOK(t);
    await key('Enter');await field(lcd,'x').fill('3');await dialogOK(t);
    await expect(row(lcd,0)).toHaveText(['3','']);
    await key('ArrowUp','ArrowRight','Enter');
    await expect(row(lcd,0)).toHaveText(['3','9']);
    await key('ArrowLeft','Enter');await field(lcd,'x').fill('4');await dialogOK(t);
    await expect(row(lcd,0)).toHaveText(['4','']);
    await key('ArrowUp','ArrowRight','Enter');
    await expect(row(lcd,0)).toHaveText(['4','16']);
  }),
  scenario(45,'Hide a column and restore it','Removing a column leaves the curve intact. Choosing it again recovers the values.',async t=>{
    const {key,lcd,expect}=t;
    await plot(t,'x^2-2');await table(t);
    await key('menu','2','2');
    await expect(row(lcd,4)).toHaveText(['4','']);
    await expect(caption(lcd)).toBeVisible();
    await key('menu','2','3');await dialogOK(t);
    await expect(row(lcd,4)).toHaveText(['4','14']);
  }),
  scenario(46,'Cancel an invalid table edit','A zero step is rejected. Cancel restores the old start, step and values.',async t=>{
    const {lcd,expect}=t;
    await plot(t,'x+5');await table(t);await tableSettings(t);
    await field(lcd,'start').fill('-15');await field(lcd,'step').fill('0');await dialogOK(t,false);
    await expect(lcd('.form-error')).toContainText('nonzero');
    await lcd('#dialog [data-action=cancel]').click();
    await expect(row(lcd,0)).toHaveText(['0','5']);
    await expect(row(lcd,1)).toHaveText(['1','6']);
  }),
  scenario(47,'Reject a circular dependency across graph columns','Defining f1 through f2 while f2 uses f1 is rejected. The original linked values remain usable.',async t=>{
    const {key,lcd,expect}=t;
    await plot(t,'x+1','2*f1(x)');await table(t);
    await expect(row(lcd,3)).toHaveText(['3','8']);
    await key('ArrowRight','ArrowLeft');
    await expect(lcd('#values thead')).toContainText('f1(x)');
    await key('menu','2','4');
    await field(lcd,'expression').fill('f2(x)+1');await dialogOK(t,false);
    await expect(lcd('.form-error')).toContainText(/circular/i);
    await lcd('#dialog [data-action=cancel]').click();
    await expect(row(lcd,3)).toHaveText(['3','4']);
    await key('ArrowRight');
    await expect(row(lcd,3)).toHaveText(['3','8']);
  }),
  scenario(48,'Recover from a collapsed graph window','Equal x limits are rejected. Changing them to −4 and 4 works, then Zoom Standard restores −10 and 10.',async t=>{
    const {key,lcd,expect}=t;
    await plot(t,'x');
    await key('menu','4','1');
    await field(lcd,'xMin').fill('4');await field(lcd,'xMax').fill('4');await dialogOK(t,false);
    await expect(lcd('.form-error')).toContainText(/minimum/i);
    await field(lcd,'xMin').fill('-4');await dialogOK(t);
    await expect(lcd('#plot text').filter({hasText:/^−4$/})).toBeVisible();
    await key('menu','4','4');
    await expect(lcd('#plot text').filter({hasText:/^−10$/})).toBeVisible();
    await expect(lcd('#plot text').filter({hasText:/^10$/})).toBeVisible();
  }),
  scenario(49,'Inspect a circle and reject a negative radius','The circle centered at (1,2) with radius 3 is drawn as a circle in the standard window. Invalid radii are rejected.',async t=>{
    const {key,lcd,expect}=t;
    await key('b','menu','3','2','3','1');
    await field(lcd,'h').fill('1');await field(lcd,'k').fill('2');
    await field(lcd,'r').fill('-3');await dialogOK(t,false);
    await expect(lcd('.form-error')).toContainText(/radius/i);
    await field(lcd,'r').fill('3');await dialogOK(t);
    const circle=lcd('#plot [data-shape=circle]');
    await expect(circle).toHaveAttribute('aria-label','(x−1)²+(y−2)²=9');
    const box=await circle.boundingBox();
    expect(Math.abs(box.width-box.height)).toBeLessThan(2);
  }),
  scenario(50,'Switch focus between the table and plot','Ctrl+Tab returns the graph menu, then the table menu. Removing the table preserves the plot and formula.',async t=>{
    const {key,lcd,expect}=t;
    await plot(t,'2*x+1');await table(t);
    await key('Control','Tab','menu');
    await expect(lcd('[data-menu=menu]')).toContainText('Analyze Graph');
    await key('Escape','Control','Tab','menu');
    await expect(lcd('[data-menu=menu]')).toContainText('Table');
    await expect(lcd('[data-menu=menu]')).not.toContainText('Analyze Graph');
    await key('2','1');await expect(lcd('.linked-table')).toHaveCount(0);
    await key('Control','g');
    await expect(lcd('.entry')).toHaveAttribute('aria-valuetext','2*x+1');
  }),
];
