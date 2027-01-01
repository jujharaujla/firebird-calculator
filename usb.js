import {Handheld,WebPort,keyRows,extraRows} from './handheld.js';

// n-link and libnspire distinguish the two USB product IDs. Open only
// a manually selected device. The classic family gets a connection check.
export const filters=[{vendorId:0x0451,productId:0xe022},{vendorId:0x0451,productId:0xe012}];
export const supported=d=>filters.some(f=>d.vendorId===f.vendorId && d.productId===f.productId);

export function usbController(usb=navigator.usb,pin=()=>{}) {
  const $=id=>document.getElementById(id);
  const connect=$('connect'),disconnect=$('disconnect'),status=$('usb-status');
  const controls=$('real-pad'),enable=$('enable-keys'),canvas=$('real-screen');
  let device=null,attempt=0,session=null,busy=false;
  const ctx=canvas.getContext('2d');
  function keysOff() {
    enable.checked=false;
    $('manual').hidden=true;
    $('more-real-keys').open=false;
    $('refresh-screen').checked=false;
  }
  function emptyPanel() {
    keysOff();
    ctx.clearRect(0,0,320,240);
    $('device-details').textContent='';
    $('usb-picture').hidden=$('usb-live').hidden=true;
    $('usb-time').textContent='';
    $('usb-save').disabled=true;
    $('physical').classList.remove('started');
    $('usb-consent').hidden=false;
  }
  function processing(flag) {
    busy=flag;
    enable.disabled=flag;
    $('usb-screen').disabled=$('usb-start').disabled=$('usb-pin').disabled=flag;
    $('manual').querySelectorAll('button').forEach(b=>{b.disabled=flag;});
  }
  function render(message) {
    status.textContent=message;
    connect.hidden=!!device;
    disconnect.hidden=!device;
    $('device-panel').hidden=device?.productId!==0xe022;
    $('usb-note').hidden=!$('device-panel').hidden;
    $('usb-how').hidden=!!device;
    $('physical').classList.toggle('selected',!!device);
    connect.disabled=!usb || window.top!==window;
  }
  if (!usb || window.top!==window) {
    connect.disabled=true;
    render('WebUSB is unavailable here. Use Chrome or Edge on a computer over HTTPS.');
    return {release(){}};
  }
  render('No handheld connected.');
  async function release(message='No handheld connected.') {
    const id=++attempt;
    const previous=device,old=session;
    device=session=null;
    processing(false);
    emptyPanel();
    render(message);
    connect.disabled=true;
    try {
      if (old) await old.close();
      else if (previous?.opened) await previous.close();
    } catch {
      if (attempt===id) render('Connection ended. Unplug the cable if the device is still busy.');
    } finally { if (attempt===id) connect.disabled=false; }
  }
  usb.addEventListener('disconnect',event=>{
    if (event.device===device) release('Handheld unplugged. Connect again to continue.');
  });
  connect.onclick=async()=>{
    const token=++attempt;
    connect.disabled=true;
    let chosen;
    try {
      chosen=await usb.requestDevice({filters});
      if (token!==attempt) return;
      if (!supported(chosen)) return render('Choose a compatible TI-Nspire handheld.');
      await chosen.open();
      if (token!==attempt) { await chosen.close();return; }
      device=chosen;
      const family=device.productId===0xe022?'TI-Nspire CX II family':'TI-Nspire / CX family';
      render(family+' connected · USB '+device.usbVersionMajor+'.'+device.usbVersionMinor+
        ' · '+device.configurations.length+' configuration'+(device.configurations.length===1?'':'s'));
    } catch(e) {
      if (chosen?.opened) await chosen.close().catch(()=>{});
      if (token!==attempt) return;
      device=null;
      render(e.name==='NotFoundError'?'No handheld selected.':e.name==='SecurityError'?
        'Browser denied access. Check USB permissions.':'Could not open the handheld. Close other USB apps and try again.');
    } finally {
      if (token===attempt) connect.disabled=false;
    }
  };
  async function action(start,run) {
    if (busy || !session) return;
    const current=session;
    processing(true);
    render(start);
    try {
      const finish=await run(current);
      if (current===session) finish();
    } catch {
      if (current===session) await release('Could not finish the USB action. Check the handheld, reconnect the cable and try again.');
    } finally { if (current===session) processing(false); }
  }
  $('usb-start').onclick=event=>{
    if (!event.isTrusted || busy || session || device?.productId!==0xe022) return;
    session=new Handheld(new WebPort(device));
    action('Starting a CX II session…',async current=>{
      const info=await current.connect();
      return ()=>{
        $('usb-consent').hidden=true;
        if (!info.running || info.depth!==16 || info.width!==320 || info.height!==240) {
          render('This mode is unsupported. Disconnect and start the normal CX II operating system.');
          return;
        }
        $('usb-live').hidden=false;
        $('physical').classList.add('started');
        const mib=n=>(n/1048576).toFixed(1);
        $('device-details').textContent='OS '+info.os+' · '+info.width+' × '+info.height+
          '\nBoot1 '+info.boot1+' · Boot2 '+info.boot2+'\n'+mib(info.free)+' of '+mib(info.total)+' MiB available';
        render('CX II connected · Keys off');
      };
    });
  };
  function draw(bytes) {
    ctx.putImageData(new ImageData(bytes,320,240),0,0);
    $('usb-save').disabled=false;
    $('usb-picture').hidden=false;
    $('usb-time').textContent='Last capture '+new Date().toLocaleTimeString();
  }
  $('usb-screen').onclick=event=>{
    if (!event.isTrusted) return;
    action('Reading calculator screen…',async current=>{
      const bytes=await current.capture();
      return ()=>{
        draw(bytes);
        render('CX II connected · Screen captured');
      };
    });
  };
  $('usb-pin').onclick=event=>{
    const link=session;
    if (!event.isTrusted || !link || busy || $('usb-picture').hidden) return;
    canvas.toBlob(image=>{ if (image && link===session) pin(image); },'image/png');
  };
  $('usb-save').onclick=()=>{
    if (!session || $('usb-picture').hidden) return;
    const a=document.createElement('a');
    a.href=canvas.toDataURL('image/png');a.download='CX-II-screen.png';a.click();
  };
  for (const row of [...keyRows,...extraRows]) {
    const holder=document.createElement('div');
    for (const k of row) {
      const b=document.createElement('button');
      b.textContent=({Up:'↑',Down:'↓',Left:'←',Right:'→'})[k]||k;
      b.type='button';
      b.setAttribute('aria-label','Send '+k+' to handheld');
      b.onkeydown=e=>{ if (e.repeat) e.preventDefault(); };
      b.onclick=e=>{
        if (!e.isTrusted || !enable.checked || $('manual').hidden || document.hidden ||
            document.body.dataset.page!=='usb' || busy || !session) return;
        b.blur();
        action('Pressing '+k+'…',async current=>{
          await current.press(k);
          const bytes=await (enable.checked && $('refresh-screen').checked && session===current && !document.hidden?current.capture():null);
          return ()=>{
            if (bytes) draw(bytes);
            else if (!$('usb-picture').hidden) $('usb-time').textContent='Earlier capture · Choose Capture LCD for a fresh view.';
            render('CX II connected · '+k+' sent');
          };
        });
      };
      holder.append(b);
    }
    (extraRows.includes(row)?$('real-extra'):controls).append(holder);
  }
  enable.onchange=event=>{
    if (!event.isTrusted || !session) return keysOff();
    $('manual').hidden=!enable.checked;
    $('refresh-screen').checked=false;
    render(enable.checked?'Real handheld keys enabled':'CX II connected · Keys off');
  };
  disconnect.onclick=()=>release();
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && session && enable.checked) {
      keysOff();
      render('CX II connected · Keys off');
    }
  });
  addEventListener('pagehide',()=>release());
  return {release};
}
