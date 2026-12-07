'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {Readable,Writable}=require('node:stream');
const {runMenu}=require('./room-menu.cjs');
const file=path.resolve('迁移 U盘','第三轮.tmroom');
const mark='8ac1'.repeat(16);
function fixtures(){
  const calls=[],copy={id:'b-17',name:'贸易前',sourceName:'周末桌',createdAt:'2026-11-29T11:02:03.000Z',summary:'第 3 轮'};
  const lib={listTables:()=>[],listBackups:()=>[copy],
    inspectTransfer(f){calls.push(['inspect',f]);return {...copy,fingerprint:mark};},
    importTransfer(f,n,v){calls.push(['import',f,n,v]);return {name:n};},
    exportBackup(id,f){calls.push(['export',id,f]);return {file:f};}
  };return {calls,lib};
}
async function run(f,lines){
  const chunks=[];await runMenu({library:f.lib,input:Readable.from(lines.map(l=>l+'\n')),
    output:new Writable({write(c,e,next){chunks.push(c.toString());next();}}),
    startRoom:f.startRoom|| (async()=>{throw Error('unexpected launch');})
  });return chunks.join('');
}
test('export strips Explorer quotes and passes only the chosen backup ID and target path',async()=>{
  const f=fixtures();const out=await run(f,['5','1','"'+file+'"','0']);
  assert.deepEqual(f.calls,[['export','b-17',file]]);assert.ok(out.includes(file));assert.match(out,/已导出/);
});
test('serving host exports its own backup before the active room closes',async()=>{
  const f=fixtures(),own=f.lib.listBackups()[0];
  f.lib.listTables=()=>[{id:'table1',name:own.sourceName,file:'room.json',status:'ready'}];
  f.lib.listBackups=()=>[{...own,id:'different',sourceName:'另一桌'},own];
  f.startRoom=async()=>({localUrl:'http://localhost/',joinUrls:[],close:async()=>f.calls.push(['close'])});
  await run(f,['1','1','0','5','1',file,'0','0']);
  assert.deepEqual(f.calls,[['export',own.id,file],['close']]);
});
test('import previews the file before accepting a new table name, and binds confirmation to that exact preview',async()=>{
  const f=fixtures();const out=await run(f,['6','"'+file+'"','重开周末桌','0']);
  assert.deepEqual(f.calls,[['inspect',file],['import',file,'重开周末桌',mark]]);
  for(const value of ['贸易前','周末桌','2026-11-29 11:02:03 UTC','第 3 轮'])assert.ok(out.indexOf(value)>=0&&out.indexOf(value)<out.indexOf('新桌名称'));
  assert.match(out,/已导入/);
});
test('no file is written for cancelled paths or an unconfirmed preview, including EOF',async()=>{
  for(const last of [['0'],[''],[]]){
    const f=fixtures();await run(f,['5','0','5','1','','6','0','6',file,...last]);assert.deepEqual(f.calls,[['inspect',file]]);
  }
});
test('changed file, damaged preview, duplicate name and existing export target remain errors rather than success',async()=>{
  const f=fixtures();let attempt=0;
  f.lib.inspectTransfer=f=>{if(attempt++===0)throw Error('校验失败');return {name:'旧档',sourceName:'原桌',createdAt:'2026-11-29T00:00:00.000Z',summary:'终局',fingerprint:mark};};
  f.lib.exportBackup=()=>{throw Error('目标文件已存在');};
  f.lib.importTransfer=(path,name)=>{throw Error(name==='同名'?'同名记录':'预览后文件已变化');};
  const out=await run(f,['5','1',file,'6',file,'6',file,'同名','6',file,'不同桌','0']);
  for(const value of ['目标文件已存在','校验失败','同名记录','预览后文件已变化'])assert.ok(out.includes(value));
  assert.doesNotMatch(out,/已导入|已导出/);
});
