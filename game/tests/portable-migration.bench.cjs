'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{createInterface}=require('node:readline');
const {createHash}=require('node:crypto');
const {openLibrary}=require('../lan/room-library.cjs'),hostFile=require.resolve('../lan/host.cjs');
const game=require('../slices/frontier-v2/model.js'),auction=require('../slices/frontier-v2/fire-ice-auction.js');

async function boot(saveFile){
  const cp=spawn(process.execPath,[hostFile,'--bind','127.0.0.1','--port','0','--save-file',saveFile],{stdio:['ignore','pipe','pipe'],windowsHide:true});
  const done=once(cp,'close'),lines=createInterface({input:cp.stdout});let errors='';
  cp.stderr.setEncoding('utf8').on('data',s=>{errors+=s;});
  const close=async()=>{if(cp.exitCode===null&&cp.signalCode===null)cp.kill();await done;};
  try{
    const url=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('房主进程启动超时。')),15000);
      const finish=(f,v)=>{clearTimeout(timer);f(v);};
      lines.on('line',line=>{const m=/http:\/\/127\.0\.0\.1:\d+\//.exec(line);if(m)finish(resolve,m[0]);});
      done.then(()=>finish(reject,Error('房主进程提前退出：'+errors)),e=>finish(reject,e));
    });
    return {url,close};
  }catch(e){await close();throw e;}
}

