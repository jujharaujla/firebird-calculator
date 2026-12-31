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
  function copy(source,target) {
    const style = getComputedStyle(source);
    for (const prop of style) {
      if (!prop.startsWith('--') && !prop.includes('animation') && !prop.includes('transition') &&
          !prop.includes('transform-origin') && !prop.includes('perspective-origin')) {
        const value = style.getPropertyValue(prop);
        if (!value.includes('url(')) target.style.setProperty(prop,value);
      }
    }
    if (source.tagName === 'TEXTAREA') target.textContent = source.value;
    for (let i=0; i < source.children.length; i++) copy(source.children[i],target.children[i]);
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
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="720" viewBox="0 0 ${width} ${height}"><foreignObject width="100%" height="100%">${html}</foreignObject></svg>`;
    ctx.drawImage(await rasterize(svg),0,0);
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
  if (!blob) throw Error('Screenshot unavailable in this browser.');
  return blob;
}
export async function capture(personal) {
  download(await screenImage(personal),'Firebird-screen.png','image/png');
}
