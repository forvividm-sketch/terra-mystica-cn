'use strict';
const http = require('node:http');
const {createHash, randomBytes, randomInt, timingSafeEqual} = require('node:crypto');
const {networkInterfaces} = require('node:os');
const {isDeepStrictEqual} = require('node:util');
const {isIPv4} = require('node:net');
const {readFile,realpath} = require('node:fs/promises');
const path = require('node:path');

const knownLevels=['easy','standard','hard'];
const fireIce='fire-ice',immediateTerrain=new Set(['ice-maidens','yetis','shapeshifters','riverwalkers','selkies','snow-shamans','geologists','changelings']);
const combined='fire-ice-merchants',hasFire=id=>id===fireIce||id===combined,hasSea=id=>id==='merchants'||id===combined;
const wheel=['forest','lakes','swamp','plains','desert','wasteland','mountains'];
const finalTiles=['random','none','distance','stronghold-sanctuary','outposts','settlements'];
const pack = '/assets/classic-v1.0.1/';
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8',
  '.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary'};
const deny = (status,message) => {throw Object.assign(new Error(message),{status});};
function keys(o,required,optional=[]) {
  return o !== null && typeof o === 'object' && !Array.isArray(o) &&
    required.every(k=>Object.hasOwn(o,k)) && Object.keys(o).every(k=>required.includes(k)||optional.includes(k));
}
function privateIP(ip) {
  if (!isIPv4(ip)) return false;
  const [a,b]=ip.split('.').map(Number);
  return a===10 || a===192&&b===168 || a===172&&b>=16&&b<=31;
}
function lanAddresses() {
  return [...new Set(Object.values(networkInterfaces()).flat().filter(n=>n && !n.internal && privateIP(n.address)).map(n=>n.address))];
}
function same(a,b) {
  if(typeof a!=='string'||typeof b!=='string') return false;
  const x=Buffer.from(a),y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}
function json(res,status,value) {
  res.writeHead(status,{'content-type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(value));
}
async function body(req) {
  if ((req.headers['content-type'] || '').split(';')[0].trim().toLowerCase()!=='application/json') deny(415,'请发送 JSON。');
  const limit=4096;
  if (Number(req.headers['content-length'])>limit){ req.resume(); deny(413,'请求过大。'); }
  const input=await new Promise((resolve,reject)=>{
    let bytes=0; const chunks=[];
    req.on('data',part=>{
      bytes+=part.length;
      if(bytes>limit) reject(Object.assign(new Error('请求过大。'),{status:413}));
      else chunks.push(part);
    });
    req.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error',reject);
  });
  try{return JSON.parse(input);}catch{deny(400,'JSON 格式无效。');}
}
function validLocation(req) {
  const {remoteAddress:peer,localAddress:ip,localPort:port}=req.socket;
  if (peer!=='127.0.0.1'&&!privateIP(peer)) deny(403,'仅限本机或私网地址。');
  const h=req.headers.host;
  if(h!==ip+':'+port && !(ip==='127.0.0.1' && h==='localhost:'+port) &&
     !(port===80 && (h===ip || ip==='127.0.0.1'&& h==='localhost'))) deny(403,'主机地址无效。');
  if((req.headers.origin && req.headers.origin!=='http://'+h) || req.headers['sec-fetch-site']==='cross-site') deny(403,'仅接受同源请求。');
  return ip==='127.0.0.1' && peer==='127.0.0.1';
}
async function publicFiles(root) {
  const fixed=['/src/art.js','/src/hex-board.js','/slices/build-leech-v1/model.js','/slices/build-leech-v1/style.css',
    ...['index.html','style.css','model.js','power-bot.js','hard-bot.js','solo-components.js','solo-automa.js','favors.js','towns.js','classic-rounds.js','classic-final.js',
      'classic-map.js','classic-bonus.js','classic-setup.js','classic-draw.js','classic-cleanup.js','classic-factions.js',
      'classic-faction-powers.js','classic-range.js','classic-halfling.js','classic-river-town.js',
      'fire-ice-factions.js','fire-ice-map.js','fire-ice-options.js','fire-ice-auction.js','fire-ice-auction-view.js',
      'merchants-map.js','merchants-components.js','merchants-fleet.js','special-landscapes.js','fan-factions-base.js','fan-factions-fi.js','llm-bot.js','faction-help.js','cult-help.js','term-data.js','term-help.js','tabletop-fx.js','app.js'].map(p=>'/slices/frontier-v2/'+p),pack+'catalog.js',pack+'manifest.json'];
  const allowed=new Set(fixed);
  const manifest=JSON.parse(await readFile(path.join(root,pack,'manifest.json'),'utf8'));
  for(const record of manifest.entries) {
    for(const relative of [record.sprite,record.sourceFile]){
      if(/^[\w/-]+\.(?:glb|svg|png)$/.test(relative)) allowed.add(pack+relative);
    }
  }
  try {
    const extraManifest=JSON.parse(await readFile(path.join(root,pack,'extra-manifest.json'),'utf8'));
    allowed.add(pack+'extra-manifest.json');
    for(const item of (extraManifest.entries||[])){
      if(/^[\w/-]+\.png$/.test(item.sprite)) allowed.add(pack+item.sprite);
    }
  } catch {}
  return allowed;
}
function listen(server,port,ip) {
  return new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,ip,()=>{server.off('error',reject);resolve();});
  });
}
function stop(server) {
  return new Promise(resolve=>{
    if(!server.listening) return resolve();
    server.close(resolve);
    server.closeAllConnections();
  });
}

