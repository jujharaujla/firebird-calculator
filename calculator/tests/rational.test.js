import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exactValue, validRatio, numeric } from '../web/rational.js';
import { blankWorkspace, restore } from '../web/workspace.js';

test('Auto keeps reduced rational results and honors the order of arithmetic',()=>{
  for (const [expr,expected] of [
    ['1 / 2 + 1 / 3','5/6'],['2^3^2','512/1'],['2(3+4)','14/1'],['-2^2','-4/1'],
    ['(-2)^-3','-1/8'],['(1/2)/(3/4)','2/3'],['6/(-8)','-3/4'],['12%','3/25'],
    ['(9!/8!)/4','9/4'],['(1/3+1/6)^3','1/8'],['sqrt(4/9)','2/3'],
    ['cbrt(-27/125)','-3/5'],['nCr(7,2)/4','21/4'],['nPr(5,2)','20/1'],
    ['(9007199254740992+1)-9007199254740992','1/1'],['0/87','0/1'],
    ['int(-7/3)','-3/1'],['iPart(-7/3)','-2/1'],['fPart(-7/3)','-1/3'],['ceiling(-7/3)','-2/1'],
    ['mod(-7/3,2)','5/3'],['remain(-7/3,2)','-1/3'],['mod(5,-2)','-1/1'],['intDiv(5,-2)','-2/1'],
    ['remain(1/3,0)','1/3'],['mod(1/3,0)','1/3'],['lcm(-15,6)','30/1'],
    ['sumSeq(1/n,n,1,3)','11/6'],['∑(n,n,3,7)','25/1'],['prodSeq(n,n,5,2)','1/12'],
    ['sumSeq(sumSeq(i,i,1,i)+i,i,1,3)','16/1'],['sumSeq(n,n,5,2)','-7/1'],
  ]) assert.equal(exactValue(expr),expected,expr);
  assert.equal(exactValue('3a+ans',{a:'1/2'},'1/3'),'11/6');
  assert.equal(exactValue('sumSeq(i,i,1,i)+i',{i:'3/1'}),'9/1');
  assert.equal(exactValue('sumSeq(n,n,1,1.0)'),null);
  assert.equal(exactValue('nInt(x,x,0,1)'),null);
  assert.equal(exactValue('sumSeq(i,i,1,1000000000)'),null);
});

test('decimal inputs, unknown terms and unsafe expressions do not produce synthetic fractions',()=>{
  for (const expr of ['1.0/2','0.3333333333','2/0','pi/4','√(2)','1e5','x','2^^4','100!','2^1000',
    '((((1)','', '1'.repeat(300),'(1,2)','0^-1']) assert.equal(exactValue(expr),null,expr);
  assert.equal(exactValue('ans+1',{},null),null);
  assert.equal(exactValue('x',{x:'1/0'}),null);
  assert.equal(validRatio('<b>1/2</b>'),false);
  assert.equal(numeric('-7/2'),-3.5);
});

test('backups retain only exact values matching the numeric data',()=>{
  const raw=blankWorkspace(), doc=raw.documents[0];
  doc.vars={a:1/3,b:.5};
  doc.ratios={a:'1/3',b:'1/8'};
  doc.history=[{q:'1/2',v:.5,exact:'1/2'},{q:'2',v:2,exact:'9/0'}];
  const clean=restore(raw).documents[0];
  assert.deepEqual(clean.ratios,{a:'1/3'});
  assert.equal(clean.history[0].exact,'1/2');
  assert.equal(clean.history[1].exact,undefined);
});
