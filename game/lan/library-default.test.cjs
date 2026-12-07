'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises');
const path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {openLibrary}=require('./room-library.cjs');

test('the original host CLI saves its default room in the library without an explicit save path',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tm-default-library-')),lib=openLibrary(path.join(dir,'TerraMystica','lan'));
  const cp=spawn(process.execPath,[require.resolve('./host.cjs'),'--bind','127.0.0.1','--port','0'],{
    env:{...process.env,LOCALAPPDATA:dir,XDG_DATA_HOME:dir},windowsHide:true,stdio:['ignore','pipe','pipe']
  });
  const ended=once(cp,'exit');
  try{
    const url=await new Promise((resolve,reject)=>{
      let lines='';const timer=setTimeout(()=>reject(Error('host startup timeout')),12000);
      const finish=(fn,v)=>{clearTimeout(timer);fn(v);};
      cp.stdout.setEncoding('utf8');cp.stdout.on('data',s=>{lines+=s;const m=/http:\/\/127\.0\.0\.1:\d+\//.exec(lines);if(m)finish(resolve,m[0]);});
      ended.then(()=>finish(reject,Error('host exited before publishing its address')),e=>finish(reject,e));
    });
    const r=await fetch(new URL('api/host',url),{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
    assert.equal(r.status,200);const h=await r.json();assert.equal(h.persistent,true);
    const [table]=lib.listTables();assert.equal(table.id,'default');assert.equal(table.status,'ready');
    const backup=lib.backup(table.id,'默认桌备份'),branch=lib.fork(backup.id,'默认桌的分局');
    assert.notEqual(branch.file,table.file);assert.deepEqual(await fs.readFile(branch.file),await fs.readFile(table.file));
  }finally{
    if(cp.exitCode===null&&cp.signalCode===null)cp.kill();await ended;
    if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('tm-default-library-'))await fs.rm(dir,{recursive:true,force:true});
  }
});
