const test = require('node:test');
const assert = require('node:assert/strict');
const map = require('../slices/frontier-v2/classic-map.js');

test('original board has the printed terrain at all 113 physical locations', () => {
  const cells = map.board();
  const land = {
    plains: 'A1 A7 B4 D12 E2 E6 F10 F12 H3 H11 I8',
    mountains: 'A2 C5 C11 E7 F1 F11 G4 H10 H12 I3 I9',
    forest: 'A3 A10 C7 C9 D1 E11 F2 F6 G8 I6 I12',
    lakes: 'A4 A11 D2 D7 E4 E13 G12 H2 H7 I4 I11',
    desert: 'A5 B1 B8 B12 D3 E8 F5 G10 G13 H1 I7',
    wasteland: 'A6 A9 A12 D6 D9 D11 E3 G6 I1 I5 I13',
    swamp: 'A8 A13 B5 B9 C3 E1 E5 E12 G11 H8 I2'
  };
  assert.equal(cells.length, 113);
  for (const [type, ids] of Object.entries(land)) {
    assert.deepEqual(cells.filter(h => h.terrain === type).map(h => h.id), ids.split(' '));
  }
  assert.equal(cells.filter(h => h.terrain === 'river').length, 36);
  assert.ok(cells.every(h => h.building === null && h.owner === null));
});

test('physical, online and axial locations respect the half-row offset', () => {
  const cells = map.board(), byId = new Map(cells.map(h => [h.id, h]));
  assert.equal(byId.size, 113);
  assert.equal(new Set(cells.map(h => h.onlineId)).size, 113);
  for (let r = 0; r < 9; r++) {
    const row = cells.filter(h => h.r === r), label = 'ABCDEFGHI'[r];
    assert.equal(row.length, r % 2 ? 12 : 13);
    let land = 0;
    row.forEach((h, c) => {
      assert.equal(h.id, label + (c + 1));
      assert.equal(h.q, c - Math.floor(r / 2));
      if (h.terrain !== 'river') assert.equal(h.onlineId, label + (++land));
    });
  }
  cells.filter(h => h.terrain === 'river').forEach((h, i) => assert.equal(h.onlineId, 'r' + i));
  assert.equal(byId.get('C3').onlineId, 'C1');
  assert.equal(byId.get('I10').onlineId, 'r35');
  const h = byId.get('B1');
  assert.deepEqual(cells.filter(x => Math.max(Math.abs(x.q-h.q), Math.abs(x.r-h.r),
    Math.abs(x.q+x.r-h.q-h.r)) === 1).map(x => x.id), ['A1','A2','B2','C1','C2']);
});

test('the 29 marked crossings match pairs of banks across a shared river edge', () => {
  const cells = map.board(), sites = map.bridgeSites();
  const byPos = new Map(cells.map(h => [[h.q,h.r].join(','),h]));
  const land = cells.filter(h => h.terrain !== 'river'), expected = [];
  const dirs = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
  const neighbors = h => dirs.map(([q,r]) => byPos.get([h.q+q,h.r+r].join(','))).filter(Boolean);
  for (const [i,a] of land.entries()) for (const b of land.slice(i+1)) {
    const aa = neighbors(a), bb = neighbors(b);
    if (aa.includes(b)) continue;
    const common = aa.filter(h => bb.includes(h));
    if (common.length === 2 && common.every(h => h.terrain === 'river')) expected.push(a.id+':'+b.id);
  }
  const pairs = sites.map(({a,b}) => [a,b].sort().join(':'));
  assert.equal(pairs.length, 29);
  assert.equal(new Set(pairs).size, 29);
  assert.deepEqual(pairs.sort(), expected.sort());
  // Both ends of the map have piers; straight across one river hex is shipping only.
  for (const pair of ['B1:D1','B12:D12','H10:I9']) assert.ok(pairs.includes(pair));
  for (const pair of ['A2:C3','A1:C1','B1:B4']) assert.ok(!pairs.includes(pair));
});

test('separate games never share mutable cell or marker records', () => {
  const cell = map.board()[0], bridge = map.bridgeSites()[0];
  const old = {...bridge};
  cell.owner = 'witches';
  cell.terrain = 'forest';
  bridge.a = 'nowhere';
  assert.equal(map.board()[0].owner, null);
  assert.equal(map.board()[0].terrain, 'plains');
  assert.deepEqual(map.bridgeSites()[0], old);
});
