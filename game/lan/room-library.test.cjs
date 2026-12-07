'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {openLibrary,defaultDir}=require('./room-library.cjs'),{openStore}=require('./room-store.cjs');
const game=require('../slices/frontier-v2/model.js');
function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tm-library-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return {dir,lib:openLibrary(dir)};
}
const record=(revision=42)=>({format:1,revision,seats:game.seats.map((id,i)=>({id,mode:['host','human','ai.hard','closed','closed'][i]})),draft:null,lineup:null,game:null});
function commit(file,p){const s=openStore(file);try{s.write(p);}finally{s.close();}}
test('library uses the existing room as the default and persists separate named tables without modifying it',t=>{
  const {dir,lib}=setup(t),defaultFile=path.join(dir,'room.json');
  assert.equal(path.basename(defaultDir()),'lan');assert.deepEqual(lib.listBackups(),[]);
  assert.equal(lib.listTables()[0].file,defaultFile);assert.equal(lib.listTables()[0].status,'empty');
  commit(defaultFile,record());const before=fs.readFileSync(defaultFile);
  const a=lib.createTable('周末牌桌 A'),b=lib.createTable('第 2 桌');
  assert.notEqual(a.id,b.id);assert.notEqual(a.file,b.file);assert.equal(a.status,'empty');
  assert.equal(lib.listTables()[0].id,'default');assert.match(lib.listTables()[0].summary,/大厅/);
  assert.deepEqual(openLibrary(dir).listTables(),lib.listTables());
  assert.deepEqual(before,fs.readFileSync(defaultFile));
  for(const name of ['默认房间','周末牌桌 a','default','..','a/b','NUL','C:','x\n名','x'.repeat(200),'',' '])assert.throws(()=>lib.createTable(name),name);
  assert.equal(lib.listTables().length,3);assert.throws(()=>lib.backup(a.id,'空桌'));
  for(const id of ['../room.json',path.join(dir,'room.json'),'other'])assert.throws(()=>lib.backup(id,'坏路径'));
});
test('backs up a live verified snapshot without taking the host lock; forks never overwrite a table or backup',t=>{
  const {dir,lib}=setup(t),src=lib.listTables()[0],s=openStore(src.file);t.after(()=>s.close());
  const p=record(22);p.game=game.encode(game.initial(['witches','engineers','desert']));s.write(p);
  const snapshot=fs.readFileSync(src.file);const b=lib.backup(src.id,'回合开始');assert.equal(b.status,'ready');
  assert.deepEqual(snapshot,fs.readFileSync(b.file));assert.equal(b.sourceName,src.name);assert.ok(Number.isFinite(Date.parse(b.createdAt)));
  assert.match(b.summary,/普通|联机|混合/);assert.throws(()=>lib.backup(src.id,'回合开始'));
  s.write({...p,revision:23});s.close();
  const a=lib.fork(b.id,'分支甲');assert.notEqual(a.file,b.file);assert.deepEqual(fs.readFileSync(a.file),snapshot);
  commit(a.file,record(99));assert.deepEqual(snapshot,fs.readFileSync(b.file));assert.notDeepEqual(fs.readFileSync(src.file),snapshot);
  assert.throws(()=>lib.fork(b.id,'分支甲'));assert.throws(()=>lib.fork(b.id,'默认房间'));assert.throws(()=>lib.fork('../room','坏分支'));
  assert.deepEqual(openLibrary(dir).listBackups(),[b]);
});
test('corrupt history is reported; neither a bad source nor a bad backup produces a new entry',t=>{
  const {lib}=setup(t),d=lib.listTables()[0];commit(d.file,record());
  const b=lib.backup('default','原局');fs.writeFileSync(b.file,'bad');assert.equal(lib.listBackups()[0].status,'invalid');
  assert.throws(()=>lib.fork(b.id,'重开'));assert.equal(lib.listTables().length,1);
  fs.writeFileSync(d.file,'broken');assert.equal(lib.listTables()[0].status,'invalid');assert.throws(()=>lib.backup('default','坏副本'));
  commit(lib.createTable('无效棋谱').file,{...record(),game:'{}'});const broken=lib.listTables().find(a=>a.name==='无效棋谱');
  assert.throws(()=>lib.backup(broken.id,'不可恢复'));assert.equal(lib.listBackups().length,1);
  assert.equal(fs.readFileSync(d.file,'utf8'),'broken');
});
test('unpublished entries and links never become usable table files; parallel library handles cannot reuse a name',t=>{
  const {dir,lib}=setup(t),a=lib.createTable('Tuesday');
  assert.throws(()=>openLibrary(dir).createTable('TUESDAY'));
  const outside=path.join(dir,'outside');fs.mkdirSync(outside);
  const nested=path.dirname(a.file);fs.renameSync(nested,nested+'-original');
  fs.symlinkSync(outside,nested,process.platform==='win32'?'junction':'dir');
  assert.equal(lib.listTables().find(e=>e.id===a.id)?.status,'invalid');
  assert.throws(()=>lib.backup(a.id,'不跟随链接'));assert.deepEqual(fs.readdirSync(outside),[]);
});
test('a publication failure never changes the source, exposes partial backups or blocks a retry',t=>{
  const {lib}=setup(t);const table=lib.listTables()[0];commit(table.file,record());
  const before=fs.readFileSync(table.file),rename=fs.renameSync;
  try{
    fs.renameSync=(src,dest)=>{if(path.basename(src).startsWith('.new-'))throw Error('injected rename failure');return rename(src,dest);};
    assert.throws(()=>lib.backup('default','换桌前'),/injected/);
    assert.equal(lib.listBackups().length,0);assert.deepEqual(fs.readFileSync(table.file),before);
  }finally{fs.renameSync=rename;}
  assert.equal(lib.backup('default','换桌前').status,'ready');
});
test('two separate processes creating the same name publish exactly one complete entry',async t=>{
  const {dir,lib}=setup(t),{fork}=require('node:child_process'),{once}=require('node:events');
  const script=`process.send('ready');process.on('message',()=>{try{require(process.argv[1]).openLibrary(process.argv[2]).createTable('同名桌');process.exitCode=0;}
      catch(e){process.exitCode=/同名/.test(e.message)?17:18;}process.disconnect();});`;
  const kids=Array.from({length:2},()=>fork(require.resolve('./room-library.cjs'),[dir],{
    execArgv:['-e',script,'--'],stdio:['ignore','ignore','ignore','ipc']}));
  const exits=kids.map(k=>once(k,'exit').then(res=>res[0]));
  t.after(async()=>{for(const k of kids)if(k.exitCode===null&&k.signalCode===null)k.kill();await Promise.all(exits);});
  await Promise.all(kids.map(k=>once(k,'message')));for(const k of kids)k.send('start');
  assert.deepEqual((await Promise.all(exits)).sort((a,b)=>a-b),[0,17]);
  assert.deepEqual(lib.listTables().map(s=>[s.name,s.status]),[['默认房间','empty'],['同名桌','empty']]);
});
