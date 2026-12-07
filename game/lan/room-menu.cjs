'use strict';
const readline=require('node:readline');
const usage='用法：node game/lan/room-menu.cjs [--dir 存档目录] [--bind 私网IPv4] [--port 8790]';
function portNumber(text){
  if(!/^\d{1,5}$/.test(text)||Number(text)>65535)throw Error('端口须为 0 至 65535 的整数。');
  return Number(text);
}
function parseArgs(args){
  const options={};
  for(let i=0;i<args.length;i+=2){
    const key=args[i],v=args[i+1];
    if(!['--dir','--bind','--port'].includes(key)||!v||v.startsWith('--')||Object.hasOwn(options,key.slice(2)))throw Error(usage);
    options[key.slice(2)]=key==='--port'?portNumber(v):v;
  }
  return options;
}
async function runMenu({dir,port=8790,bind,library,input=process.stdin,output=process.stdout,startRoom=require('./host.cjs').startRoom}={}){
  const lib=library||require('./room-library.cjs').openLibrary(dir);
  const rl=readline.createInterface({input,output,terminal:!!(input.isTTY&&output.isTTY),crlfDelay:Infinity});
  const lines=rl[Symbol.asyncIterator](),end=Symbol('end');
  let interrupted=false;
  const interrupt=()=>{interrupted=true;rl.close();};
  rl.on('SIGINT',interrupt);process.once('SIGINT',interrupt);process.once('SIGTERM',interrupt);
  const write=s=>output.write(s+'\n');
  const report=e=>write('操作未完成：'+e.message);
  async function ask(prompt){
    if(interrupted)throw end;
    output.write(prompt+'：');const answer=await lines.next();
    if(answer.done||interrupted)throw end;
    return answer.value.trim();
  }
  function list(rows){
    rows.forEach((r,i)=>{
      const source=r.sourceName&&r.createdAt?'　来源：'+r.sourceName+'　'+r.createdAt.slice(0,19).replace('T',' ')+' UTC':'';
      write('  '+(i+1)+'. '+r.name+'　'+r.summary+source);
    });
  }
  async function pick(rows,kind){
    if(!rows.length){write('暂无'+kind+'。');return null;}
    list(rows);
    for(;;){
      const s=await ask(kind+'编号（0 或回车返回）');
      if(!s||s==='0')return null;
      if(/^[1-9]\d*$/.test(s)&&Number(s)<=rows.length)return rows[Number(s)-1];
      write('编号不在列表内。');
    }
  }
  async function nameFor(prompt){
    const s=await ask(prompt+'（0 或回车返回）');return s==='0'?'':s;
  }
  async function fileFor(prompt){
    const s=await nameFor(prompt+'的完整 .tmroom 文件路径');
    return s.length>=2&&s.startsWith('"')&&s.endsWith('"')?s.slice(1,-1):s;
  }
  async function pickHost({humanSeats,hostSeat}){
    if(!humanSeats?.length)return hostSeat;
    const factions=require('../slices/frontier-v2/model.js').factions;
    write('新房主沿用原席位和派系：');
    humanSeats.forEach(({id,faction},i)=>write('  '+(i+1)+'. '+factions[id].name+'席　'+
      (faction?'本局派系：'+factions[faction].name:'本局派系待定')+(id===hostSeat?'　原房主':'　原来宾')));
    if(humanSeats.length===1)return hostSeat;
    for(;;){
      const s=await ask('新房主的原席位编号（回车保留原房主，0 取消导入）');
      if(s==='0')return null;
      if(!s)return hostSeat;
      if(/^[1-9]\d*$/.test(s)&&Number(s)<=humanSeats.length)return humanSeats[Number(s)-1].id;
      write('请选择已入座的真人编号。');
    }
  }
  async function backup(table){
    const name=await nameFor('备份名称');if(!name)return;
    const b=lib.backup(table.id,name);write('已保存备份：'+b.name);
  }
  async function exportBackup(table){
    const rows=lib.listBackups().filter(b=>!table||b.sourceName===table.name);
    const b=await pick(rows,'备份');if(!b)return;
    const file=await fileFor('新建');
    if(file)write('已导出备份：'+lib.exportBackup(b.id,file).file);
  }
  async function serve(table){
    let room;
    for(;;){
      const s=await ask('开房端口（回车用 '+port+'，0 自动分配，q 返回）');if(s.toLowerCase()==='q')return;
      let p;try{p=s?portNumber(s):port;}catch(e){report(e);continue;}
      const current=lib.listTables().find(t=>t.id===table.id);
      if(!current||current.file!==table.file)throw Error('牌桌目录已变更，请重新选择。');
      if(current.status==='invalid')throw Error('牌桌记录无效，原件保留。');
      try{room=await startRoom({saveFile:table.file,port:p,...(bind?{bind}:{})});break;}
      catch(e){if(e.code!=='EADDRINUSE')throw e;write('端口已占用，请改用其他端口或输入 0 自动分配。');}
    }
    try{
      write((room.restored?'已恢复牌桌：':'牌桌已开放：')+table.name);
      write('房主在这台电脑打开：'+room.localUrl);
      for(const url of room.joinUrls)write('访客在同一可信局域网打开：'+url);
      if(!room.joinUrls.length)write('仅回环模式；其他设备无法加入。');
      for(;;){
        const s=await ask('3 备份当前牌桌　5 导出本桌备份　0 关闭房间并返回菜单');
        if(s==='0')break;
        if(s==='3'||s==='5'){
          try{if(s==='3')await backup(table);else await exportBackup(table);}
          catch(e){if(e===end)throw e;report(e);}
        }else write('请输入 3、5 或 0；关闭窗口也会停止房间服务。');
      }
    }finally{await room.close();write('房间已关闭，存档保留。');}
  }
  try{
    for(;;){
      write('\n《神秘大地》局域网存档管理');
      const tables=lib.listTables();list(tables);
      write('1 开房或续局　2 新建牌桌　3 备份牌桌　4 从备份另开牌桌');
      write('5 导出备份文件　6 从文件导入新桌　0 退出');
      const op=await ask('操作编号');
      try{
        if(op==='0')break;
        if(op==='1'||op==='3'){const t=await pick(tables,'牌桌');if(t){if(op==='1')await serve(t);else await backup(t);}continue;}
        if(op==='2'){const name=await nameFor('新桌名称');if(name)write('已新建牌桌：'+lib.createTable(name).name);continue;}
        if(op==='4'){
          const b=await pick(lib.listBackups(),'备份');if(!b)continue;
          const name=await nameFor('新桌名称，原桌保留');if(name)write('已从备份建立新桌：'+lib.fork(b.id,name).name);continue;
        }
        if(op==='5'){await exportBackup();continue;}
        if(op==='6'){
          const file=await fileFor('待导入');if(!file)continue;
          const preview=lib.inspectTransfer(file);
          write('导入预览');list([preview]);
          const hostSeat=await pickHost(preview);if(hostSeat===null)continue;
          const name=await nameFor('导入的新桌名称，保留已有牌桌');if(!name)continue;
          const table=lib.importTransfer(file,name,preview.fingerprint,hostSeat);
          write('已导入新桌：'+table.name+'。选 1 开房后可领回原席位。');continue;
        }
        write('请输入菜单中的操作编号。');
      }catch(e){if(e===end)throw e;report(e);}
    }
  }catch(e){if(e!==end)throw e;}
  finally{rl.off('SIGINT',interrupt);process.off('SIGINT',interrupt);process.off('SIGTERM',interrupt);rl.close();}
}
module.exports={runMenu,parseArgs};
if(require.main===module)Promise.resolve().then(()=>runMenu(parseArgs(process.argv.slice(2)))).catch(e=>{console.error(e.message);process.exitCode=1;});
