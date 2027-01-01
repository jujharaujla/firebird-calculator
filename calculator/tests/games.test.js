import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {boot} from '../web/engine.js';

const {game,calculate}=await boot({rom:await readFile(new URL('../web/runtime/calculator.bin',import.meta.url))});
const right=1,down=2,enter=5,undo=6,reset=7,start=8;
test('both samples run as ARM code and yield an opaque 320 × 240 display without disrupting math',()=>{
  for(const n of [1,2]) {
    const a=game(n,start);
    assert.deepEqual([a.level,a.moves,a.won],[1,0,false]);
    assert.equal(a.rgba.byteLength,320*240*4);
    assert.ok(a.rgba.every((v,i)=>i%4!==3||v===255));
    assert.ok(new Set(new Uint32Array(a.rgba.buffer)).size>=8);
    assert.deepEqual(calculate('1/2 + 1/3'),[1/2+1/3]);
    assert.deepEqual(game(n,0),a);
    game(n,n===1?enter:right);
    assert.deepEqual(game(n,reset),a);
  }
  for (const pair of [[3,0],[1,50],[0,8],[1,-2],[1,135],[1,1.2]])assert.throws(()=>game(...pair));
  assert.deepEqual(calculate('2^3^2'),[512]);
});
test('the reflected ray solves all eight levels, next wraps and touch flips only mirrors',()=>{
  let f=game(1,start);
  assert.equal(game(1,100).moves,0);
  assert.equal(game(1,122).won,true);
  f=game(1,reset);
  const solutions=[1,6,11,26,51,150,93,186];
  for(let i=0;i<8;i++) {
    assert.equal(f.level,i+1);
    assert.equal(f.won,false,'Level should start unsolved '+f.level);
    for(let mask=solutions[i];mask&&!f.won;mask>>=1) {
      if(mask&1)f=game(1,enter);
      if (!f.won)game(1,right);
    }
    assert.equal(f.won,true,'Mirror path '+f.level);
    f=game(1,enter);
  }
  assert.equal(f.level,1);
});
test('every sum puzzle has a playable route and undo always removes the last tile',()=>{
  let f=game(2,start);
  assert.equal(game(2,101).moves,1);
  assert.deepEqual(game(2,undo),f);
  for(let i=0;i<8;i++) {
    assert.equal(f.level,i+1);
    assert.equal(f.won,false);
    let seed=932194+i*317;
    const next=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>12)%n;
    for(let j=0;j<20;j++)next(1);
    let pos=0;
    while(pos<19) {
      const key=pos%5===4?down:pos>=15?right:next(2)?down:right;
      f=game(2,key);pos+=key===down?5:1;
    }
    assert.equal(f.moves,7);
    assert.equal(f.won,true);
    f=game(2,enter);
  }
  assert.equal(f.level,1);
});
