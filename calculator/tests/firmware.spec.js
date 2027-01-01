import { test, expect } from '@playwright/test';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { rom, flash, sampleModel, samplePackage } from './fixtures.js';

const act = (page,action) => page.locator('[data-action="'+action+'"]:visible').last().click();
const submit = page => page.locator('dialog button[type=submit]').click();
const waitLCD = async (page,value) => {
  // The boot form stays open until the 33 or 132 MiB transaction commits.
  await expect(page.locator('#dialog')).toBeHidden({timeout:45000});
  await expect(page.locator('#lcd')).toBeVisible({timeout:30000});
  await expect.poll(()=>page.locator('canvas').evaluate(el=>
    [...el.getContext('2d').getImageData(16,16,1,1).data].join(',')),{timeout:16000}).toBe(value);
};
test('personal images boot in the real worker, scan the keypad, survive reload and stay local',async ({page})=>{
  test.setTimeout(90000);
  const tmp = await mkdtemp(join(tmpdir(),'fb-tests-'));
  const image = join(tmp,'flash.img'), boot = join(tmp,'boot1.img');
  const requests = [];
  const errors = [];
  page.on('request', req=>requests.push(req));
  page.on('pageerror', e=>errors.push(e.message));
  try {
    await page.addInitScript(()=>{
      const slice=Blob.prototype.slice;
      window.bytesRead=0;
      Blob.prototype.slice=function(...args) {
        const part=slice.apply(this,args);
        if (this instanceof File&&this.name==='flash.img')window.bytesRead+=part.size;
        return part;
      };
    });
    await writeFile(image,flash());
    await writeFile(boot,rom);
    await page.goto('./');
    await expect(page.locator('.home-menu')).toBeVisible();
    await act(page,'firmware');
    await act(page,'setup');
    await page.setInputFiles('#boot1',boot);
    await page.setInputFiles('#flash',boot);
    await page.locator('[name=agree]').check();
    await submit(page);
    await expect(page.locator('.form-error')).toContainText('prepared 33 or 132 MiB');
    await page.setInputFiles('#flash',image);
    await submit(page);
    await waitLCD(page,'0,0,255,255');
    expect(await page.evaluate(()=>window.bytesRead)).toBe(33*1024*1024);
    await page.locator('[data-key="1"]').click();
    await waitLCD(page,'0,255,0,255');
    await act(page,'save');
    await expect(page.locator('#notice')).toContainText('saved in this browser');
    await page.reload();
    await waitLCD(page,'0,255,0,255');
    await act(page,'documents');
    await page.setInputFiles('#document',{name:'invalid.txt',mimeType:'text/plain',buffer:Buffer.from('Synthetic')});
    await expect(page.locator('.form-error')).toContainText('nonempty .tns');
    await page.setInputFiles('#document',{name:'File.tns',mimeType:'application/octet-stream',buffer:Buffer.from('Synthetic')});
    await expect(page.locator('#transfer-status')).toBeVisible();
    await act(page,'cancel-import');
    await expect(page.locator('#dialog')).not.toBeVisible();
    await expect(page.locator('#notice')).toContainText('cancelled');
    await act(page,'firmware');
    await act(page,'setup');
    await page.setInputFiles('#boot1',{name:'blank.img',mimeType:'application/octet-stream',buffer:Buffer.alloc(64)});
    await page.setInputFiles('#flash',image);
    await page.locator('[name=agree]').check();
    await page.locator('[name=replace]').check();
    await submit(page);
    await expect(page.locator('.form-error')).toHaveText('This Boot1 ROM is empty.');
    await page.locator('#close-dialog').click();
    await waitLCD(page,'0,255,0,255');
    await act(page,'firmware');
    const download = page.waitForEvent('download');
    await act(page,'flash-export');
    const file = await download;
    expect((await readFile(await file.path())).equals(await readFile(image))).toBe(true);
    await act(page,'cold');
    await waitLCD(page,'0,0,255,255');
    await act(page,'firmware');
    await act(page,'builtin');
    await expect(page.locator('.home-menu')).toBeVisible();
    await act(page,'firmware');
    await act(page,'remove-kit');
    await submit(page);
    await expect(page.locator('#notice')).toContainText('removed');
    await page.reload();
    await expect(page.locator('.home-menu')).toBeVisible();
    await act(page,'firmware');
    await expect(page.locator('[data-action=resume]')).toHaveCount(0);
    for (const req of requests) {
      expect(req.method()).toBe('GET');
      expect(new URL(req.url()).origin).toBe(new URL(page.url()).origin);
      expect(req.url()).not.toMatch(/boot1|flash\.img|\.tns/i);
    }
    expect(errors).toEqual([]);
  } finally { await rm(tmp,{recursive:true,force:true}); }
});

