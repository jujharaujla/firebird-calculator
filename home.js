import {icon} from './ui.js';

const tiles = [
  ['calculate','Calculator','#5f707f','<path d="M8 11h8m-4-4v8m8-4h8M8 21l7 7m0-7-7 7m12-3.5h8m-4-3.7v.1m0 7.2v.1"/>'],
  ['graph','Graphs','#337ac4','<path d="M6 20h24M13 6v24" opacity=".82" stroke-width="1.4"/><path d="M5 28C13 26 17 6 23 9Q27 10 30 25"/>'],
  ['geometry','Geometry','#3189bc','<path d="m6 26 15-19 9 21z"/><circle cx="21" cy="7" r="2" fill="white"/><path d="m11 20 5 2-3 5" stroke-width="1.4"/>'],
  ['table','Lists & Spreadsheet','#218c87','<path d="M6 7h24v22H6zM6 14h24M6 21h24M14 7v22M22 7v22" stroke-width="1.6"/><path d="M6 7h8v7H6z" fill="white"/>'],
  ['stats','Data & Statistics','#b44385','<path d="M6 6v23h24" stroke-width="1.6"/><path d="M11 24v-5m7 5V9m7 15V14" stroke-width="4"/>'],
  ['notes','Notes','#d8892b','<path d="M8 6h15l5 5v19H8zM22 6v6h6M13 15h8m-8 5h11m-11 5h8" stroke-width="1.7"/>'],
  ['science','Unit conversion','#5a993c','<path d="M13 6h10M15 6v9L7 27q-1 3 3 3h16q4 0 3-3l-8-12V6M12 21h12"/><circle cx="16" cy="25" r="1"/>']
];

export const actions = ['calculate','graph','new','browse','recent','current','settings',...tiles.map(([action])=>action)];

function option(index, shortcut, name, selected) {
  return `<button data-home="${index}" class="${selected === index ? 'highlight' : ''}"><b>${shortcut}</b> ${name}</button>`;
}

export function home(selected = 0) {
  return `<div class="desktop">
    <div class="lcd-bar">${icon('home')}<span>Home</span><i class="battery"></i></div>
    <div class="home-menu">
      <div><h2>Scratchpad</h2>${option(0,'A','Calculate',selected)}${option(1,'B','Graph',selected)}</div>
      <div><h2>Documents</h2>
        ${['New','Browse','Recent…','Current','Settings…'].map((label,i) => option(2+i,i+1,label,selected)).join('')}
      </div>
    </div>
    <div class="app-strip">${tiles.map(([,title,color,shape],i) =>
      `<button class="app-tile ${selected === i+7 ? 'highlight':''}" style="--tile:${color}" data-home="${i+7}" title="${title}" aria-label="${title}"><svg aria-hidden="true" viewBox="0 0 36 36" fill="none" stroke="white" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2">${shape}</svg></button>`).join('')}</div>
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
