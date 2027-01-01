import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

test('review a local LCD, wipe, count differences and re-open a saved PNG',async({page:p})=>{
  await p.goto('./#studio');
  await p.frameLocator('iframe').locator('body[data-pane=desk]').waitFor();
  const picker=p.locator('#screen-file');
  const dialog=p.locator('#lightbox');
  const caption=dialog.locator('p');
  const mock=(buffer)=>({name:'screen.png',mimeType:'image/png',buffer});
  const load=async color=>{
    const url=await p.evaluate(fill=>{
      const canvas=document.createElement('canvas');
      canvas.width=320;canvas.height=240;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle=fill;ctx.fillRect(0,0,320,240);
      return canvas.toDataURL('image/png');
    },color);
    await picker.setInputFiles(mock(Buffer.from(url.split(',')[1],'base64')));
  };
  await picker.setInputFiles(mock(Buffer.from('<svg onload="window.bad=true"/>')));
  await expect(p.locator('#feedback')).toContainText('4:3 PNG');
  await expect(p.locator('.thumb')).toHaveCount(0);
  await load('#ff0000');
  await expect(p.locator('.thumb')).toHaveCount(1);
  await p.getByRole('button',{name:'Review screen 1'}).click();
  await expect(dialog.locator('img')).toBeVisible();
  const large=await dialog.locator('img').boundingBox();
  expect(large.width).toBeGreaterThan(500);
  expect(large.height).toBeCloseTo(large.width*.75,0);
  await dialog.getByText('Close').click();
  await load('#0000ff');
  await expect(p.locator('.thumb')).toHaveCount(2);
  await p.locator('#compare').click();
  await expect(dialog.locator('.rack')).toBeVisible();
  for (const image of await dialog.locator('img').all()) {
    const rect=await image.boundingBox();
    expect(rect.width).toBeGreaterThan(320);
    expect(rect.height).toBeCloseTo(rect.width*.75,0);
  }
  await dialog.getByText('Wipe').click();
  await expect(caption).toContainText('Reference 1 on the left');
  const pixel=()=>dialog.locator('canvas').evaluate(c=>Array.from(c.getContext('2d').getImageData(3,4,1,1).data));
  const slider=dialog.getByRole('slider');
  await slider.press('End');
  await expect.poll(pixel).toEqual([255,0,0,255]);
  await slider.press('Home');
  await expect.poll(pixel).toEqual([0,0,255,255]);
  await dialog.getByText('Difference').click();
  await expect(caption).toContainText('76,800 of 76,800');
  await dialog.getByText('Side by side').click();
  await expect(dialog.locator('.rack')).toBeVisible();
  await dialog.getByText('Close').click();
  const d=p.waitForEvent('download');
  await p.getByRole('button',{name:'Save screen 2 as PNG'}).click();
  await picker.setInputFiles(mock(await readFile(await (await d).path())));
  await expect(p.locator('.thumb')).toHaveCount(3);
  await p.setViewportSize({width:375,height:812});
  await p.locator('#compare').click();
  await dialog.getByText('Difference').click();
  await expect(caption).toContainText(/^0 of 76,800/);
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await p.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await p.reload();
  await expect(p.locator('#count')).toHaveText('0 / 8');
});
