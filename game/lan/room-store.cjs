'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash,randomBytes}=require('node:crypto');
const limit=8*1024*1024,format='terra-mystica-lan-room';
const nonce=()=>randomBytes(16).toString('hex');
const hash=value=>createHash('sha256').update(value,'utf8').digest('hex');
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function unlinkOwned(file){
  try{fs.unlinkSync(file);}catch(e){if(e.code!=='ENOENT')throw e;}
}
function writer(file){
  // Publish before scanning. Two contenders can both back off, but cannot both
  // succeed. Each removes only a unique marker, never a recycled shared lock.
  const dir=file+'.writers';fs.mkdirSync(dir,{recursive:true,mode:0o700});
  if(!fs.lstatSync(dir).isDirectory())throw Error('存档锁目录无效。');
  const name=process.pid+'-'+nonce(),mine=path.join(dir,name);
  fs.closeSync(fs.openSync(mine,'wx',0o600));
  try{
    for(const entry of fs.readdirSync(dir)){
      if(entry===name)continue;
      const m=/^([1-9]\d{0,9})-[a-f0-9]{32}$/.exec(entry);
      if(!m||Number(m[1])>0x7fffffff)throw Error('存档锁目录含未知记录，原件已保留。');
      try{process.kill(Number(m[1]),0);}catch(e){
        if(e.code==='ESRCH'){unlinkOwned(path.join(dir,entry));continue;}
        if(e.code!=='EPERM')throw e;
      }
      throw Error('该存档已被另一个房间占用。请关闭原房间或指定不同存档。');
    }
    return ()=>unlinkOwned(mine);
  }catch(e){unlinkOwned(mine);throw e;}
}
function raw(file){
  let info;try{info=fs.lstatSync(file);}catch(e){if(e.code==='ENOENT')return null;throw e;}
  if(!info.isFile()||info.nlink!==1||info.size>limit)throw Error('存档类型或大小不受支持，原件已保留。');
  return fs.readFileSync(file,'utf8');
}
function unpack(text){
  if(text===null)return null;
  let obj;try{obj=JSON.parse(text);}catch{throw Error('存档内容损坏，原件已保留。');}
  if(!object(obj)||obj.format!==format||obj.version!==1)throw Error('存档格式或版本不受支持，原件已保留。');
  if(Object.keys(obj).length!==4||!object(obj.payload)||obj.sha256!==hash(JSON.stringify(obj.payload)))throw Error('存档完整性检查失败，原件已保留。');
  return obj.payload;
}
function encodeCheckpoint(payload){
  if(!object(payload))throw Error('存档内容须为对象。');
  const body=JSON.stringify(payload);
  if(!body||body[0]!=='{')throw Error('存档内容无效。');
  const text='{"format":"'+format+'","version":1,"sha256":"'+hash(body)+'","payload":'+body+'}';
  if(Buffer.byteLength(text)>limit)throw Error('存档超过 8 MiB 限制。');
  return text;
}
function replace(file,text){
  const dir=path.dirname(file),temp=path.join(dir,'.tm-checkpoint-'+nonce()+'.tmp');
  const fd=fs.openSync(temp,'wx',0o600);
  try{
    try{fs.writeFileSync(fd,text,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    fs.renameSync(temp,file);
  }catch(e){unlinkOwned(temp);throw e;}
  // The checkpoint is already committed. Some filesystems do not permit
  // syncing directory handles; do not report a rollback after a successful rename.
  if(process.platform!=='win32'){
    try{const d=fs.openSync(dir,'r');try{fs.fsyncSync(d);}finally{fs.closeSync(d);}}catch{}
  }
}
function openStore(file){
  if(typeof file!=='string'||!file.trim())throw Error('须指定房间存档文件。');
  const absolute=path.resolve(file),dir=path.dirname(absolute);
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  file=path.join(fs.realpathSync(dir),path.basename(absolute));
  const release=writer(file);let last,closed=false;
  try{last=raw(file);unpack(last);}catch(e){release();throw e;}
  function unchanged(){
    if(closed)throw Error('存档已关闭。');
    if(raw(file)!==last)throw Error('存档在房间外发生变化，已保留磁盘原件。');
  }
  return {
    read(){unchanged();return unpack(last);},
    write(payload){
      unchanged();
      const text=encodeCheckpoint(payload);
      replace(file,text);last=text;
    },
    close(){if(!closed){release();closed=true;}}
  };
}
// The host atomically replaces a whole file. Verify the same bytes the library will copy.
function readCheckpoint(file){
  const text=raw(file);
  return text===null?null:{text,payload:unpack(text)};
}
module.exports={openStore,readCheckpoint,encodeCheckpoint};
