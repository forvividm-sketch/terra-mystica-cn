(function () {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const pack = isNode ? require('../assets/classic-v1.0.1/catalog.js') : globalThis.TerraAssetPack;
  if (!pack) throw new Error('Load classic-v1.0.1/catalog.js before art.js');
  const records = new Map(pack.manifest.entries.map(r => [r.id, Object.freeze(r)]));
  const extras = pack.extra || {};
  function get(id) {
    if (!records.has(id)) throw new RangeError('Unknown art ID: ' + id);
    return records.get(id);
  }
  function url(id, variant = 'sprite') {
    if (variant !== 'sprite' && variant !== 'source') throw new RangeError('Unknown art variant: ' + variant);
    const record = get(id);
    return new URL(variant === 'sprite' ? record.sprite : record.sourceFile, pack.baseURL).href;
  }
  function hasExtra(id) {
    return Object.prototype.hasOwnProperty.call(extras, id);
  }
  function extraUrl(id) {
    if (!hasExtra(id)) throw new RangeError('Unknown extra art ID: ' + id);
    return new URL(extras[id], pack.baseURL).href;
  }
  const api = Object.freeze({ version: pack.manifest.version, size: records.size, get, url, hasExtra, extraUrl });
  if (isNode) module.exports = api;
  else globalThis.TerraArt = api;
})();