test('CX II package check, local flash creation, transfer cancellation and restore',async ({page})=>{
  test.setTimeout(135000);
  const requests=[], errors=[];
  page.on('request', req=>requests.push(req));
  page.on('pageerror', error=>errors.push(error.message));
  const file=(name,buffer)=>({name,buffer,mimeType:'application/octet-stream'});
  async function check(ext) {
    await act(page,'os-update');
    await page.setInputFiles('#os-update',file('original.'+ext,samplePackage(ext)));
    await submit(page);
    await expect(page.locator('#dialog-body')).toContainText('6.40.74');
  }
  await page.goto('./');
  await expect(page.locator('.home-menu')).toBeVisible();
  await act(page,'profile');
  await act(page,'create');
  await page.locator('[name=profile]').fill('Classroom');
  await page.locator('[name=passphrase]').fill('test profile locally');
  await page.locator('[name=confirmation]').fill('test profile locally');
  await page.locator('[name=agree]').check();
  await page.locator('[name=remember]').check();
  await submit(page);
  await expect(page.locator('#profile')).toHaveText('Classroom');
  await expect(page.locator('dialog')).not.toBeVisible();
  await expect(page.locator('body')).toHaveClass(/ready/);
  await act(page,'firmware');
  await check('tco2');
  await expect(page.locator('#send-os')).toHaveCount(0);
  await page.locator('#prepare').click();
  await page.setInputFiles('#manuf',file('manufacturer.img',sampleModel(28)));
  await page.locator('[name=agree]').check();
  await submit(page);
  await expect(page.locator('.form-error')).toContainText('different models');
  await page.setInputFiles('#manuf',file('manufacturer.img',sampleModel(29)));
  await submit(page);
  await expect(page.locator('#flash')).toBeAttached({timeout:35000});
  expect(await page.locator('#flash').evaluate(el=>el.files[0].size)).toBe(132*1024*1024);
  await page.setInputFiles('#boot1',file('boot1.img',rom));
  await page.locator('[name=agree]').check();
  await submit(page);
  await waitLCD(page,'0,0,255,255');
  await act(page,'firmware');
  await check('tcc2');
  await expect(page.locator('#dialog-title')).toContainText('CX II CAS');
  await expect(page.locator('#send-os')).toHaveCount(0);
  await check('tco2');
  await page.locator('#send-os').click();
  await page.locator('[name=agree]').check();
  await submit(page);
  await expect(page.locator('#transfer-status')).toContainText('Waiting',{timeout:30000});
  await expect(page.locator('#dialog')).not.toBeVisible();
  await page.locator('[data-key="1"]').click();
  await waitLCD(page,'0,255,0,255');
  await act(page,'cancel-import');
  await expect(page.locator('#notice')).toContainText('cancelled');
  await act(page,'save');
  await expect(page.locator('#notice')).toContainText('saved in this browser');
  await page.reload();
  await waitLCD(page,'0,255,0,255');
  await expect(page.locator('#profile')).toHaveText('Classroom');
  await act(page,'firmware');
  await act(page,'restore-flash');
  await submit(page);
  await expect(page.locator('#dialog')).not.toBeVisible({timeout:35000});
  await waitLCD(page,'0,0,255,255');
  await act(page,'firmware');
  await expect(page.locator('[data-action=restore-flash]')).toHaveCount(0);
  for (const req of requests) {
    expect(req.method()).toBe('GET');
    expect(new URL(req.url()).origin).toBe(new URL(page.url()).origin);
    expect(req.url()).not.toMatch(/boot1|\.img|\.tco2|\.tcc2|\.tct2/i);
  }
  expect(errors).toEqual([]);
});
