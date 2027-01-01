// Run against a separate implementation of the calculator side of USB.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {decodeFrame,unpack} from '../../wire.js';
import {fileURLToPath} from 'node:url';

export function simulator(model) {
  const exe=fileURLToPath(new URL('./target/debug/firebird-handheld-sim'+(process.platform==='win32'?'.exe':''),import.meta.url));
  const processHandle=spawn(exe,[model],{stdio:['pipe','pipe','inherit']});
  const lines=createInterface({input:processHandle.stdout})[Symbol.asyncIterator]();
  async function ask(message) {
    processHandle.stdin.write(message+'\n');
    const {value,done}=await lines.next();
    if (done || String(value).startsWith('!')) throw Error('Simulation failed for '+message.slice(0,16)+' '+value);
    return value;
  }
  const sessions=[];
  let keyPressed=false;
  return {
    sessions,
    start:async()=>assert.equal(await ask('RESET'),'Ok(())'),
    read:async()=>Buffer.from(await ask('IN'),'hex'),
    write:async bytes=>{
      const frame=decodeFrame(bytes);
      if (frame.service===4) {
        const {src,dst,body}=unpack(frame.body);
        assert.ok([0x4003,0x4020,0x4024,0x4042].includes(dst),'Unexpected service '+dst);
        sessions.push(dst);
        if (keyPressed && src===0x40de) { await ask('WAIT');keyPressed=false; }
        if (dst===0x4042 && body.length===26) keyPressed=true;
      }
      assert.equal(await ask('OUT '+Buffer.from(bytes).toString('hex')),'Ok(())');
    },
    keys:()=>ask('KEYS'),
    screen:async()=>Buffer.from(await ask('RGB'),'hex'),
    close:async()=>processHandle.stdin.end(),
  };
}
