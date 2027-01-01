import {$} from './ui.js';
const keys={ArrowRight:1,ArrowDown:2,ArrowLeft:3,ArrowUp:4,'6':1,'2':2,'4':3,'8':4,
  Enter:5,Return:5,select:5,'5':5,' ':5,u:6,Backspace:6,r:7};
export const gameNames=['','Beam Grove','Number Hop'];

// The animation-free games run only on a key or tap. Inactive tabs cost no
// game loop, and guest code has no access to the user's calculator data.
export class Sample {
  constructor(title,request) {
    if (![1,2].includes(title)) throw Error('Choose an included program.');
    this.title=title;
    this.request=request;
    this.canvas=document.createElement('canvas');
    this.canvas.width=320;
    this.canvas.height=240;
    this.canvas.id='program-screen';
    this.canvas.role='img';
    this.canvas.title=gameNames[title]+' · Esc to return';
  }
  async update(key) {
    const data=await this.request(this.title,key);
    const {level,moves,won,rgba}=data,screen=this.canvas;
    this.won=won;
    screen.dataset.level=level;
    screen.dataset.moves=moves;
    screen.dataset.solved=String(won);
    const desc=gameNames[this.title]+', level '+level+' of 8. '+(won?'Level clear. Press Enter.':
      this.title===1?'Arrows select a mirror. Enter flips it.':'Collect the target sum. Press right or down. Left or up undoes a step.')+' Esc returns to the calculator.';
    screen.setAttribute('aria-label',desc);
    screen.getContext('2d',{alpha:false}).putImageData(new ImageData(rgba,320,240),0,0);
  }
  key(k) {
    const n=Object.hasOwn(keys,k)?keys[k]:keys[k.toLowerCase()];
    if (Number.isInteger(n)) return this.update(n);
  }
  tap(x,y) {
    const r=this.canvas.getBoundingClientRect();
    if(!r.width||!r.height)return;
    if(this.won)return this.update(5);
    const a=(x-r.x)*320/r.width,b=(y-r.y)*240/r.height;
    const [nx,ny,left,top,w,h]=this.title===1?[7,5,48,42,32,32]:[5,4,40,57,48,35];
    const i=Math.floor((a-left)/w),j=Math.floor((b-top)/h);
    if (i>=0&&j>=0&&i<nx&&j<ny)return this.update(100+j*nx+i);
  }
  render() {
    if (!this.canvas.isConnected) $('display').replaceChildren(this.canvas);
  }
}
