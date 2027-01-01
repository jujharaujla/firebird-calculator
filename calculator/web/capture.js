import { $, download } from './ui.js';

function rasterize(svg) {
  return new Promise((resolve,reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(Error('Could not render this screen in your browser.'));
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}
function cloneScreen(root) {
  const result = root.cloneNode(true);
  function paint(style,target) {
    for (const prop of style) {
      if (prop!=='content' && !prop.startsWith('--') && !prop.includes('animation') && !prop.includes('transition') &&
          !prop.includes('transform-origin') && !prop.includes('perspective-origin')) {
        const value = style.getPropertyValue(prop);
        if (!value.includes('url(')) target.style.setProperty(prop,value);
      }
    }
  }
  // A DOM clone loses pseudo-elements. Preserve the LCD's decimal points,
  // matrix brackets, trace annotation and status symbols in saved PNGs.
  function ink(source,target,side,text='') {
    const style=getComputedStyle(source,'::'+side);
    if (style.content==='none'||style.content==='normal'||style.display==='none') return;
    const mark=document.createElement('span');
    paint(style,mark);
    mark.textContent=text;
    if (side==='before') target.prepend(mark);
    else target.append(mark);
  }
  function copy(source,target) {
    paint(getComputedStyle(source),target);
    if (source.tagName === 'TEXTAREA') target.textContent = source.value;
    // A resolved flex auto-margin is a pixel value. The slightest rounding
    // error in the SVG can wrap the answer onto the next history row.
    if (source.matches('.history > :is(output,span)')) {
      // Browser scrollbars are drawn differently in a foreignObject.
      // A rounded line box can add a scroll track over a superscript.
      // Keep the crop only for rows that actually scroll on the LCD.
      target.style.overflow=source.scrollWidth>source.clientWidth+1?'hidden':'visible';
    }
    if (source.matches('.history > output')) {
      target.style.marginLeft='auto';
      target.style.marginInlineStart='auto';
    }
    for (let i=0; i < source.children.length; i++) copy(source.children[i],target.children[i]);
    if (source.matches('.battery,.math-matrix')) ink(source,target,'before');
    if (source.matches('.lcd-error')) ink(source,target,'before','!');
    if (source.matches('#trace[data-feature]')) ink(source,target,'before',source.dataset.feature);
    if (source.matches('.function-table .integer')) ink(source,target,'after','.');
    if (source.matches('.math-matrix,.lcd-tabs .arrow')) ink(source,target,'after');
    if (source.scrollTop || source.scrollLeft) {
      for (const child of target.children) {
        child.style.transform = `translate(${-source.scrollLeft}px,${-source.scrollTop}px)`;
      }
    }
  }
  copy(root,result);
  return result;
}

export async function screenImage(personal) {
  const canvas = document.createElement('canvas');
  canvas.width = personal ? 320 : 960;
  canvas.height = personal ? 240 : 720;
  const ctx = canvas.getContext('2d');
  if (!personal && $('program-screen')) {
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage($('program-screen'),0,0,canvas.width,canvas.height);
  } else if (personal) ctx.drawImage($('lcd'),0,0);
  else {
    const display = $('display');
    const { width, height } = display.getBoundingClientRect();
    const copy = cloneScreen(display);
    const html = new XMLSerializer().serializeToString(copy);
    // Scale the whole image on the canvas. WebKit can lose absolute
    // children and ignore a viewBox transform on an SVG foreignObject.
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="${width}" height="${height}">${html}</foreignObject></svg>`;
    ctx.drawImage(await rasterize(svg),0,0,canvas.width,canvas.height);
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
  if (!blob) throw Error('Screenshot unavailable in this browser.');
  return blob;
}
export async function capture(personal) {
  download(await screenImage(personal),'Firebird-screen.png','image/png');
}
