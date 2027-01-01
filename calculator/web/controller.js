// Firebird Studio and the handheld have separate same-origin entry points.
// A MessagePort goes only to the frame's parent or a window opened here.
// The controller never gets a workspace, passphrase, firmware or arbitrary
// JavaScript. A Studio screenshot needs a separate, visible LCD approval.
import { $, close, dialog, layout, notice } from './ui.js';
import { screenImage } from './capture.js';

const protocol='firebird-link-v1';
const publicKeys=new Set(['Home','Escape','Backspace','Tab','Enter','Return','scratch','menu','doc',
  'select','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','template','trig','catalog','var','pi',
  'square','exp','ten','neg','EE','flag','symbols','sqrt']);
const ctrlKeys=new Set(['Enter','Backspace','Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown',
  'Escape','select','Shift','catalog','^','a','c','x','v','k','o',
  'i','t','g','m','z','y','n','s','1','2','3','4','6','7','8','9','/','square','neg','template','var','scratch','doc','exp','ten','=','(',')']);
const tools=new Set(['save','capture','settings','documents','help','profile','storage','shortcuts','mac-display','firmware','boot-options','os-versions','device-settings']);
const examples=new Set(['1/2+1/3','nSolve(3x-7=5x-1,x)','sumSeq(k^2,k,1,10)','nCr(8,3)',
  'linSolve({2x+y=1,x-y=0},{x,y})','inverse([[1,2][3,4]])','binomPdf(5,0.5,2)',
  'mean({12,14,17,21})','sum(seq(1/n,n,1,3))','tvmPmt(60,6,12000,0,12,12)',
  'cPolyRoots(x^2+1,x)','sin(dms(30,0,0))']);