async function match(dir,solo,succession=false){
  const people=solo?['witches','engineers']:['witches','engineers','wasteland'],tokens={},stops=[];
  let host=people[0];
  let root=path.join(dir,'machine-0'),library=openLibrary(root),table=library.listTables()[0],room=await boot(table.file),snap,bids=0,turns=0;
  async function api(route,data,seat,status=200){
    const r=await fetch(new URL('api/'+route,room.url),{method:data===undefined?'GET':'POST',
      headers:{'content-type':'application/json',...(tokens[seat]?{authorization:'Bearer '+tokens[seat]}:{})},
      body:data===undefined?undefined:JSON.stringify(data)});
    assert.equal(r.status,status,route+' returned '+r.status);return r.json();
  }
  async function mutate(route,cmd,id=host){snap=await api(route,{revision:snap.revision,...cmd},id);}
  function actor(){
    const faction=game.actor(snap.state),seat=people.find(p=>(snap.lineup?.[p]||p)===faction);
    assert.ok(seat,'room should halt at a human decision');return seat;
  }
  async function move(cmd=game.computer(snap.state,'standard')){await mutate('action',{cmd},actor());assert.ok(++turns<600);}
  async function migrate(label){
    const before=snap,src=root,index=stops.length+1,srcFile=path.relative(src,table.file);
    const backup=library.backup(table.id,label),from=path.join(dir,'out-'+index+'.tmroom');
    library.exportBackup(backup.id,from);
    const original=await fs.readFile(table.file),snapshot=await fs.readFile(backup.file),originalPath=path.relative(src,backup.file);
    const destination=path.join(dir,'machine-'+index),to=path.join(destination,'交接 文件.tmroom');
    await fs.mkdir(destination);await fs.copyFile(from,to);await fs.unlink(from);
    // The destination sees only the transfer file, and the old server and original paths are unavailable.
    await room.close();room=null;await fs.rename(src,src+'-offline');
    assert.deepEqual(await fs.readdir(destination),['交接 文件.tmroom']);
    root=destination;library=openLibrary(path.join(root,'new-library'));
    const preview=library.inspectTransfer(to),transport=await fs.readFile(to);
    assert.equal(preview.name,label);assert.equal(typeof preview.fingerprint,'string');
    const previousHost=host;
    if(succession){
      assert.equal(preview.hostSeat,host);assert.deepEqual(preview.humanSeats.map(s=>s.id).sort(),[...people].sort());
      host=people[index%people.length];
    }
    assert.equal(library.listBackups().length,0);table=library.importTransfer(to,'续局 '+index,preview.fingerprint,succession?host:undefined);
    room=await boot(table.file);
    for(const seat of people)await api('state',undefined,seat,401);
    const h=await api('host',{});assert.equal(h.restored,true);assert.equal(h.seat,host);tokens[host]=h.token;
    assert.equal(h.playingAs,before.lineup?.[host]||host);
    const guests=people.filter(s=>s!==host);
    assert.deepEqual(Object.keys(h.resumeCodes).sort(),[...guests].sort());
    for(const seat of guests){
      const g=await api('resume-seat',{seat,code:h.resumeCodes[seat]});tokens[seat]=g.token;
      assert.equal(g.playingAs,before.lineup?.[seat]||seat);assert.ok(!g.resumeCodes);
    }
    snap=await api('state',undefined,host);
    for(const field of ['draft','state','lineup'])assert.deepEqual(snap[field],before[field],label+' '+field);
    const expectedSeats=before.seats.map(s=>({...s,mode:s.id===host?'host':s.mode==='host'?'human':s.mode}));
    const byId=rows=>Object.fromEntries(rows.map(s=>[s.id,s]));
    assert.deepEqual(byId(snap.seats),byId(expectedSeats));
    if(succession){
      await api('rematch',{revision:snap.revision},previousHost,403);
      const who=before.draft?.active||actor(),other=people.find(p=>p!==who);
      if(before.draft)await api('auction-action',{revision:snap.revision,cmd:auction.computer(snap.draft.auction,'standard')},other,403);
      else await api('action',{revision:snap.revision,cmd:game.computer(snap.state,'standard')},other,403);
      assert.equal((await api('state',undefined,host)).revision,snap.revision);
    }
    await fs.access(src).then(()=>assert.fail('source directory still present'),e=>assert.equal(e.code,'ENOENT'));
    assert.deepEqual(await fs.readFile(path.join(src+'-offline',srcFile)),original);
    assert.deepEqual(await fs.readFile(path.join(src+'-offline',originalPath)),snapshot);
    assert.deepEqual(await fs.readFile(to),transport);
    stops.push({label,host,actions:before.state?.actions.length??0,round:before.state?.round??0,actor:before.state?game.actor(before.state):before.draft.active});
  }
  try{
    let h=await api('host',{});tokens.witches=h.token;snap=h;
    if(!solo)for(const [seat,mode] of [['wasteland','open'],['lakes','ai.easy'],['desert','ai.hard']])await mutate('config',{seat,mode});
    for(const seat of people.slice(1)){
      snap=await api('join',{seat,code:h.code});tokens[seat]=snap.token;
    }
    if(!solo){
      await mutate('start',{scenario:'fire-ice-merchants',auction:true,seed:2,edition:'v3',settings:{map:'fjords',final:'settlements',variableOrder:true}});
      while(snap.draft){
        const a=snap.draft.auction;await mutate('auction-action',{cmd:auction.computer(a,'standard')},a.actor);assert.ok(++bids<100);
        if(bids===1){assert.ok(snap.draft.auction);await migrate('竞拍进行中');}
      }
      while(!(snap.state.round>=2&&snap.state.phase==='offer')){assert.notEqual(snap.state.phase,'done');await move();}
      await migrate('第二轮待吸魔');assert.ok(snap.seats.some(s=>s.mode==='ai.hard')&&snap.seats.some(s=>s.mode==='ai.easy'));
    }else{
      await mutate('start-solo',{firstSeat:'engineers',settings:{mode:'fire-ice-merchants',map:'original',final:'none',
        human:'ice-maidens',humanTerrain:'forest',secondHuman:'engineers',secondTerrain:'mountains',terrain:'lakes',seed:29816,level:'automachtig'}});
      const opening=[{type:'fi-favor',id:'favor-fire-3'},...['bonus-passage','bonus-treasury'].map(id=>({type:'setup-bonus',id})),
        ...['A3','A2','C5','A10'].map(id=>({type:'setup-dwelling',id})),...['A3','A2'].map(id=>({type:'sea-dock',id})),
        {type:'upgrade',id:'A3'},{type:'leech',accept:true},{type:'upgrade',id:'A2'},{type:'leech',accept:false}];
      for(const cmd of opening)await move(cmd);
      while(!(snap.state.phase==='offer'&&snap.state.offer.trade&&snap.state.offer.from===snap.state.solo.bot&&actor()==='engineers')){
        assert.notEqual(snap.state.phase,'done');await move();
      }
      await migrate('出口待访客回应');assert.equal(snap.state.solo.level,'automachtig');
    }
    const saved=snap.state;await move({type:'leech',accept:false});
    assert.deepEqual(snap.state.actions[saved.actions.length],{type:'leech',accept:false});
    while(snap.state.phase!=='done')await move();
    const final=snap.state;assert.equal(final.round,6);assert.equal(final.order.length,solo?3:5);
    assert.deepEqual(final.actions.slice(0,saved.actions.length),saved.actions);assert.deepEqual(game.decode(game.encode(final)),final);
    if(succession){
      await api('rematch',{revision:snap.revision},people[0],403);
      await mutate('rematch',{});assert.equal(snap.hostSeat,host);assert.equal(snap.started,false);
      assert.deepEqual(snap.seats.filter(s=>s.mode==='human').map(s=>s.id).sort(),people.filter(p=>p!==host).sort());
    }
    return {type:solo?'two-humans-simpletons':'three-humans-easy-hard',succession,expansions:2,stops,bids,turns,actions:final.actions.length,round:final.round,
      digest:createHash('sha256').update(game.encode(final)).digest('hex')};
  }finally{if(room)await room.close();}
}

(async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tm-portable-migration-'));
  try{
    const logs=[];
    for(const [name,solo] of [['normal',false],['automa',true]]){
      const sub=path.join(dir,name);await fs.mkdir(sub);const control=await match(sub,solo);logs.push(control);
      if(process.argv.includes('--succession')){
        const replica=sub+'-successor';await fs.mkdir(replica);const result=await match(replica,solo,true);
        assert.equal(result.digest,control.digest,'new host must not change the complete six-round game record');
        logs.push(result);
      }
    }
    console.log(JSON.stringify(logs));
  }
  finally{if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('tm-portable-migration-'))await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
