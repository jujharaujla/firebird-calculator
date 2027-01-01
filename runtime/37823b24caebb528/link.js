const protocol='firebird-link-v1';
const paths=['/firebird-calculator/','/firebird-calculator/handheld/'];
function local(win,which) {
  try {
    return win && !win.closed && location.origin!=='null' &&
      win.location.origin===location.origin && (which===undefined?paths:[paths[which]]).includes(win.location.pathname.replace(/index\.html$/,''));
  } catch {return false;}
}

export function openLink({remote,change,feedback,capture,detach,openStudio}) {
  let frame=null,port,seq=0,state=null,timeout,peer,peerChannel,checking,remoteCheck;
  const requests=new Map();
  function finish(id,ok=false) {
    const item=requests.get(id);
    if (!item) return;
    clearTimeout(item.timer);
    requests.delete(id);
    item.resolve(ok);
  }
  function offline() {
    if (port) {port.postMessage({type:'bye'});port.close();}
    for (const id of requests.keys()) finish(id);
    clearTimeout(timeout);
    clearInterval(remoteCheck);
    disconnect();
    state=port=null;
    change(null);
  }
  function transmit(data) {
    if (!port) return Promise.resolve({ok:false,message:'Connect to the calculator first.'});
    const id=++seq;
    return new Promise(resolve=>{
      const timer=setTimeout(()=>finish(id,{ok:false,message:'No response. Check the calculator.'}),8000);
      requests.set(id,{resolve,timer});
      port.postMessage({...data,id});
    });
  }
  async function send(data) {
    const response=await transmit(data);
    if (response && !response.ok) feedback(response.message,state?.dialog?'dialog':'input');
    else if (response?.ok && ['key','insert','evaluate'].includes(data.type)) feedback('','input');
    return response?.ok===true;
  }
  function accept(port1) {
    clearTimeout(timeout);
    if (port) offline();
    port=port1;
    port.onmessage=({data})=>{
      if (!data || port!==port1) return;
      if (data.type==='state') {
        state=data;
        change(state);
        peerChannel?.postMessage({...state,dialog:!!state.dialog});
        if (state.personal && peer) disconnect();
      } else if (data.type==='open-studio' && !remote) openStudio();
      else if (data.type==='screen' && !remote && data.image instanceof Blob && data.image.type==='image/png') {
        capture(data.image);
      } else if (data.type==='bye') {
        offline();
        if (remote) feedback('Disconnected. Open a new keypad from the calculator.');
      } else if (data.type==='result') finish(data.id,data);
    };
    if (remote) remoteCheck=setInterval(()=>{if(!local(window.opener))offline();},1000);
  }
  function ready(other) {
    const message={protocol,type:'workspace-ready'};
    other.postMessage(message,location.origin);
  }
  function load() {
    if (remote || frame) return;
    frame=document.createElement('iframe');
    const url=new URL(location.href);
    const view=url.searchParams.get('view');
    const target=new URL('./handheld/?embed=firebird',url);
    if(['mac','handheld','firebird'].includes(view)) {
      target.searchParams.set('view',view);
      url.searchParams.delete('view');
      history.replaceState(null,'',url);
    }
    frame.src=target.href;
    frame.title='Firebird calculator';
    frame.allow='fullscreen';
    // The original calculator remains fully interactive without the optional bridge.
    timeout=setTimeout(()=>{
      if (!port) feedback('No controller link. Open Calculator to finish an update, then reload Firebird.');
    },12000);
    document.getElementById('viewport').append(frame);
    frame.addEventListener('load',()=>{
      document.getElementById('waiting').hidden=true;
      if (!port && local(frame.contentWindow,1)) ready(frame.contentWindow);
    });
  }
  function disconnect() {
    clearInterval(checking);
    peerChannel?.postMessage({type:'bye'});
    peerChannel?.close();peerChannel=null;
    peer=null;
    detach.textContent='Pop out ↗';
  }
  function detached(win) {
    const {port1,port2}=new MessageChannel();
    const popup=peer;
    peerChannel=port1;
    let count=0;
    port1.onmessage=async({data})=>{
      if (port1!==peerChannel || peer!==popup || !local(peer,0)) return;
      if (data.type==='bye') return disconnect();
      if (!Number.isSafeInteger(data.id)) return;
      const {key,ctrl,shift,type,text,id}=data;
      const allowed=type==='key'||type==='insert'||type==='evaluate';
      const denied={type:'result',ok:false,message:'Unavailable on this keypad.'};
      if (++count>32 || !allowed) {
        count--;port1.postMessage({...denied,id});return;
      }
      const result=await transmit({key,ctrl,shift,type,text});
      count--;
      if (port1===peerChannel) port1.postMessage({...(result||denied),id});
    };
    win.postMessage({type:'firebird-connected',protocol,kind:'remote'},location.origin,[port2]);
    if (state) port1.postMessage(state);
    detach.textContent='Disconnect';
  }
  window.addEventListener('message',event=>{
    const {source,data,ports}=event;
    if (event.origin!==location.origin || data?.protocol!==protocol || !local(source)) return;
    if (!remote && data.type==='workspace-ready' && peer && source===peer && !peerChannel &&
        local(peer,0) && peer.location.hash==='#remote') return detached(peer);
    if (remote ? source!==window.opener : source!==frame?.contentWindow || !local(source,1)) return;
    if (!remote && data.type==='firebird-ready') return ready(source);
    if (data.type==='firebird-connected' && ports.length===1 &&
        data.kind===(remote?'remote':'host')) accept(ports[0]);
  });
  detach.onclick=()=>{
    if (peer) return disconnect();
    if (!state?.on || state.personal) return feedback('Open the built-in calculator first.');
    peer=window.open('./#remote','_blank','popup,width=480,height=812');
    if (!peer) return feedback('Allow pop-up windows to detach the controller.');
    const end=Date.now()+15000;
    checking=setInterval(()=>{
      if (peer.closed || (peerChannel && !local(peer,0))) disconnect();
      else if (!peerChannel && Date.now()>end) {
        disconnect();
        feedback('No response from the keypad window.');
      }
    },900);
  };
  if (remote) {
    if (local(window.opener)) ready(window.opener);
    else feedback('Open the controller from Firebird Help or use the Browser tab.');
  }
  window.addEventListener('pagehide',offline);
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  function focus(){frame?.contentWindow?.focus();}
  return {load,send,disconnect,focus,get state(){return state;}};
}
