import {icon} from './ui.js';
import {personalIcon,glyph,battery} from './artwork.js';

// Each square is 34 pixels on a 320 × 240 display. The same symbols
// appear beside applications in Insert and on a new page.
const tiles = [
  ['calculate','Calculator','#85869c','<path d="m8 9 5 5m0-5-5 5m13 0h7M7 24h7m-3.5-3.5v7m10-3.5h8"/><circle cx="24.5" cy="9.5" r="1.3" stroke="none" fill="white"/><circle cx="24.5" cy="18" r="1.3" stroke="none" fill="white"/>'],
  ['graph','Graphs','#5fb3e5','<path d="M4 17.5h28M17.5 5v26" stroke="#25415c" stroke-width=".9"/><path d="M11 8Q12 25 17.5 25T24 8"/>'],
  ['geometry','Geometry','#2765b5','<path d="M6 28V7L30 28Z" stroke-linejoin="miter"/><path d="M6 23h5v5" stroke-width="1.4"/>'],
  ['sheet','Lists & Spreadsheet','#00a69b','<path d="M6 6h24v24H6zM6 12h24M6 18h24M6 24h24M14 6v24M22 6v24" stroke-width="1.6"/>'],
  ['stats','Data & Statistics','#c54c99','<path d="M9 29V17m9 12V6m9 23V10" stroke-width="4.5"/>'],
  ['notes','Notes','#ffa83b','<path d="M8 7h20v22H8z"/><path d="M11 11h14M11 15h14M11 19h14M11 23h10" stroke-width="1.45"/>'],
  ['data','Data Collection','#99c620','<path d="M13 8h10M14 8v7L9 26q-1 2 2 2h14q3 0 2-2l-5-11V8M14 18h8" stroke-width="1.8"/><path d="M15 21h6m-4.5 3h3" stroke-width="1.4"/>'],
  ['widget','Widget','#745799','<path d="M6 6h24v24H6zM6 13h24M12 19h4v5h-4zM21 19h4v5h-4z"/>'],
  ['program','Program Editor','#ee5961','<path d="M7 8h5v7H7zM17 8v7m5-7h5v7h-5zM9 21v7m6-7h5v7h-5zm11 0v7"/>'],
];
export const actions = ['calculate','graph','new','browse','recent','current','settings-menu',...tiles.slice(0,7).map(([action])=>action)];

export function appIcon(i,large=false) {
  const src=personalIcon(i,large);
  if (src) return `<img class="app-icon" src="${src}" alt="" draggable="false">`;
  const [, ,color,shape]=tiles[i];
  return `<svg class="app-icon" aria-hidden="true" viewBox="0 0 36 36" fill="none" stroke="white" stroke-width="2">
    <rect width="36" height="36" rx="4.5" fill="${color}" stroke="none"/>${shape}</svg>`;
}

function option(index, shortcut, name, selected) {
  return `<button data-home="${index}" class="${selected === index ? 'highlight' : ''}"><b>${shortcut}</b> ${name}</button>`;
}

export function home(selected = 0) {
  return `<div class="desktop">
    <div class="lcd-bar" aria-label="Home">${glyph('home',icon('home'))}<button data-action="open-update">Update ready</button><button class="power-menu" data-action="settings-menu" aria-label="Settings and Status" title="Simulated battery · Settings and Status">${battery()}</button></div>
    <div class="home-menu">
      <div><h2>Scratchpad</h2>${option(0,'A','Calculate',selected)}${option(1,'B','Graph',selected)}</div>
      <div><h2>Documents</h2>
        ${['New','Browse','Recent…','Current','Settings…'].map((label,i) => option(2+i,i+1,label,selected)).join('')}
      </div>
    </div>
    <div class="app-strip">${tiles.slice(0,7).map(([,title],i) =>
      `<button class="app-tile ${selected === i+7 ? 'highlight':''}" data-home="${i+7}" title="${title}" aria-label="${title}">${appIcon(i,true)}</button>`).join('')}</div>
  </div>`;
}

export function navigate(i,k) {
  if (k === 'Tab') return (i+1)%actions.length;
  if (i >= 7) {
    if (k === 'ArrowUp') return i <= 9 ? 1 : 6;
    if (k === 'ArrowDown') return i <= 9 ? 0 : 2;
    if (k === 'ArrowRight') return i === 13 ? 7 : i+1;
    if (k === 'ArrowLeft') return i === 7 ? 13 : i-1;
  }
  if (k === 'ArrowRight') return i < 2 ? i+2 : Math.min(1,i-2);
  if (k === 'ArrowLeft') return i < 2 ? i+2 : Math.min(1,i-2);
  if (k === 'ArrowUp') return i === 0 ? 7 : i === 2 ? 11 : i-1;
  if (k === 'ArrowDown') return i === 1 ? 7 : i === 6 ? 11 : i+1;
  return i;
}
