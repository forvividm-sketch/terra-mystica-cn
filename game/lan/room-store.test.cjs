'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {fork}=require('node:child_process'),{once}=require('node:events');
const {openStore}=require('./room-store.cjs');
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tm-room-store-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return path.join(dir,'saves','room.json');
}
test('fresh store, independent reads, atomic replacement, clean reopen and closed handles',t=>{
  const file=fixture(t),s=openStore(file);
  assert.equal(s.read(),null);
  const next={revision:31,notes:['冻结前的真人回应']};
  s.write({revision:1});s.write(next);next.revision=0;
  const record=s.read();assert.equal(record.revision,31);record.notes.length=0;
  assert.deepEqual(s.read(),{revision:31,notes:['冻结前的真人回应']});
  assert.throws(()=>openStore(file),/占用/);s.close();s.close();
  assert.throws(()=>s.write({}),/关闭/);assert.throws(()=>s.read(),/关闭/);
  const other=openStore(file);try{assert.equal(other.read().revision,31);}finally{other.close();}
});
test('detects changed payload, malformed records, unknown versions and subsequent file replacement without overwriting',t=>{
  const file=fixture(t),s=openStore(file);
  s.write({revision:7});s.close();
  const original=fs.readFileSync(file,'utf8'),record=JSON.parse(original);
  for(const raw of ['{',JSON.stringify({...record,version:900}),JSON.stringify({...record,payload:{revision:8}})]){
    fs.writeFileSync(file,raw);
    assert.throws(()=>{const a=openStore(file);try{a.read();}finally{a.close();}},/存档/);
    assert.equal(fs.readFileSync(file,'utf8'),raw);
  }
  fs.writeFileSync(file,original);const a=openStore(file);
  try{fs.writeFileSync(file,'external edit');assert.throws(()=>a.write({revision:8}),/存档/);assert.equal(fs.readFileSync(file,'utf8'),'external edit');}finally{a.close();}
});
test('refuses oversized and unserializable checkpoints without changing the last commit',t=>{
  const file=fixture(t),s=openStore(file);
  try{
    s.write({revision:3});const before=fs.readFileSync(file);
    assert.throws(()=>s.write({large:'X'.repeat(9*1024*1024)}),/存档/);
    const cyclic={};cyclic.self=cyclic;assert.throws(()=>s.write(cyclic));
    assert.deepEqual(fs.readFileSync(file),before);
  }finally{s.close();}
  fs.truncateSync(file,10*1024*1024);
  assert.throws(()=>{const a=openStore(file);try{a.read();}finally{a.close();}},/存档/);
});
test('failed temp-file flush or rename keeps the confirmed snapshot and permits a later retry',t=>{
  const file=fixture(t),s=openStore(file);
  try{
    s.write({revision:6});const before=fs.readFileSync(file);
    for(const operation of ['fsyncSync','renameSync']){
      const mock=t.mock.method(fs,operation,()=>{throw Object.assign(Error('write failed'),{code:'EIO'});});
      try{assert.throws(()=>s.write({revision:7}),/write failed/);}finally{mock.mock.restore();}
      assert.deepEqual(fs.readFileSync(file),before);assert.equal(s.read().revision,6);
      assert.ok(fs.readdirSync(path.dirname(file)).every(name=>!name.endsWith('.tmp')));
    }
    s.write({revision:7});assert.equal(s.read().revision,7);
  }finally{s.close();}
});
test('two new processes cannot both own a checkpoint; a killed owner leaves a readable last commit',{timeout:15000},async t=>{
  const file=fixture(t),moduleFile=require.resolve('./room-store.cjs');
  const code=`
    const {openStore}=require(process.argv[1]);process.send('ready');
    process.on('message',()=>{try{const store=openStore(process.argv[2]);store.write({revision:45});process.send('owned');}
      catch(e){process.send(/占用/.test(e.message)?'busy':'error: '+e.message);}});
  `;
  const kids=Array.from({length:2},()=>fork(moduleFile,[file],{execArgv:['-e',code,'--'],stdio:['ignore','ignore','ignore','ipc']}));
  const exits=kids.map(k=>once(k,'exit'));t.after(async()=>{kids.forEach(k=>k.kill());await Promise.all(exits);});
  await Promise.all(kids.map(k=>once(k,'message')));
  const answers=Promise.all(kids.map(k=>once(k,'message').then(([msg])=>msg)));
  kids.forEach(k=>k.send('start'));const result=await answers;
  assert.ok(result.every(x=>x==='owned'||x==='busy'),JSON.stringify(result));
  assert.ok(result.filter(x=>x==='owned').length<=1);
  let owner=result.indexOf('owned');
  if(owner===-1){owner=0;const answer=once(kids[0],'message');kids[0].send('retry');assert.equal((await answer)[0],'owned');}
  assert.throws(()=>openStore(file),/占用/);kids[owner].kill('SIGKILL');await exits[owner];
  const s=openStore(file);try{assert.deepEqual(s.read(),{revision:45});}finally{s.close();}
});
