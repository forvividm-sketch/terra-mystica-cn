'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const {Readable,Writable}=require('node:stream');
const {openLibrary}=require('./room-library.cjs'),{openStore,readCheckpoint}=require('./room-store.cjs'),{runMenu}=require('./room-menu.cjs');
const game=require('../slices/frontier-v2/model.js');
function fixture(t,active){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'tm-room-host-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const from=openLibrary(path.join(root,'source')),to=openLibrary(path.join(root,'destination')),file=path.join(root,'first.tmroom');
  const p={format:1,revision:12,seats:game.seats.map((id,i)=>({id,mode:['host','human','ai.hard',active?'closed':'open','closed'][i]})),draft:null,lineup:null,game:null};
  if(active){
    p.lineup={witches:'engineers',engineers:'witches',desert:'desert'};
    p.game=game.encode(game.initial(['witches','engineers','desert']));
  }
  const store=openStore(from.listTables()[0].file);try{store.write(p);}finally{store.close();}
  from.exportBackup(from.backup('default','开局').id,file);
  return {root,from,to,p,file};
}
test('preview separates assigned factions from stable human seats; transfer changes only the host and former host modes',t=>{
  const {to,p,file,root}=fixture(t,true),info=to.inspectTransfer(file),raw=fs.readFileSync(file);
  assert.equal(info.hostSeat,'witches');assert.deepEqual(info.humanSeats,[{id:'witches',faction:'engineers'},{id:'engineers',faction:'witches'}]);
  const same=to.importTransfer(file,'保持原房主',info.fingerprint);assert.deepEqual(readCheckpoint(same.file).payload,p);
  const next=to.importTransfer(file,'来宾接任',info.fingerprint,'engineers'),q=structuredClone(p);
  q.seats[0].mode='human';q.seats[1].mode='host';q.format=2;
  assert.deepEqual(readCheckpoint(next.file).payload,q);assert.equal(to.listTables().find(r=>r.id===next.id).status,'ready');
  assert.deepEqual(fs.readFileSync(file),raw);
  const second=path.join(root,'second.tmroom');to.exportBackup(to.backup(next.id,'第二次迁移').id,second);
  const preview=to.inspectTransfer(second);assert.equal(preview.hostSeat,'engineers');assert.deepEqual(preview.humanSeats,info.humanSeats);
  assert.deepEqual(readCheckpoint(to.importTransfer(second,'保留继任者',preview.fingerprint).file).payload,q);
  assert.deepEqual(readCheckpoint(to.importTransfer(second,'交还首席',preview.fingerprint,'witches').file).payload,p);
});
test('unclaimed, computer, closed, null and unknown choices never publish an imported table',t=>{
  const {to,file}=fixture(t,false),info=to.inspectTransfer(file);
  assert.deepEqual(info.humanSeats,[{id:'witches',faction:null},{id:'engineers',faction:null}]);
  for(const id of ['desert','wasteland','lakes','simpletons','ice-maidens','',null,{},1]){
    assert.throws(()=>to.importTransfer(file,'不应创建',info.fingerprint,id),/真人/);
  }
  assert.equal(to.listTables().length,1);
});
for(const phase of ['draft','auction'])test('handoff respects faction assignment in unfinished '+phase,async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'tm-host-draft-')),lib=openLibrary(path.join(root,'library'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const room=await require('./host.cjs').startRoom({saveFile:lib.listTables()[0].file,bind:'127.0.0.1',port:0});
  try{
    async function post(route,body,token){
      const r=await fetch(new URL('api/'+route,room.localUrl),{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
      assert.equal(r.status,200,route);return r.json();
    }
    const h=await post('host',{}),g=await post('join',{code:h.code,seat:'engineers'});
    let snap=await post('start',{revision:g.revision,scenario:'fire-ice-merchants',seed:81,[phase]:true},h.token);
    if(phase==='draft')snap=await post('pick-faction',{revision:snap.revision,faction:'darklings'},h.token);
    else snap=await post('auction-action',{revision:snap.revision,cmd:require('../slices/frontier-v2/fire-ice-auction.js').computer(snap.draft.auction,'standard')},snap.draft.active===h.seat?h.token:g.token);
    const file=path.join(root,'step.tmroom');lib.exportBackup(lib.backup('default','进行中').id,file);
    const info=lib.inspectTransfer(file);assert.deepEqual(info.humanSeats,[{id:h.seat,faction:phase==='draft'?'darklings':null},{id:g.seat,faction:null}]);
    const p=readCheckpoint(lib.importTransfer(file,'接任',info.fingerprint,g.seat).file).payload;
    assert.deepEqual(p.draft,snap.draft);assert.equal(p.draft.active,snap.draft.active);assert.equal(p.seats[1].mode,'host');
  }finally{await room.close();}
});
async function menu(lines){
  const chunks=[],calls=[];
  const preview={name:'备份',sourceName:'原桌',createdAt:'2026-11-29T10:00:00.000Z',summary:'第 2 轮',fingerprint:'abc',hostSeat:'witches',humanSeats:[{id:'witches',faction:null},{id:'engineers',faction:'ice-maidens'}]};
  const lib={listTables:()=>[],inspectTransfer:()=>preview,importTransfer(...args){calls.push(args);return {name:args[1]};}};
  await runMenu({library:lib,input:Readable.from(lines.map(s=>s+'\n')),output:new Writable({write(c,e,cb){chunks.push(c.toString());cb();}})});
  return {calls,text:chunks.join('')};
}
test('import menu identifies seat and in-game faction, offers original host on Enter, and permits cancellation',async()=>{
  const guest=await menu(['6','file.tmroom','9','2','继续','0']);
  assert.deepEqual(guest.calls,[['file.tmroom','继续','abc','engineers']]);
  for(const word of ['女巫席','工程师席','冰女','待定','原房主'])assert.ok(guest.text.includes(word),word);
  const keep=await menu(['6','file.tmroom','','继续','0']);assert.deepEqual(keep.calls,[['file.tmroom','继续','abc','witches']]);
  const cancel=await menu(['6','file.tmroom','0','0']);assert.deepEqual(cancel.calls,[]);
});
