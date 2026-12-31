import { $, notice, escape, icon } from './ui.js';
import { battery } from './artwork.js';
import { clamp, newPage } from './workspace.js';

// A move has a provisional destination. Navigation can repaint the thumbnails
// without changing the saved document until Select or Enter confirms it.
export class PageSorter {
  folded=new WeakSet();
  target=null;
  clipboard=null;
  constructor(documents) {
    this.docs=documents;
  }
  get book() {return this.docs.book;}
  get problem() {return this.docs.problem;}
  get grabbing() {return this.target!==null;}
  get collapsed() {return this.folded.has(this.problem);}
  leave() {this.target=null;}
  select(i,j) {
    if (!this.book.problems[i]?.pages[j]) return;
    this.book.problem=i;
    this.problem.page=j;
    this.folded.delete(this.problem);
    this.docs.refresh();
  }
  fold(i) {
    const p=this.book.problems[i];
    if (!p || this.grabbing) return;
    if (this.folded.has(p)) this.folded.delete(p);
    else this.folded.add(p);
    this.book.problem=i;
    this.docs.refresh();
  }
  grab() {
    this.folded.delete(this.problem);
    this.target=this.problem.page;
    this.docs.calc.render();
  }
  drop(to=this.target) {
    const {page:from,pages}=this.problem;
    if (this.grabbing && pages[to]) {
      pages.splice(to,0,...pages.splice(from,1));
      this.problem.page=to;
    }
    this.leave();
    this.docs.refresh();
  }
  go(i,j) {
    if (!this.grabbing) return this.docs.command('goto:'+i+':'+j);
    if (this.book.problem===i) return this.drop(j);
    notice('Copy and paste to move between problems.');
  }
  step(n) {
    const book=this.book,p=this.problem;
    if (this.grabbing) {
      this.target=clamp(this.target+n,0,p.pages.length-1);
      return this.docs.calc.render();
    }
    const previous=n<0;
    if (!this.collapsed) {
      const i=p.page+n;
      if (p.pages[i]) return this.select(book.problem,i);
      // Keep the cursor on the last partial row of a three-column grid.
      if (n===3 && Math.floor(p.page/3)<Math.floor((p.pages.length-1)/3))
        return this.select(book.problem,p.pages.length-1);
    } else if (n===1) return this.fold(book.problem);
    const pos=book.problem+(previous?-1:1),next=book.problems[pos];
    if (!next) return;
    book.problem=pos;
    next.page=previous?next.pages.length-1:0;
    this.docs.refresh();
  }
  copy(cut=false) {
    if (this.collapsed || this.grabbing) return;
    const {pages,page}=this.problem;
    this.clipboard=structuredClone(pages[page]);
    if (cut) {
      pages.splice(page,1);
      if (!pages.length) pages.push(newPage());
      this.problem.page=Math.min(page,pages.length-1);
      this.docs.refresh();
    }
    notice(cut?'Page cut':'Page copied');
  }
  paste() {
    if (!this.clipboard) return notice('Copy a page in Page Sorter first.');
    const p=this.problem;
    if (p.pages.length>=50) return this.docs.fail('A problem can hold 50 pages.');
    this.folded.delete(p);
    p.pages.splice(++p.page,0,structuredClone(this.clipboard));
    this.docs.refresh();
  }
  key(k,ctrl,shift) {
    const enter=['select','Enter','Return'].includes(k);
    const n={ArrowUp:-3,ArrowDown:3,ArrowRight:1,ArrowLeft:-1,Tab:shift?-1:1}[k];
    if (this.grabbing) {
      if (k==='Escape') {this.leave(); return this.docs.calc.render();}
      if (enter) return this.drop();
      if (n) return this.step(n);
      return;
    }
    if (ctrl && k==='c') return this.copy();
    if (ctrl && k==='x') return this.copy(true);
    if (ctrl && k==='v') return this.paste();
    if (enter && ctrl) return this.grab();
    if (enter && this.collapsed) return this.fold(this.book.problem);
    if (enter || k==='Escape') return this.docs.open();
    if (n) return this.step(n);
    if (k==='Backspace' && !this.collapsed) return this.docs.command('delete');
  }
  bar() {
    return `<div class="lcd-bar sorter-bar"><span>${this.book.draft?'*Unsaved Document':escape(this.book.title)}</span>${this.grabbing?
      `<b role="status">${icon('grab')} ${this.book.problem+1}.${this.target+1}</b>`:''}<button class="power-menu" data-cmd="menu:docSettings" aria-label="Settings and Status">${battery()}</button></div>`;
  }
  html(thumbnail) {
    const book=this.book;
    return `<div class="page-sorter">${book.problems.map((problem,i)=>{
      const open=!this.folded.has(problem),here=i===book.problem;
      const order=problem.pages.map((_,j)=>j);
      if (here && this.grabbing) order.splice(this.target,0,...order.splice(problem.page,1));
      return `<section><h3 role="button" aria-expanded="${open}" tabindex="0" data-cmd="book:fold:${i}" ${here&&!open?'aria-current="true"':''} data-count="${order.length}"><span>${escape(problem.name||'Problem '+(i+1))}</span></h3>${open?
        `<div>${order.map((j,position)=>{
          const selected=here && j===problem.page;
          const {text,body}=thumbnail(problem.pages[j],i,position);
          return `<button data-cmd="book:thumb:${i}:${position}" data-problem="${i}" data-page="${j}" ${selected?'aria-current="page"':''} ${selected&&this.grabbing?'class="moving"':''} aria-label="Open page ${text}">${body}<span class="sr-only">${text}</span></button>`;
        }).join('')}</div>`:''}</section>`;
    }).join('')}</div>`;
  }
  focus() {
    const area=$('display').querySelector('.page-sorter');
    const node=area?.querySelector('[aria-current]');
    if (node) area.scrollTop=Math.max(0,node.offsetTop+node.offsetHeight+5-area.clientHeight);
  }
}
