'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Readable,Writable,PassThrough}=require('node:stream');
const {runMenu,parseArgs}=require('./room-menu.cjs');

function fixtures(){
  const tables=[{id:'default',name:'默认牌桌',file:'room.json',summary:'待开局'}],copies=[],calls=[];
  return {calls,lib:{
    listTables:()=>tables,listBackups:()=>copies,
    createTable(name){if(tables.some(t=>t.name===name))throw Error('牌桌重名');const t={id:'table-'+tables.length,name,file:name+'.json',summary:'待开局'};tables.push(t);calls.push(['create',name]);return t;},
    backup(id,name){const b={id:'b-'+copies.length,name,summary:'第二轮',sourceName:tables.find(t=>t.id===id).name,createdAt:'2026-11-29T01:23:45.000Z'};copies.push(b);calls.push(['backup',id,name]);return b;},
    fork(id,name){this.createTable(name);calls.push(['fork',id,name]);return tables.at(-1);}
  }};
}
async function session(lines,fixtures,host){
  const chunks=[],output=new Writable({write(chunk,enc,next){chunks.push(chunk.toString());next();}});
  const input=Readable.from(lines.map(l=>l+'\n'));
  await runMenu({input,output,library:fixtures.lib,port:0,bind:'127.0.0.1',startRoom:host||(()=>{throw Error('unexpected room');})});
  return chunks.join('');
}
test('menu creates named tables, takes named snapshots, and forks into a new table without touching the source',async()=>{
  const f=fixtures(),out=await session(['4','2','晚场','3','2','中盘','4','1','接续局','0'],f);
  assert.deepEqual(f.calls,[['create','晚场'],['backup','table-1','中盘'],['create','接续局'],['fork','b-0','接续局']]);
  for(const word of ['暂无备份','晚场','中盘','接续局'])assert.match(out,new RegExp(word));
  assert.match(out,/中盘[^\n]+来源：晚场[^\n]+2026-11-29 01:23:45 UTC/);
});
test('validation, cancellation, and EOF never open a room or silently create a save',async()=>{
  const f=fixtures(),out=await session(['2','0','1','9','0','3','1','','2','默认牌桌','4','1','1','q','2'],f);
  assert.deepEqual(f.calls,[]);assert.match(out,/重名/);assert.match(out,/编号/);
});
test('a busy port can be changed and closing a live table is awaited; running backup uses the same seat table',async()=>{
  const f=fixtures(),settings=[];let closed=false;
  const out=await session(['1','1','100000','8790','0','3','结算前','0','0'],f,async arg=>{
    settings.push(arg);if(arg.port===8790)throw Object.assign(Error('busy'),{code:'EADDRINUSE'});
    return {localUrl:'http://127.0.0.1:50201/',joinUrls:['http://192.168.1.8:50201/'],close:async()=>{closed=true;}};
  });
  assert.deepEqual(settings,[{saveFile:'room.json',bind:'127.0.0.1',port:8790},{saveFile:'room.json',bind:'127.0.0.1',port:0}]);
  assert.deepEqual(f.calls,[['backup','default','结算前']]);assert.ok(closed);
  for(const marker of ['端口','占用','127.0.0.1:50201','192.168.1.8:50201'])assert.ok(out.includes(marker));
});
test('input ending during a live room closes the listener and preserves the save',async()=>{
  let closed=0;const out=await session(['1','1',''],fixtures(),async()=>({localUrl:'test',joinUrls:[],close:async()=>{closed++;}}));
  assert.equal(closed,1);assert.match(out,/房主/);
});
test('a live writer or invalid record is reported, never replaced with a fresh table',async()=>{
  const f=fixtures();const out=await session(['1','1','','0'],f,async()=>{throw Error('原存档占用');});
  assert.match(out,/原存档占用/);assert.deepEqual(f.calls,[]);
});
test('a table must still exist and pass the catalog check immediately before launch',async()=>{
  for(const status of ['invalid','gone']){
    const f=fixtures();let calls=0,opened=0;
    const original=f.lib.listTables()[0],replacement={id:'other',file:'other.json',name:'另一桌',summary:'待开局'};
    f.lib.listTables=()=>++calls===1?[original]:status==='gone'?[replacement]:[replacement,{...original,status}];
    const out=await session(['1','1','','0'],f,async()=>{opened++;throw Error('must not run');});
    assert.equal(opened,0);assert.match(out,/重新选择|原件保留/);
  }
});
test('interrupting a running menu closes the room once and removes signal handlers',async()=>{
  const input=new PassThrough(),output=new Writable({write(c,e,next){next();}});
  const old=process.listenerCount('SIGINT');let closed=0,ready;
  const started=new Promise(resolve=>{ready=resolve;});
  const menu=runMenu({library:fixtures().lib,input,output,startRoom:async()=>{ready();return {localUrl:'test',joinUrls:[],close:async()=>{closed++;}};}});
  input.write('1\n1\n0\n');await started;process.emit('SIGINT');await menu;
  assert.equal(closed,1);assert.equal(process.listenerCount('SIGINT'),old);input.destroy();
});
test('CLI preserves spaces in paths and validates ports, missing parameters and duplicate flags',()=>{
  assert.deepEqual(parseArgs(['--dir','D:/space name','--bind','127.0.0.1','--port','0']),{dir:'D:/space name',bind:'127.0.0.1',port:0});
  for(const args of [['--port'],['--port','70000'],['--bad','a'],['--dir','--port'],['--port','1','--port','2']])assert.throws(()=>parseArgs(args));
});
