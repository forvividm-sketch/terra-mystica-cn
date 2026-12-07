'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND' || !process.env.APPDATA) throw e;
  ({ chromium } = require(path.join(process.env.APPDATA, 'npm/node_modules/playwright')));
}

const {
  renderSculptSvg,
  renderTokenSvg,
  renderBustSvg,
  renderLandSvg,
  renderTileSvg
} = require('./svg-templates.cjs');

const repo = path.resolve(__dirname, '../..');
const assetDir = path.join(repo, 'game/assets/classic-v1.0.1');
const model = require(path.join(repo, 'game/slices/frontier-v2/model.js'));
const seaCards = require(path.join(repo, 'game/slices/frontier-v2/merchants-components.js'));

const digest = buf => createHash('sha256').update(buf).digest('hex');

async function main() {
  const manifestPath = path.join(assetDir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 448, height: 448 }, deviceScaleFactor: 1 });
  const page = await context.newPage();

  async function rasterize448(svgMarkup) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;width:448px;height:448px;background:transparent;display:grid;place-items:center;overflow:hidden;}
      svg{width:424px;height:424px;display:block;}
    </style></head><body>${svgMarkup}</body></html>`;
    await page.setContent(html, { waitUntil: 'load' });
    const buf = await page.screenshot({ type: 'png', omitBackground: true });
    if (buf.readUint32BE(16) !== 448 || buf.readUint32BE(20) !== 448) {
      throw new Error('Unexpected PNG dimensions');
    }
    return buf;
  }

  const updatedEntries = [];
  for (const entry of manifest.entries) {
    let svgForSprite = '';
    let newSourceBytes = null;

    if (['dwelling', 'trading-post', 'temple', 'stronghold', 'sanctuary', 'bridge', 'priest', 'track-marker'].includes(entry.type)) {
      svgForSprite = renderSculptSvg(entry.type, entry.color, entry.name);
    } else if (entry.type === 'faction-bust') {
      svgForSprite = renderBustSvg(entry.id, entry.color, entry.name);
    } else if (['coin', 'worker', 'power', 'action', 'score', 'end', 'first-player', 'digital-bowl'].includes(entry.type)) {
      svgForSprite = renderTokenSvg(entry.id, entry.name);
    } else if (entry.type === 'terrain' || entry.type === 'faction') {
      const landSvg = renderLandSvg(entry.id, entry.name);
      newSourceBytes = Buffer.from(landSvg, 'utf8');
      svgForSprite = landSvg;
    } else if (['bonus', 'round', 'favor', 'town'].includes(entry.type)) {
      const tileSvg = renderTileSvg(entry);
      newSourceBytes = Buffer.from(tileSvg, 'utf8');
      svgForSprite = tileSvg;
    } else {
      throw new Error('Unhandled manifest entry type: ' + entry.type);
    }

    const srcFull = path.join(assetDir, entry.sourceFile);
    if (newSourceBytes) {
      fs.writeFileSync(srcFull, newSourceBytes);
    }
    const finalSrcBytes = fs.readFileSync(srcFull);
    const pngBytes = await rasterize448(svgForSprite);
    const spriteFull = path.join(assetDir, entry.sprite);
    fs.mkdirSync(path.dirname(spriteFull), { recursive: true });
    fs.writeFileSync(spriteFull, pngBytes);

    updatedEntries.push({
      ...entry,
      sha256: digest(finalSrcBytes),
      spriteSha256: digest(pngBytes)
    });
  }

  // Generate Extra Expansion & Fan Faction 448x448 Sprites inside sprites/extra/
  const extraDir = path.join(assetDir, 'sprites/extra');
  fs.mkdirSync(extraDir, { recursive: true });
  const extraEntries = [];

  async function writeExtra(id, svgMarkup) {
    const rel = `sprites/extra/${id}.png`;
    const pngBytes = await rasterize448(svgMarkup);
    fs.writeFileSync(path.join(assetDir, rel), pngBytes);
    extraEntries.push({ id, sprite: rel, spriteSha256: digest(pngBytes) });
  }

  // 1. Dedicated White (Ice) & Orange (Volcano) carved pieces (16 sprites)
  for (const tone of ['white', 'orange']) {
    for (const kind of ['dwelling', 'trading-post', 'temple', 'stronghold', 'sanctuary', 'bridge', 'priest']) {
      await writeExtra(`${tone}-${kind}`, renderSculptSvg(kind, tone, `${tone}-${kind}`));
    }
    await writeExtra(`disc-${tone}`, renderSculptSvg('track-marker', tone, `disc-${tone}`));
  }

  // 2. Dedicated Faction Bust Medallions for all 6 F&I + 20 Fan Factions (26 sprites)
  const extraFactions = [...model.fireIceSeats.filter(id => !model.classicSeats.includes(id)), ...model.fanSeats];
  for (const fid of extraFactions) {
    const f = model.factions[fid];
    const tone = f.color === 'variable' ? 'blue' : f.color;
    await writeExtra(`faction-bust-${fid}`, renderBustSvg(`faction-bust-${fid}`, tone, f.name));
  }

  // 3. Dedicated Merchant of the Seas Tiles (22 sprites)
  for (const [mid, label] of Object.entries(seaCards.labels)) {
    if (mid === 'trade-markers') continue;
    const type = mid.startsWith('ms-r') ? 'round' : mid.startsWith('ms-b-') ? 'bonus' : mid.startsWith('ms-f-') ? 'favor' : 'town';
    const vp = model.townTiles?.[mid]?.vp;
    await writeExtra(mid, renderTileSvg({ id: mid, type, name: label, effect: seaCards.effects[mid] || '', vp }));
  }

  await browser.close();

  // Write updated manifest.json, extra-manifest.json, and catalog.js
  const newManifest = {
    ...manifest,
    entries: updatedEntries
  };
  fs.writeFileSync(manifestPath, JSON.stringify(newManifest, null, 2) + '\n');
  fs.writeFileSync(path.join(assetDir, 'extra-manifest.json'), JSON.stringify({ entries: extraEntries }, null, 2) + '\n');

  const extraMapObj = Object.fromEntries(extraEntries.map(e => [e.id, e.sprite]));
  const catalogJs = `(function(){\nconst manifest=${JSON.stringify(newManifest)};\nconst extra=${JSON.stringify(extraMapObj)};\nconst node=typeof module!=="undefined"&&module.exports;\nconst pack={manifest,extra,baseURL:node?require("node:url").pathToFileURL(__filename).href:document.currentScript.src};\nif(node)module.exports=pack;else globalThis.TerraAssetPack=pack;\n})();\n`;
  fs.writeFileSync(path.join(assetDir, 'catalog.js'), catalogJs);

  // Sync round-temple sha256 in game/tests/art.test.cjs
  const rt = updatedEntries.find(e => e.id === 'round-temple');
  const artTestPath = path.join(repo, 'game/tests/art.test.cjs');
  let artTestSrc = fs.readFileSync(artTestPath, 'utf8');
  artTestSrc = artTestSrc
    .replace(/assert\.equal\(r\.sha256,\s*'[0-9a-f]{64}'\);/, `assert.equal(r.sha256, '${rt.sha256}');`)
    .replace(/assert\.equal\(r\.spriteSha256,\s*'[0-9a-f]{64}'\);/, `assert.equal(r.spriteSha256, '${rt.spriteSha256}');`);
  fs.writeFileSync(artTestPath, artTestSrc);

  console.log(`Generated ${updatedEntries.length} core assets + ${extraEntries.length} extra expansion/fan sprites (all 448x448 PNG).`);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
