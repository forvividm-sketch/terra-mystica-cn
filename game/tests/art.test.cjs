const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { fileURLToPath } = require('node:url');
const art = require('../src/art.js');
const { entries } = require('../assets/classic-v1.0.1/manifest.json');

const digest = data => createHash('sha256').update(data).digest('hex');
test('every model or vector and every sprite resolves inside the standalone game directory', () => {
  assert.equal(art.size, 144);
  assert.equal(new Set(entries.map(r => r.id)).size, 144);
  const base = fs.realpathSync(path.join(__dirname, '../assets/classic-v1.0.1')) + path.sep;
  for (const r of entries) {
    assert.deepEqual(art.get(r.id), r);
    for (const mode of ['source', 'sprite']) {
      const file = fs.realpathSync(fileURLToPath(art.url(r.id, mode)));
      assert.ok(file.startsWith(base));
      const bytes = fs.readFileSync(file);
      assert.equal(digest(bytes), mode === 'source' ? r.sha256 : r.spriteSha256);
      if (mode === 'sprite') assert.equal(bytes.readUint32BE(16), 448);
    }
  }
});
test('model and sprite lookups are distinct; terrain and inventory semantics survive import', () => {
  assert.match(art.url('green-dwelling', 'source'), /green-dwelling\.glb$/);
  assert.match(art.url('green-dwelling'), /green-dwelling\.png$/);
  assert.equal(art.get('river').transformable, false);
  assert.equal(art.get('faction-bust-engineers').physical, false);
  assert.equal(art.get('town-voyage').physicalGroup, art.get('town-carpet').physicalGroup);
  assert.throws(() => art.get('no-such-id'), /Unknown/);
  assert.throws(() => art.url('river', 'textures'), /variant/);
});
test('MX-01 corrected image, original and metadata agree on four VP; old art is never active', () => {
  const r = art.get('round-temple');
  assert.equal(r.erratum, 'MX-01');
  assert.match(r.effect, /4 分/);
  assert.doesNotMatch(r.effect, /5 分/);
  assert.match(r.effect, /2 币/);
  assert.equal(r.sha256, 'cae300722106a274e25f837f8fe3a7db92a5cc05dac5d186ca9ddb4a98bacdd6');
  assert.equal(r.spriteSha256, 'cfdc9a68d07ec4abfce0b473c9f7b8f45d90a1e8e47b01866df9dc1a6315b5fb');
});
