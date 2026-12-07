'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{setTimeout:delay}=require('node:timers/promises');
const root=path.resolve(__dirname,'..');
let chromium;try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
function openMenu(profile){
  const win=process.platform==='win32',cmd=win?process.env.ComSpec:process.execPath;
  const args=[...(win?['/d','/c','管理局域网存档.cmd']:['lan/room-menu.cjs']),'--bind','127.0.0.1','--port','0'];
  const proc=spawn(cmd,args,{cwd:root,env:{...process.env,LOCALAPPDATA:profile,XDG_DATA_HOME:profile},windowsHide:true,stdio:'pipe'});
  let out='';const end=once(proc,'close');
  for(const stream of [proc.stdout,proc.stderr]){stream.setEncoding('utf8');stream.on('data',chunk=>{out+=chunk;});}
  proc.stdin.on('error',()=>{});
  const send=(...lines)=>proc.stdin.write(lines.join('\n')+'\n');
  async function address(){
    for(let i=0;i<180;i++){const m=/http:\/\/127\.0\.0\.1:\d+\//.exec(out);if(m)return m[0];if(proc.exitCode!==null)break;await delay(70);}
    throw Error('menu did not open room: '+out.slice(-800));
  }
  async function close(){if(!proc.stdin.destroyed&&!proc.stdin.writableEnded)proc.stdin.end();const [code]=await end;assert.equal(code,0,'menu exit: '+out.slice(-500));return out;}
  return {send,address,close};
}
async function click(page,route,selector){
  const [r]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/'+route),page.locator(selector).click()]);
  assert.equal(r.status(),200,route);return r.json();
}
async function run(){
  const successor=process.argv.includes('--succession'),hostSeat=successor?'engineers':'witches',guestSeat=successor?'witches':'engineers';
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tm-portable-menu-')),source=path.join(dir,'旧房主'),dest=path.join(dir,'新房主'),media=path.join(dir,'U 盘');
  const outbound=path.join(media,'周末 夜场.tmroom'),arrived=path.join(dest,'带回的 备份.tmroom');
  let b;const menus=[];
  try{
    await fs.mkdir(media);await fs.mkdir(dest);b=await chromium.launch();
    const player=async(url,width)=>{const p=await b.newPage({viewport:{width,height:900}});await p.goto(url);p.setDefaultTimeout(12000);await p.locator('#lanDialog[open]').waitFor();return p;};
    const sourceMenu=openMenu(source);menus.push(sourceMenu);sourceMenu.send('1','1','0');
    const first=await sourceMenu.address(),h=await player(first,1440),g=await player(first,320);
    const owner=await click(h,'host','#hostRoom');await g.locator('#joinSeat').selectOption('engineers');await g.locator('#joinCode').fill(owner.code);
    const guest=await click(g,'join','#joinRoom');await h.waitForFunction(()=>!document.querySelector('#startRoom').disabled);
    await click(h,'start','#startRoom');await h.locator('[data-cell="C4"]').click();const frozen=await click(h,'action','#perform');
    assert.equal(frozen.state.offer.to,'engineers');assert.ok(frozen.seats.some(s=>s.mode.startsWith('ai.')));
    sourceMenu.send('3','升级后吸魔','5','1','"'+outbound+'"','0','0');const oldOut=await sourceMenu.close();
    assert.match(oldOut,/已导出/);await h.close();await g.close();
    // The destination receives one file; the source library is offline.
    await fs.copyFile(outbound,arrived);await fs.rename(source,path.join(dir,'离线的旧主机'));
    const incoming=openMenu(dest);menus.push(incoming);incoming.send('6','"'+arrived+'"',successor?'2':'','移机周末局','1','2','0');
    const second=await incoming.address(),h2=await player(second,1440),g2=await player(second,320);
    const resumed=await click(h2,'host','#hostRoom');assert.equal(resumed.seat,hostSeat);assert.equal(resumed.playingAs,hostSeat);
    assert.deepEqual(resumed.state,frozen.state);assert.deepEqual(resumed.lineup,frozen.lineup);
    const roles=frozen.seats.map(s=>({...s,mode:s.id===hostSeat?'host':s.id===guestSeat?'human':s.mode}));
    assert.deepEqual(resumed.seats,roles);
    assert.equal((await fetch(new URL('api/state',second),{headers:{authorization:'Bearer '+guest.token}})).status,401);
    const ticket=await h2.locator('#resumeCodes [data-seat="'+guestSeat+'"]').innerText();await g2.locator('#resumeSeat').selectOption(guestSeat);await g2.locator('#resumeCode').fill(ticket);
    const again=await click(g2,'resume-seat','#resumeRoom');assert.notEqual(again.token,successor?owner.token:guest.token);assert.equal(again.playingAs,guestSeat);assert.ok(!again.resumeCodes);
    if(successor){
      // The former host claiming its guest seat advances the room revision.
      await h2.waitForResponse(async r=>new URL(r.url()).pathname==='/api/state'&&r.ok()&&(await r.json()).revision===again.revision);
      await h2.locator('#closeRoom').click();
    }
    const continued=await click(successor?h2:g2,'action','#decline');assert.equal(continued.state.actions[frozen.state.actions.length].accept,false);
    incoming.send('0','0');const newOut=await incoming.close();
    for(const word of ['导入预览','升级后吸魔','已导入新桌','移机周末局'])assert.ok(newOut.includes(word));
    assert.deepEqual(await fs.readFile(arrived),await fs.readFile(outbound));
    console.log('PASS: menu import, host='+hostSeat+', returning guest='+guestSeat+'; new credentials, original factions and C4 leech respondent.');
  }finally{
    try{if(b)await b.close();}finally{try{await Promise.all(menus.map(m=>m.close()));}finally{if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('tm-portable-menu-'))await fs.rm(dir,{recursive:true,force:true});}}
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
