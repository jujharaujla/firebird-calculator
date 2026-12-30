import { activeSheet, newBook, restore } from './workspace.js';

// Only sessions that *start* without the shared database use this area.
// A disconnected signed-in profile must never fall back to plaintext.
const key = () => 'fb.tab-recovery:' + new URL('.',location.href).pathname;
export function readDraft() {
  try {
    const saved = sessionStorage.getItem(key());
    if (saved) return restore(JSON.parse(saved));
  } catch { /* Storage can be blocked even when the calculator can run. */ }
}
export function keepDraft(work) {
  try {
    sessionStorage.setItem(key(),JSON.stringify(work));
    return true;
  } catch {
    // Never silently reopen a stale draft after a quota failure.
    clearDraft();
    return false;
  }
}
export function clearDraft() {
  try { sessionStorage.removeItem(key()); } catch { /* Explicitly disabled. */ }
}

function unusedName(base,taken) {
  let name=base;
  for (let i=2;taken.has(name.toLowerCase());i++) {
    const suffix=' ('+i+')';
    name=base.slice(0,42-suffix.length).trimEnd()+suffix;
  }
  taken.add(name.toLowerCase());
  return name;
}

// Both inputs have already been validated. Copy before changes so an
// aborted transaction never leaves a half-imported workspace in memory.
export function addCopies(saved,source) {
  const work=structuredClone(saved);
  const incoming=structuredClone(source);
  const [scratch,...books]=incoming.documents;
  const scratchBook=newBook('Recovered Scratchpad',incoming.settings,scratch);
  const problem=scratchBook.problems[0];
  const used=problem.pages.length>1 || scratch.history.length || scratch.input ||
    scratch.last!=='calculate' || Object.keys(scratch.vars).length ||
    Object.keys(scratch.functions).length || Object.keys(scratch.models).length || scratch.stat;
  if (used) books.unshift(scratchBook);
  if (work.documents.length+books.length>51)
    throw Error('My Documents can hold 50 documents. Export this workspace and make room before importing.');
  if (work.folders.length+incoming.folders.length>50)
    throw Error('My Documents can hold 50 folders. Export this workspace and make room before importing.');
  const folderNames=new Set(work.folders.map(name=>name.toLowerCase()));
  const folders=new Map();
  for (const name of incoming.folders) {
    const next=unusedName(name,folderNames);
    folders.set(name,next);
    work.folders.push(next);
  }
  if (!books.length) return work;
  const target=incoming.active?incoming.documents[incoming.active]:books[0];
  for (const book of books) {
    if (book.folder) book.folder=folders.get(book.folder);
    const names=new Set(work.documents.slice(1).filter(other=>other.folder===book.folder)
      .map(other=>other.title.toLowerCase()));
    book.title=unusedName(book.title,names);
    delete book.draft;
    work.documents.push(book);
  }
  work.current=work.active=work.documents.indexOf(target);
  work.screen=activeSheet(target).last;
  return work;
}
