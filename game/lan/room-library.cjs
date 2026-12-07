'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto'),{readCheckpoint,encodeCheckpoint}=require('./room-store.cjs'),transfer=require('./room-transfer.cjs');
const defaultName='默认房间',areas={table:'tables',backup:'backups'};
const normal=name=>name.normalize('NFKC').toLowerCase();
const fileId=(kind,name)=>kind+'-'+createHash('sha256').update(normal(name)).digest('hex');
const validId=(kind,id)=>typeof id==='string'&&id.length===kind.length+65&&id.startsWith(kind+'-')&&/^[a-f0-9]{64}$/.test(id.slice(kind.length+1));
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function defaultDir(){
  const base=process.platform==='win32'?(process.env.LOCALAPPDATA||path.join(os.homedir(),'AppData','Local')):(process.env.XDG_DATA_HOME||path.join(os.homedir(),'.local','share'));
  return path.resolve(base,'TerraMystica','lan');
}
function title(value){
  if(typeof value!=='string')throw Error('请输入名称。');
  const name=value.normalize('NFKC').trim();
  if(!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,31}$/u.test(name)||/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(name))throw Error('名称限 1–32 个文字、数字、空格、短横线或下划线，首位须为文字或数字。');
  return name;
}
function stat(file){try{return fs.lstatSync(file);}catch(e){if(e.code==='ENOENT')return null;throw e;}}
function directory(file,create=false){
  let s=stat(file);
  if(!s&&create){fs.mkdirSync(file,{recursive:true,mode:0o700});s=fs.lstatSync(file);}
  if(s&&!s.isDirectory())throw Error('存档库目录无效；保留原文件。');
  return !!s;
}
function summary(p){
  const game=require('../slices/frontier-v2/model.js');
  if(!plain(p)||![1,2].includes(p.format)||!Number.isSafeInteger(p.revision)||p.revision<0||
    Object.keys(p).length!==6||!['game','draft','lineup'].every(k=>Object.hasOwn(p,k))||
    !Array.isArray(p.seats)||p.seats.length!==game.seats.length||p.seats.filter(s=>s?.mode==='host').length!==1||
    (p.format===1&&p.seats[0]?.mode!=='host')||!p.seats.every((s,i)=>s?.id===game.seats[i]&&
      ['host','human','open','closed',...game.difficulties.map(d=>'ai.'+d)].includes(s.mode)))throw Error('房间记录无效。');
  let phase='大厅';
  if(p.game!==null){
    const state=game.decode(p.game);
    if(p.draft!==null||game.encode(state)!==p.game)throw Error('房间棋谱无效。');
    phase=(state.solo?'简朴族':'普通混合局')+' · '+(state.phase==='done'?'终局':'第 '+state.round+' 轮')+' · '+state.actions.length+' 手';
  }else if(p.draft!==null){
    if(!plain(p.draft)||!Array.isArray(p.draft.order)||!p.draft.order.includes(p.draft.active)||p.lineup!==null)throw Error('开局记录无效。');
    phase=p.draft.auction?'竞拍':'轮选';
  }else if(p.lineup!==null)throw Error('大厅记录无效。');
  return phase+' · 修订 '+p.revision;
}
function hostChoices(p){
  const humans=p.seats.filter(s=>s.mode==='human'||s.mode==='host');
  return {hostSeat:humans.find(s=>s.mode==='host').id,humanSeats:humans.map(({id})=>({
    id,faction:p.game!==null?(p.lineup?.[id]??id):(!p.draft?.auction&&p.draft?.picks?.[id])||null
  }))};
}
function assignHost(p,id){
  if(id===undefined)return p;
  const next=p.seats.find(s=>s.id===id);
  if(!next||!['human','host'].includes(next.mode))throw Error('仅可由备份中已入座的真人接任房主。');
  if(next.mode==='host')return p;
  // A handoff changes room permissions, not game seats, faction ownership or the pending turn.
  const updated={...p,format:p.seats[0].id===id?1:2,seats:p.seats.map(s=>
    s.id===id?{...s,mode:'host'}:s.mode==='host'?{...s,mode:'human'}:s)};
  require('./host.cjs').validateCheckpoint(updated);
  return updated;
}
function writeNew(file,content){
  const fd=fs.openSync(file,'wx',0o600);
  try{fs.writeFileSync(fd,content,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
}
function openLibrary(dir=defaultDir()){
  const root=path.resolve(dir);
  function area(kind,create=false){
    const place=path.join(root,areas[kind]);
    return directory(root,create)&&directory(place,create)?place:null;
  }
  function metadata(kind,id){
    if(kind==='table'&&id==='default'){
      directory(root);return {id,name:defaultName,file:path.join(root,'room.json')};
    }
    if(!validId(kind,id))throw Error('无效的牌桌或备份编号。');
    const place=area(kind),entry=place&&path.join(place,id);
    if(!entry||!directory(entry))throw Error('找不到牌桌或备份。');
    const file=path.join(entry,'entry.json'),s=stat(file);
    if(!s?.isFile()||s.nlink!==1||s.size>2048)throw Error('名称记录无效。');
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    if(!plain(data)||data.version!==1||title(data.name)!==data.name||fileId(kind,data.name)!==id)throw Error('名称记录损坏。');
    const row={id,name:data.name,file:path.join(entry,'room.json')};
    if(kind==='backup'){
      if(title(data.sourceName)!==data.sourceName||typeof data.createdAt!=='string'||
        !Number.isFinite(Date.parse(data.createdAt))||new Date(data.createdAt).toISOString()!==data.createdAt)throw Error('备份记录损坏。');
      Object.assign(row,{sourceName:data.sourceName,createdAt:data.createdAt});
    }
    return row;
  }
  function item(kind,id){
    let row={id,name:'未识别记录 '+id.slice(-6)};
    try{
      row=metadata(kind,id);const snap=readCheckpoint(row.file);
      if(!snap){if(kind==='backup')throw Error('缺少备份。');return {...row,status:'empty',summary:'待开房'};}
      return {...row,status:'ready',summary:summary(snap.payload)};
    }catch{return {...row,status:'invalid',summary:'记录损坏或不兼容，保留原件'};}
  }
  function list(kind){
    const place=area(kind),ids=(place?fs.readdirSync(place):[]).filter(id=>validId(kind,id));
    const rows=ids.map(id=>item(kind,id));
    rows.sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||'')||a.name.localeCompare(b.name,'zh-CN')||a.id.localeCompare(b.id));
    return kind==='table'?[item('table','default'),...rows]:rows;
  }
  function dataFor(kind,id){
    const row=metadata(kind,id),snap=readCheckpoint(row.file);
    if(!snap)throw Error('尚无已保存的进度。');
    return {row,text:snap.text,payload:snap.payload,progress:summary(snap.payload)};
  }
  function publish(kind,input,copy){
    const name=title(input),id=fileId(kind,name);
    if(kind==='table'&&(name===defaultName||normal(name)==='default'))throw Error('默认房间的名称已保留。');
    const place=area(kind,true),target=path.join(place,id);
    if(stat(target))throw Error('已有同名记录，请使用新名称。');
    const temp=fs.mkdtempSync(path.join(place,'.new-')),data={version:1,name};
    try{
      if(copy){
        writeNew(path.join(temp,'room.json'),copy.text);
        if(kind==='backup')Object.assign(data,{sourceName:copy.row.name,createdAt:new Date().toISOString()});
      }
      writeNew(path.join(temp,'entry.json'),JSON.stringify(data));
      // A published directory is always nonempty; rename cannot replace a concurrent winner.
      fs.renameSync(temp,target);
    }catch(e){
      for(const f of ['entry.json','room.json']){const dest=path.join(temp,f);if(stat(dest))fs.unlinkSync(dest);}
      fs.rmdirSync(temp);
      if(stat(target))throw Error('已有同名记录，请使用新名称。');throw e;
    }
    return {...metadata(kind,id),status:copy?'ready':'empty',summary:copy?copy.progress:'待开房'};
  }
  return {listTables:()=>list('table'),createTable:name=>publish('table',name),listBackups:()=>list('backup'),
    backup:(tableId,label)=>publish('backup',label,dataFor('table',tableId)),
    fork:(backupId,name)=>publish('table',name,dataFor('backup',backupId)),
    exportBackup(backupId,file){
      const {row,payload}=dataFor('backup',backupId);return transfer.exportFile(file,root,row,payload);
    },
    inspectTransfer(file){
      const {checkpoint,...info}=transfer.inspect(file,title);return {...info,summary:summary(checkpoint),...hostChoices(checkpoint)};
    },
    importTransfer(file,name,expectedFingerprint,hostSeat){
      const {checkpoint}=transfer.inspect(file,title,expectedFingerprint);
      const next=assignHost(checkpoint,hostSeat);
      return publish('table',name,{text:encodeCheckpoint(next),progress:summary(next)});
    }};
}
module.exports={openLibrary,defaultDir};
