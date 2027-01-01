// Production transport for one manually selected CX II, configuration 1.
// Reference and attribution in NOTICE.txt. All routines are session-local.
// A session exposes device details, LCD readback and one manually chosen key.
// No file access, text injection or background polling.
import { acknowledge, decodeFrame, decodeScreen, encodeFrame, imageSize, packet, readInfo, unpack } from './wire.js';

const keys=new Map(Object.entries({
  Home:0x00fd,Esc:0x1b96,Tab:0x0995,Menu:0x0036,
  Up:0x0017,Down:0x0037,Left:0x0007,Right:0x0027,OK:0x00ad,Enter:0x0d10,
  '0':0x3050,'1':0x3173,'2':0x3253,'3':0x3333,'4':0x3472,'5':0x3552,
  '6':0x3632,'7':0x3771,'8':0x3851,'9':0x3931,'.':0x2e70,'+':0x2b11,
  '−':0x2d12,'×':0x2a13,'÷':0x2f14,'(':0x2855,')':0x2935,'^':0x5e93,
  del:0x0815,var:0x00af,book:0x0091,'=':0x3d75,'π':0x00a3,'θ':0x8806,'(−)':0xb130,
  EE:0x00a4,'eˣ':0x00ca,'10ˣ':0x00ec,'x²':0x0093,
  sin:0x0074,cos:0x0054,tan:0x0034,',':0x2ca0,space:0x2020,':':0x3a01,
  A:0x6166,B:0x6246,C:0x6326,D:0x6485,E:0x6565,F:0x6645,G:0x6725,
  H:0x6884,I:0x6964,J:0x6a44,K:0x6b24,L:0x6c83,M:0x6d63,N:0x6e43,
  O:0x6f23,P:0x7082,Q:0x7162,R:0x7242,S:0x7322,T:0x7481,U:0x7561,
  V:0x7641,W:0x7721,x:0x7880,Y:0x7960,Z:0x7a40,
}));
export const keyRows=[['Esc','Up','Home','Tab','Menu'],['Left','OK','Right','Down','Enter'],
  ['del','var','book','=','π'],['7','8','9','(',')'],['4','5','6','×','÷'],['1','2','3','+','−'],['0','.','x','^','A','B']];
export const extraRows=[['sin','cos','tan','x²','(−)'],['eˣ','10ˣ','EE','θ',','],
  [...'CDEFGH'],[...'IJKLMN'],[...'OPQRST'],[...'UVWYZ'],['space',':']];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const timeout=Symbol('timeout');
async function timed(promise,ms) {
  let timer;
  try {
    return await Promise.race([promise,new Promise(resolve=>{timer=setTimeout(()=>resolve(timeout),ms);})]);
  } finally { clearTimeout(timer); }
}
const failed=()=>Error('Handheld timed out. Close other USB apps, reconnect the cable and try again.');
const checkTransfer=result=>{
  if (result.status!=='ok') throw Error('USB transfer interrupted. Reconnect the handheld.');
};

export class WebPort {
  input=null;
  output=null;
  constructor(device) { this.device=device; }
  async start() {
    const d=this.device;
    if (d.vendorId!==0x451 || d.productId!==0xe022 || !d.opened)
      throw Error('Select a TI-Nspire CX II first.');
    if (d.configuration?.configurationValue!==1) await d.selectConfiguration(1);
    // Restart only the USB link to obtain a fresh NNSE handshake.
    await d.reset();
    if (d.configuration?.configurationValue!==1) await d.selectConfiguration(1);
    const iface=d.configuration.interfaces.find(i=>i.interfaceNumber===0);
    this.input=iface?.alternate.endpoints.find(e=>e.direction==='in'&&e.type==='bulk'&&e.endpointNumber!==3)?.endpointNumber;
    this.output=iface?.alternate.endpoints.find(e=>e.direction==='out'&&e.type==='bulk')?.endpointNumber;
    if (!this.input || !this.output) throw Error('No compatible TI-Nspire USB interface.');
    await d.claimInterface(0);
  }
  async read() {
    const result=await this.device.transferIn(this.input,4096);
    checkTransfer(result);
    const d=result.data;
    return new Uint8Array(d.buffer,d.byteOffset,d.byteLength);
  }
  async write(data) {
    // All permitted outgoing messages fit in one short transfer.
    if (data.length>62) throw Error('Unexpected USB request size.');
    const result=await this.device.transferOut(this.output,data);
    checkTransfer(result);
    if (result.bytesWritten!==data.length) throw Error('USB write was incomplete.');
  }
  async close() {
    if (this.device.opened) await this.device.close();
  }
}