function createRoomSession(gameRoot,model,files,store) {
  const difficulties=knownLevels.filter(level=>(model.difficulties||['easy','standard']).includes(level));
  const modes=new Set(['closed','open',...difficulties.map(level=>'ai.'+level)]);
  const seats=model.seats.map((id,i)=>({id,mode:['host','open','ai.standard'][i] || 'closed'}));
  const hostSeat=()=>seats.find(s=>s.mode==='host');
  const tokens=new Map();
  const recovery=new Map(), instance=randomBytes(8).toString('hex');
  const ttl=8*60*60;
  const code=String(randomInt(1000000)).padStart(6,'0');
  let revision=0, state=null, draft=null, lineup=null, guessWindow=Date.now(), guesses=0;
  const canDraft=Array.isArray(model.classicSeats), drawRules=canDraft && require(path.join(gameRoot,'slices/frontier-v2/classic-draw.js'));
  const canPrefer=canDraft && model.classicSeats.includes('dwarves');
  const canChooseStarter=canDraft && model.classicSeats.includes('mermaids');
  const canSoloPlus=seats.length>=3 && typeof model.initialSoloTable==='function' &&
    typeof model.soloRoundPlan==='function' && ['base',combined].every(mode=>model.soloRoundPlan({mode}).complete===true);
  const editions=model.editions||[],scenarios=model.scenarios?.filter(k=>k!=='solo-simpletons'&&k!=='solo-box');
  const auctionRules=()=>require(path.join(gameRoot,'slices/frontier-v2/fire-ice-auction.js'));
  const joinUrls=[],resumeCodes=new Map();
  let restored=false;
  const plain=o=>JSON.parse(JSON.stringify(o));
  function checkpoint(){
    const game=state?model.encode(state):null;
    if(game!==null&&(game.length>160000||state.actions.length>2048))throw Error('棋谱超出可重放范围。');
    return {format:seats[0].mode==='host'?1:2,revision,seats,draft,lineup,game};
  }
  function restoreRoom(p){
    function check(v){if(!v)throw Error('房间存档与规则或席位不一致。');}
    check(keys(p,['format','revision','seats','draft','lineup','game'])&&[1,2].includes(p.format)&&Number.isSafeInteger(p.revision)&&p.revision>=0&&p.revision<Number.MAX_SAFE_INTEGER-512);
    check(Array.isArray(p.seats)&&p.seats.length===seats.length);
    p.seats.forEach((s,i)=>{
      check(keys(s,['id','mode'],['preferredFaction'])&&s.id===seats[i].id&&
        (s.mode==='host'||s.mode==='human'||modes.has(s.mode))&&
        (!Object.hasOwn(s,'preferredFaction')||s.mode.startsWith('ai.')&&[...(model.fireIceSeats||model.classicSeats||[]),...(model.fanSeats||[])].includes(s.preferredFaction)));
    });
    check(p.seats.filter(s=>s.mode==='host').length===1&&(p.format===2||p.seats[0].mode==='host'));
    seats.splice(0,seats.length,...p.seats);
    const active=seats.filter(s=>s.mode!=='closed').map(s=>s.id),human=seats.filter(s=>s.mode==='host'||s.mode==='human').map(s=>s.id);
    if(p.game!==null){
      check(p.draft===null&&typeof p.game==='string');state=model.decode(p.game);check(model.encode(state)===p.game);
      const order=state.order;
      if(state.solo){
        check(canSoloPlus&&order.length===3&&human.length===2&&state.solo.full&&state.solo.opponent==='simpletons'&&state.solo.settings.secondHuman);
        const third=seats.find(s=>!human.includes(s.id));
        check(keys(p.lineup,[...human,third.id])&&p.lineup[third.id]===state.solo.bot&&order.slice(0,2).every(f=>human.some(slot=>p.lineup[slot]===f)));
      }else{
        check(!seats.some(s=>s.mode==='open')&&order.length===active.length);
        if(p.lineup!==null)check(keys(p.lineup,active)&&order.every(f=>active.some(slot=>p.lineup[slot]===f)));
        else check(order.every(f=>active.includes(f)));
      }
      lineup=p.lineup;
      check(state.phase==='done'||human.some(slot=>(lineup?.[slot]||slot)===model.actor(state)));
    }else if(p.draft!==null){
      const d=p.draft;check(p.lineup===null&&d&&Array.isArray(d.order)&&d.order.length>=2&&d.order.length===active.length&&
        new Set(d.order).size===active.length&&d.order.every(slot=>active.includes(slot))&&!seats.some(s=>s.mode==='open')&&
        human.includes(d.active)&&drawRules?.validSeed(d.seed)&&(!d.edition||editions.includes(d.edition)));
      const scenario=d.scenario||'classic-base-draw',fire=hasFire(scenario),sea=hasSea(scenario);
      check(scenarios.includes(scenario)&&(fire||sea||scenario==='classic-base-draw'));
      if(fire||sea){
        const sett=d.settings,maps=require(path.join(gameRoot,'slices/frontier-v2/merchants-map.js')).keys;
        check(keys(sett,['map','final','variableOrder'],[...(sea?['preferNew']:[]),'landscapes','fanFactions'])&&maps.includes(sett.map)&&
          (sea?(fire?[...finalTiles,'trade-markers']:['random','none','trade-markers']):finalTiles).includes(sett.final)&&
          typeof sett.variableOrder==='boolean'&&(fire||!sett.variableOrder)&&(!Object.hasOwn(sett,'preferNew')||typeof sett.preferNew==='boolean')&&
          (!Object.hasOwn(sett,'landscapes')||typeof sett.landscapes==='boolean')&&(!Object.hasOwn(sett,'fanFactions')||typeof sett.fanFactions==='boolean'));
      }else if(Object.hasOwn(d,'settings')){
        const allMaps=require(path.join(gameRoot,'slices/frontier-v2/merchants-map.js')).keys;
        check(keys(d.settings,[],['map','landscapes','fanFactions'])&&
          (d.settings.landscapes===true||d.settings.fanFactions===true||(typeof d.settings.map==='string'&&d.settings.map!=='original'&&allMaps.includes(d.settings.map)))&&
          (!Object.hasOwn(d.settings,'map')||(typeof d.settings.map==='string'&&d.settings.map!=='original'&&allMaps.includes(d.settings.map)))&&
          (!Object.hasOwn(d.settings,'landscapes')||d.settings.landscapes===true)&&(!Object.hasOwn(d.settings,'fanFactions')||d.settings.fanFactions===true));
      }
      const deal=sea?require(path.join(gameRoot,'slices/frontier-v2/merchants-components.js')).draw(d.order,d.seed,d.edition,!!d.settings.preferNew):drawRules.draw(d.order,d.seed,d.edition);
      draft={order:d.order,seed:d.seed,...(d.edition?{edition:d.edition}:{}),deal,...(fire||sea?{scenario,settings:d.settings}:d.settings?{settings:d.settings}:{})};
      if(d.auction){
        check(fire&&Array.isArray(d.auction.actions)&&d.auction.actions.length<=2048);
        const a=auctionRules().replay(d.order,d.seed,d.auction.actions,!!d.settings?.fanFactions);
        check(a.phase!=='done'&&human.includes(a.actor));advanceAuction(a);
      }else{
        advanceDraft({});
        for(let n=0;draft.active!==d.active;n++){
          check(n<human.length&&draft.active&&d.picks&&Object.hasOwn(d.picks,draft.active));
          const pick=d.picks[draft.active];check(draft.available.includes(pick));
          const terrain=fire&&immediateTerrain.has(pick)?d.startTerrains?.[pick]:null,ice=fire&&pick==='ice-maidens';
          check(!fire||!immediateTerrain.has(pick)||draft.terrainChoices.includes(terrain));
          check(!ice||Object.hasOwn(model.favors,d.iceFavor)&&(sea||!d.iceFavor.startsWith('ms-')));
          advanceDraft({...draft.picks,[draft.active]:pick},{...draft.startTerrains,...(terrain?{[pick]:terrain}:{})},ice?d.iceFavor:draft.iceFavor);
          check(draft);
        }
      }
      check(isDeepStrictEqual(plain(draft),d));
    }else check(p.lineup===null);
    revision=p.revision;restored=true;
    if(store)for(const slot of seats.filter(s=>s.mode==='human'))resumeCodes.set(slot.id,randomBytes(6).toString('hex'));
  }
  function rollbackPoint(){
    return {revision,state,draft,lineup,seats:seats.map(s=>({...s})),tokens:new Map(tokens),recovery:new Map(recovery),resumeCodes:new Map(resumeCodes)};
  }
  function rollback(b){
    ({revision,state,draft,lineup}=b);
    seats.splice(0,seats.length,...b.seats);
    for(const [target,source] of [[tokens,b.tokens],[recovery,b.recovery],[resumeCodes,b.resumeCodes]]){
      target.clear();for(const [k,v] of source)target.set(k,v);
    }
  }

  // The card-driven third seat exists only for this match; the lobby configuration survives a rematch.
  function visibleSeats(){
    if(!state?.solo)return seats;
    const third=seats.find(s=>lineup[s.id]===state.solo.bot);
    return [...seats.filter(s=>s.mode==='host'||s.mode==='human'),{id:third.id,mode:'automa'}];
  }
  function snapshot(id) {
    const data={seat:id,hostSeat:hostSeat().id,playingAs:lineup?.[id]||id,revision,started:state!==null,state,seats:visibleSeats(),draft,lineup,canDraft,canPrefer,canChooseStarter,canSoloPlus,
      scenarios,editions,difficulties,guestJoined:seats.some(s=>s.mode==='human')};
    if(store)Object.assign(data,{persistent:true,restored});
    if(id===hostSeat().id) Object.assign(data,{code,joinUrls,...(store?{resumeCodes:Object.fromEntries(resumeCodes)}:{})});
    return data;
  }
  function cookieName(req) {return 'tm_frontier_r_'+req.socket.localPort+'_'+instance;}
  function setCookie(req,res,value,lifetime) {
    res.setHeader('set-cookie',cookieName(req)+'='+value+'; Path=/api; Max-Age='+lifetime+'; HttpOnly; SameSite=Strict');
  }
  function recoverySeat(req,canHost) {
    const prefix=cookieName(req)+'=';
    const pair=(req.headers.cookie || '').split(';').map(s=>s.trim()).find(s=>s.startsWith(prefix));
    if(!pair) return;
    const value=pair.slice(prefix.length);
    if(!/^[\w-]{43}$/.test(value)) return;
    const hash=createHash('sha256').update(value).digest();
    for(const [id,record] of recovery) {
      if(record.expires<=Date.now()){recovery.delete(id);continue;}
      if((id!==hostSeat().id || canHost) && timingSafeEqual(hash,record.hash)) return id;
    }
  }
  function claim(seat,req,res) {
    const token=randomBytes(24).toString('base64url');
    const secret=randomBytes(32).toString('base64url');
    tokens.set(seat.id,token);
    recovery.set(seat.id,{hash:createHash('sha256').update(secret).digest(),expires:Date.now()+1000*ttl});
    setCookie(req,res,secret,ttl);
    revision++;
    return {...snapshot(seat.id),token};
  }
  function authenticated(req) {
    const m=/^Bearer ([A-Za-z0-9_-]{32})$/.exec(req.headers.authorization || '');
    if(m) for(const [id,token] of tokens) if(same(m[1],token)) return id;
    deny(401,'席位凭证无效。请使用原先的浏览器标签页重连。');
  }
  function checkRevision(value) {
    if(!Number.isSafeInteger(value) || value<0) deny(400,'版本号无效。');
    if(value!==revision) deny(409,'棋局已更新，请同步后重试。');
  }
  // Commit the human move and following machine decisions together; an invalid AI cannot leave half a turn.
  function settle(candidate,ownership=lineup) {
    let count=0;
    for(;;) {
      const who=model.actor(candidate);
      let seat;
      if(candidate.solo){
        if(who!==candidate.solo.bot)break;
      }else{
        seat=seats.find(s=>ownership?ownership[s.id]===who:s.id===who);
        if(!seat || !seat.mode.startsWith('ai.'))break;
      }
      if(++count>256) deny(500,'电脑行动超过预期，请返回原局。');
      const cmd=candidate.solo?{type:'solo-turn'}:model.computer(candidate,seat.mode.slice(3));
      if(!cmd) deny(500,'电脑没有给出合法行动。');
      candidate=model.dispatch(candidate,cmd,who);
    }
    state=candidate;
    revision+=1+count;
  }
  function remainingFactions(picks,startTerrains){
    const withFan=!!draft.settings?.fanFactions;
    if(hasFire(draft.scenario))return model.fireIceAvailable(Object.values(picks),startTerrains,withFan);
    const occupied=new Set(Object.values(picks).map(f=>model.factions[f].terrain));
    const pool=withFan?[...model.classicSeats,...(model.fanBaseSeats||[])]:model.classicSeats;
    return pool.filter(f=>!occupied.has(model.factions[f].terrain));
  }
  function availableTerrains(picks,startTerrains){
    const blocked=new Set([...Object.values(startTerrains),...Object.values(picks).map(id=>model.factions[id].terrain)]);
    return wheel.filter(id=>!blocked.has(id));
  }
  function draftLand(id,choices){
    const key=draft.settings?.map||'original';
    const board=require(path.join(gameRoot,'slices/frontier-v2/merchants-map.js')).board(key);
    const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
    const rivers=board.filter(h=>h.terrain==='river'),coastal=new Set(board.filter(h=>rivers.some(r=>distance(r,h)===1)).map(h=>h.id));
    const edges=wheel,transforms=(from,to)=>{const d=Math.abs(edges.indexOf(from)-edges.indexOf(to));return Math.min(d,7-d);};
    const value=terrain=>{
      const starts=board.filter(h=>h.terrain===terrain&&(id!=='riverwalkers'||coastal.has(h.id)));
      const ranks=starts.map(h=>board.reduce((n,k)=>{
        const d=distance(h,k);
        if(!d||d>2||k.terrain==='river'||(id==='riverwalkers'&&!coastal.has(k.id)))return n;
        const steps=transforms(k.terrain,terrain);
        return n+(steps===0?3:steps===1&&id!=='riverwalkers'?1:0)/d;
      },coastal.has(h.id)?(hasSea(draft.scenario)?3:1):0)).sort((a,b)=>b-a);
      return starts.length*.35+(ranks[0]||0)+(ranks[1]||0)*.7+(ranks[2]||0)*.3;
    };
    return choices.map(terrain=>[terrain,value(terrain)]).sort((a,b)=>b[1]-a[1])[0][0];
  }
  function advanceDraft(picks,startTerrains={},iceFavor=draft.iceFavor){
    const expansion=hasFire(draft.scenario);
    for(const slot of draft.order){
      if(picks[slot])continue;
      const available=remainingFactions(picks,startTerrains),terrainChoices=expansion?availableTerrains(picks,startTerrains):[];
      const seat=seats.find(s=>s.id===slot);
      if(!seat.mode.startsWith('ai.')){
        draft={...draft,picks,active:slot,available,...(expansion?{startTerrains,terrainChoices,...(iceFavor?{iceFavor}:{})}:{})};revision++;return;
      }
      picks[slot]=available.includes(seat.preferredFaction)?seat.preferredFaction:available.includes(slot)?slot:available[0];
      if(expansion && immediateTerrain.has(picks[slot]))startTerrains[picks[slot]]=seat.mode==='ai.hard'?draftLand(picks[slot],terrainChoices):terrainChoices[0];
      if(expansion && picks[slot]==='ice-maidens')iceFavor=seat.mode==='ai.easy'?'favor-fire-3':'favor-earth-1';
    }
    const start=model.initial(draft.order.map(slot=>picks[slot]),draft.scenario||'classic-base-draw',draft.seed,draft.edition,
      expansion?{...draft.settings,startTerrains,...(iceFavor?{iceFavor}:{})}:draft.settings);
    settle(start,picks);lineup=picks;draft=null;
  }
  function advanceAuction(a){
    const rules=auctionRules();
    for(let n=0;a.phase!=='done';n++){
      const player=seats.find(s=>s.id===a.actor);
      if(!player?.mode.startsWith('ai.')){draft={...draft,active:a.actor,auction:a};revision++;return;}
      if(n>256)deny(500,'竞拍行动超过预期。');
      a=rules.apply(a,rules.computer(a,player.mode.slice(3)),a.actor);
    }
    const result=rules.result(a),settings={...draft.settings,auction:{seats:a.seats,actions:a.actions}};
    const start=model.initial(result.order,draft.scenario,draft.seed,draft.edition,settings);
    settle(start,result.lineup);lineup=result.lineup;draft=null;
  }
  async function handler(req,res) {
    res.setHeader('cache-control','no-store');
    res.setHeader('x-content-type-options','nosniff');
    res.setHeader('referrer-policy','no-referrer');
    res.setHeader('x-frame-options','DENY');
    res.setHeader('content-security-policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    let before;
    function ok(data){
      if(before&&revision!==before.revision){
        try{store.write(checkpoint());}catch{deny(503,'本次变更未保存，棋局仍停在上一步。请检查房主电脑的存档目录与可用空间后重试。');}
      }
      before=null;return json(res,200,data);
    }
    try {
      const canHost=validLocation(req);
      const route=req.url;
      if(!route.startsWith('/') || route.includes('?') || route.includes('#')) deny(400,'请使用标准房间地址。');
      if(!route.startsWith('/api/')) {
        if(req.method!=='GET' && req.method!=='HEAD') deny(405,'不支持该方法。');
        if(route==='/') {res.writeHead(302,{location:'/slices/frontier-v2/index.html'});return res.end();}
        if(route==='/favicon.ico'){res.writeHead(204);return res.end();}
        if(!files.has(route)) deny(404,'找不到文件。');
        let file;
        try {file=await realpath(path.join(gameRoot,route));} catch {deny(404,'找不到文件。');}
        const rel=path.relative(gameRoot,file);
        if(rel.startsWith('..'+path.sep) || path.isAbsolute(rel)) deny(404,'找不到文件。');
        const data=await readFile(file);
        res.writeHead(200,{'content-type':types[path.extname(file)],'content-length':data.length});
        return res.end(req.method==='HEAD'?undefined:data);
      }
      if(route==='/api/info' && req.method==='GET'){
        const visible=visibleSeats();
        return json(res,200,{protocol:1,canHost,hostSeat:hostSeat().id,hostClaimed:tokens.has(hostSeat().id),guestClaimed:seats.some(s=>s.mode==='human'),
          started:state!==null,seats:visible,canDraft,canPrefer,canChooseStarter,canSoloPlus,scenarios,editions,difficulties,openSeats:visible.filter(s=>s.mode==='open').map(s=>s.id),recoverSeat:recoverySeat(req,canHost),
          ...(store?{persistent:true,restored,resumeSeats:tokens.has(hostSeat().id)?[...resumeCodes.keys()]:[]}:{})});
      }
      if(route==='/api/state' && req.method==='GET') return json(res,200,snapshot(authenticated(req)));
      if(req.method!=='POST') deny(405,'不支持该方法。');
      if(!(canSoloPlus&&route==='/api/start-solo')&&!(store&&route==='/api/resume-seat')&&!['host','join','config','start','action','rematch','leave','release','recover','pick-faction','cancel-draft','auction-action','bot-faction'].some(e=>route==='/api/'+e)) deny(404,'找不到操作。');
      const data=await body(req);
      // No await from here through the atomic checkpoint and reply: observers cannot see an uncommitted move.
      if(store)before=rollbackPoint();
      if(route==='/api/recover'){
        if(req.headers.origin!=='http://'+req.headers.host) deny(403,'请从原浏览器的房间页面找回席位。');
        if(!keys(data,[])) deny(400,'找回席位格式无效。');
        const id=recoverySeat(req,canHost);
        if(!id) deny(401,'此浏览器没有可找回的席位。');
        return json(res,200,{...snapshot(id),token:tokens.get(id)});
      }
      if(route==='/api/host'){
        if(!keys(data,[])) deny(400,'申领格式无效。');
        if(!canHost) deny(403,'仅房主机的回环地址可以创建大厅。');
        if(tokens.has(hostSeat().id)) deny(409,'房主席位已领取。');
        return ok(claim(hostSeat(),req,res));
      }
      if(route==='/api/resume-seat'){
        if(!keys(data,['seat','code'])||typeof data.seat!=='string'||typeof data.code!=='string')deny(400,'恢复席位格式无效。');
        if(!tokens.has(hostSeat().id))deny(409,'请等待房主重新入座。');
        if(Date.now()-guessWindow>60000){guesses=0;guessWindow=Date.now();}
        if(guesses>=12)deny(429,'配对尝试过于频繁，请稍后重试。');
        const seat=seats.find(s=>s.id===data.seat&&s.mode==='human');
        if(!seat||!same(resumeCodes.get(seat.id),data.code.toLowerCase())){guesses++;deny(403,'席位或一次性恢复码无效。');}
        resumeCodes.delete(seat.id);
        return ok(claim(seat,req,res));
      }
      if(route==='/api/join'){
        if(!keys(data,['code'],['seat'])) deny(400,'加入格式无效。');
        if(!tokens.has(hostSeat().id) || state || draft) deny(409,'大厅尚未开放或对局已经开始。');
        if(Date.now()-guessWindow>60000){guesses=0;guessWindow=Date.now();}
        if(guesses>=12) deny(429,'配对尝试过于频繁，请稍后重试。');
        if(!same(data.code,code)){guesses++;deny(403,'配对码无效。');}
        const seat=seats.find(s=>s.mode==='open' && (data.seat===undefined || s.id===data.seat));
        if(!seat) deny(409,'席位未开放或已被领取。');
        seat.mode='human';
        return ok(claim(seat,req,res));
      }
      const id=authenticated(req);
      if(route==='/api/start-solo'){
        if(id!==hostSeat().id)deny(403,'仅房主可以开启双真人单人盒。');
        const fields=['mode','map','final','human','secondHuman','humanTerrain','secondTerrain','terrain','seed','level'];
        if(!keys(data,['revision','firstSeat','settings'])||!keys(data.settings,fields)||
          fields.some(k=>k==='seed'?!Number.isInteger(data.settings[k]):typeof data.settings[k]!=='string'))deny(400,'双真人单人盒设置无效。');
        checkRevision(data.revision);
        const guests=seats.filter(s=>s.mode==='human');
        if(state||draft||guests.length!==1)deny(409,'双真人单人盒需要在大厅内有房主和一名已入座来宾。');
        const people=[hostSeat(),guests[0]];
        if(!people.some(s=>s.id===data.firstSeat))deny(400,'先手须为已入座的真人席。');
        const other=people.find(s=>s.id!==data.firstSeat),third=seats.find(s=>!people.includes(s));
        let start;
        try{start=model.initialSoloTable({...data.settings,opponent:'simpletons'});}catch{deny(400,'单人盒派系、棋色、地图或难度组合无效。');}
        const ownership={[data.firstSeat]:start.order[0],[other.id]:start.order[1],[third.id]:start.solo.bot};
        settle(start,ownership);lineup=ownership;
        return ok(snapshot(id));
      }
      if(route==='/api/auction-action'){
        if(!keys(data,['revision','cmd']))deny(400,'竞拍格式无效。');checkRevision(data.revision);
        if(!draft?.auction)deny(409,'当前没有竞拍。');
        if(id!==draft.auction.actor)deny(403,'请等到本席竞价。');
        let next;try{next=auctionRules().apply(draft.auction,data.cmd,id);}catch{deny(400,'无效的出价或派系顺位。');}
        advanceAuction(next);return ok(snapshot(id));
      }
      if(route==='/api/bot-faction'){
        if(id!==hostSeat().id)deny(403,'仅房主可以设置电脑席。');
        if(!canPrefer || !keys(data,['revision','seat','faction']))deny(400,'电脑候选派系设置无效。');
        checkRevision(data.revision);
        if(state || draft)deny(409,'轮选开始后不能更换候选派系。');
        const bot=seats.find(s=>s.id===data.seat && s.mode.startsWith('ai.'));
        if(!bot || (data.faction!=='auto' && ![...(model.fireIceSeats||model.classicSeats),...(model.fanSeats||[])].includes(data.faction)))deny(400,'请选择电脑席与可用派系。');
        if(data.faction==='auto')delete bot.preferredFaction;
        else bot.preferredFaction=data.faction;
        revision++;return ok(snapshot(id));
      }
      if(route==='/api/pick-faction' || route==='/api/cancel-draft'){
        const cancel=route==='/api/cancel-draft';
        const extra=!cancel && hasFire(draft?.scenario) && immediateTerrain.has(data.faction);
        const iceFavor=extra&&data.faction==='ice-maidens';
        if(!keys(data,cancel?['revision']:['revision','faction',...(extra?['terrain']:[]),...(iceFavor?['favor']:[])]))deny(400,'轮选格式无效。');
        checkRevision(data.revision);
        if(!draft||(!cancel&&draft.auction))deny(409,'当前没有待选派系。');
        if(cancel){
          if(id!==hostSeat().id)deny(403,'仅房主可以取消轮选。');
          draft=null;revision++;
        }else{
          if(id!==draft.active)deny(403,'请等待当前席位选择派系。');
          if(!draft.available.includes(data.faction))deny(400,'该派系或同色棋具已不可选。');
          if(extra && !draft.terrainChoices.includes(data.terrain))deny(400,'起始地形已被占用或无效。');
          if(iceFavor && (typeof data.favor!=='string'||!Object.hasOwn(model.favors,data.favor)||(!hasSea(draft.scenario)&&data.favor.startsWith('ms-'))))deny(400,'起始恩惠无效。');
          advanceDraft({...draft.picks,[id]:data.faction},{...draft.startTerrains,...(extra?{[data.faction]:data.terrain}:{})},iceFavor?data.favor:draft.iceFavor);
        }
        return ok(snapshot(id));
      }
      if(route==='/api/leave' || route==='/api/release'){
        const release=route==='/api/release';
        if((id===hostSeat().id)!==release) deny(403,release?'仅房主可以释放访客席位。':'房主须留在本桌。');
        if(!keys(data,release?['revision','seat']:['revision'])) deny(400,'退席格式无效。');
        checkRevision(data.revision);
        if(state || draft) deny(409,'仅在大厅等待开局时可以退席。');
        const seat=seats.find(s=>s.id===(release?data.seat:id));
        if(!seat || seat.mode!=='human') deny(409,'该席位并非已入座的访客。');
        if(!release && recoverySeat(req,canHost)===seat.id) setCookie(req,res,'',0);
        tokens.delete(seat.id);recovery.delete(seat.id);resumeCodes.delete(seat.id);
        seat.mode='open'; revision++;
        return ok(release?snapshot(id):{left:true,revision});
      }
      if(route==='/api/rematch') {
        if(id!==hostSeat().id) deny(403,'仅房主可以重开大厅。');
        if(!keys(data,['revision'])) deny(400,'重开格式无效。');
        checkRevision(data.revision);
        if(state?.phase!=='done') deny(409,'须等本场对局结束后重开大厅。');
        state=null;lineup=null;revision++;
        return ok(snapshot(id));
      }
      if(route==='/api/config' || route==='/api/start'){
        if(id!==hostSeat().id) deny(403,'仅房主可以设置大厅。');
        if(state || draft) deny(409,'开局或轮选开始后无法更改席位。');
        if(route==='/api/config') {
          if(!keys(data,['revision','seat','mode'])||!modes.has(data.mode)) deny(400,'席位配置格式无效。');
          checkRevision(data.revision);
          const seat=seats.find(s=>s.id===data.seat);
          if(!seat || seat.mode==='host'||seat.mode==='human') deny(409,'已有人就座或席位不存在。');
          seat.mode=data.mode;if(!data.mode.startsWith('ai.'))delete seat.preferredFaction;revision++;
        } else {
          const firstParam=canChooseStarter?['firstSeat']:[];
          if(editions.length)firstParam.push('edition');
          const sea=hasSea(data.scenario),fire=hasFire(data.scenario);
          const expansion=(sea||fire) && scenarios?.includes(data.scenario);
          if(expansion || data.scenario==='classic-base-draw')firstParam.push('settings');
          const wantsDraft=canDraft && keys(data,['revision','scenario','seed','draft'],firstParam) && data.draft===true;
          const wantsAuction=expansion && fire && keys(data,['revision','scenario','seed','auction'],firstParam.filter(k=>k!=='firstSeat')) && data.auction===true;
          const seeded=(keys(data,['revision','scenario','seed'],firstParam) || wantsDraft || wantsAuction) && (data.scenario==='classic-base-draw'||expansion) &&
            scenarios?.includes(data.scenario) && Number.isInteger(data.seed) && data.seed>=0 && data.seed<=0xffffffff;
          if(!keys(data,['revision']) && !(keys(data,['revision','scenario']) && scenarios?.includes(data.scenario)) && !seeded) deny(400,'开局格式无效。');
          if(expansion && (!seeded || !(wantsDraft||wantsAuction)))deny(400,'扩展开局须指定局号及派系分配方式。');
          const maps=require(path.join(gameRoot,'slices/frontier-v2/merchants-map.js')).keys;
          const finals=sea?(fire?[...finalTiles,'trade-markers']:['random','none','trade-markers']):finalTiles;
          if(expansion && Object.hasOwn(data,'settings') && !(keys(data.settings,['map','final','variableOrder'],[...(sea?['preferNew']:[]),'landscapes','fanFactions']) &&
              maps.includes(data.settings.map) && finals.includes(data.settings.final) &&
              typeof data.settings.variableOrder==='boolean' && (fire || !data.settings.variableOrder) &&
              (!Object.hasOwn(data.settings,'preferNew')||typeof data.settings.preferNew==='boolean') &&
              (!Object.hasOwn(data.settings,'landscapes')||typeof data.settings.landscapes==='boolean') &&
              (!Object.hasOwn(data.settings,'fanFactions')||typeof data.settings.fanFactions==='boolean')))deny(400,'扩展设置无效。');
          if(!expansion && Object.hasOwn(data,'settings') && !(data.scenario==='classic-base-draw' && keys(data.settings,[],['map','landscapes','fanFactions']) &&
              (data.settings.landscapes===true || data.settings.fanFactions===true || (typeof data.settings.map==='string' && data.settings.map!=='original' && maps.includes(data.settings.map))) &&
              (!Object.hasOwn(data.settings,'map')||(typeof data.settings.map==='string' && data.settings.map!=='original' && maps.includes(data.settings.map))) &&
              (!Object.hasOwn(data.settings,'landscapes')||data.settings.landscapes===true) &&
              (!Object.hasOwn(data.settings,'fanFactions')||data.settings.fanFactions===true)))deny(400,'基础版附加设置无效。');
          if(Object.hasOwn(data,'edition') && !(seeded && editions.includes(data.edition)))deny(400,'基础牌池版次无效。');
          checkRevision(data.revision);
          if(seats.some(s=>s.mode==='open')) deny(409,'开放席仍空着，可改为电脑或关闭。');
          let order=seats.filter(s=>s.mode!=='closed').map(s=>s.id);
          if(order.length<2) deny(409,'至少需要两个席位。');
          if(Object.hasOwn(data,'firstSeat')){
            const index=order.indexOf(data.firstSeat);
            if(!seeded || index<0)deny(400,'先手须为本局的有效席位。');
            order=order.slice(index).concat(order.slice(0,index));
          }
          if(wantsDraft||wantsAuction){
            const settings=expansion?(data.settings||{map:sea?'lakes':'original',final:'random',variableOrder:false}):data.settings;
            const deal=sea?require(path.join(gameRoot,'slices/frontier-v2/merchants-components.js')).draw(order,data.seed,data.edition,!!settings?.preferNew):drawRules.draw(order,data.seed,data.edition);
            draft={order,seed:data.seed,...(data.edition?{edition:data.edition}:{}),deal,
              ...(expansion?{scenario:data.scenario,settings}:settings?{settings}:{})};
            if(wantsAuction)advanceAuction(auctionRules().create(order,data.seed,!!settings?.fanFactions));else advanceDraft({});
          }else settle(model.initial(order,data.scenario,data.seed,data.edition,data.settings));
        }
      } else {
        if(!keys(data,['revision','cmd']) || !data.cmd || typeof data.cmd!=='object' || Array.isArray(data.cmd)) deny(400,'行动格式无效。');
        checkRevision(data.revision);
        if(!state) deny(409,'请先在大厅开始对局。');
        const faction=lineup?.[id]||id;
        if(model.actor(state)!==faction) deny(403,'请等待当前席位作出决定。');
        let next;
        try {next=model.dispatch(state,data.cmd,faction);} catch {deny(400,'规则不允许这项行动。');}
        settle(next);
      }
      return ok(snapshot(id));
    }catch(err){
      if(before){rollback(before);res.removeHeader('set-cookie');}
      if(!res.headersSent)json(res,err.status||500,{error:err.status?err.message:'房间未能处理请求。'});
    }
  }
  return {handler,joinUrls,restoreRoom,get restored(){return restored;}};
}

// Preview and import use the same replay and seat checks as reopening a room,
// without opening a socket, creating a save file or reserving a writer.
function validateCheckpoint(payload){
  const gameRoot=path.resolve(__dirname,'..'),model=require('../slices/frontier-v2/model.js');
  createRoomSession(gameRoot,model,null,null).restoreRoom(payload);
  return true;
}

async function startRoom({bind,port=8790,gameRoot=path.resolve(__dirname,'..'),model,saveFile}={}) {
  const local='127.0.0.1',interfaces=lanAddresses();
  if(bind===undefined)bind=interfaces[0]||local;
  if(bind!==local&&!interfaces.includes(bind))throw Error('--bind 须为 127.0.0.1 或本机网卡的私网 IPv4。');
  if(!Number.isInteger(port)||port<0||port>65535)throw Error('端口须为 0 至 65535 的整数。');
  gameRoot=await realpath(gameRoot);
  model ||= require(path.join(gameRoot,'slices/frontier-v2/model.js'));
  const files=await publicFiles(gameRoot),servers=[];
  let store,session;
  try{
    if(saveFile!==undefined)store=require('./room-store.cjs').openStore(saveFile);
    session=createRoomSession(gameRoot,model,files,store);
    if(store){
      const previous=store.read();
      if(previous!==null){
        try{session.restoreRoom(previous);}catch{throw Error('房间存档无效或与现版规则不兼容，已保留原文件。可用 --save-file 指向另一文件开新房。');}
      }
    }
    for(const ip of new Set([local,bind])){
      const server=http.createServer({maxHeaderSize:8192,headersTimeout:10000,requestTimeout:15000},session.handler);
      servers.push(server);
      await listen(server,port,ip);
      port=server.address().port;
      if(ip!==local)session.joinUrls.push('http://'+ip+':'+port+'/');
    }
  }catch(e){await Promise.all(servers.map(stop));store?.close();throw e;}
  let closing;
  return {port,localUrl:'http://'+local+':'+port+'/',joinUrls:session.joinUrls,restored:session.restored,close:()=>closing??=Promise.all(servers.map(stop)).finally(()=>store?.close())};
}

function parseArgs(argv) {
  const options={};
  for(let i=0;i<argv.length;i++){
    const key=argv[i],val=argv[++i];
    if(!val || !['--bind','--port','--save-file'].includes(key)) throw Error('用法：node game/lan/host.cjs [--bind 私网IPv4] [--port 8790] [--save-file 存档路径]');
    if(key==='--port' && !/^\d+$/.test(val)) throw Error('端口须为整数。');
    options[key==='--save-file'?'saveFile':key.slice(2)]=key==='--port'?Number(val):val;
  }
  return options;
}
module.exports={startRoom,validateCheckpoint};
if(require.main===module) (async()=>{
  const opts=parseArgs(process.argv.slice(2));
  opts.saveFile=path.resolve(opts.saveFile||path.join(require('./room-library.cjs').defaultDir(),'room.json'));
  const room=await startRoom(opts);
  console.log((room.restored?'已恢复房间：':'房间自动存档：')+opts.saveFile);
  console.log('房主在这台电脑打开：'+room.localUrl);
  if(room.joinUrls.length) console.log('访客在同一可信局域网打开：'+room.joinUrls.join('、')+'（配对码在房主页内显示）。');
  else console.log('仅回环模式。只有这台电脑可以连接。');
  console.log('Ctrl+C 关闭房间。下次使用相同存档启动可续局；房主重新领席后，将各席的一次性恢复码分别交给原来宾。');
  for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>{room.close().catch(()=>{process.exitCode=1;});});
})().catch(e=>{console.error(e.code==='EADDRINUSE'?'端口已被占用，请使用 --port 指定空闲端口。':e.message); process.exitCode=1;});
