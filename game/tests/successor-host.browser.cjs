'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const game=require('../slices/frontier-v2/model.js'),{openLibrary}=require('../lan/room-library.cjs');
const {startRoom}=require('../lan/host.cjs'),{openStore}=require('../lan/room-store.cjs');
let chromium;try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
async function post(page,name,act){
  const [r]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+name&&r.request().method()==='POST'),act()]);
  assert.equal(r.status(),200,name);return r.json();
}
const click=(p,name,selector)=>post(p,name,()=>p.locator(selector).click());
function initialOffer(){
  let s=game.initialSoloTable({mode:'fire-ice-merchants',human:'ice-maidens',humanTerrain:'forest',secondHuman:'engineers',secondTerrain:'mountains',
    terrain:'lakes',opponent:'simpletons',level:'automachtig',map:'original',final:'none',seed:29816});
  for(const cmd of [{type:'fi-favor',id:'favor-fire-3'},...['bonus-passage','bonus-treasury'].map(id=>({type:'setup-bonus',id})),
    ...['A3','A2','C5','A10'].map(id=>({type:'setup-dwelling',id})),...['A3','A2'].map(id=>({type:'sea-dock',id})),{type:'upgrade',id:'A3'}]){
    s=game.dispatch(s,cmd,game.actor(s));
  }
  assert.equal(s.offer.to,'engineers');return s;
}
async function run(){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tm-successor-ui-')),errors=[];let browser,room;
  try{
    const original=initialOffer(),lineup={witches:'engineers',engineers:'ice-maidens',desert:original.solo.bot};
    const source=openLibrary(path.join(dir,'source')),dest=openLibrary(path.join(dir,'destination')),file=path.join(dir,'match.tmroom');
    const store=openStore(source.listTables()[0].file);
    try{store.write({format:1,revision:30,seats:game.seats.map((id,i)=>({id,mode:['host','human','ai.hard','closed','closed'][i]})),lineup,draft:null,game:game.encode(original)});}finally{store.close();}
    source.exportBackup(source.backup('default','交换房主').id,file);
    const table=dest.importTransfer(file,'异机续局',dest.inspectTransfer(file).fingerprint,'engineers');
    room=await startRoom({saveFile:table.file,port:0,bind:'127.0.0.1'});browser=await chromium.launch();
    async function open(width){
      const p=await browser.newPage({viewport:{width,height:900}});p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
      await p.goto(room.localUrl);await p.locator('#lanDialog[open]').waitFor();return p;
    }
    const h=await open(1440),g=await open(320);
    // 'engineers' is the original guest slot, but ice maidens is the faction on that slot.
    const host=await click(h,'host','#hostRoom');
    assert.equal(host.seat,'engineers');assert.equal(host.playingAs,'ice-maidens');assert.deepEqual(host.state,original);
    const ticket=h.locator('#resumeCodes dd[data-seat=witches]');await ticket.waitFor();
    await g.locator('#resumeSeat').selectOption('witches');await g.locator('#resumeCode').fill(await ticket.innerText());
    const guest=await click(g,'resume-seat','#resumeRoom');assert.equal(guest.seat,'witches');assert.equal(guest.playingAs,'engineers');assert.equal(guest.resumeCodes,undefined);
    await h.locator('#saveStatus').filter({hasText:'房主 · 冰女'}).waitFor();
    await g.locator('#saveStatus').filter({hasText:'来宾 · 工程师'}).waitFor();
    await h.locator('#closeRoom').click();await g.locator('#modeLan').click();assert.ok(await g.locator('#resumeTickets').isHidden());await g.locator('#closeRoom').click();
    let snap=await click(g,'action','#perform');assert.deepEqual(snap.state.actions[original.actions.length],{type:'leech',accept:true});
    await g.locator('#board [data-cell=A2]').click();snap=await click(g,'action','#perform');assert.equal(snap.state.offer.to,'ice-maidens');
    snap=await click(h,'action','#decline');assert.ok(snap.state.actions.some(a=>a.type==='leech'&&a.accept===false));
    // Accelerate subsequent routine human decisions; both clients still use the real room and its final ledger.
    const tokens={'ice-maidens':host.token,engineers:guest.token};
    for(let n=0;snap.state.phase!=='done';n++){
      assert.ok(n<400);const who=game.actor(snap.state);assert.ok(tokens[who]);
      const r=await fetch(new URL('/api/action',room.localUrl),{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+tokens[who]},
        body:JSON.stringify({revision:snap.revision,cmd:game.computer(snap.state,'standard')})});
      assert.equal(r.status,200);snap=await r.json();
    }
    await h.locator('#finalLedger').waitFor();await g.locator('#finalLedger').waitFor();assert.ok(await g.locator('#perform').isHidden());
    snap=await click(h,'rematch','#perform');assert.equal(snap.seats.find(x=>x.id==='engineers').mode,'host');
    await h.locator('#roomSoloPlus').click();await g.locator('#lanDialog[open]').waitFor();assert.ok(await g.locator('#roomSoloPlus').isHidden());
    const names=await h.locator('#soloFirstSeat option').allTextContents();assert.match(names.join(' '),/房主.*工程师/);assert.match(names.join(' '),/访客.*女巫/);
    await h.locator('#soloFirstSeat').selectOption('witches');snap=await click(h,'start-solo','#startSolo');
    assert.ok(snap.state.solo);assert.equal(snap.lineup.witches,snap.state.order[0]);assert.equal(snap.lineup.engineers,snap.state.order[1]);
    assert.deepEqual(errors,[]);console.log('PASS: incoming guest hosts as ice maidens; outgoing host accepts as engineers and upgrades A2; successor declines, rematches and starts a guest-first Simpletons game.');
  }finally{if(browser)await browser.close();if(room)await room.close();await fs.rm(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
