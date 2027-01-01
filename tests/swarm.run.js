import {test,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {cases as math} from './swarm-math.js';
import {cases as graphs} from './swarm-graphs.js';
import {cases as handheld} from './swarm-handheld.js';
import {cases as studio} from './swarm-studio.js';

const groups=[['Math',math],['Graphs',graphs],['Handheld',handheld],['Studio',studio]];
const destination=process.env.SWARM_REPORT_DIR||'test-results/controller-reports';
let serial=0;
for(const [group,cases] of groups){
  for(const agent of cases){
    const {id,title,expected,run}=agent;
    if(id!==++serial||!title||!expected||typeof run!=='function')throw Error('Invalid controller scenario '+id);
    const code=String(id).padStart(3,'0');
    test(code+' · '+group+' · '+title,async({page,browserName},testInfo)=>{
      const folder=join(destination,browserName);
      await mkdir(folder,{recursive:true});
      const errors=[],steps=[];
      page.on('pageerror',e=>errors.push(e.message.slice(0,210)));
      const frame=page.frameLocator('iframe');
      const lcd=selector=>frame.locator(selector);
      const button=k=>page.locator('#keys button[data-key='+JSON.stringify(String(k))+']');
      let actions=0;
      const key=async(...keys)=>{
        for(const name of keys){
          const target=button(name);
          if(name!=='alphabet' && await page.locator('#alpha [data-key='+JSON.stringify(String(name))+']').count()&&await page.locator('#alpha').isHidden()){
            await button('alphabet').click();steps.push('ABC');actions++;
          }
          steps.push(name===' '?'Space':String(name));
          await target.click();
          actions++;
        }
      };
      const send=async(text,enter=true)=>{
        steps.push((enter?'Evaluate ':'Insert ')+text);
        await page.locator('#formula').fill(text);
        await page.locator(enter?'#evaluate':'#expression button:first-of-type').click();
        actions++;
      };
      const start=Date.now();
      let error='';
      try{
        await page.goto('./#controller');
        await expect(page.locator('#pair-state')).toHaveText('Connected',{timeout:15000});
        await expect(lcd('.home-menu')).toBeVisible();
        await run({page,frame,lcd,key,send,expect});
        expect(actions,'Each tester must drive the rendered controller').toBeGreaterThan(0);
        expect(errors,'Unhandled browser errors').toEqual([]);
      }catch(e){
        error=e.message||String(e);
        throw e;
      }finally{
        const state=await lcd('#screen').first().evaluate(el=>({
          entry:el.querySelector('.entry')?.getAttribute('aria-valuetext'),
          result:[...el.querySelectorAll('output')].at(-1)?.textContent?.slice(0,150),
          error:el.querySelector('.lcd-error')?.textContent?.slice(0,150),
          dialog:el.querySelector('dialog[open] #dialog-title')?.textContent,
          menu:el.querySelector('[data-menu]')?.getAttribute('data-menu'),
          title:el.querySelector('[data-cmd="doc"]')?.textContent,
        }),undefined,{timeout:550}).catch(()=>({}));
        const duration=Date.now()-start;
        const report={id,group,title,expected,browser:browserName,project:testInfo.project.name,
          status:error?'failed':'passed',duration,steps,actions,state,errors,
          diagnostic:error.replace(/\x1b\[[\d;]*m/g,'').slice(0,1500)};
        if(process.env.SWARM_SCREENS==='1'||error){
          const target=lcd('#screen').first();
          if(await target.isVisible().catch(()=>false)){
            await target.screenshot({path:join(folder,code+'.png'),timeout:2200,animations:'disabled'}).catch(()=>{});
          }
        }
        await writeFile(join(folder,code+'.json'),JSON.stringify(report,null,2)+'\n');
      }
    });
  }
}
if(serial!==100)throw Error('Expected 100 unique controller testers.');
