import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

// Check the actual downloaded pixels. The DOM alone does not tell us
// whether the browser painted a generated decimal point in the PNG.
async function ink(page,x,y,width,height,axis,threshold=125) {
  const pending=page.waitForEvent('download');
  await page.locator('[data-action=capture]:visible').last().click();
  const png=await readFile(await (await pending).path());
  return page.evaluate(async({data,x,y,width,height,axis,threshold})=>{
    const image=new Image();
    image.src='data:image/png;base64,'+data;
    await image.decode();
    const c=document.createElement('canvas');
    c.width=image.naturalWidth;c.height=image.naturalHeight;
    const ctx=c.getContext('2d');
    ctx.drawImage(image,0,0);
    const scale=c.width/320;
    const region=ctx.getImageData(x*scale,y*scale,width*scale,height*scale);
    const lines=Array(axis==='row'?region.height:region.width).fill(0);
    for(let j=0;j<region.height;j++)for(let i=0;i<region.width;i++){
      const k=4*(i+j*region.width);
      if(Math.max(region.data[k],region.data[k+1],region.data[k+2])<threshold&&region.data[k+3]>180)
        lines[axis==='row'?j:i]++;
    }
    const bands=[];
    for(let i=0;i<lines.length;i++)if(lines[i]){
      if(!i||!lines[i-1])bands.push({from:i/scale});
      bands.at(-1).to=(i+1)/scale;
    }
    return bands;
  },{data:png.toString('base64'),x,y,width,height,axis,threshold});
}

test('the five Scratchpad answers in the guide stay in their rows on PNG export',async({page:p})=>{
  await p.goto('./');await p.locator('.home-menu').waitFor();
  const enter=async q=>{await p.keyboard.type(q);await p.keyboard.press('Enter');};
  await p.keyboard.press('a');
  await enter('cub(x):=x^3');
  await expect(p.locator('output')).toHaveText('Done');
  for(const key of ['menu','1','5'])await p.locator('[data-key="'+key+'"]').click();
  await p.locator('dialog [type=submit]').click();
  for(const q of ['cub(1)','cub(2)','cub(3)','cub(4)','(sqrt(2))^2'])await enter(q);
  await expect(p.locator('output')).toHaveText(['1','8','27','64','2']);
  await expect(p.locator('.history').first().locator('var')).toHaveText(['c','u','b']);
  // The exponent should remain dark beside the closing parenthesis.
  // A native scroll track drawn on export used to cover it completely.
  const pow=await p.locator('.history').last().locator('sup').evaluate(el=>{
    const root=document.querySelector('#display').getBoundingClientRect();
    const rect=el.getBoundingClientRect(),s=320/root.width;
    return [(rect.x-root.x)*s,(rect.y-root.y)*s,rect.width*s+1,rect.height*s+1];
  });
  const exponent=await ink(p,...pow,'row',85);
  expect(exponent.length).toBeGreaterThan(0);
  expect(exponent.at(-1).to-exponent[0].from).toBeGreaterThan(3);
  const bands=await ink(p,266,28,35,168,'row');
  expect(bands).toHaveLength(5);
  for(const [n,band] of bands.entries()) {
    expect(band.from).toBeGreaterThan(32*n);
    expect(band.to).toBeLessThan(32*n+31);
  }
});

test('a function-table integer keeps its trailing point in a saved PNG',async({page:p})=>{
  await p.goto('./');await p.locator('.home-menu').waitFor();
  await p.keyboard.press('b');
  await p.keyboard.type('x');
  await p.keyboard.press('Enter');
  await p.locator('#plot text[data-cmd]').first().waitFor();
  await p.keyboard.press('Control+t');
  await expect(p.locator('#values td').first()).toHaveText('0');
  await expect(p.locator('#plot text').filter({hasText:/^6\.65$/})).toHaveCount(1);
  const bands=await ink(p,271,84,33,21,'column');
  expect(bands).toHaveLength(2);
  expect(bands[0].to-bands[0].from).toBeGreaterThan(4);
  expect(bands[1].to-bands[1].from).toBeLessThan(4);
});
