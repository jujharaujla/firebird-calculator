// A direct 320 × 240 comparison for two screens, independent of browser
// zoom, device pixel ratio and the size of either thumbnail.
export function comparePixels(a,b) {
  if (a.length!==320*240*4 || b.length!==a.length) throw Error('Bad screen dimensions.');
  const diff=new Uint8ClampedArray(a.length);
  let changed=0;
  for (let i=0;i<a.length;i+=4) {
    const delta=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
    if (delta) changed++;
    diff[i]=delta?Math.min(255,64+delta*2):19;
    diff[i+1]=delta?Math.min(230,32+delta):23;
    diff[i+2]=delta?49:30;
    diff[i+3]=255;
  }
  return {diff,changed};
}

export async function importScreen(file) {
  const invalid=()=>Error('Choose a 4:3 LCD capture as a PNG up to 8 MiB.');
  if (!file || file.size<33 || file.size>8*1024*1024) throw invalid();
  const h=new DataView(await file.slice(0,24).arrayBuffer());
  if (h.getUint32(0)!==0x89504e47 || h.getUint32(4)!==0x0d0a1a0a ||
      h.getUint32(8)!==13 || h.getUint32(12)!==0x49484452) throw invalid();
  const w=h.getUint32(16),height=h.getUint32(20);
  if (w<320 || w>3840 || w*3!==height*4) throw invalid();
  const decoder=new Image(),url=URL.createObjectURL(new Blob([file],{type:'image/png'}));
  try {
    decoder.src=url;
    await decoder.decode();
    if (decoder.naturalWidth!==w || decoder.naturalHeight!==height) throw invalid();
    // Flatten animation and alpha. Strip metadata before pinning or saving.
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=height;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,w,height);
    ctx.drawImage(decoder,0,0);
    const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if (!image) throw invalid();
    return image;
  } catch { throw invalid(); }
  finally { URL.revokeObjectURL(url); }
}

export function comparison(rack,button,labels) {
  const controls=document.createElement('div'),bar=document.createElement('div');
  controls.className='compare';bar.className='compare-bar';
  const canvas=document.createElement('canvas');
  canvas.width=320;canvas.height=240;
  canvas.setAttribute('role','img');
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const slider=document.createElement('input'),caption=document.createElement('p');
  slider.type='range';slider.min='0';slider.max='320';slider.value='160';
  slider.setAttribute('aria-label','Divider between screens');
  let a,b,delta,current='Side by side';
  function sample(img) {
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,320,240);
    ctx.drawImage(img,0,0,320,240);
    return ctx.getImageData(0,0,320,240);
  }
  function render() {
    const split=current==='Wipe',side=current==='Side by side';
    for(const b of bar.children) b.setAttribute('aria-pressed',String(b.textContent===current));
    rack.hidden=!side;
    slider.hidden=!split;canvas.hidden=caption.hidden=side;
    if (side) return;
    if (split) {
      const x=Number(slider.value);
      ctx.putImageData(b,0,0);
      if (x) ctx.putImageData(a,0,0,0,0,x,240);
      if (x>0 && x<320) {ctx.fillStyle='#ff7b24';ctx.fillRect(x,0,1,240);}
      caption.textContent=labels[0]+' on the left · '+labels[1]+' on the right';
    } else {
      ctx.putImageData(new ImageData(delta.diff,320,240),0,0);
      caption.textContent=delta.changed.toLocaleString('en')+' of 76,800 pixels differ at 320 × 240. Color and font smoothing affect this count.';
    }
    canvas.setAttribute('aria-label',caption.textContent);
  }
  slider.oninput=render;
  for (const label of ['Side by side','Wipe','Difference']) {
    const b=button(label,()=>{current=label;render();});
    b.disabled=label!=='Side by side';
    bar.append(b);
  }
  controls.append(bar,canvas,slider,caption);
  render();
  const images=[...rack.querySelectorAll('img')];
  Promise.all(images.map(i=>i.decode())).then(()=>{
    if (!controls.isConnected) return;
    a=sample(images[0]);b=sample(images[1]);
    delta=comparePixels(a.data,b.data);
    for(const el of bar.children) el.disabled=false;
  }).catch(()=>{ caption.textContent='Could not compare these images.';caption.hidden=false; });
  return controls;
}
