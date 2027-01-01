import {execFileSync} from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));

// The workspace and calculator share an origin, but keep separate asset caches.
if (!process.env.FIREBIRD_ROOT) {
  const pack=process.argv.includes('--archive');
  const run=(...args)=>execFileSync(process.execPath,args,{cwd:'calculator',stdio:'inherit'});
  if(pack)run('scripts/portable.mjs');
  run('scripts/build.mjs',...(pack?['--archive']:[]));
}

const scripts=['keypad','link','main','studio','compare','usb','wire','handheld'].map(name=>name+'.js');
const styles=['style','workspace','info'].map(name=>name+'.css');
const pages=['index.html','about.html','status.html'];
const shared=['firebird.svg','NOTICE.txt','manifest.webmanifest'];
const bytes=name=>{
  if (!lstatSync(name).isFile()) throw Error('Expected file '+name);
  const content=readFileSync(name,'utf8');
  if (content.includes('/'+'Users/') || content.includes('PRIVATE'+' KEY-----') ||
      /gh[pousr]_[A-Za-z0-9]{30,}/.test(content)) throw Error('Unexpected release content '+name);
  return content;
};
const contents=new Map([...scripts,...styles,...pages,...shared,'scripts/offline.js'].map(n=>[n,bytes(n)]));
// A direct Studio launch must have its own offline copy of the shared bar.
const handheld=process.env.FIREBIRD_ROOT || 'calculator/dist';
const inter=handheld+'/assets/inter.woff2';
if (!lstatSync(inter).isFile()) throw Error('Missing calculator font');
contents.set('theme.css',bytes(handheld+'/theme.css'));
contents.set('inter.woff2',readFileSync(inter));
contents.set('style.css',contents.get('style.css').replace('./handheld/assets/inter.woff2','./inter.woff2'));
const games='firebird-samples.zip';
if(!lstatSync(games).isFile()) throw Error('Missing optional game download.');
contents.set(games,readFileSync(games));
const digest=createHash('sha256');
for (const [name,data] of contents) digest.update(name).update(data);
const version=digest.digest('hex').slice(0,16);
const folder='runtime/'+version+'/';
const assets={};
const write=(file,value)=>{
  mkdirSync(dirname('dist/'+file),{recursive:true});
  writeFileSync('dist/'+file,value);
};
const asset=(file,value)=>{
  write(file,value);
  assets[file]='sha256-'+createHash('sha256').update(value).digest('base64');
};
rmSync('dist',{force:true,recursive:true});
for (const file of [...scripts,...styles,'theme.css','inter.woff2']) asset(folder+file,contents.get(file));
for (const file of [...shared,games]) asset(file,contents.get(file));
for (const file of pages) {
  const html=contents.get(file).replace('<html lang="en">','<html lang="en" data-release="'+version+'">')
    .replace('./handheld/theme.css','./theme.css')
    .replace(/(href|src)="\.\/([\w-]+\.(css|js))"/g,'$1="./'+folder+'$2"');
  asset(file,html);
}
write('.nojekyll','');
write('sw.js','const version='+JSON.stringify(version)+', assets='+JSON.stringify(assets)+';\n'+contents.get('scripts/offline.js'));
console.log('Firebird '+version+' · '+Object.keys(assets).length+' static assets');
