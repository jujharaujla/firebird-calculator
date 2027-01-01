// Each tester starts at Home in a separate browser context. Drive the handheld
// from the controller. When it yields to a dialog, use the items on the LCD.
const answer=lcd=>lcd('.history output').last();
const tab=lcd=>lcd('[data-cmd="book:sorter"]');
const submit=lcd=>lcd('dialog [type=submit]').click();
const draft=(lcd,expect,value)=>expect(lcd('.entry')).toHaveAttribute('aria-valuetext',value);
const settings=async(key,lcd)=>{
  await key('ArrowRight','5');
  await lcd('[data-panel=settings-menu] [data-action=settings]').click();
};
const pick=async(lcd,field,name)=>{
  await lcd('dialog [name="'+field+'"]').click();
  await lcd('.device-picker button').filter({hasText:new RegExp('^'+name+'$')}).click();
};
const inLCD=async(lcd,expect,selector)=>{
  const item=lcd(selector);
  await expect(item).toBeVisible();
  const box=await item.boundingBox();
  const screen=await lcd('#screen').boundingBox();
  for(const [start,length] of [['x','width'],['y','height']]){
    expect(box[start]).toBeGreaterThanOrEqual(screen[start]-1);
    expect(box[start]+box[length]).toBeLessThanOrEqual(screen[start]+screen[length]+1);
  }
};

