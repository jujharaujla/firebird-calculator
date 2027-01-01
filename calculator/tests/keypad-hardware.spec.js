import {test,expect} from '@playwright/test';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {flash,panelROM} from './fixtures.js';

// Reference order from Firebird 1.6 keymap.h, independent of the web DOM.
// The On key reports through the power controller, not the scan matrix.
const matrix=[
  'Return Enter _ neg Space z y 0 symbols Home _',
  'x w v 3 u t s 1 pi trig ten',
  'r q p 6 o n m 4 EE square _',
  'l k j 9 i h g 7 / exp _',
  'f e d _ c b a = * ^ _',
  '_ var - ) . ( 5 catalog template Backspace scratch',
  'flag _ + doc 2 menu 8 Escape _ Tab _',
  '_ _ _ _ _ _ _ _ Shift Control ,',
].join(' ').split(' ');

// Observe only the guest display. Each green pixel is one closed contact.
// Checking a class on a web button would miss a stuck key in the emulator.
async function waitForPanel(page,keys=[],contact=false,down=false,right=false) {
  const active=[...keys,...(contact?[89]:[]),...(down?[90]:[]),...(right?[91]:[])];
  await page.waitForFunction(ids=>{
    const canvas=document.getElementById('lcd');
    const data=canvas.getContext('2d').getImageData(0,0,92,1).data;
    for(let i=0;i<92;i++) {
      if(data[4*i+(i===88?2:ids.includes(i)?1:0)]!==255)return false;
    }
    return true;
  },active,{timeout:8000});
}

test.use({hasTouch:true});

test('the Firebird Mac keypad delivers every press, release, lock and drag to the CX II guest',async({page})=>{
  test.setTimeout(150000);
  const folder=await mkdtemp(join(tmpdir(),'fb-panel-'));
  const key=name=>page.locator('[data-key="'+name+'"]');
  const moveTo=async el=>{
    const b=await el.boundingBox();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
  };
  try {
    const img=join(folder,'synthetic.img');
    await writeFile(img,flash(132,29));
    await page.goto('./?view=firebird');
    await expect(page.locator('.firebird .home-menu')).toBeVisible();
    await page.locator('#model').click();
    await page.locator('[data-action=setup]:visible').click();
    await page.locator('#boot1').setInputFiles({name:'panel.bin',mimeType:'application/octet-stream',buffer:panelROM});
    await page.locator('#flash').setInputFiles(img);
    await page.locator('[name=agree]').check();
    await page.locator('dialog button[type=submit]').click();
    await expect(page.locator('#lcd')).toBeVisible({timeout:60000});
    await expect(page.locator('#model-label')).toHaveText('TI-Nspire CX II');
    await waitForPanel(page);
    expect(matrix.filter(k=>k!=='_')).toHaveLength(70);
    for (const [id,name] of matrix.entries()){
      if(name==='_')continue;
      await test.step('Scan '+name+' at '+id,async()=>{
        await moveTo(key(name==='Space'?' ':name));
        await page.mouse.down();
        await waitForPanel(page,[id]);
        await page.mouse.up();
        await waitForPanel(page);
      });
    }
    // Touch still supports sequential modifier taps on the Mac faceplate.
    await key('Shift').tap();
    await expect(key('Shift')).toHaveAttribute('aria-pressed','true');
    await waitForPanel(page,[85]);
    await key('Shift').tap();
    await waitForPanel(page);

    const rightClick=button=>button.click({button:'right'});
    await rightClick(key('Control'));
    await waitForPanel(page,[86]);
    await expect(key('Control')).toHaveAttribute('aria-pressed','true');
    await moveTo(key('Enter'));
    await page.mouse.down();
    await waitForPanel(page,[1,86]);
    await page.mouse.up();
    await waitForPanel(page,[86]);
    await rightClick(key('Control'));
    await waitForPanel(page);
    await rightClick(key('2'));
    await waitForPanel(page,[70]);
    await key('2').click();
    await waitForPanel(page,[70]);
    await page.locator('#model').click();
    await waitForPanel(page);
    await page.locator('#close-dialog').click();
    await expect(key('2')).not.toHaveClass(/\bpressed\b/);

    const surface=page.locator('.firebird .pad');
    const pad=await surface.boundingBox();
    const slide=x=>page.mouse.move(pad.x+x*pad.width,pad.y+.5*pad.height);
    await slide(.25);
    await page.mouse.down();
    await waitForPanel(page,[],true,true);
    await slide(.8);
    await waitForPanel(page,[],true,true,true);
    await expect(surface).toHaveAttribute('data-touch','press');
    const x=await surface.evaluate(el=>parseFloat(getComputedStyle(el,'::after').left));
    expect(Math.abs(x-pad.width*.8)).toBeLessThan(2);
    await page.mouse.up();
    await waitForPanel(page,[],false,false,true);
    await slide(.8);
    await page.mouse.down();
    await slide(.25);
    await waitForPanel(page,[],true,false,false);
    await expect(surface).toHaveAttribute('data-touch','contact');
    await page.mouse.up();
    await waitForPanel(page);
    await expect(surface).not.toHaveAttribute('data-touch',/.+/);
  } finally {
    await rm(folder,{recursive:true,force:true});
  }
});
