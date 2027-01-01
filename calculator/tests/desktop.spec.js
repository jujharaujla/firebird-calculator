import {test,expect} from '@playwright/test';

test('Mac entry, model picker, permission and invalid file handling stay inside the LCD',async({page:p})=>{
  await p.goto('./?view=mac');
  const lcd=p.locator('#screen');
  const dialog=lcd.locator('dialog');
  const next=()=>dialog.locator('[type=submit]').click();
  await expect(dialog).toHaveAccessibleName('Mac Software');
  await expect(dialog.locator('#mac-installer')).toBeVisible();
  await dialog.locator('[name=family]').click();
  await expect(lcd.getByRole('listbox')).toBeVisible();
  await lcd.getByRole('listbox').getByRole('option',{name:'CX II CAS',exact:true}).click();
  await dialog.locator('#mac-installer').setInputFiles({
    name:'example.dmg',mimeType:'application/octet-stream',buffer:Buffer.from('not an installer'),
  });
  await next();
  await expect(dialog).toHaveAccessibleName(/Mac Display · CX II CAS/);
  await expect(dialog.locator('[name=agree]')).not.toBeChecked();
  await next();
  await expect(dialog.locator('.form-error')).toBeVisible();
  await dialog.locator('[name=agree]').check();
  await next();
  await expect(dialog.locator('.form-error')).toContainText('6.4.0.74');
  await expect(dialog.locator('[type=submit]')).toBeEnabled();
  await dialog.getByRole('button',{name:'Back'}).click();
  await dialog.getByRole('button',{name:'Installed files…'}).click();
  await expect(dialog.locator('#mac-jar')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await p.reload();
  await expect(p.locator('.home-menu')).toBeVisible();
  await expect(dialog).not.toBeVisible();
  await expect(p.locator('.desktop-art')).toHaveCount(0);
});

test('the side controls never cover a key or the screen in either handheld view',async({page:p})=>{
  await p.goto('./?view=handheld');
  await expect(p.locator('.home-menu')).toBeVisible();
  for(const [width,height] of [[320,568],[375,667],[390,844],[533,730],[768,1024],[844,390],[1280,720]]) {
    await p.setViewportSize({width,height});
    for(let i=0;i<2;i++) {
      const result=await p.evaluate(async()=>{
        scrollTo(0,0);
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const misses=[];
        for(const key of document.querySelectorAll('[data-key]')) {
          const box=key.getBoundingClientRect();
          const hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
          if(hit?.closest('[data-key]')!==key) misses.push(key.dataset.key);
        }
        const lcd=document.querySelector('#screen').getBoundingClientRect();
        const rail=document.querySelector('.tool-rail').getBoundingClientRect();
        if (lcd.right>rail.left && lcd.left<rail.right && lcd.top<rail.bottom && lcd.bottom>rail.top) misses.push('screen');
        if (rail.left<0 || rail.right>innerWidth+1 || rail.bottom>innerHeight+1) misses.push('tools');
        return misses;
      });
      expect(result,width+' × '+height).toEqual([]);
      await p.locator('[data-action=expand]').click();
    }
  }
});
