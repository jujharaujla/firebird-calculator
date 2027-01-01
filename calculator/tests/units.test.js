import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quantity,unitRows,validUnit} from '../web/units.js';
import {restore,blankWorkspace} from '../web/workspace.js';

test('scalar conversions use the quantity, dimension and affine origin',()=>{
  const close=(x,y)=>assert.ok(Math.abs(x-y)<=1e-10*Math.max(1,Math.abs(y)),x+' != '+y);
  for(const [s,v] of [['1_m▶_mm',1000],['32_°F▶_°C',0],['-40_°C▶_°F',-40],['12*_in->_ft',1],
    ['500.5_ml▶_l',.5005],['180_deg▶_rad',Math.PI],['1_lb▶_kg',.45359237],['1_hr▶_s',3600]]) {
    const {expr,convert}=quantity(s);
    close(convert(Number(expr)),v);
  }
  assert.equal(quantity('2+3'),null);
  assert.equal(quantity('2*(3+4)_cm▶_in').expr,'2*(3+4)');
  assert.equal(quantity('ans▶_cm',{unit:'_m'}).convert(5),500);
  assert.throws(()=>quantity('1_°C▶_m'),/Incompatible/);
  assert.throws(()=>quantity('-2_°K').convert(-2),/absolute zero/);
  assert.throws(()=>quantity('2_ft+3_yd'),/single value/);
  assert.throws(()=>quantity('1_unknown'),/known unit/);
  const units=unitRows().filter(r=>validUnit(r.token));
  for (const a of units) {
    const b=units.find(b=>a.category===b.category && a.token!==b.token);
    const from=quantity('1'+a.token+'▶'+b.token);
    const to=quantity('1'+b.token+'▶'+a.token);
    close(to.convert(from.convert(348.6)),348.6);
  }
});

test('workspace restores known unit suffixes only',()=>{
  const work=blankWorkspace();
  const history=[{q:'1_ft',v:1,unit:'_ft'},{q:'1',v:1,unit:'<img>'}];
  work.documents[0].history=history;
  assert.deepEqual(restore(work).documents[0].history,[history[0],{q:'1',v:1}]);
});
