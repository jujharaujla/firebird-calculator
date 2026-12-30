import {$} from './ui.js';

// The built-in calculator has a 320 × 240 logical LCD, regardless of the
// faceplate, page zoom, pixel density or position of the enlarged screen.
// The guest firmware receives its original hardware touch packets instead.
export class DisplayPointer {
  x=160;
  y=120;
  target=null;
  constructor(emu) {
    this.emu=emu;
    this.cursor=$('lcd-pointer');
    this.screen=$('screen');
    this.screen.addEventListener('pointerdown',()=>this.hide());
    document.addEventListener('keydown',event=>{
      if (!this.visible) return;
      if (event.key==='Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.hide();
      } else if (!event.ctrlKey&&!event.altKey&&!event.metaKey&&
          (event.key==='Enter'||event.key.startsWith('Arrow'))) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.key(event.key);
      } else this.hide();
    },true);
    window.addEventListener('blur',()=>this.hide());
  }
  get visible() {return !this.cursor.hasAttribute('hidden');}
  get enabled() {
    return !this.emu.busy && ($('dialog').open || this.emu.on&&!this.emu.personal);
  }
  get speed() {return this.emu.work?.settings?.pointerSpeed??1;}
  hide() {
    clearTimeout(this.timer);
    this.cursor.setAttribute('hidden','');
    this.target?.removeAttribute('data-pointer');
    this.target=null;
  }
  location() {
    const r=this.screen.getBoundingClientRect();
    const clientX=r.left+this.x/320*r.width;
    const clientY=r.top+this.y/240*r.height;
    let node=document.elementFromPoint(clientX,clientY);
    // On a zoomed page, reaching the physical Enter key can scroll the
    // LCD offscreen. Only keep the previous target if it is still under
    // this logical pixel and still belongs to the active calculator panel.
    if (!node && this.target?.isConnected && (clientY<0||clientY>=innerHeight||clientX<0||clientX>=innerWidth)) {
      const previous=this.target.getBoundingClientRect();
      if (clientX>=previous.left && clientX<previous.right && clientY>=previous.top && clientY<previous.bottom) node=this.target;
    }
    if (!node||!this.screen.contains(node)||$('dialog').open&&!$('dialog').contains(node)) return {};
    return {node,clientX,clientY};
  }
  move(dx,dy) {
    if (!this.enabled) return this.hide();
    this.x=Math.max(1,Math.min(318,this.x+dx*this.speed));
    this.y=Math.max(1,Math.min(238,this.y+dy*this.speed));
    this.cursor.style.left=this.x/3.2+'%';
    this.cursor.style.top=this.y/2.4+'%';
    this.cursor.removeAttribute('hidden');
    const {node,clientX,clientY}=this.location();
    const canvas=node?.closest('#geometry');
    node?.closest('#plot')?.onpointermove?.({clientX,clientY});
    if (canvas&&this.emu.calc.geometry.tool) canvas.onpointermove?.({clientX,clientY});
    let target=canvas||node?.closest('button,input,select,a,[data-cmd],[data-home],textarea');
    if (target?.dataset.home!=null && !this.emu.calc.popup && this.emu.calc.selected!==+target.dataset.home) {
      const home=target.dataset.home;
      this.emu.calc.selected=+home;
      this.emu.calc.render();
      target=this.screen.querySelector(`[data-home="${home}"]`);
    }
    if (target?.matches('button[data-number]')) target.focus({preventScroll:true});
    if (target?.dataset.cmd?.startsWith('option:')&&!target.disabled) {
      const {popup}=this.emu.calc;
      const index=+target.dataset.cmd.slice(7);
      if (popup?.rows?.[index]&&index!==popup.index) {
        popup.index=index;
        target.parentElement.querySelector('.highlight')?.classList.remove('highlight');
        target.classList.add('highlight');
      }
    }
    if (target!==this.target) {
      this.target?.removeAttribute('data-pointer');
      this.target=target;
      this.target?.setAttribute('data-pointer','');
    }
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>this.hide(),8000);
  }
  select() {
    const {node,clientX,clientY}=this.location();
    this.hide();
    if (!node||!this.enabled) return;
    const field=node.closest('input,textarea');
    if (field && !['checkbox','radio','file'].includes(field.type)) {
      field.focus({preventScroll:true});
      field.select();
      return;
    }
    if (node.closest('button:disabled,select:disabled,input:disabled')) return;
    node.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window,detail:1,clientX,clientY}));
  }
  key(k) {
    if (!this.visible) return false;
    if (!this.enabled) {this.hide();return false;}
    if (['Enter','Return','select'].includes(k)) this.select();
    else if (k==='Escape') this.hide();
    else if (k.startsWith('Arrow')) {
      const dx=k==='ArrowLeft'?-4:k==='ArrowRight'?4:0;
      const dy=k==='ArrowUp'?-4:k==='ArrowDown'?4:0;
      this.move(dx,dy);
    } else { this.hide();return false; }
    return true;
  }
}
