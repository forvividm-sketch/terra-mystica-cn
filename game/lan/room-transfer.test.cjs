'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto'),{openLibrary}=require('./room-library.cjs'),{openStore,readCheckpoint}=require('./room-store.cjs');
const game=require('../slices/frontier-v2/model.js');
function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tm-portable-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const home=path.join(dir,'原主机'),source=openLibrary(home),away=openLibrary(path.join(dir,'新 主机'));
  const seats=game.seats.map((id,i)=>({id,mode:['host','human','ai.hard','closed','closed'][i]}));
  const content={format:1,revision:9,seats,draft:null,lineup:null,game:null};
  const store=openStore(source.listTables()[0].file);try{store.write(content);}finally{store.close();}
  const copy=source.backup('default','跨机备份'),file=path.join(dir,'移动 1.tmroom');
  return {dir,home,source,away,content,copy,file};
}
test('single portable file preserves progress and preview; source paths and room credentials are absent',t=>{
  const {dir,source,away,content,copy,file}=setup(t),out=source.exportBackup(copy.id,file);
  assert.equal(out.file,file);const original=fs.readFileSync(copy.file),text=fs.readFileSync(file,'utf8');
  assert.ok(!text.includes(dir)&&!text.includes('resumeCodes'));const obj=JSON.parse(text);assert.equal(obj.format,'terra-mystica-lan-transfer');
  const elsewhere=path.join(dir,'搬运后.tmroom');fs.renameSync(file,elsewhere);
  const info=away.inspectTransfer(elsewhere);assert.equal(info.sourceName,'默认房间');assert.equal(info.name,copy.name);assert.equal(info.createdAt,copy.createdAt);
  assert.match(info.summary,/大厅/);assert.equal(info.fingerprint,out.fingerprint);
  const imported=away.importTransfer(elsewhere,'跨机续局',info.fingerprint);
  assert.deepEqual(readCheckpoint(imported.file).payload,content);assert.deepEqual(fs.readFileSync(copy.file),original);
  assert.throws(()=>away.importTransfer(elsewhere,'跨机续局',info.fingerprint));assert.throws(()=>away.importTransfer(elsewhere,'默认房间'));
  assert.equal(away.listTables().length,2);assert.equal(fs.readFileSync(elsewhere,'utf8'),text);
});
test('invalid versions, altered metadata, oversized files and semantically invalid records leave the target unchanged',t=>{
  const {source,away,copy,file}=setup(t);source.exportBackup(copy.id,file);const valid=JSON.parse(fs.readFileSync(file,'utf8'));
  const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
  const {sha256,...body}=valid;
  for(const b of [{...valid,version:2},{...valid,name:'经过修改'},{...valid,extra:true},{...body,checkpoint:{...body.checkpoint,token:'token-test'}}]){
    if(!b.sha256)b.sha256=digest(b);
    fs.writeFileSync(file,JSON.stringify(b));assert.throws(()=>away.importTransfer(file,'测试桌'));assert.equal(away.listTables().length,1);
  }
  fs.truncateSync(file,9*1024*1024);assert.throws(()=>away.inspectTransfer(file));
  fs.writeFileSync(file,'{');assert.throws(()=>away.inspectTransfer(file));assert.equal(away.listTables().length,1);
});
test('import is bound to the exact preview and a different complete valid file requires another preview',t=>{
  const {dir,source,away,copy,file}=setup(t);const first=source.exportBackup(copy.id,file);
  const another=source.backup('default','第二份'),other=path.join(dir,'第二次.tmroom');source.exportBackup(another.id,other);
  fs.copyFileSync(other,file);assert.throws(()=>away.importTransfer(file,'不应创建',first.fingerprint),/预览|变化/);
  assert.equal(away.listTables().length,1);assert.equal(away.importTransfer(file,'重新预览',away.inspectTransfer(file).fingerprint).status,'ready');
});
test('a source backup with a valid checksum but non-exportable seat fields never creates a portable file',t=>{
  const {source,copy,file,content}=setup(t),s=openStore(copy.file);
  try{s.write({...content,seats:content.seats.map((x,i)=>i===1?{...x,token:'fake-test-field'}:x)});}finally{s.close();}
  assert.throws(()=>source.exportBackup(copy.id,file),/棋谱或房间配置/);assert.ok(!fs.existsSync(file));
});
test('directories and a checksum-valid file carrying unknown metadata are rejected before publication',t=>{
  const {source,away,copy,file,dir}=setup(t);
  const folder=path.join(dir,'文件夹.tmroom');fs.mkdirSync(folder);assert.throws(()=>away.inspectTransfer(folder));
  source.exportBackup(copy.id,file);const {sha256,...body}=JSON.parse(fs.readFileSync(file,'utf8'));
  for(const meta of [{sourceName:'../不是桌名'},{createdAt:'not a date'},{extra:'unknown'}]){
    const m={...body,...meta};fs.writeFileSync(file,JSON.stringify({...m,sha256:createHash('sha256').update(JSON.stringify(m)).digest('hex')}));
    assert.throws(()=>away.importTransfer(file,'导入桌'));assert.equal(away.listTables().length,1);
  }
});
test('export only creates an explicit new file outside managed subdirectories and cleans an incomplete write',t=>{
  const {home,source,copy,file}=setup(t);fs.writeFileSync(file,'keep');
  assert.throws(()=>source.exportBackup(copy.id,file));assert.equal(fs.readFileSync(file,'utf8'),'keep');
  for(const target of ['relative.tmroom',file+'.json',path.join(path.dirname(copy.file),'移动.tmroom'),path.join(home,'room.json.writers','移动.tmroom')]){
    assert.throws(()=>source.exportBackup(copy.id,target));assert.ok(!fs.existsSync(target));
  }
  fs.unlinkSync(file);const sync=fs.fsyncSync;try{fs.fsyncSync=()=>{throw Error('simulated storage failure');};
    assert.throws(()=>source.exportBackup(copy.id,file));
  }finally{fs.fsyncSync=sync;}
  assert.ok(!fs.existsSync(file));source.exportBackup(copy.id,file);assert.ok(fs.existsSync(file));
});
