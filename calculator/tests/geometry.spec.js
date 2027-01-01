import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const press=async(p,...keys)=>{for (const k of keys)await p.keyboard.press(k);};
const menu=async(p,...keys)=>press(p,'F4',...keys);
const act=(p,op)=>p.locator('[data-action="'+op+'"]:visible').last().click();
const submit=p=>p.locator('#dialog button[type=submit]').click();
const shape=(p,name)=>p.locator('#geometry [data-figure="'+name+'"]');
const point=(p,id)=>p.locator('#geometry [data-point="'+id+'"] circle').first();
const values=p=>p.locator('#geometry .geometry-values text');
async function hit(p,x,y,method='click') {
  const [left,top]=await p.locator('#geometry svg').evaluate((svg,[x,y])=>{
    const pos=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return [pos.x,pos.y];
  },[x,y]);
  if (method==='tap') await p.touchscreen.tap(left,top);
  else await p.mouse[method](left,top);
}
async function draw(p,sub,item,points) {
  await menu(p,sub,item);
  await expect(p.locator('.geo-tool')).toBeVisible();
  for (const pair of points) await hit(p,...pair);
  await expect(p.locator('.geo-tool')).toHaveCount(0);
}
async function within(p,item) {
  const screen=await p.locator('#screen').boundingBox(),r=await item.boundingBox();
  expect(r.x).toBeGreaterThanOrEqual(screen.x-1);
  expect(r.y).toBeGreaterThanOrEqual(screen.y-1);
  expect(r.x+r.width).toBeLessThanOrEqual(screen.x+screen.width+1);
  expect(r.y+r.height).toBeLessThanOrEqual(screen.y+screen.height+1);
}
test.beforeEach(async({page:p})=>{
  await p.goto('./');
  await p.locator('[data-home="9"]').click();
  await expect(p.locator('#geometry')).toBeVisible();
});

test('Triangle area, perimeter and midpoint follow a drag and keep their labels clear',async({page:p})=>{
  await menu(p,'5');
  await expect(p.locator('[data-menu=geoShapes] button')).toHaveCount(9);
  await expect(p.locator('[data-menu=geoShapes] .menu-symbol')).toHaveCount(9);
  await press(p,'2');
  for (const pair of [[80,44],[80,140],[208,140]]) await hit(p,...pair);
  await expect(shape(p,'triangle')).toHaveCount(1);
  await draw(p,'6','2',[[110,98]]);
  await draw(p,'6','1',[[110,98]]);
  const read=async i=>parseFloat(await values(p).nth(i).textContent());
  expect(Math.abs(await read(0)-6)).toBeLessThan(.25);
  expect(Math.abs(await read(1)-12)).toBeLessThan(.25);
  await menu(p,'2','2');
  await draw(p,'7','5',[[80,44],[208,140]]);
  await expect(point(p,3)).toBeVisible();
  await hit(p,80,44,'move');await p.mouse.down();await hit(p,80,76,'move');await p.mouse.up();
  expect(Math.abs(await read(0)-4)).toBeLessThan(.25);
  expect(Math.abs(await read(1)-10.4721)).toBeLessThan(.25);
  expect(Math.abs(+(await point(p,3).getAttribute('cy'))-108)).toBeLessThan(2);
  const name=await p.locator('#geometry svg').getByText('D',{exact:true}).boundingBox();
  const lines=await p.locator('.geometry-values').boundingBox();
  expect(name.y+name.height<=lines.y||name.y>=lines.y+lines.height||name.x>=lines.x+lines.width||name.x+name.width<=lines.x).toBeTruthy();
  await press(p,'Control+z');
  expect(Math.abs(await read(0)-6)).toBeLessThan(.25);
  await p.reload();
  await expect(values(p)).toHaveCount(2);
  await press(p,'Control+ArrowUp');
  await expect(p.locator('.geometry-preview [data-figure=triangle]')).toHaveCount(1);
  await press(p,'Control+c','Control+v');
  await expect(p.locator('.geometry-preview [data-figure=triangle]')).toHaveCount(2);
});

