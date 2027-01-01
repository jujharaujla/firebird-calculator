import test from 'node:test';
import assert from 'node:assert/strict';
import {newSystemId, systemKey, systemData, loadSystems, systemInfo, primary, nameSystem} from '../web/systems.js';
import {versions,versionList,ndlessVersions,releaseNumber,matchUpdate,families} from '../web/versions.js';

test('all archived CX II model/build pairs have unique matching records and four listed releases',async()=>{
  assert.equal(versionList.length,43);
  for(const key of ['sha256','id','info']) assert.equal(new Set(versionList.map(r=>r[key])).size,43);
  for(const ext of Object.keys(families)){
    const entries=versions(ext);
    assert.equal(entries[0].version,'6.4.0.74');
    assert.equal(entries.length,new Set(entries.map(e=>e.version)).size);
    assert.deepEqual(versions(ext,true).map(e=>e.version),ndlessVersions);
    for(const item of entries){
      const {version,size,sha256,id,info}=item;
      assert.equal(new URL(info).searchParams.get('id'),String(id));
      assert.ok(size>1000000 && size<64000000);
      assert.match(sha256,/^[0-9a-f]{64}$/);
      assert.equal(releaseNumber(version.replace(/(\d+)\.(\d)\.(\d)\./,'$1.$2$3.')),version);
    }
    const candidate={ext,version:'6.40.74',bytes:new Uint8Array([0,1])};
    assert.equal((await matchUpdate(candidate)).match,false);
    await assert.rejects(matchUpdate(candidate,entries[1]),/Select the/);
  }
  assert.equal((await matchUpdate({ext:'tco2',version:'9.00.88'})).match,null);
});
test('legacy images keep encryption names, additional systems are isolated and resume is scoped',async()=>{
  const id=newSystemId();
  const kit={product:464,size:138412032,date:1};
  assert.equal(systemKey(primary,'snapshot'),'snapshot');
  assert.match(systemKey(id,'flash'),/^systems:[a-f0-9]{24}:flash$/);
  for(const bad of [null,'bad','__proto__','guest:workspace','main:snapshot',[],{}])
    assert.throws(()=>systemKey(bad,'rom'));
  assert.throws(()=>systemKey(id,'workspace'));
  for (const name of ['A'.repeat(33),'invisible\u202e']) assert.throws(()=>nameSystem(name));
  assert.throws(()=>systemInfo({product:'invalid'}));
  const data={kit,...systemData(id,{kit:{...kit,name:'Class',version:'6.4.0.74',ndless:true}}),slot:id,startup:'ask'};
  const storage={systemIds:async()=>[id],get:async name=>data[name]};
  const result=await loadSystems(storage);
  assert.equal(result.kits.size,2);
  assert.equal(result.slot,id);
  assert.equal(result.kits.get(primary).ndless,false);
  assert.equal(result.kits.get(id).ndless,true);
  assert.equal(result.startup,'ask');
  delete data[systemKey(id,'kit')];data.startup=id;
  const clean=await loadSystems(storage);
  assert.equal(clean.slot,primary);
  assert.equal(clean.startup,'last');
});
