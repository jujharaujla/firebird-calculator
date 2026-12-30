// The optional Pyro companion lives under a sibling path on this origin.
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
  'i','t','g','m','z','n','s','4','6','/','square','neg','template','var','scratch','doc','exp','ten']);
const tools=new Set(['save','capture','settings','documents','help','profile','storage','shortcuts','mac-display','firmware','device-settings']);
export function validKey(key,control=false) {
  if (typeof key!=='string' || key.length>12) return false;
  if (control) return ctrlKeys.has(key);
  return publicKeys.has(key) || /^[a-z0-9 +*/().,=\-:^_!?<>]$/i.test(key);
}
export function permittedPeer(peer) {
  try {
    if (peer===window || !peer || peer.closed || location.origin==='null') return false;
    const url=new URL(peer.location.href);
    return url.origin===location.origin && /^\/pyro-terminal\/(index\.html)?$/.test(url.pathname);
  } catch { return false; }
}
const response=(id,ok,message='')=>({type:'result',id,ok,message});
export class Controller {
  host=null;
  remote=null;
  popup=null;
  view='device';
  constructor(emu) {
    this.emu=emu;
    this.embedded=new URLSearchParams(location.search).get('embed')==='pyro' && permittedPeer(window.parent);
    if (!['http:','https:'].includes(location.protocol)) return;
    window.addEventListener('message',e=>{
      if (e.origin!==location.origin || e.data?.type!=='pyro-ready' || e.data?.protocol!==protocol || !permittedPeer(e.source)) return;
      if (this.embedded && e.source===window.parent) this.attach(e.source,'host');
      else if (e.source===this.popup && new URL(e.source.location.href).hash==='#remote') this.attach(e.source,'remote');
    });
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
    this.host?.postMessage(info);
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
    this.popup=window.open('/pyro-terminal/#remote','_blank','popup,width=480,height=812');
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
    this.status();
    window.dispatchEvent(new Event('resize'));
  }
  requestScreen(send) {
    const current=this.emu.calc;
    const form=dialog('Pin to Studio?',`<form>
      <p>Share this calculator screen with the open Pyro workspace? It may show your calculations. Pictures stay in this tab until removed or reloaded.</p>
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
    if (!emu.on || emu.busy || emu.importing) return fail('The calculator is busy or powered off.');
    if ($('dialog').open) return fail('Finish the dialog on the calculator screen.');
    if (kind==='host' && type==='tool' && tools.has(data.tool)) {
      await emu.action(data.tool);
      return ok;
    }
    if (emu.personal) return fail('Use the built-in calculator for remote keys.');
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
      await emu.calc.key(key,ctrl===true,shift===true);
      return ok;
    }
    if (type==='insert' && typeof data.text==='string' && /^[A-Za-z0-9_,.:=()+*/^!<>\- ]{1,180}$/.test(data.text)) {
      if (emu.calc.page==='home' && !emu.calc.popup) emu.calc.show('calculate',0);
      if (!['calculate','graph'].includes(emu.calc.page) || emu.calc.popup)
        return fail('Open a Calculate or Graphs entry first.');
      await emu.calc.enqueue(()=>emu.calc.insert(data.text));
      return ok;
    }
    return fail('Unsupported input.');
  }
}