export const cases=[
  {
    id:51,title:'Home selection after closing Settings',
    expected:'The highlighted row and the next Enter agree, including after selecting Browse first.',
    run:async({key,lcd,expect})=>{
      await key('ArrowRight','ArrowDown');
      await expect(lcd('.home-menu .highlight')).toContainText('Browse');
      await key('5');
      await inLCD(lcd,expect,'#dialog');
      await lcd('#close-dialog').click();
      await expect(lcd('.home-menu .highlight')).toContainText('Settings');
      await key('Enter');
      await expect(lcd('[data-panel=settings-menu]')).toBeVisible();
      await lcd('#close-dialog').click();
      await key('ArrowUp');
      await expect(lcd('.home-menu .highlight')).toContainText('Current');
    }
  },
  {
    id:52,title:'Graph stays selected when returning Home',
    expected:'Graph opens on both Enter and center-select and never redirects to Calculate.',
    run:async({key,lcd,expect})=>{
      await key('ArrowDown');
      await expect(lcd('.home-menu .highlight')).toContainText('Graph');
      await key('Enter');
      await expect(lcd('#plot')).toBeVisible();
      await key('Home');
      await expect(lcd('.home-menu .highlight')).toContainText('Graph');
      await key('select');
      await expect(lcd('#plot')).toBeVisible();
      await expect(lcd('.tape')).toHaveCount(0);
    }
  },
  {
    id:53,title:'Model and display status on a narrow phone',
    expected:'Handheld Status stays on the LCD and identifies CX II, the built-in engine and 320 × 240.',
    run:async({page,key,lcd,expect})=>{
      await page.setViewportSize({width:375,height:725});
      await key('ArrowRight','5');
      await lcd('[data-panel=settings-menu] [data-action=status]').click();
      await inLCD(lcd,expect,'#dialog');
      await expect(lcd('.system-info')).toContainText('TI-Nspire CX II');
      await expect(lcd('.system-info')).toContainText('Built-in calculator');
      await expect(lcd('.system-info')).toContainText('320 × 240');
      await lcd('#dialog [data-action=cancel]').click();
      await expect(lcd('.home-menu')).toBeVisible();
    }
  },
  {
    id:54,title:'Discard changes to calculation settings',
    expected:'Cancelling restores radians and exact Auto results, even after changing both pickers.',
    run:async({key,lcd,send,expect})=>{
      await settings(key,lcd);
      await pick(lcd,'mode','Approximate');
      await pick(lcd,'degrees','Degree');
      await lcd('dialog [data-action=cancel]').click();
      await key('a');
      await expect(lcd('[data-cmd=angle]')).toHaveText('RAD');
      await send('7/12');
      await expect(answer(lcd)).toHaveText('7/12');
      await expect(answer(lcd).locator('.ratio')).toBeVisible();
    }
  },
  {
    id:55,title:'Degree mode, Float 6 and approximate results',
    expected:'The digit list stays inside the screen, sin(90) gives 1 and 1/7 rounds to 0.142857.',
    run:async({key,lcd,send,expect})=>{
      await settings(key,lcd);
      await lcd('dialog [name=digits]').click();
      await inLCD(lcd,expect,'.device-picker');
      await lcd('.device-picker button').filter({hasText:/^Float 6$/}).click();
      await pick(lcd,'degrees','Degree');
      await pick(lcd,'mode','Approximate');
      await submit(lcd);
      await key('a');
      await expect(lcd('[data-cmd=angle]')).toHaveText('DEG');
      await send('sin(90)');
      await expect(answer(lcd)).toHaveText('1');
      await key('1','/','7','Enter');
      await expect(answer(lcd)).toHaveText('0.142857');
    }
  },
  {
    id:56,title:'Gradians and three fixed decimal places',
    expected:'The status bar displays GRAD, sin(100) is 1.000 and atan(1) is 50.000.',
    run:async({key,lcd,send,expect})=>{
      await settings(key,lcd);
      await pick(lcd,'degrees','Gradian');
      await pick(lcd,'digits','Fix 3');
      await pick(lcd,'mode','Approximate');
      await submit(lcd);
      await key('a');
      await expect(lcd('[data-cmd=angle]')).toHaveText('GRAD');
      await send('sin(100)');
      await expect(answer(lcd)).toHaveText('1.000');
      await send('atan(1)');
      await expect(answer(lcd)).toHaveText('50.000');
    }
  },
  {
    id:57,title:'Temporary approximation from the keypad',
    expected:'Ctrl+Enter approximates one result only. The next ordinary Enter gives a stacked 5/6.',
    run:async({key,lcd,expect})=>{
      const q=['1','/','2','+','1','/','3'];
      await key('a',...q,'Control','Enter');
      await expect(answer(lcd)).toHaveText('0.8333333333');
      await key(...q,'Enter');
      await expect(answer(lcd)).toHaveText('5/6');
      await expect(answer(lcd).locator('.ratio')).toBeVisible();
    }
  },
  {
    id:58,title:'Stacked fraction navigation',
    expected:'Down and Tab move between numerator and denominator. Both ratios and the answer stay stacked.',
    run:async({key,lcd,expect})=>{
      await key('a','template','Enter','1','ArrowDown','2','ArrowRight','+','Control','/','1','Tab','3');
      await draft(lcd,expect,'(1)/(2)+(1)/(3)');
      const fields=lcd('.entry .ratio').first().locator('.math-field');
      await expect(fields).toHaveCount(2);
      expect((await fields.nth(1).boundingBox()).y).toBeGreaterThan((await fields.first().boundingBox()).y);
      await key('Enter');
      await expect(answer(lcd)).toHaveText('5/6');
      await expect(lcd('.history .ratio')).toHaveCount(3);
    }
  },
  {
    id:59,title:'A square root inside a denominator',
    expected:'A nested radical remains inside the denominator, and the next power stays outside the fraction.',
    run:async({key,lcd,expect})=>{
      await key('a','2','Control','/','Control','square','9','ArrowRight','ArrowRight','+','2','template','4','3');
      await draft(lcd,expect,'(2)/(sqrt(9))+2^(3)');
      await expect(lcd('.entry .ratio .radical')).toBeVisible();
      await expect(lcd('.entry sup')).toHaveText('3');
      await key('Enter');
      await expect(answer(lcd)).toHaveText('26/3');
    }
  },
  {
    id:60,title:'Ctrl and power opens the nth-root template',
    expected:'The controller inserts an index and a radicand. The cube root of 27 is 3.',
    run:async({key,lcd,expect})=>{
      await key('a','Control','^');
      await draft(lcd,expect,'root(,)');
      await key('2','7','Tab','3');
      await expect(lcd('.entry .radical sup')).toHaveText('3');
      await key('Enter');
      await expect(answer(lcd)).toHaveText('3');
    }
  },
  {
    id:61,title:'Build a matrix entirely with the directional pad',
    expected:'A 2 × 2 template has four editable slots, and the evaluated matrix retains both rows.',
    run:async({key,lcd,expect})=>{
      await key('a','template','ArrowDown','ArrowRight','Enter');
      await draft(lcd,expect,'[[,][,]]');
      await expect(lcd('.entry .placeholder')).toHaveCount(4);
      await key('1','Tab','2','Tab','3','Tab','4','Enter');
      const rows=answer(lcd).locator('.math-row');
      await expect(rows).toHaveCount(2);
      await expect(rows).toHaveText(['12','34']);
    }
  },
  {
    id:62,title:'Piecewise fields and comparisons',
    expected:'Two conditions use different comparison signs and a negative argument selects the right branch.',
    run:async({key,lcd,send,expect})=>{
      await key('a');
      await send('f1(x):=',false);
      await key('template',...Array(6).fill('ArrowRight'),'Enter');
      await expect(lcd('.entry .math-row')).toHaveCount(2);
      await key('-','x','Tab','x','Control','=','5','0','Tab','x','^','2','Tab','x','Control','=','4','0');
      await draft(lcd,expect,'f1(x):=piecewise(-x,x<0,x^2,x≥0)');
      await key('Enter');
      await expect(answer(lcd)).toHaveText('Done');
      await send('f1(-2)+f1(3)');
      await expect(answer(lcd)).toHaveText('11');
    }
  },
  {
    id:63,title:'Cut and paste part of an entry',
    expected:'Shift+Left selects 34, Ctrl+X leaves 12 and Ctrl+V restores 1234 through the calculator clipboard.',
    run:async({key,lcd,expect})=>{
      await key('a','1','2','3','4','Shift','ArrowLeft','Shift','ArrowLeft');
      await expect(lcd('.entry mark')).toHaveText('34');
      await key('Control','x');
      await draft(lcd,expect,'12');
      await key('Control','v');
      await draft(lcd,expect,'1234');
    }
  },
  {
    id:64,title:'Recall only the final digits of a history item',
    expected:'Selecting 34 from a previous expression inserts only that fragment after an existing 9+ draft.',
    run:async({key,lcd,expect})=>{
      await key('a','1','2','3','4','Enter','9','+','ArrowUp','Shift','ArrowLeft','Shift','ArrowLeft');
      await expect(lcd('.recalled mark')).toHaveText('34');
      await draft(lcd,expect,'9+');
      await key('Enter');
      await draft(lcd,expect,'9+34');
      await key('Enter');
      await expect(answer(lcd)).toHaveText('43');
    }
  },
  {
    id:65,title:'History scrollbar never covers the latest answer',
    expected:'With the scroll thumb visible, 7 is fully left of the rail and inside the tape.',
    run:async({key,lcd,send,expect})=>{
      await key('a');
      const entries=['2^3^2','2(3+4)','x:=5','x+2','x+3','x+4','x+5','x+6','x+7','x+2'];
      for (const [i,q] of entries.entries()){
        await send(q);
        await expect(lcd('.history')).toHaveCount(i+1);
      }
      await expect(answer(lcd)).toHaveText('7');
      await expect(lcd('.history-rail i')).toBeVisible();
      const rail=await lcd('.history-rail').boundingBox();
      const result=await answer(lcd).boundingBox();
      const tape=await lcd('.tape').boundingBox();
      expect(result.x+result.width).toBeLessThan(rail.x);
      expect(result.y+result.height).toBeLessThanOrEqual(tape.y+tape.height+1);
    }
  },
  {
    id:66,title:'Clear History and undo',
    expected:'Clearing the tape is reversible and leaves the stored variable available for later calculations.',
    run:async({key,lcd,send,expect})=>{
      await key('a');
      await send('x:=1/3');
      await expect(answer(lcd)).toHaveText('1/3');
      await key('menu','1','5');
      await inLCD(lcd,expect,'#dialog');
      await submit(lcd);
      await expect(lcd('.history')).toHaveCount(0);
      await key('Control','z');
      await expect(answer(lcd)).toHaveText('1/3');
      await key('x','+','1','Enter');
      await expect(answer(lcd)).toHaveText('4/3');
    }
  },
  {
    id:67,title:'New document and deferred app selection',
    expected:'New presents the app picker on page 1.1. Escape defers the choice. Menu can then add Graphs.',
    run:async({key,lcd,expect})=>{
      await key('ArrowRight','1');
      await expect(tab(lcd)).toHaveText('1.1');
      await inLCD(lcd,expect,'[data-menu=apps]');
      await expect(lcd('[data-menu=apps] button')).toHaveCount(9);
      await key('Escape');
      await expect(lcd('.blank-page')).toHaveText('Press menu');
      await key('menu','2');
      await expect(lcd('#plot')).toBeVisible();
      await expect(tab(lcd)).toHaveText('1.1');
    }
  },
  {
    id:68,title:'Save a named document and reopen it from Browse',
    expected:'The title and exact fraction return when opening the document from the on-screen file browser.',
    run:async({key,lcd,expect})=>{
      await key('ArrowRight','1','1','1','/','7','Enter');
      await expect(answer(lcd)).toHaveText('1/7');
      await key('Control','s');
      await inLCD(lcd,expect,'#dialog');
      await lcd('[data-panel=save-as] [name=title]').fill('Fractions');
      await submit(lcd);
      await expect(lcd('.doc-title')).toHaveText('Fractions');
      await key('Home','2');
      await inLCD(lcd,expect,'#dialog');
      await lcd('[data-panel=browser] [data-row]').filter({hasText:'Fractions'}).first().dblclick();
      await expect(lcd('.doc-title')).toHaveText('Fractions');
      await expect(answer(lcd)).toHaveText('1/7');
    }
  },
  {
    id:69,title:'Variable scope across problems',
    expected:'A new page shares its problem’s x. A new problem has no x, and going back recovers the first result.',
    run:async({key,lcd,send,expect})=>{
      await key('ArrowRight','1','1');
      await send('x:=5');
      await expect(answer(lcd)).toHaveText('5');
      await key('doc','4','3','x','+','2','Enter');
      await expect(tab(lcd)).toHaveText('1.2');
      await expect(answer(lcd)).toHaveText('7');
      await key('doc','4','1','1','x','Enter');
      await expect(tab(lcd)).toHaveText('2.1');
      await expect(lcd('.lcd-error')).toContainText('no value');
      await key('Control','ArrowLeft');
      await expect(tab(lcd)).toHaveText('1.2');
      await expect(answer(lcd)).toHaveText('7');
    }
  },
  {
    id:70,title:'Split Calculator and Graphs on a single page',
    expected:'Ctrl+Tab changes the focused pane. Returning to Calculator preserves the result and graph preview.',
    run:async({key,lcd,expect})=>{
      await key('ArrowRight','1','1','6','*','7','Enter','doc','5','2','2');
      await expect(lcd('.layout-2 > *')).toHaveCount(2);
      await key('Control','Tab','2','x','square','Enter');
      await expect(lcd('#plot text[data-cmd]').first()).toBeVisible();
      await key('Control','Tab');
      await expect(lcd('.other-graph svg')).toBeVisible();
      await expect(answer(lcd)).toHaveText('42');
      await expect(tab(lcd)).toHaveText('1.1');
    }
  },
  {
    id:71,title:'Select an application with Ctrl+K',
    expected:'The Select Application shortcut opens the two-pane chooser and selecting Notes restores its text.',
    run:async({key,lcd,expect})=>{
      await key('ArrowRight','1','1','Control','i','6','a','b','c');
      await expect(lcd('#notes')).toHaveValue('abc');
      await key('Control','ArrowLeft','Control','4');
      await expect(lcd('.split > button')).toContainText('abc');
      await key('Control','k');
      await expect(lcd('[data-menu=panes] button')).toHaveCount(2);
      await key('2');
      await expect(lcd('#notes')).toHaveValue('abc');
    }
  },
  {
    id:72,title:'Grab and cancel a move in Page Sorter',
    expected:'Ctrl+center-select picks up the page. Escape cancels the provisional reorder.',
    run:async({key,lcd,expect})=>{
      await key('ArrowRight','1','1','Control','i','2','Control','ArrowUp');
      const current=lcd('.page-sorter [aria-current=page]');
      await expect(current).toContainText('1.2 Graphs');
      await key('Control','select','ArrowLeft');
      await expect(current).toHaveClass(/moving/);
      await expect(current).toContainText('1.1 Graphs');
      await key('Escape');
      await expect(current).toContainText('1.2 Graphs');
      await expect(current).not.toHaveClass(/moving/);
      await key('Enter');
      await expect(lcd('#plot')).toBeVisible();
    }
  },
  {
    id:73,title:'Program Editor application menu',
    expected:'The editor offers Insert Disp, and Ctrl+Enter runs the small arithmetic program on the LCD.',
    run:async({key,lcd,expect})=>{
      await key('ArrowRight','1','9','menu');
      await expect(lcd('[data-menu=menu]')).toContainText('Insert Disp');
      await key('2','7','*','8');
      await expect(lcd('#notes')).toHaveValue('Disp 7*8');
      await key('Control','Enter');
      await expect(lcd('.program-view pre')).toHaveText('56');
    }
  },
  {
    id:74,title:'Home app icons add pages to the current document',
    expected:'The Graphs tile opens a document. Adding Notes from Home creates page 1.2 without losing Graphs.',
    run:async({key,lcd,expect})=>{
      await key('ArrowUp','ArrowRight');
      await expect(lcd('.app-strip .highlight')).toHaveAttribute('aria-label','Graphs');
      await key('Enter');
      await expect(tab(lcd)).toHaveText('1.1');
      await expect(lcd('#plot')).toBeVisible();
      await key('Home','ArrowRight','ArrowRight','ArrowRight','ArrowRight');
      await expect(lcd('.app-strip .highlight')).toHaveAttribute('aria-label','Notes');
      await key('Enter');
      await expect(tab(lcd)).toHaveText('1.2');
      await expect(lcd('#notes')).toBeVisible();
      await key('Control','ArrowLeft');
      await expect(tab(lcd)).toHaveText('1.1');
      await expect(lcd('#plot')).toBeVisible();
    }
  },
  {
    id:75,title:'Unfinished entries survive Scratchpad switching',
    expected:'Calculate and Graph keep separate unfinished entries. Home and B reopen the graph draft.',
    run:async({key,lcd,expect})=>{
      await key('a','7','+','scratch','x','+','1');
      await draft(lcd,expect,'x+1');
      await key('scratch');
      await draft(lcd,expect,'7+');
      await key('3','Enter');
      await expect(answer(lcd)).toHaveText('10');
      await key('Home','b');
      await draft(lcd,expect,'x+1');
      await key('Enter');
      await expect(lcd('#plot text[data-cmd]').first()).toBeVisible();
    }
  }
];
