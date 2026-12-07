// Import the immutable delivery once. Changes at an existing destination require a new version.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const game = path.resolve(__dirname, '..');
const pack = path.join(game, '../outputs/terrain-set-v1');
const dest = path.join(game, 'assets/classic-v1.0.1');
const errata = path.join(__dirname, 'errata/MX-01');
const digest = buf => createHash('sha256').update(buf).digest('hex');
const manifest = JSON.parse(fs.readFileSync(path.join(pack, 'manifest.json'), 'utf8'));
const writes = new Map();
function enqueue(rel, bytes) {
  if (typeof rel !== 'string' || !/^[a-zA-Z0-9._/-]+$/.test(rel) || rel.split('/').some(s => !s || s === '..' || s === '.')) {
    throw new Error('Invalid asset path: ' + rel);
  }
  if (writes.has(rel)) throw new Error('Duplicate output: ' + rel);
  writes.set(rel, Buffer.from(bytes));
}
const entries = manifest.entries.map(r => {
  let src = fs.readFileSync(path.join(pack, r.sourceFile));
  let png = fs.readFileSync(path.join(pack, r.sprite));
  if (digest(src) !== r.sha256) throw new Error('Upstream asset checksum mismatch: ' + r.id);
  const entry = { ...r };
  if (r.id === 'round-temple') {
    src = fs.readFileSync(path.join(errata, 'round-temple.svg'));
    png = fs.readFileSync(path.join(errata, 'round-temple.png'));
    entry.erratum = 'MX-01';
    entry.source = 'Feuerland 基础规则 v3.0 第 18 页牌面；迷你扩展第 1 页牌面；BGA 公告 394。';
    entry.effect = '行动计分：每建 1 座神庙得 4 分，住宅不触发。轮末：每位仍驻教的本派祭司得 2 币，末轮不发轮末奖。';
  }
  enqueue(r.sourceFile, src); enqueue(r.sprite, png);
  return { ...entry, sha256: digest(src), spriteSha256: digest(png) };
});
if (entries.length !== 144 || new Set(entries.map(r => r.id)).size !== entries.length) throw new Error('Unexpected asset inventory');
const data = { format: 1, version: '1.0.1', sourceVersion: 'terrain-set-v1', dimensions: manifest.dimensions, assetCount: entries.length, entries };
enqueue('manifest.json', JSON.stringify(data, null, 2) + '\n');
// A classic script can be loaded from file:// without fetch or an HTTP server.
enqueue('catalog.js', `(function(){\nconst manifest=${JSON.stringify(data)};\nconst node=typeof module!=="undefined"&&module.exports;\nconst pack={manifest,baseURL:node?require("node:url").pathToFileURL(__filename).href:document.currentScript.src};\nif(node)module.exports=pack;else globalThis.TerraAssetPack=pack;\n})();\n`);
const missing = [];
for (const [rel, bytes] of writes) {
  const file = path.join(dest, rel);
  if (!fs.existsSync(file)) missing.push([file, bytes]);
  else if (!fs.readFileSync(file).equals(bytes)) throw new Error('Local changes preserved; destination differs: ' + rel);
}
for (const [file, bytes] of missing) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes, { flag: 'wx' });
}
console.log(`${entries.length} entries; ${writes.size} runtime files checked; ${missing.length} created.`);
