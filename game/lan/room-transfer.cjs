'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const format='terra-mystica-lan-transfer',limit=8*1024*1024;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const ownKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const sameFile=(a,b)=>a.dev===b.dev&&a.ino===b.ino;

function localPath(input){
  if(typeof input!=='string'||!path.isAbsolute(input)||/^[\\/]{2}/.test(input)||/[\x00-\x1f]/.test(input)||
    path.extname(input).toLowerCase()!=='.tmroom')throw Error('请输入本机或移动盘上 .tmroom 文件的完整路径。');
  if(process.platform==='win32'&&(!/^[a-z]:[\\/]/i.test(input)||input.slice(3).split(/[\\/]/).some(s=>/[<>:"|?*]/.test(s)||
    /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s))))throw Error('迁移文件路径无效。');
  const dir=fs.realpathSync(path.dirname(input));
  if(/^[\\/]{2}/.test(dir))throw Error('请选择本机或移动盘上的目录。');
  return path.join(dir,path.basename(input));
}
function validate(record){
  try{require('./host.cjs').validateCheckpoint(record);}
  catch{throw Error('迁移文件的棋谱或房间配置与此版本不兼容。');}
}
function exportFile(input,root,row,checkpoint){
  const file=localPath(input),rel=path.relative(fs.realpathSync(root),file);
  if(['tables','backups','room.json.writers'].includes(rel.split(path.sep)[0].toLowerCase()))throw Error('请选择存档库保留目录之外的位置。');
  validate(checkpoint);
  const {name,sourceName,createdAt}=row,body={format,version:1,name,sourceName,createdAt,checkpoint};
  const text=JSON.stringify({...body,sha256:hash(JSON.stringify(body))});
  if(Buffer.byteLength(text)>limit)throw Error('迁移文件超过 8 MiB。');
  let fd;try{fd=fs.openSync(file,'wx',0o600);}catch(e){if(e.code==='EEXIST')throw Error('目标文件已存在，请更换文件名。');throw e;}
  const owned=fs.fstatSync(fd,{bigint:true});
  try{
    try{fs.writeFileSync(fd,text,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  }catch(e){
    try{if(sameFile(owned,fs.lstatSync(file,{bigint:true})))fs.unlinkSync(file);}catch{}
    throw e;
  }
  return {file,fingerprint:hash(text)};
}
function readFile(input){
  const file=localPath(input),initial=fs.lstatSync(file,{bigint:true});
  if(!initial.isFile()||initial.nlink!==1n||initial.size>BigInt(limit))throw Error('请选择不超过 8 MiB 的普通迁移文件。');
  const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0)|(fs.constants.O_NONBLOCK||0));
  try{
    const s=fs.fstatSync(fd,{bigint:true});
    if(!sameFile(initial,s)||!s.isFile()||s.nlink!==1n||s.size>BigInt(limit))throw Error('迁移文件已变化。');
    const bytes=Buffer.alloc(Number(s.size));let offset=0;
    while(offset<bytes.length){
      const n=fs.readSync(fd,bytes,offset,bytes.length-offset,null);
      if(!n)throw Error('迁移文件未读完整。');
      offset+=n;
    }
    const after=fs.fstatSync(fd,{bigint:true});
    if(after.size!==s.size||after.mtimeNs!==s.mtimeNs||!sameFile(s,fs.lstatSync(file,{bigint:true})))throw Error('迁移文件已变化。');
    return bytes;
  }finally{fs.closeSync(fd);}
}
function inspect(input,title,expected){
  const bytes=readFile(input),fingerprint=hash(bytes);
  if(expected!==undefined&&expected!==fingerprint)throw Error('迁移文件与预览不符，请重新选择并预览。');
  let obj;try{obj=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('迁移文件损坏或尚未复制完整。');}
  if(!ownKeys(obj,['format','version','name','sourceName','createdAt','checkpoint','sha256'])||obj.format!==format||obj.version!==1)
    throw Error('迁移文件格式或版本不受支持。');
  const {name,sourceName,createdAt,checkpoint,sha256}=obj;
  if(title(name)!==name||title(sourceName)!==sourceName||typeof createdAt!=='string'||
    !Number.isFinite(Date.parse(createdAt))||new Date(createdAt).toISOString()!==createdAt)throw Error('迁移文件的备份信息无效。');
  if(sha256!==hash(JSON.stringify({format,version:1,name,sourceName,createdAt,checkpoint})))throw Error('迁移文件完整性校验失败。');
  validate(checkpoint);
  return {name,sourceName,createdAt,fingerprint,checkpoint};
}
module.exports={exportFile,inspect};