export class Handheld {
  #seq=0;
  #sid=0x8000;
  #last=null;
  #queue=[];
  #read;
  #port;
  #ready=false;
  #active=false;
  #live=true;
  #started=false;
  #running=false;
  #keyWait=false;
  constructor(port) { this.#port=port; }
  #guard() {
    if (!this.#live) throw Error('Reconnect your handheld first.');
  }
  async #run(task) {
    this.#guard();
    if (this.#active) throw Error('Finish the previous USB action first.');
    this.#active=true;
    try {
      const value=await task();
      this.#guard();
      return value;
    } catch (error) {
      await this.close().catch(()=>{});
      throw error;
    } finally {this.#active=false;}
  }
  async close() {
    if (!this.#live) return;
    this.#live=false;
    this.#read?.catch(()=>{});
    await this.#port.close();
  }
  async #write(data) {
    this.#guard();
    if (await timed(this.#port.write(data),3000)===timeout) throw failed();
  }
  async #answer(service,body) {
    await this.#write(encodeFrame(service,this.#seq++ & 65535,body));
  }
  async #receive(ms) {
    this.#guard();
    // Keep the one outstanding transfer across an ACK retry. Starting a
    // second read here can divert the reply to an abandoned promise.
    this.#read??=this.#port.read();
    const bytes=await timed(this.#read,ms);
    this.#guard();
    if (bytes===timeout) return timeout;
    this.#read=null;
    const frame=decodeFrame(bytes);
    const {service,body,request,from,to,seq}=frame;
    if (to!==0xfe && to!==0xff || (from!==1 && from!==0xff)) return;
    if (service&128) return frame;
    if (request&1) {
      await this.#write(acknowledge(frame));
      if (this.#last===seq) return;
      this.#last=seq;
    }
    if (service===1) {
      if (this.#ready || body[0]!==0) throw Error('Calculator connection restarted. Please reconnect.');
      // Do not retain or forward the incoming device identifier.
      await this.#answer(1,[0x80]);await this.#answer(1,[0x80]);
    } else if (service===8 && body[0]===1) await this.#answer(8,[0x81,3]);
    else if (service===2 && body[0]===0) {
      const reply=new Uint8Array(17);
      reply[0]=0x80;
      new DataView(reply.buffer).setUint32(1,Math.floor(Date.now()/1000));
      await this.#answer(2,reply);
      this.#ready=true;
    } else if (service===4 && this.#ready) {
      const item=unpack(body);
      if (item.dst===this.#sid && this.#queue.length<4) this.#queue.push(item);
    }
  }
  async #send(src,dst,bytes,retry=true) {
    const seq=this.#seq++ & 65535;
    const data=packet(src,dst,bytes);
    for (let attempt=0;attempt<(retry?3:1);attempt++) {
      await this.#write(encodeFrame(4,seq,data,{request:attempt?9:1}));
      const limit=performance.now()+1500;
      for (let n=0;n<24 && performance.now()<limit;n++) {
        const frame=await this.#receive(limit-performance.now());
        if (frame===timeout) break;
        if (frame?.service===0x84 && frame.seq===seq && frame.to===0xfe && frame.from===1) return;
      }
    }
    throw failed();
  }
  async #next(service) {
    const limit=performance.now()+4500;
    for (let n=0;n<32 && performance.now()<limit;n++) {
      if (this.#queue.length) {
        const {src,dst,body}=this.#queue.shift();
        if (src===service && dst===this.#sid) return body;
      } else if (await this.#receive(limit-performance.now())===timeout) break;
    }
    throw failed();
  }
  async #finish(service) {
    await this.#send(0x40de,service,[this.#sid>>8,this.#sid&255]);
    this.#sid=this.#sid===65535?0x8000:this.#sid+1;
    this.#queue.length=0;
  }
  async connect() {
    if (this.#started) throw Error('Handheld already connected.');
    this.#started=true;
    return this.#run(async()=>{
      if (await timed(this.#port.start(),12000)===timeout) throw failed();
      for (let n=0;n<15&&!this.#ready;n++) {
        if (await this.#receive(4500)===timeout) throw failed();
      }
      if (!this.#ready) throw failed();
      await this.#send(0x4003,0x4003,[0x64,1,255,0]);
      await this.#send(this.#sid,0x4020,[1]);
      const info=readInfo(await this.#next(0x4020));
      await this.#finish(0x4020);
      this.#running=info.running && info.width===320 && info.height===240 && info.depth===16;
      return info;
    });
  }
  async capture() {
    if (!this.#running) throw Error('Open the normal CX II home screen before capture.');
    return this.#run(async()=>{
      await this.#send(this.#sid,0x4024,[0]);
      const size=imageSize(await this.#next(0x4024));
      const result=new Uint8Array(size);
      let offset=0;
      const deadline=performance.now()+15000;
      for (let i=0;offset<size && i<800 && performance.now()<deadline;i++) {
        const chunk=await this.#next(0x4024);
        if (chunk[0]!==2 || chunk.length<=1 || chunk.length-1>size-offset)
          throw Error('Incomplete handheld image.');
        result.set(chunk.subarray(1),offset);
        offset+=chunk.length-1;
      }
      if (offset!==size) throw Error('Handheld screen was incomplete.');
      await this.#finish(0x4024);
      return decodeScreen(result);
    });
  }
  async press(key) {
    if (!this.#running || !keys.has(key)) throw Error('Unsupported key or calculator mode.');
    if (this.#keyWait || this.#active) throw Error('Wait for the previous key before pressing another.');
    const code=keys.get(key);
    this.#keyWait=true;
    try {
      await this.#run(async()=>{
        const event=new Uint8Array(26);
        event.set([8,2,code>>8,0,code&255],4);
        await this.#send(this.#sid,0x4042,[1,0,0,0x80]);
        // Avoid duplicate presses. Never retry a key event, never queue
        // keystrokes, and leave the key service open for the device delay.
        try { await this.#send(this.#sid,0x4042,event,false); }
        finally { await sleep(500); }
        await this.#finish(0x4042);
      });
    } finally { this.#keyWait=false; }
  }
}
