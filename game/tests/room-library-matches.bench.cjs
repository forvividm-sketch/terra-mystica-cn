'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {startRoom}=require('../lan/host.cjs'),{openLibrary}=require('../lan/room-library.cjs');
const game=require('../slices/frontier-v2/model.js');

async function api(room,route,data,token,status=200){
  const r=await fetch(new URL('api/'+route,room.localUrl),{method:data===undefined?'GET':'POST',
    headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},
    ...(data===undefined?{}:{body:JSON.stringify(data)})});
  assert.equal(r.status,status,route+' HTTP '+r.status);return r.json();
}
async function seats(room,resumed){
  const host=await api(room,'host',{}),id='engineers';
  const guest=resumed?await api(room,'resume-seat',{seat:id,code:host.resumeCodes[id]}):
    await api(room,'join',{seat:id,code:host.code});
  const tokens={witches:host.token,engineers:guest.token};
  return {snap:guest,room,tokens};
}
function player(t){
  const who=game.actor(t.snap.state),slot=Object.keys(t.tokens).find(id=>(t.snap.lineup?.[id]||id)===who);
  assert.ok(slot,'room should stop at a human decision');return slot;
}
async function change(t,route,fields,slot='witches'){
  t.snap=await api(t.room,route,{revision:t.snap.revision,...fields},t.tokens[slot]);
}
const turn=(t,cmd)=>change(t,'action',{cmd},player(t));
async function progress(t,until){
  for(let n=0;!until(t.snap.state);n++){
    assert.ok(n<500&&t.snap.state.phase!=='done','expected a reachable decision');
    await turn(t,game.computer(t.snap.state,'standard'));
  }
}
async function prepare(t,solo){
  if(!solo){
    await change(t,'config',{seat:'desert',mode:'ai.hard'});await change(t,'start',{});
    await turn(t,{type:'build',id:'C4'});
    assert.ok(t.snap.seats.some(s=>s.mode==='ai.hard'));return;
  }
  await change(t,'start-solo',{firstSeat:'engineers',settings:{mode:'fire-ice-merchants',map:'original',final:'none',
    human:'ice-maidens',humanTerrain:'forest',secondHuman:'engineers',secondTerrain:'mountains',terrain:'lakes',seed:29816,level:'automachtig'}});
  const opening=[{type:'fi-favor',id:'favor-fire-3'},...['bonus-passage','bonus-treasury'].map(id=>({type:'setup-bonus',id})),
    ...['A3','A2','C5','A10'].map(id=>({type:'setup-dwelling',id})),...['A3','A2'].map(id=>({type:'sea-dock',id})),
    {type:'upgrade',id:'A3'},{type:'leech',accept:true},{type:'upgrade',id:'A2'},{type:'leech',accept:false}];
  for(const cmd of opening)await turn(t,cmd);
  await progress(t,s=>s.phase==='offer'&&s.offer.trade&&s.offer.from===s.solo.bot&&player(t)==='engineers');
  assert.equal(t.snap.state.solo.level,'automachtig');
}
async function scenario(dir,solo){
  const lib=openLibrary(dir),rooms=[],name=solo?'海商':'混合';
  async function open(file){
    const r=await startRoom({saveFile:file,port:0,bind:'127.0.0.1'});rooms.push(r);return r;
  }
  try{
    const source=lib.listTables().find(t=>t.id==='default');
    const original=await seats(await open(source.file),false);await prepare(original,solo);
    const before=original.snap,sourceBytes=await fs.readFile(source.file);
    assert.equal(before.state.phase,'offer');assert.equal(player(original),'engineers');

    const backup=lib.backup(source.id,name+'待回应');
    assert.deepEqual(await fs.readFile(source.file),sourceBytes);
    const still=await api(original.room,'state',undefined,original.tokens.engineers);
    for(const key of ['state','revision','seats','draft','lineup'])assert.deepEqual(still[key],before[key]);
    await turn(original,{type:'leech',accept:true});
    const accepted=original.snap;
    const branchFile=lib.fork(backup.id,name+'另一走法').file;
    assert.notEqual(path.resolve(branchFile),path.resolve(source.file));
    const branchBytes=await fs.readFile(branchFile),branch=await seats(await open(branchFile),true);
    for(const key of ['state','seats','draft','lineup'])assert.deepEqual(branch.snap[key],before[key]);
    assert.equal(player(branch),'engineers');
    await api(branch.room,'state',undefined,original.tokens.engineers,401);
    await api(original.room,'state',undefined,branch.tokens.engineers,401);
    await turn(branch,{type:'leech',accept:false});

    const index=before.state.actions.length;
    assert.deepEqual(original.snap.state.actions[index],{type:'leech',accept:true});
    assert.deepEqual(branch.snap.state.actions[index],{type:'leech',accept:false});
    assert.deepEqual((await api(original.room,'state',undefined,original.tokens.engineers)).state,accepted.state);
    await Promise.all([progress(original,s=>s.phase==='done'),progress(branch,s=>s.phase==='done')]);
    for(const t of [original,branch]){
      assert.equal(t.snap.state.round,solo?6:2);
      assert.deepEqual(game.decode(game.encode(t.snap.state)),t.snap.state);
      assert.deepEqual(t.snap.state.actions.slice(0,index),before.state.actions);
    }
    assert.notEqual(game.encode(original.snap.state),game.encode(branch.snap.state));
    // A second fork must still contain the same frozen snapshot, not either finished game.
    const unopened=lib.fork(backup.id,name+'复核').file;
    assert.deepEqual(await fs.readFile(unopened),branchBytes);
    const frozen=await seats(await open(unopened),true);assert.deepEqual(frozen.snap.state,before.state);
    assert.equal(lib.listBackups().length,1);
    return {mode:solo?'two-human-automa-both-expansions':'human-hard-mixed',savedAfter:index,cell:before.state.offer.cell,rounds:original.snap.state.round,
      originalActions:original.snap.state.actions.length,branchActions:branch.snap.state.actions.length};
  }finally{await Promise.all(rooms.map(r=>r.close()));}
}
(async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tm-library-matches-'));
  try{const runs=[];for(const [n,solo] of [['normal',false],['solo',true]])runs.push(await scenario(path.join(dir,n),solo));console.log(JSON.stringify(runs));}
  finally{if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('tm-library-matches-'))await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
