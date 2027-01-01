import { test, expect } from '@playwright/test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rom,flash,samplePackage } from './fixtures.js';

const act=(p,a)=>p.locator('[data-action="'+a+'"]:visible').last().click();
const submit=p=>p.locator('dialog button[type=submit]').click();
const key=(p,k)=>p.locator('[data-key="'+k+'"]').click();
const settings=async p=>{await act(p,'firmware');await act(p,'boot-options');};
const bootType=(p,type)=>p.locator('[data-system='+type+']').click();
const started=async(p,rgb)=>{
  await expect(p.locator('dialog')).toBeHidden({timeout:30000});
  await expect(p.locator('#lcd')).toBeVisible();
  await expect.poll(()=>p.locator('#lcd').evaluate(el=>[...el.getContext('2d').getImageData(16,16,1,1).data].join(',')),
    {timeout:20000}).toBe(rgb+',255');
};
const file=(name,buffer)=>({name,buffer,mimeType:'application/octet-stream'});
const dbKeys=p=>p.evaluate(async()=>{
  const db=await new Promise(resolve=>{
    const request=indexedDB.open('firebird-calculator-v2');request.onsuccess=()=>resolve(request.result);
  });
  try {
    return await new Promise(resolve=>{
      const request=db.transaction('files').objectStore('files').getAllKeys();
      request.onsuccess=()=>resolve(request.result);
    });
  } finally {db.close();}
});
async function login(p,create) {
  await act(p,'profile');
  if(create)await act(p,'create');
  await p.fill('[name=profile]','Boot lab');
  await p.fill('[name=passphrase]','test only secret 42');
  if (create) {
    await p.fill('[name=confirmation]','test only secret 42');
    await p.locator('[name=agree]').check();
  }
  await submit(p);
  await expect(p.locator('#profile')).toHaveText('Boot lab');
  if (create) await expect(p.locator('dialog')).toBeHidden();
}
async function add(p,path,mode,name) {
  await bootType(p,mode);
  await p.locator('#add-system').click();
  await p.setInputFiles('#boot1',file('boot1.img',rom));
  await p.setInputFiles('#flash',path);
  await p.fill('[name=label]',name);
  await expect(p.locator('[name=ndless]')).toBeChecked({checked:mode==='ndless'});
  await expect(p.locator('[name=replace]')).toHaveCount(0);
  await p.locator('[name=agree]').check();
  await submit(p);
  await started(p,'0,0,255');
}

test('catalogue runs offline on the LCD, changes family, shows listed releases and verifies model and version',async({page:p})=>{
  await p.goto('./');
  await p.locator('.home-menu').waitFor();
  const sent=[];
  p.on('request',r=>sent.push(r.url()));
  await p.context().setOffline(true);
  await settings(p);
  await bootType(p,'ndless');
  await expect(p.locator('[data-system=ndless]')).toHaveAttribute('aria-pressed','true');
  await expect(p.locator('#start-system')).toHaveCount(0);
  await p.locator('#list-versions').click();
  const releases=p.locator('select[name=release]');
  await expect(releases.locator('option')).toHaveCount(4);
  await key(p,'ArrowRight');
  await expect(p.locator('[name=model]')).toHaveValue('tcc2');
  await key(p,'Tab');await key(p,'Enter');
  const box=await p.locator('.device-picker').boundingBox(),lcd=await p.locator('#screen').boundingBox();
  for(const [x,w] of [['x','width'],['y','height']]){
    expect(box[x]).toBeGreaterThanOrEqual(lcd[x]-1);
    expect(box[x]+box[w]).toBeLessThanOrEqual(lcd[x]+lcd[w]+1);
  }
  await key(p,'ArrowDown');await key(p,'Enter');
  await expect(releases).toHaveValue('6.2.0.333');
  await p.locator('[name=compatible]').uncheck();
  await expect(releases.locator('option')).toHaveCount(17);
  await releases.selectOption('6.4.0.74');
  await expect(p.locator('#release-info')).toHaveAttribute('href',/id=5085823$/);
  await submit(p);
  await p.setInputFiles('#os-update',file('wrong.tco2',samplePackage('tco2')));
  await submit(p);
  await expect(p.locator('.form-error')).toContainText('CX II CAS 6.4.0.74');
  await p.setInputFiles('#os-update',file('sample.tcc2',samplePackage('tcc2')));
  await submit(p);
  await expect(p.locator('.version-match')).toContainText('differs');
  expect(sent.filter(url=>!url.startsWith('data:')&&!url.startsWith('blob:'))).toEqual([]);
});

test('choose saved systems at sign-in, resume separate sessions, cold boot one and delete both without leaving chunks',async({page:p})=>{
  test.setTimeout(145000);
  const tmp=await mkdtemp(join(tmpdir(),'fb-systems-')),path=join(tmp,'flash.img');
  const errors=[],network=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if (r.method()!=='GET' || !['127.0.0.1','localhost',new URL(p.url()).hostname].includes(new URL(r.url()).hostname)&&r.resourceType()!=='document'&&!r.url().startsWith('blob:'))network.push(r.method());});
  try {
    await writeFile(path,flash());
    await p.goto('./');
    await p.locator('.home-menu').waitFor();
    await login(p,true);
    await settings(p);
    await add(p,path,'standard','Class');
    await key(p,1);await started(p,'0,255,0');
    await settings(p);await add(p,path,'ndless','Projects');
    await settings(p);
    await expect(p.locator('[name=system] option')).toHaveText('Projects · Ndless');
    await p.locator('#startup').click();
    await p.locator('[name=startup]').selectOption('ask');await submit(p);
    await bootType(p,'standard');
    await expect(p.locator('[name=system] option')).toHaveText('Class');
    await submit(p);await started(p,'0,255,0');
    await act(p,'profile');await act(p,'signout');
    await expect(p.locator('#profile')).toHaveText('Sign in');
    await expect(p.locator('dialog')).toBeHidden();
    await settings(p);await bootType(p,'ndless');
    await expect(p.locator('[name=system]')).toHaveCount(0);
    await p.locator('#close-dialog').click();
    await login(p,false);
    await expect(p.locator('#dialog-title')).toHaveText('Boot options');
    await bootType(p,'ndless');await submit(p);await started(p,'0,0,255');
    await settings(p);await p.locator('#manage-system').click();
    await p.fill('[name=label]','Club <test>');await submit(p);
    await expect(p.locator('select[name=system] option')).toHaveText('Club <test> · Ndless');
    await bootType(p,'standard');await p.locator('#manage-system').click();
    await p.locator('#sys-cold').click();await submit(p);await started(p,'0,0,255');
    await settings(p);await act(p,'firmware');await act(p,'remove-kit');await submit(p);
    await expect(p.locator('dialog')).toBeHidden();
    const keys=(await dbKeys(p)).map(String);
    expect(keys.some(k=>k.startsWith('boot lab:systems:')&&k.endsWith(':flash,1'))).toBe(true);
    expect(keys.some(k=>k.startsWith('boot lab:flash'))).toBe(false);
    await settings(p);await bootType(p,'ndless');await submit(p);await started(p,'0,0,255');
    await act(p,'profile');await act(p,'storage');await act(p,'erase');await submit(p);
    await expect(p.locator('dialog')).toBeHidden();
    expect((await dbKeys(p)).map(String).filter(k=>k.includes('boot lab'))).toEqual([]);
    expect(errors).toEqual([]);
    expect(network).toEqual([]);
  } finally { await rm(tmp,{force:true,recursive:true}); }
});
