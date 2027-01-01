import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validKey,validFormula,allowedExample} from '../web/controller.js';

test('a controller key is a single public calculator input',()=>{
  for (const value of ['7','^','x','pi','Return','ArrowLeft',' ','.','Enter','scratch','square']) assert.equal(validKey(value),true);
  for (const value of ['restore','erase','profile','constructor','2+2','toString','open-update','__proto__',1,[],{},null]) assert.equal(validKey(value),false);
  for (const value of ['Enter','t','Tab','ArrowLeft','ArrowUp','square','Shift','select','^','Escape','a','c','x','v','o','k','catalog']) assert.equal(validKey(value,true),true);
  for (const value of ['Home','capture','w','delete','.','Control','Shift+Home','open']) assert.equal(validKey(value,true),false);
});

test('controller formulas accept math notation with a bounded size and distinguish controlled lesson inputs',()=>{
  for(const q of ['det([[1,2][3,4]])','mean({1,3})','sin(30°)','piecewise(-x,x<0,x^2,x≥0)','3+4ⅈ'])assert.equal(validFormula(q),true,q);
  for(const q of ['  ','','0'.repeat(181),false,null,'1\n2','1;2','x\\y','Help → Save'])assert.equal(validFormula(q),false,String(q));
  assert.equal(allowedExample('piecewise(-x,x<0,x^2,x>=0)',true),true);
  assert.equal(allowedExample('linSolve({2x+y=1,x-y=0},{x,y})',false),true);
  assert.equal(allowedExample('linSolve({2x+y=1,x-y=0},{x,y})',true),false);
  assert.equal(allowedExample('DelVar x',false),false);
});
