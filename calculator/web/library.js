// My Documents, for the built-in calculator. Folder names are metadata in
// the current workspace. The browser never treats them as filesystem paths.
import { $, dialog, close, escape, notice, showError } from './ui.js';
import { newBook } from './workspace.js';
import { glyph } from './artwork.js';

const root='My Documents';
const inFolder=(doc,name)=> (doc.folder||'')===name;
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
const size=n=>Math.ceil(n/1024)+'K';
const sizeOf=doc=>new TextEncoder().encode(JSON.stringify(doc)).length;
const select=el=>{
  el?.focus({preventScroll:true});
  el?.scrollIntoView({block:'nearest',inline:'nearest'});
};
const icon=(kind,expanded=false)=>glyph(kind==='file'?'paper':expanded?'expanded':'folder',`<svg viewBox="0 0 18 16" aria-hidden="true">
  ${kind==='file'?'<path d="M4 1h7l4 4v10H4z M11 1v4h4"/>':
    `<path d="M1 5h6l2 2h8v8H1z"/><path class="twisty" d="${expanded?'M11 1h6l-3 3z':'M12 0v5l3-2.5z'}"/>`}
</svg>`);
const action=(name,label)=>`<button type="button" data-action="${name}">${label}</button>`;
const finish=label=>`<div class="file-actions"><button type="submit">${label}</button>${action('cancel','Cancel')}</div>`;
const available=(work,name,folder,except)=>!work.documents.some((d,i)=>i && d!==except && inFolder(d,folder) && same(d.title,name));
function setFolder(doc,folder) {
  if (folder) doc.folder=folder;
  else delete doc.folder;
}
function unique(base,taken) {
  let name=base.slice(0,42);
  for (let n=1;taken(name);n++) name=base.slice(0,42-String(n).length)+n;
  return name;
}
function folderPrompt(emu,old,done,cancel) {
  const {work}=emu;
  const used=name=>work.folders.some(f=>f!==old && same(f,name));
  let n=1;
  while (used('Folder'+n)) ++n;
  const name=old||'Folder'+n;
  const host=dialog(old?'Rename Folder':'New Folder',`<form>
    <label>Folder Name<input name="folder" required maxlength="42" value="${escape(name)}" autofocus></label>
    ${finish(old?'Rename':'OK')}</form>`,data=>{
    const name=data.get('folder').trim();
    if (!name || /[\x00-\x1f]/.test(name)) throw Error('Enter a folder name.');
    if (used(name)) throw Error('A folder with this name already exists.');
    if (old) {
      work.folders[work.folders.indexOf(old)]=name;
      work.documents.forEach(doc=>{if (doc.folder===old) doc.folder=name;});
    } else {
      if (work.folders.length>=50) throw Error('My Documents can hold 50 folders.');
      work.folders.push(name);
    }
    emu.changed();
    done(name);
  });
  host.querySelector('input').select();
  const back=host.querySelector('[data-action=cancel]');
  back.onclick=e=>{e.stopPropagation();cancel();};
  $('dialog').panelKey=k=>{if(k==='Escape'){cancel();return true;}};
}

