import {test,expect} from '@playwright/test';
for (const [width,height] of [[320,640],[390,844],[844,390],[1280,800]]) {
  test('both views and the Studio keypad at '+width+' × '+height,async({page:p})=>{
    await p.setViewportSize({width,height});
    await p.goto('./');
    const fits=async()=>expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
    const frame=p.frameLocator('iframe');
    await expect(frame.locator('#workspace-views button')).toHaveCount(2);
    await expect(frame.locator('#open-studio')).toBeInViewport();
    await fits();
    await frame.locator('#open-studio').click();
    await expect(p.locator('#controller-tool')).toBeInViewport();
    await p.locator('#controller-tool').click();
    await frame.locator('body[data-pane=lcd]').waitFor();
    await expect(frame.locator('.home-menu')).toBeVisible();
    await fits();
    const box=await frame.locator('#screen').boundingBox();
    const space=await p.locator('#viewport').boundingBox();
    expect(Math.abs(box.width/box.height-4/3)).toBeLessThan(.03);
    expect(box.width).toBeLessThanOrEqual(space.width+1);
    expect(box.height).toBeLessThanOrEqual(space.height+1);
    for (const k of ['3','*','7','Enter']) await p.locator('[data-key="'+k+'"]').click();
    await expect(frame.locator('output').last()).toHaveText('21');
    await p.locator('.links [href="#studio"]').click();
    await frame.locator('body[data-pane=desk]').waitFor();
    await expect(p.locator('#present')).toBeInViewport();
    await fits();
    await p.locator('.links [href="#calculator"]').click();
    await frame.locator('body[data-pane=device]').waitFor();
    await expect(frame.locator('output').last()).toHaveText('21');
    await fits();
  });
}
