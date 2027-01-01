import {test,expect} from '@playwright/test';
const press=async(p,...keys)=>{for (const k of keys) await p.keyboard.press(k);};
const tap=async(p,...keys)=>{for (const k of keys) await p.locator('[data-key="'+k+'"]').click();};
const item=(p,name)=>p.locator('.catalog-list [aria-label="'+name+'"]').first();
const row=p=>p.locator('.catalog-list .highlight');
const entry=p=>p.locator('.entry');
const ok=p=>p.locator('#dialog [type=submit]').click();
const output=p=>p.locator('output').last();

test.beforeEach(async({page:p})=>{
  await p.goto('./');
  await p.locator('[data-home="0"]').click();
});

test('Catalog navigation, label jumps, expanded help and argument wizard use the LCD',async({page:p})=>{
  await press(p,'F5');
  const catalog=p.locator('#screen .catalog');
  await expect(catalog).toBeVisible();
  await expect(catalog.getByRole('tab')).toHaveCount(6);
  await press(p,'g');
  await expect(row(p)).toHaveAttribute('aria-label','gcd(');
  await expect(p.locator('#catalog-help')).toContainText('gcd(');
  await press(p,'Tab','Enter');
  await expect(catalog).toHaveClass(/expanded/);
  await press(p,'Tab','Enter');
  await expect(catalog.getByRole('checkbox')).toHaveAttribute('aria-checked','true');
  await press(p,'Tab','Enter');
  await expect(p.locator('#screen [data-panel=arguments]')).toBeVisible();
  await p.locator('[name=v0]').fill('54');
  await p.locator('[name=v1]').fill('36');
  await ok(p);
  await expect(entry(p)).toHaveAttribute('aria-valuetext','gcd(54,36)');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('18');
  await tap(p,'catalog','2','ArrowRight');
  await expect(item(p,'Number')).toHaveAttribute('aria-expanded','true');
  await item(p,'Absolute value').click();
  await p.keyboard.type('-5)');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('5');
  await press(p,'F5','6');
  await expect(catalog).toContainText('LibPub');
  await press(p,'Escape');
  await expect(catalog).toHaveCount(0);
});

test('conversion assistant preserves the unit on reload and rejects incompatible conversions',async({page:p})=>{
  await p.keyboard.type('12');
  await press(p,'F5','3','Enter');
  await expect(p.locator('#screen [data-panel=conversion]')).toBeVisible();
  await p.locator('select[name=from]').selectOption('_in');
  await p.locator('select[name=to]').selectOption('_ft');
  await ok(p);
  await expect(entry(p)).toHaveAttribute('aria-valuetext','12_in▶_ft');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('1 _ft');
  await p.reload();
  await expect(output(p)).toHaveText('1 _ft');
  await p.keyboard.type('ans');
  await press(p,'F5','3','ArrowDown','Enter');
  await p.keyboard.type('_in');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('12 _in');
  await p.keyboard.type('1_m->_s');
  await press(p,'Enter');
  await expect(p.locator('.lcd-error')).toContainText('Incompatible units');
  await expect(output(p)).toHaveText('12 _in');
});

test('Catalog template and symbol palettes share the regular expression editor',async({page:p})=>{
  await tap(p,'catalog','5','Enter','1','Tab','2','Enter');
  await expect(output(p)).toHaveText('1/2');
  await tap(p,'Control','catalog');
  await expect(p.locator('#screen [data-menu=palette]')).toBeVisible();
  const columns=await p.locator('.catalog-list').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(columns).toBe(11);
  await press(p,'Enter');
  await expect(entry(p)).toHaveAttribute('aria-valuetext','π');
  await press(p,'Enter');
  await expect(output(p)).toHaveText('3.141592654');
  await press(p,'F5','1','s','s','s','s','s');
  await expect(row(p)).toHaveAttribute('aria-label','simult(');
  await press(p,'s');
  await expect(row(p)).toHaveAttribute('aria-label','sin(');
  await press(p,'Enter','0',')','Enter');
  await expect(output(p)).toHaveText('0');
});