export function saveAs(emu,kind,source=emu.work.active,back) {
  const {work}=emu, {documents}=work, original=documents[source];
  const copy=kind==='copy' || (kind==='rename' && !source);
  const rename=!copy && ['rename','name-draft','move'].includes(kind);
  const title=kind==='rename' && source?'Rename document':kind==='move'?'Move document':
    kind==='new'?'New document':'Save As…';
  let folder=kind==='new'?'':original.folder||'';
  let name=rename?original.title:unique(copy?original.title.slice(0,37)+' copy':'Document '+documents.length,
    value=>!available(work,value,folder));
  function render() {
    const saved=documents.slice(1).filter(d=>!d.draft).sort((a,b)=>collator.compare(a.title,b.title));
    const targets=folder?saved.filter(d=>d.folder===folder).map(d=>({doc:d})):
      [...work.folders.slice().sort(collator.compare).map(f=>({name:f})),...saved.filter(d=>!d.folder).map(d=>({doc:d}))];
    const list=targets.map(({name,doc},i)=>`<button type="button" data-target="${i}" class="file-item">
        <span>${icon(doc?'file':'folder')}<span>${escape(doc?.title||name)}</span></span>
        <span>${doc?'File':'Folder'}</span><span>${doc?size(sizeOf(doc)):''}</span></button>`).join('');
    const host=dialog(title,`<form data-panel="save-as">
      <div class="file-path">Save In <span>${escape(folder||root)}</span>
        <button type="button" id="level-up" aria-label="Up one folder" ${!folder?'disabled':''}>${glyph('upFolder',icon('folder',true)+'<b>↑</b>')}</button>
        <button type="button" id="create-folder" aria-label="New folder">${glyph('newFolder',icon('folder')+'<b>+</b>')}</button></div>
      <div class="file-view"><div class="file-columns"><span>Name</span><span>Type</span><span>Size</span></div>
        <div class="file-tree">${list||'<div class="no-files">This folder is empty</div>'}</div></div>
      <label class="filename">File Name<input required name="title" maxlength="42" value="${escape(name)}" autofocus></label>
      ${finish(kind==='rename'&&source?'Rename':kind==='move'?'Move':kind==='new'?'Create':'Save')}
      </form>`,data=>{
      name=data.get('title').trim();
      if (!name) throw Error('Enter a file name.');
      if (!available(work,name,folder,rename?original:null)) throw Error('A document with this name already exists in this folder.');
      if (!rename && documents.length>=51) throw Error('This workspace holds 50 documents. Remove a document first.');
      const doc=rename?original:copy && source?structuredClone(original):
        newBook(name,emu.calc.settings,copy?original:null);
      doc.title=name;
      doc.modified=Date.now();
      delete doc.draft;
      setFolder(doc,folder);
      if (!rename) documents.push(doc);
      close();
      if (back) {
        emu.changed();
        emu.calc.render();
        back(doc);
      } else emu.calc.documents.open(documents.indexOf(doc));
    });
    const field=host.querySelector('[name=title]');
    field.select();
    const goto=f=>{name=field.value;folder=f;render();};
    $('level-up').onclick=()=>goto('');
    $('create-folder').onclick=()=>{
      name=field.value;
      folderPrompt(emu,'',f=>{folder=f;render();},render);
    };
    for (const button of host.querySelectorAll('[data-target]')) button.onclick=()=>{
      const target=targets[button.dataset.target];
      if (target.doc) {field.value=target.doc.title;field.focus();field.select();}
      else goto(target.name);
    };
    if (back) host.querySelector('[data-action=cancel]').onclick=e=>{e.stopPropagation();back(original);};
    $('dialog').panelKey=(key,shift,ctrl,active)=>{
      if (key==='Escape' && back) {back(original);return true;}
      const rows=[...host.querySelectorAll('[data-target]')];
      if ((key==='Tab' && shift || key==='ArrowUp') && active===field && rows.length) {
        select(rows[0]);return true;
      }
      if (!rows.includes(active)) return;
      if (key==='ArrowDown'||key==='ArrowUp') {
        select(rows[rows.indexOf(active)+(key==='ArrowDown'?1:-1)]||field);
        return true;
      }
      if (key==='ArrowLeft' && folder) {goto('');return true;}
      if (key==='ArrowRight') {active.click();return true;}
      if (key==='Tab' && !shift) {select(field);field.select();return true;}
    };
  }
  render();
}