const graphExamples=new Set(['-4.9x^2+14x+2','piecewise(-x,x<0,x^2,x>=0)']);
export const allowedExample=(text,graph)=>(graph?graphExamples:examples).has(text);
export const validFormula=text=>typeof text==='string'&&text.length<=180&&!!text.trim()&&
  /^[A-Za-z0-9_,.:=()+*/^!<>%\[\]{}|°π√²×÷−·ⅈ≤≥≠▶ '′″-]+$/.test(text);
export function validKey(key,control=false) {
  if (typeof key!=='string' || key.length>12) return false;
  if (control) return ctrlKeys.has(key);
  return publicKeys.has(key) || /^[a-z0-9 +*/().,=\-:^_!?<>%\[\]{}|°π√²×÷−·ⅈ≤≥≠▶'′″]$/i.test(key);
}
export function permittedPeer(peer) {
  try {
    if (peer===window || !peer || peer.closed || location.origin==='null') return false;
    const url=new URL(peer.location.href);
    return url.origin===location.origin && /^\/firebird-calculator\/(index\.html)?$/.test(url.pathname);
  } catch { return false; }
}
const response=(id,ok,message='')=>({type:'result',id,ok,message});
export class Controller {
  host=null;
  remote=null;
  popup=null;
  view='device';
  constructor(emu,prefs) {
    this.prefs=prefs;
    this.emu=emu;
    this.embedded=new URLSearchParams(location.search).get('embed')==='firebird' && permittedPeer(window.parent);
    const controls=document.querySelector('.scale-tools');
    controls.addEventListener('click',e=>{
      const action=e.target.closest('[data-size]')?.dataset.size;
      if (!action) return;
      this.resize(action==='fit'?100:this.size+(action==='larger'?10:-10));
      if (e.detail) e.target.blur();
    });
    controls.querySelector('input').addEventListener('input',e=>this.resize(+e.target.value));
    this.sizes={device:this.preference('size'),desk:this.preference('studio_size')};
    this.applySize();
    if (!['http:','https:'].includes(location.protocol)) return;
    window.addEventListener('message',e=>{
      if (e.origin!==location.origin || e.data?.type!=='workspace-ready' || e.data?.protocol!==protocol || !permittedPeer(e.source)) return;
      if (this.embedded && e.source===window.parent) this.attach(e.source,'host');
      else if (e.source===this.popup && new URL(e.source.location.href).hash==='#remote') this.attach(e.source,'remote');
    });
    // Keep account controls and the size preference on the handheld. Only
    // an explicit user action in a paired frame can switch the parent view.
    if (this.embedded) {
      $('workspace-views').hidden=$('workspace-about').hidden=false;
      $('workspace-views').querySelector('button').onclick=()=>$('screen').focus({preventScroll:true});
      $('open-studio').onclick=()=>this.host?.postMessage({type:'open-studio'});
      document.querySelector('.brand').onclick=e=>{e.preventDefault();$('screen').focus({preventScroll:true});};
    }
    if (this.embedded) window.parent.postMessage({type:'firebird-ready',protocol},location.origin);
    window.addEventListener('pagehide',()=>{ this.disconnect(); this.end('host'); });
    const observe=new MutationObserver(()=>{
      if (this.remote && ($('dialog').querySelector('input[type=password]') || this.emu.personal)) this.disconnect();
      this.status();
    });
    observe.observe($('dialog'),{attributes:true,attributeFilter:['open'],subtree:true,childList:true});
    observe.observe(document.body,{attributes:true,attributeFilter:['class']});
    observe.observe($('save-alert'),{attributes:true,attributeFilter:['hidden']});
  }
  preference(key) {
    const n=Number(this.prefs.get(key));
    return Number.isInteger(n)&&n>=60&&n<=180&&n%5===0?n:100;
  }
  get size() { return this.sizes[this.view]??100; }
  applySize() {
    const size=this.size;
    document.body.style.setProperty('--scale-factor',String(size/100));
    document.body.classList.toggle('magnified',size>100);
    const controls=document.querySelector('.scale-tools');
    controls.querySelector('input').value=String(size);
    controls.querySelector('.fit').textContent=size+'%';
    controls.querySelector('[data-size=smaller]').disabled=size<=60;
    controls.querySelector('[data-size=larger]').disabled=size>=180;
    const workspace=$('workspace');
    if (size<=100) workspace.scrollTop=workspace.scrollLeft=0;
    else workspace.scrollLeft=(workspace.scrollWidth-workspace.clientWidth)/2;
  }
  resize(percent) {
    if (this.view==='lcd')return;
    const next=Math.min(180,Math.max(60,Math.round(percent/5)*5));
    this.sizes[this.view]=next;
    const key=this.view==='desk'?'studio_size':'size';
    if (next===100)this.prefs.remove(key);
    else this.prefs.set(key,String(next),180);
    this.applySize();
    this.status();
    window.dispatchEvent(new Event('resize'));
  }
  resetSize() {
    this.prefs.remove('size');
    this.prefs.remove('studio_size');
    this.sizes={device:100,desk:100};
    this.applySize();
    this.status();
  }
  attach(peer,kind) {
    this.end(kind);
    const {port1:port,port2}=new MessageChannel();
    this[kind]=port;
    let outstanding=0,queue=Promise.resolve();
    port.onmessage=({data})=>{
      if (this[kind]!==port || !data || typeof data!=='object') return;
      if (data.type==='bye') return kind==='remote'?this.disconnect():this.end(kind);
      if (!Number.isSafeInteger(data.id)) return;
      if (outstanding>=32) return port.postMessage(response(data.id,false,'Finish the current keys first.'));
      outstanding++;
      queue=queue.then(async()=>{
        if (this[kind]!==port || !permittedPeer(peer)) return;
        const send=message=>{ if (this[kind]===port) port.postMessage(message); };
        try { send(await this.command(data,kind,send)); }
        catch { send(response(data.id,false,'Action unavailable. Check the calculator screen.')); }
      }).finally(()=>outstanding--);
    };
    peer.postMessage({type:'firebird-connected',protocol,kind},location.origin,[port2]);
    if (kind==='remote') {
      $('unlink').hidden=false;
      clearInterval(this.check);
      this.check=setInterval(()=>{ if (!permittedPeer(this.popup)) this.disconnect(); },900);
      notice('Controller connected.');
    }
    this.status();
  }
  status() {
    const info={type:'state',on:this.emu.on,personal:this.emu.personal,
      dialog:$('dialog').open,warning:!$('save-alert').hidden,view:this.view};
    this.host?.postMessage({...info,size:this.size});
    this.remote?.postMessage(info);
  }
  end(kind) {
    this[kind]?.postMessage({type:'bye'});
    this[kind]?.close();
    this[kind]=null;
  }
  open() {
    close();
    if (!this.emu.on || this.emu.personal) throw Error('Open the built-in calculator first.');
    if (location.origin==='null') throw Error('Pairing requires the hosted calculator.');
    if (this.popup && permittedPeer(this.popup)) return this.popup.focus();
    this.disconnect();
    this.popup=window.open('/firebird-calculator/#remote','_blank','popup,width=480,height=812');
    if (!this.popup) throw Error('Allow this site to open the controller window.');
    clearTimeout(this.wait);
    this.wait=setTimeout(()=>{
      if (this.popup && !this.remote) {
        this.disconnect();
        notice('No controller responded. Check your connection and try again.',true);
      }
    },15000);
  }
  disconnect() {
    clearTimeout(this.wait);
    clearInterval(this.check);
    this.end('remote');
    this.popup=null;
    $('unlink').hidden=true;
  }
  setView(view) {
    this.view=view;
    document.body.dataset.pane=view;
    if (view==='desk') layout(true);
    if (view==='lcd') layout(false);
    if (view==='device') this.initialLayout?.();
    this.applySize();
    $('workspace').scrollTop=0;
    this.status();
    window.dispatchEvent(new Event('resize'));
  }
  requestScreen(send) {
    const current=this.emu.calc;
    const form=dialog('Pin to Studio?',`<form>
      <p>Share this calculator screen with the open Studio workspace? It may show your calculations. Pictures stay in this tab until removed or reloaded.</p>
      <div class="row"><button type="button" data-action="cancel">Cancel</button><button type="submit" class="primary">Pin screen</button></div>
      </form>`,async()=>{
        if (current!==this.emu.calc || this.emu.personal || !this.emu.on) throw Error('The calculator changed. Try again.');
        const image=await screenImage(false);
        send({type:'screen',image});
        close();
        notice('Screen pinned to Studio.');
      });
    form.querySelector('button[type=button]').focus({preventScroll:true});
  }
  async command(data,kind,send) {
    const {type,id,key,ctrl,shift}=data, emu=this.emu;
    const fail=reason=>response(id,false,reason);
    const ok=response(id,true);
    if (kind==='host' && type==='view' && ['device','desk','lcd'].includes(data.view)) {
      this.setView(data.view);
      return ok;
    }
    if (kind==='host' && type==='size' && this.view==='desk' && Number.isFinite(data.percent)) {
      this.resize(data.percent);
      return ok;
    }
    if (!emu.on || emu.busy || emu.importing) return fail('The calculator is busy or powered off.');
    if ($('dialog').open) return fail('Finish the dialog on the calculator screen.');
    if (kind==='host' && type==='tool' && tools.has(data.tool)) {
      await emu.action(data.tool);
      return ok;
    }
    if (emu.personal) return fail('Use the built-in calculator for remote keys.');
    if (kind==='host' && type==='game' && [1,2].includes(data.title)) {
      await emu.calc.enqueue(()=>emu.calc.play(data.title));
      return emu.calc.sample ? ok : fail('Could not launch the game.');
    }
    if (kind==='host' && type==='example') {
      // Only known exercises can enter the Scratchpad. A template never
      // evaluates itself, runs a program, or replaces existing work.
      if (!allowedExample(data.text,data.graph))
        return fail('Unknown exercise. Open Programs again.');
      const calc=emu.calc;
      let blocked='';
      await calc.enqueue(()=>{
        const scratch=calc.work.documents[0];
        if (data.graph) {
          if (scratch.graph.functions.length>=99 && !scratch.graph.drafts.some((s,i)=>!s&&!scratch.graph.functions[i]))
            {blocked='Free a graph slot in Scratchpad first.';return;}
          calc.show('graph',0);
          calc.graphs.newFunction();
        } else {
          calc.show('calculate',0);
          if (scratch.input) {blocked='Finish the current Scratchpad entry, then select the example again.';return;}
        }
        calc.insert(data.text);
      });
      return blocked?fail(blocked):ok;
    }
    if (kind==='host' && type==='pin') {
      this.requestScreen(send);
      return ok;
    }
    if (type==='key' && validKey(key,ctrl===true)) {
      const button=[...document.querySelectorAll('#keypad [data-key]')].find(b=>b.dataset.key===key);
      if (button) {
        button.classList.add('pressed');
        setTimeout(()=>button.classList.remove('pressed'),120);
      }
      // Ctrl+C/X/V use only this calculator's in-memory selection. Remote
      // keys cannot invoke the browser clipboard or confirm a dialog.
      await emu.calc.padKey(key,ctrl===true,shift===true);
      return ok;
    }
    if (type==='insert'||type==='evaluate') {
      if (emu.calc.sample) return fail('Press Esc to close the game first.');
      if (!validFormula(data.text)) return fail('Unsupported input.');
      if (emu.calc.page==='home' && !emu.calc.popup) emu.calc.show('calculate',0);
      if (!['calculate','graph'].includes(emu.calc.page) || emu.calc.popup)
        return fail('Open a Calculate or Graphs entry first.');
      if (emu.calc.input.length+data.text.length-(emu.calc.anchor==null?0:emu.calc.selection.length)>240) return fail('Entry limit reached.');
      // Keep the formula and its Enter in this port's command queue.
      // Separate messages can interleave two quick submissions.
      await emu.calc.enqueue(()=>emu.calc.insert(data.text));
      if (type==='evaluate' && !$('dialog').open && !emu.calc.popup &&
          (emu.calc.page==='calculate'||(emu.calc.page==='graph'&&emu.calc.doc.graph.entry)))
        await emu.calc.padKey('Enter',ctrl===true,shift===true);
      return ok;
    }
    return fail('Unsupported input.');
  }
}
