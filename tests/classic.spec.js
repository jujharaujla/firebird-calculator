import {test,expect} from '@playwright/test';

const lcd=p=>p.frameLocator('iframe');
const screen=(p,sel)=>lcd(p).locator(sel);
const app=async(p,name)=>{
  if(name==='controller'){
    if(await p.locator('#desk').isHidden())await app(p,'studio');
    return p.locator('#controller-tool').click();
  }
  if(name==='studio'&&new URL(p.url()).hash!=='#controller'&&await p.locator('.nav').isHidden())
    return screen(p,'#open-studio').click();
  await p.locator('.links [href="#'+name+'"]').click();
};
const key=async(p,...keys)=>{for (const k of keys) await p.locator('[data-key="'+k+'"]').click();};
async function launch(p,path='controller',view='lcd') {
  await p.goto('./#'+path);
  await screen(p,'body[data-pane="'+view+'"]').waitFor();
}
test('classic two-view shell opens immediately and ignores dormant desktop preferences',async({page:p})=>{
  for (const path of ['./','./#home','./#desktop','./#desktop/terminal']){
    await p.goto(path);
    await expect(screen(p,'#workspace-views button')).toHaveText(['Calculator','Studio']);
    await expect(screen(p,'#open-studio')).toBeVisible();
    await expect(p.locator('.nav')).toBeHidden();
    await expect(screen(p,'body')).toHaveAttribute('data-pane','device');
    await expect(p.locator('iframe')).toHaveCount(1);
    await expect(p.locator('#system,#dock,#home,#prompt')).toHaveCount(0);
    await expect(p.locator('#controller-tool')).toBeHidden();
  }
  await app(p,'studio');await screen(p,'body[data-pane=desk]').waitFor();
  await p.locator('.brand').click();
  await screen(p,'body[data-pane=device]').waitFor();
});
test('one shared calculator, exact remote keys, presentation and named backup across views',async({page:p})=>{
  await launch(p);
  await key(p,'1','/','2','+','1','/','3','Enter');
  await expect(screen(p,'output').last()).toHaveText('5/6');
  await p.locator('#formula').fill('2(3+4)');
  await p.locator('#evaluate').click();
  await expect(screen(p,'output').last()).toHaveText('14');
  await app(p,'calculator');
  await expect(screen(p,'#save-alert')).toBeHidden();
  await expect(screen(p,'output').last()).toHaveText('14');
  await app(p,'studio');
  await screen(p,'body[data-pane=desk]').waitFor();
  await p.locator('#present').click();
  await screen(p,'body[data-pane=lcd]').waitFor();
  await p.locator('#present').click();
  await screen(p,'body[data-pane=desk]').waitFor();
  await p.locator('[data-special=new]').click();
  await expect(screen(p,'[data-menu=apps]')).toBeVisible();
  await screen(p,'[data-key="1"]').click();
  await app(p,'controller');
  await key(p,'4','+','7','Enter');
  await expect(screen(p,'output').last()).toHaveText('11');
  await app(p,'studio');
  await p.locator('[data-tool=save]').click();
  await expect(screen(p,'#dialog-title')).toContainText('Save');
  await screen(p,'[name=title]').fill('Firebird class');
  await screen(p,'dialog [type=submit]').click();
  await expect(screen(p,'dialog')).toBeHidden();
  await p.reload();
  await expect(screen(p,'output').last()).toHaveText('11');
  await expect(screen(p,'.app-bar')).toContainText('Firebird class');
  await expect(screen(p,'#save-alert')).toBeHidden();
});
test('screen pinning needs explicit consent, can compare and remove local images',async({page:p})=>{
  await launch(p,'studio','desk');
  await p.locator('#pin').click();
  await expect(screen(p,'#dialog-title')).toHaveText('Pin to Studio?');
  await screen(p,'#close-dialog').click();
  await expect(p.locator('.thumb')).toHaveCount(0);
  for (let i=1;i<=2;i++) {
    await p.locator('#pin').click();
    await screen(p,'dialog [type=submit]').click();
    await expect(p.locator('.thumb img')).toHaveCount(i);
    await screen(p,'[data-key="2"]').click();
  }
  await p.locator('#compare').click();
  await expect(p.locator('#lightbox figure img')).toHaveCount(2);
  await expect.poll(()=>p.locator('#lightbox img').first().evaluate(i=>i.naturalWidth)).toBe(960);
  await p.locator('#lightbox').getByText('Close').click();
  await p.locator('#empty').click();
  await p.locator('#lightbox').getByRole('button',{name:'Remove all',exact:true}).click();
  await expect(p.locator('.thumb')).toHaveCount(0);
});
test('ABC panel exposes all handheld letter and math keys',async({page:p})=>{
  await launch(p);
  await key(p,'alphabet','a');
  await expect(p.locator('#alpha')).toBeVisible();
  const names=await p.locator('#keys button[data-key]').evaluateAll(bs=>bs.map(b=>b.dataset.key));
  expect(new Set(names).size).toBe(names.length);
  for (const name of [...'abcdefghijklmnopqrstuvwxyz','EE','symbols','exp','ten','Return','flag',',',' '])
    expect(names).toContain(name);
  await key(p,'1','EE','2','Return');
  await expect(screen(p,'output').last()).toHaveText('100');
  await key(p,'symbols');
  await expect(screen(p,'[data-menu=symbols]')).toBeVisible();
  await key(p,'Escape','flag');
  await expect(screen(p,'[data-menu=flag]')).toBeVisible();
});
test('detached window sends keys and cannot type into a sensitive form',async({page:p})=>{
  await launch(p);
  const opened=p.waitForEvent('popup');
  await p.locator('#detach').click();
  const remote=await opened;
  await expect(remote.locator('#pair-state')).toHaveText('Connected');
  await key(remote,'3','*','4','Enter');
  await expect(screen(p,'output').last()).toHaveText('12');
  await app(p,'calculator');
  await screen(p,'#profile').click();
  await screen(p,'[name=passphrase]').focus();
  await key(remote,'8');
  await expect(remote.locator('#feedback')).toContainText('dialog');
  await expect(screen(p,'[name=passphrase]')).toHaveValue('');
  await screen(p,'#close-dialog').click();
  await app(p,'controller');
  await p.locator('#detach').click();
  await expect(remote.locator('#pair-state')).toHaveText('Disconnected');
  await key(remote,'1');
  await expect(remote.locator('#feedback')).toContainText('Connect');
  await remote.close();
});
test('pair directly with an already open calculator and disconnect at sign-in',async({page:p})=>{
  await p.goto('./handheld/');
  await p.locator('body.ready').waitFor();
  await p.locator('[data-action=help]:visible').first().click();
  const opened=p.waitForEvent('popup');
  await p.locator('[data-action=pair-controller]').click();
  const remote=await opened;
  await expect(remote.locator('#pair-state')).toHaveText('Connected');
  await remote.keyboard.type('12-5');
  await remote.keyboard.press('Enter');
  await expect(p.locator('output').last()).toHaveText('7');
  await p.locator('#profile').click();
  await expect(remote.locator('#pair-state')).toHaveText('Disconnected');
  await expect(p.locator('#unlink')).toBeHidden();
  await remote.close();
});