test('keyboard construction, grab and release, selecting the line, and numeric view on a phone',async({page:p})=>{
  await p.setViewportSize({width:320,height:568});
  await menu(p,'4');
  await within(p,p.locator('[data-menu=geoPoints]'));
  await press(p,'5','Enter',...Array(8).fill('ArrowRight'),'Enter');
  // A horizontal SVG stroke has a zero-height DOM bounding box.
  await expect(shape(p,'segment').locator('path').last()).toHaveAttribute('d','M160 106L192 106');
  await press(p,'Tab','Control+Enter','ArrowLeft','Enter');
  await expect(point(p,0)).toHaveAttribute('cx','156');
  await menu(p,'6','1');await press(p,'Tab','Tab','Tab','Enter');
  await expect(values(p)).toHaveText('1.125 cm');
  await hit(p,176,106);
  await press(p,'Backspace');
  await expect(shape(p,'segment')).toHaveCount(0);
  await press(p,'Control+z');
  await expect(shape(p,'segment')).toHaveCount(1);
  await menu(p,'5','5');
  await expect(p.locator('#screen [data-panel=geo-value]')).toBeVisible();
  await within(p,p.locator('#dialog'));
  await press(p,'Escape','2','Enter');
  await expect(p.locator('#tool-results')).toContainText('12.566');
  await press(p,'Escape');
  await expect(values(p)).toHaveText('1.125 cm');
});

test('line-circle intersections, point on a circle, editable tangent and trace',async({page:p})=>{
  await draw(p,'5','1',[[145,110],[145,46]]);
  await draw(p,'4','4',[[35,110],[262,110]]);
  await draw(p,'4','3',[[52,110],[190,65]]);
  await expect(p.locator('#geometry [data-point]')).toHaveCount(6);
  for (const [i,x] of [[4,81],[5,209]]) expect(Math.abs(+(await point(p,i).getAttribute('cx'))-x)).toBeLessThan(3);
  await draw(p,'4','2',[[100,65]]);
  await draw(p,'4','7',[[190,155]]);
  await expect(shape(p,'line')).toHaveCount(2);
  await menu(p,'1','4');await hit(p,35,110);
  await expect(p.locator('#screen [data-panel=geo-attributes]')).toBeVisible();
  await submit(p);
  await menu(p,'1','7');await hit(p,35,110);
  await p.locator('[name=name]').fill('P');
  await submit(p);
  await expect(p.locator('#geometry [aria-label="Point P"]')).toBeVisible();
  await menu(p,'3','1');await hit(p,100,65);
  await hit(p,100,65,'move');await p.mouse.down();await hit(p,90,90,'move');await p.mouse.up();
  await expect(p.locator('#geometry path[stroke="#a82988"]')).toBeVisible();
  await menu(p,'3','2');
  await expect(p.locator('#geometry path[stroke="#a82988"]')).toHaveCount(0);
});

test('conics, scale, workspace export, clearing the page and restoring saved figures',async({page:p})=>{
  await draw(p,'5','6',[[70,104],[160,104],[115,155]]);
  await draw(p,'5','7',[[242,92],[242,114]]);
  await draw(p,'5','8',[[46,168],[170,168],[148,146]]);
  await draw(p,'5','9',[[70,40],[110,80],[150,40],[110,28],[80,62]]);
  for (const key of ['ellipse','parabola','hyperbola','conic']) {
    const el=shape(p,key);
    await expect(el).toBeVisible();
    await expect(el.locator('path').last()).not.toHaveAttribute('d',/NaN|Infinity|undefined/);
  }
  await menu(p,'2','5');
  await expect(p.locator('#geometry [data-scale]')).toHaveCount(0);
  await act(p,'settings');await act(p,'storage');
  const download=p.waitForEvent('download');await act(p,'export');
  const json=await readFile(await (await download).path());
  const saved=JSON.parse(json).documents[1].problems[0].pages[0].panes[0].geometry;
  expect(saved.objects.map(o=>o.type)).toEqual(['ellipse','parabola','hyperbola','conic']);
  await press(p,'Escape','Escape');
  await menu(p,'1','6');await submit(p);
  await expect(p.locator('#geometry [data-point]')).toHaveCount(0);
  await act(p,'settings');await act(p,'storage');
  await p.setInputFiles('#backup',{name:'shapes.json',mimeType:'application/json',buffer:json});
  await expect(p.locator('#dialog-title')).toHaveText('Restore workspace?');
  await submit(p);
  await expect(shape(p,'conic')).toHaveCount(1);
  await expect(p.locator('#geometry [data-scale]')).toHaveCount(0);
});

test.describe('touch input',()=>{
  test.use({hasTouch:true,viewport:{width:390,height:844}});
  test('a polygon closes at its first point with a single tap per vertex',async({page:p})=>{
    const key=k=>p.locator('[data-key="'+k+'"]').tap();
    await key('menu');await key('5');await key('4');
    for (const [x,y] of [[60,48],[120,75],[250,82],[180,184],[60,48]]) await hit(p,x,y,'tap');
    await expect(shape(p,'polygon')).toHaveCount(1);
    await expect(p.locator('#geometry [data-point]')).toHaveCount(4);
    await key('menu');await key('6');await key('2');await hit(p,145,110,'tap');
    await expect(values(p)).toHaveText(/cm²/);
    await within(p,p.locator('#geometry'));
  });
});