export function browse(emu,recent=false) {
  const {work}=emu, {documents,folders}=work;
  const expanded=new Set(['',documents[work.current]?.folder].filter(x=>x!==undefined));
  let selected=documents[work.current]||'', sort=recent?'recent':'name', direction=1;
  let copied=null,deleted=null;
  function render() {
    const entries=documents.map((doc,i)=>({doc,i,name:doc.title,bytes:sizeOf(doc)}));
    const rows=[];
    const compare=(a,b)=>direction*(sort==='size'?a.bytes-b.bytes:sort==='recent'?b.doc.modified-a.doc.modified:
      collator.compare(a.name,b.name));
    const members=folder=>entries.filter(({doc,i})=>i && inFolder(doc,folder)).sort(compare);
    const total=items=>items.reduce((sum,r)=>sum+r.bytes,0);
    const current=documents[work.current];
    const header=recent?'Recent Documents':current?.draft?'*Unsaved Document':current?.title||root;
    if (recent) rows.push(...entries.slice(1).sort(compare));
    else {
      for (const row of entries.filter(r=>r.doc.draft)) rows.push({...row,name:rTitle(row.doc),draft:true});
      rows.push({folder:'',name:root,bytes:total(entries.slice(1))});
      if (expanded.has('')) {
        const groups=folders.map(folder=>({folder,name:folder,bytes:total(members(folder)),depth:1})).sort(compare);
        for (const g of groups) {
          rows.push(g);
          if (expanded.has(g.folder)) rows.push(...members(g.folder).filter(r=>!r.doc.draft).map(r=>({...r,depth:2})));
        }
        rows.push(...members('').filter(r=>!r.doc.draft).map(r=>({...r,depth:1})));
      }
    }
    const id=r=>r.doc??r.folder;
    let index=rows.findIndex(r=>id(r)===selected);
    if (index<0 && rows.length) {index=0;selected=id(rows[0]);}
    const column=(key,label)=>`<button data-sort="${key}">${label}${sort===key?direction===1?' ▴':' ▾':''}</button>`;
    const html=rows.map((r,i)=>{
      const isDoc=!!r.doc, open=expanded.has(r.folder);
      return `<button class="file-item" data-row="${i}" style="--depth:${r.depth||0}" ${i===index?'autofocus aria-current="true"':''}
        ${isDoc?`data-action="open:${r.i}"`:`aria-expanded="${open}"`}><span>${icon(isDoc?'file':'folder',open)}
        <span>${escape(r.name)}</span></span><span>${r.draft?'':size(r.bytes)}</span></button>`;
    }).join('');
    const host=dialog(header,`<div data-panel="browser" aria-label="${recent?'Recent Documents':root}">
      <div class="file-columns">${column('name','Name')}${column('size','Size')}</div>
      <div class="file-tree">${html||'<div class="no-files">No recent documents</div>'}</div>
      <div class="file-actions">${action('new','New document')}${action('copy','Save a copy')}
        <button id="file-menu">Menu ▾</button></div></div>`);
    const items=[...host.querySelectorAll('[data-row]')];
    function choose(i) {
      if (!items[i]) return;
      index=i;
      selected=id(rows[i]);
      items.forEach((el,n)=>n===i?el.setAttribute('aria-current','true'):el.removeAttribute('aria-current'));
    }
    function toggle(row,open=!expanded.has(row.folder)) {
      if (open) expanded.add(row.folder); else expanded.delete(row.folder);
      selected=row.folder;
      render();
    }
    items.forEach((button,i)=>{
      button.onfocus=()=>choose(i);
      if (!rows[i].doc) button.onclick=()=>toggle(rows[i]);
    });
    if (index>=0) select(items[index]);
    for (const element of host.querySelectorAll('[data-sort]')) element.onclick=()=>{
      direction=sort===element.dataset.sort?-direction:1;
      sort=element.dataset.sort;
      render();
    };
    function reveal(item) {
      selected=item;
      expanded.add('');
      if (item?.folder) expanded.add(item.folder);
      render();
    }
    function command(n) {
      const row=rows[index], doc=row?.doc, folder=row?.folder;
      if (n===1) return folderPrompt(emu,'',name=>{recent=false;sort='name';reveal(name);},render);
      if (n===9) {
        if (!deleted) return;
        const {removed,group}=deleted;
        if (documents.length+removed.length>51 || group && (folders.length>=50 || folders.some(f=>same(f,group))) ||
            removed.some(d=>d.folder && d.folder!==group && !folders.includes(d.folder) || !available(work,d.title,d.folder||''))) return showError(Error('Rename the conflicting item or free space before undoing.'));
        if (group) folders.push(group);
        documents.push(...removed);
        emu.changed();
        deleted=null;
        return reveal(group||removed[0]);
      }
      if (n===7 || n===8) {
        expanded.clear();
        if (n===7) for (const f of ['',...folders]) expanded.add(f);
        selected='';
        return render();
      }
      if (!row) return;
      if (n===2) {
        if (doc) return saveAs(emu,'rename',row.i,reveal);
        if (folder) return folderPrompt(emu,folder,name=>{
          if (deleted) for (const item of deleted.removed) if (item.folder===folder) item.folder=name;
          reveal(name);
        },render);
      }
      if (n===3 && doc) return saveAs(emu,'move',row.i,reveal);
      if (n===4 && doc) {copied=structuredClone(doc);render();notice('Copied '+doc.title);return;}
      if (n===5 && copied) {
        if (documents.length>=51) return showError(Error('This workspace holds 50 documents.'));
        const target=folder??doc.folder??'', copy=structuredClone(copied);
        setFolder(copy,target);
        copy.title=unique(copy.title,t=>!available(work,t,target));
        copy.modified=Date.now();
        delete copy.draft;
        documents.push(copy);
        emu.changed();
        return reveal(copy);
      }
      if (n===6 && (doc||folder)) {
        const removed=doc?[doc]:documents.filter(d=>d.folder===folder);
        const count=doc?'':` and its ${removed.length} document(s)`;
        const form=dialog(doc?'Delete Document?':'Delete Folder?',`<form><p>Delete ${escape(row.name)}${count} from this profile?</p>${finish('Delete')}</form>`,()=>{
          const active=documents[work.active], current=documents[work.current];
          deleted={removed,group:folder};
          if (folder) {folders.splice(folders.indexOf(folder),1);expanded.delete(folder);}
          for (const item of removed) documents.splice(documents.indexOf(item),1);
          work.active=Math.max(0,documents.indexOf(active));
          work.current=Math.max(0,documents.indexOf(current));
          if (removed.includes(active)) emu.calc.show('home',0);
          else {emu.calc.render();emu.changed();}
          selected='';
          render();
        });
        form.querySelector('[data-action=cancel]').onclick=e=>{e.stopPropagation();render();};
        $('dialog').panelKey=k=>{if (k==='Escape') {render();return true;}};
      }
    }
    function menu() {
      const row=rows[index];
      const options=['New Folder…','Rename…','Move…','Copy','Paste','Delete…','Expand All','Collapse All','Undo Delete'];
      const enabled=[true,row?.doc||row?.folder,row?.doc,row?.doc,copied && row,row?.doc||row?.folder,!recent,!recent,deleted];
      const body=dialog('My Documents',`<div data-panel="file-menu" class="number-list">${options.map((name,i)=>
        `<button data-number="${i+1}" ${enabled[i]?'':'disabled'}><span>${i+1}</span>${name}</button>`).join('')}</div>`);
      for (const btn of body.querySelectorAll('[data-number]')) btn.onclick=()=>command(+btn.dataset.number);
      $('dialog').panelKey=k=>{if (['Escape','menu','ArrowLeft'].includes(k)){render();return true;}};
    }
    $('file-menu').onclick=menu;
    $('dialog').panelKey=(k,shift,ctrl,active)=>{
      if (k==='menu'||k==='doc') {menu();return true;}
      if (ctrl && ['c','v','z'].includes(k)) {command(({c:4,v:5,z:9})[k]);return true;}
      if (k==='Backspace') {command(6);return true;}
      if (!rows.length) return;
      if (k==='ArrowUp'||k==='ArrowDown') {
        select(items[Math.max(0,Math.min(items.length-1,index+(k==='ArrowUp'?-1:1)))]);
        return true;
      }
      if (k==='ArrowLeft'||k==='ArrowRight') {
        const row=rows[index];
        if (!row.doc) toggle(row,k==='ArrowRight');
        else if (!recent && k==='ArrowLeft') reveal(row.doc.folder||'');
        return true;
      }
      if (k.length===1 && /^[a-z0-9]$/i.test(k) && items.includes(active)) {
        const i=rows.findIndex(row=>row.name.toLowerCase().startsWith(k.toLowerCase()));
        if (i>=0) select(items[i]);
        return true;
      }
    };
  }
  function rTitle(doc) {return doc===documents[work.current]?'Unsaved Document':'*'+doc.title;}
  render();
}
