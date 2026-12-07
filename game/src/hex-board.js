(function () {
  'use strict';

  const ns = 'http://www.w3.org/2000/svg';
  const radius = 46, width = Math.sqrt(3) * radius;
  const baseFactions = {
    witches: { name: '女巫', color: 'green' },
    engineers: { name: '工程师', color: 'gray' }
  };
  const pieces = {
    stronghold: '要塞', sanctuary: '圣所', temple: '神庙',
    dwelling: '住宅', 'trading-post': '贸易站', shipyard: '船厂', landscape: '特殊地形'
  };
  const trader = id => id === 'dwarves' || id === 'fakirs';
  const paint = {
    green: '#3a7d4e', gray: '#768089', red: '#b53d2e', yellow: '#d6a124',
    black: '#463e52', blue: '#3872ad', brown: '#916038', orange: '#e06219', white: '#e4f1f7'
  };
  const paintRim = {
    green: '#bce8c4', gray: '#e3e9ed', red: '#ffc4ba', yellow: '#fff3b8',
    black: '#bdb4c9', blue: '#c4e1ff', brown: '#f0d5b8', orange: '#ffe0b5', white: '#ffffff'
  };

  function fleetAt(state, cell) {
    if (!state.fleet) return [];
    const items = [];
    for (const id of state.order) {
      const f = state.fleet, count = f.ships[id].filter(h => h === cell).length;
      if (f.docks[id] === cell) items.push({ id, kind: 'dock', name: trader(id) ? '仓库' : '码头', count: 1 });
      if (f.markers[id].includes(cell)) items.push({ id, kind: 'trade', name: '贸易标记', count: 1 });
      if (count) items.push({ id, kind: 'ship', name: trader(id) ? '商人' : '船', count });
    }
    return items;
  }

  function fleetMark(item, tone, x, y) {
    const { kind, id, count } = item;
    const fill = paint[tone] || '#768089';
    const g = el('g', {
      ['data-' + kind]: id,
      'data-count': count,
      transform: 'translate(' + x + ' ' + y + ')',
      'pointer-events': 'none'
    });
    if (kind === 'trade') {
      const d = 'M0 -8 L8 0 L0 8 L-8 0 Z';
      g.append(
        el('path', { d, fill: '#f7dfa0', stroke: '#2b1c07', 'stroke-width': 2.6, 'stroke-linejoin': 'round' }),
        el('path', { d: 'M0 -5 L5 0 L0 5 L-5 0 Z', fill, stroke: '#fff7de', 'stroke-width': 0.9 })
      );
    } else if (kind === 'dock') {
      const d = 'M-8 -5 H8 V2 H5.5 V7.5 H2.2 V2 H-2.2 V7.5 H-5.5 V2 H-8 Z';
      g.append(
        el('path', { d, fill: '#7c532d', stroke: '#fff4d6', 'stroke-width': 2.6, 'stroke-linejoin': 'round' }),
        el('path', { d: 'M-7 -4 H7 V0.5 H-7 Z', fill, stroke: '#23170b', 'stroke-width': 1 })
      );
    } else if (trader(id)) {
      // Caravan wagon / merchant figure
      g.append(
        el('path', { d: 'M-7 3 H7 V-4 C7 -7.5 -7 -7.5 -7 -4 Z', fill, stroke: '#fff6de', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }),
        el('path', { d: 'M-7 3 H7 V-4 C7 -7.5 -7 -7.5 -7 -4 Z', fill, stroke: '#24180c', 'stroke-width': 1.1 }),
        el('circle', { cx: -4, cy: 5.2, r: 2.3, fill: '#d9ab43', stroke: '#24180c', 'stroke-width': 1 }),
        el('circle', { cx: 4, cy: 5.2, r: 2.3, fill: '#d9ab43', stroke: '#24180c', 'stroke-width': 1 })
      );
    } else {
      // Tall-masted sailing vessel
      const hull = el('g', { class: 'ship-hull' });
      hull.append(
        el('path', { d: 'M-9 1.5 H9 L5.5 6.8 H-5.5 Z', fill, stroke: '#fff6de', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }),
        el('path', { d: 'M-9 1.5 H9 L5.5 6.8 H-5.5 Z', fill, stroke: '#1f160d', 'stroke-width': 1.1, 'stroke-linejoin': 'round' }),
        el('path', { d: 'M0 1.2 V-8.5 L7 -1.2 Z', fill: '#fff8e6', stroke: '#3b2914', 'stroke-width': 1.1, 'stroke-linejoin': 'round' }),
        el('path', { d: 'M-0.8 0.8 V-7 L-6.2 -1 Z', fill: paintRim[tone] || '#f5ebd6', stroke: '#3b2914', 'stroke-width': 0.9, 'stroke-linejoin': 'round' })
      );
      g.append(hull);
    }
    if (count > 1) {
      g.append(
        el('circle', { cx: 7.5, cy: -6.5, r: 5.5, fill: '#231911', stroke: '#f7dfa0', 'stroke-width': 1.2 }),
        el('text', { x: 7.5, y: -3.6, 'text-anchor': 'middle', 'font-size': 8, 'font-weight': 'bold', fill: '#fff6dc' }, String(count))
      );
    }
    return g;
  }

  const terrainColors = { forest: 'green', lakes: 'blue', swamp: 'black', plains: 'brown', desert: 'yellow', wasteland: 'red', mountains: 'gray' };
  const iceOrFire = { ice: { name: '冰原', hex: '#cce7f0' }, volcano: { name: '火山', hex: '#7a2f1e' } };

  function pieceColor(state, id, hex) {
    const p = state?.players?.[id];
    if (id === 'changelings') {
      const slotLand = hex?.pieceSlot && p?.changelingTerrains?.[hex.pieceSlot];
      return terrainColors[slotLand || p?.changelingTerrains?.A || p?.startingTerrain] || 'brown';
    }
    if (id === 'geologists') return terrainColors[p?.ringTerrain || p?.startingTerrain] || 'brown';
    if (id === 'shapeshifters' || id === 'riverwalkers') return terrainColors[p?.startingTerrain] || 'brown';
    if (id === 'ice-maidens' || id === 'yetis' || id === 'selkies' || id === 'snow-shamans') return 'white';
    if (id === 'acolytes' || id === 'dragonlords' || id === 'firewalkers' || id === 'kingdom-of-ember') return 'orange';
    return (globalThis.Frontier?.factions || baseFactions)[id]?.color;
  }

  function pieceArt(id) {
    if (globalThis.TerraArt?.hasExtra?.(id)) {
      return { id, url: globalThis.TerraArt.extraUrl(id), tone: '' };
    }
    const alias = /^(white|orange)-/.exec(id) || /^disc-(white|orange)$/.exec(id);
    return alias ? { id: id.replace(alias[1], alias[1] === 'white' ? 'gray' : 'yellow'), tone: 'fi-' + alias[1] } : { id };
  }

  function paintedPiece(id, attrs) {
    const a = pieceArt(id);
    const href = a.url || TerraArt.url(a.id);
    return el('image', { ...attrs, href, class: [attrs.class, a.tone].filter(Boolean).join(' ') });
  }

  function drawWildLand(g, t) {
    const path = (d, fill, extra = {}) => g.append(el('path', { d, fill, 'pointer-events': 'none', ...extra }));
    if (t === 'ice') {
      path('M-38 20 L-26 -8 L-14 4 L-4 -24 L6 -8 L16 -28 L34 12 L38 22 L18 28 L-14 28 Z', '#7ab5c9', { stroke: '#3c6778', 'stroke-width': 1.4, 'stroke-linejoin': 'round' });
      path('M-26 -8 L-16 8 L-15 0 L-5 10 L-4 -24 L4 -6 L2 10 L16 -28 L18 -8 L26 0 L34 12 L18 8 L6 18 L-4 14 L-12 22 L-26 16 Z', '#f5fcff');
      path('M-28 24 Q-12 18 2 23 T28 20 M-18 -16 L-10 -22 L-5 -18', 'none', { stroke: '#ffffff', 'stroke-width': 1.6, 'stroke-linecap': 'round' });
    } else {
      path('M-38 22 L-24 4 L-14 -6 L-6 -22 L5 -18 L12 -21 L20 -2 L34 14 L38 22 L18 28 L-16 28 Z', '#3d2a2e', { stroke: '#211417', 'stroke-width': 1.5, 'stroke-linejoin': 'round' });
      path('M-8 -20 L-2 -15 L6 -16 L12 -20 L7 -10 L2 -7 L0 0 L-7 5 L-6 14 L-16 20 L-21 16 L-12 6 L-13 -2 L-5 -8 Z', '#ff9b2e');
      path('M3 -13 L10 -5 L12 5 L22 16 L13 12 L5 4 L5 -4 L-1 -7 Z', '#e34d19');
      path('M-5 -18 Q1 -13 8 -18', 'none', { stroke: '#fff0a8', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
    }
  }

  function drawLandscape(g, owner, tone) {
    const meta = globalThis.FrontierLandscapes?.catalog?.[owner];
    const path = (d, fill, extra = {}) => g.append(el('path', { d, fill, 'pointer-events': 'none', ...extra }));
    if (meta?.art) {
      g.append(el('image', {
        href: TerraArt.url(meta.art, 'source'),
        x: -width * 0.84, y: -radius * 1.19, width: width * 1.68, height: radius * 2.38,
        preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#tile-silhouette)', 'pointer-events': 'none'
      }));
    } else if (owner === 'ice-maidens') {
      path('M-24 14 -18 -6 -13 2 -6 -24 0 -10 7 -22 13 2 19 -5 24 14 10 20 -10 20Z', '#e4f4fa', { stroke: '#3c6273', 'stroke-width': 1.6 });
      path('M-6 -24 0 -10 0 18 -10 18 -13 2Z', '#9ecce0');
      path('M-4 18V4L0 -2 4 4V18Z', '#2d4d5e');
    } else if (owner === 'yetis') {
      path('M-26 16 -18 -2 -6 -15 8 -14 19 -1 26 16 8 21 -10 21Z', '#f2fbfd', { stroke: '#456473', 'stroke-width': 1.6 });
      path('M-13 6 A13 13 0 0 1 13 6V16H-13Z', '#b8dae6', { stroke: '#456473', 'stroke-width': 1.4 });
      path('M-4 16V7A4 4 0 0 1 4 7V16Z', '#354b57');
    } else if (owner === 'dragonlords') {
      path('M-25 12 -18 -12 -10 -4 -3 -18 5 -6 14 -15 24 10 16 20 -15 20Z', '#382a2e', { stroke: '#1c1316', 'stroke-width': 1.5 });
      path('M-15 8 C-10 0 10 0 15 8 C18 15 10 20 0 20 C-10 20 -18 15 -15 8Z', '#ff7724', { stroke: '#ffd978', 'stroke-width': 1.6 });
      path('M-7 10 C-3 6 4 6 8 11 C6 15 -4 15 -7 10Z', '#fff099');
    } else if (owner === 'acolytes') {
      path('M-24 16 -18 4H18L24 16Z M-15 4 -11 -6H11L15 4Z M-8 -6 -5 -14H5L8 -6Z', '#473338', { stroke: '#211619', 'stroke-width': 1.5 });
      path('M0 -25 C6 -17 5 -11 0 -7 C-5 -11 -6 -17 0 -25Z', '#ff6d2d', { stroke: '#ffe08a', 'stroke-width': 1.3 });
      path('M-12 10H12 M-8 -1H8', 'none', { stroke: '#ff9d4d', 'stroke-width': 1.7 });
    } else if (owner === 'shapeshifters') {
      g.append(el('circle', { cx: 0, cy: -2, r: 17, fill: 'none', stroke: '#f7d974', 'stroke-width': 2.2, 'pointer-events': 'none' }));
      path('M0 -24 7 -7 24 -2 7 4 0 20 -7 4 -24 -2 -7 -7Z', '#8fd6eb', { stroke: '#2b4257', 'stroke-width': 1.5 });
      path('M0 -14 4 -4 14 -2 4 1 0 11 -4 1 -14 -2 -4 -4Z', '#fff0a6');
    } else if (owner === 'riverwalkers') {
      path('M-24 6 H24 L17 16 H-17 Z', '#784c2c', { stroke: '#331e0f', 'stroke-width': 1.6 });
      path('M-15 6 V-7 H15 V6 Z', '#deb073', { stroke: '#452b17', 'stroke-width': 1.4 });
      path('M-19 -7 L0 -18 L19 -7 Z', '#c4452b', { stroke: '#fae6b8', 'stroke-width': 1.3 });
      path('M-20 19 Q-10 15 0 19 T20 19', 'none', { stroke: '#c4f0ff', 'stroke-width': 1.9 });
    }
    const crest = el('g', { class: 'piece landscape-crest', transform: 'translate(19 -17)', 'pointer-events': 'none' });
    crest.append(
      el('circle', { r: 8.8, fill: paint[tone] || '#768089', stroke: '#fae29c', 'stroke-width': 2.2 }),
      el('path', { d: 'M0 -5.2 L1.7 -1.7 L5.2 0 L1.7 1.7 L0 5.2 L-1.7 1.7 L-5.2 0 L-1.7 -1.7 Z', fill: '#fff9e6' })
    );
    g.append(crest);
  }

  const shapePoints = [
    [0, -radius], [width / 2, -radius / 2], [width / 2, radius / 2],
    [0, radius], [-width / 2, radius / 2], [-width / 2, -radius / 2]
  ];
  const shape = shapePoints.map(p => p.join(',')).join(' ');
  const topLeftBevel = [shapePoints[4], shapePoints[5], shapePoints[0], shapePoints[1]].map(p => (p[0] * 0.965).toFixed(2) + ',' + (p[1] * 0.965).toFixed(2)).join(' ');
  const bottomRightShade = [shapePoints[1], shapePoints[2], shapePoints[3], shapePoints[4]].map(p => (p[0] * 0.965).toFixed(2) + ',' + (p[1] * 0.965).toFixed(2)).join(' ');

  function el(tag, attrs, text) {
    const node = document.createElementNS(ns, tag);
    for (const [attr, val] of Object.entries(attrs)) node.setAttribute(attr, val);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function draw(svg, state, { selected, available = [], interactive = true, onPick, onHover, actionLabel = '可行动', bridgePreview, secondary, aiHighlights = [], leechSource = null }) {
    const factions = globalThis.Frontier?.factions || baseFactions;
    const labelOf = id => state.solo && state.solo.bot === id ? (state.solo.label || state.solo.name || '简朴族') : factions[id]?.name;
    const activeCells = new Set(available);
    const aiSet = new Set(aiHighlights || []);
    const focus = svg.contains(document.activeElement) ? document.activeElement.dataset.cell : null;
    const defs = el('defs', {});
    const mask = el('clipPath', { id: 'tile-silhouette', clipPathUnits: 'userSpaceOnUse' });
    mask.append(el('polygon', { points: shape }));
    defs.append(mask);

    const contents = document.createDocumentFragment();
    contents.append(defs);
    const centers = state.board.map(h => [width * (h.q + h.r / 2), radius * 1.5 * h.r]);
    const xs = centers.map(p => p[0]), ys = centers.map(p => p[1]);
    const xMin = Math.min(...xs) - width / 2, yMin = Math.min(...ys) - radius;
    const boardW = Math.max(...xs) + width / 2 - xMin, boardH = Math.max(...ys) + radius - yMin;
    const pad = 6;
    svg.setAttribute('viewBox', [xMin - pad, yMin - pad, boardW + 2 * pad, boardH + 2 * pad].join(' '));

    for (const [i, hex] of state.board.entries()) {
      const [x, y] = centers[i];
      const legal = interactive && activeCells.has(hex.id);
      const chosen = selected === hex.id || secondary === hex.id;
      const terrain = iceOrFire[hex.terrain] || TerraArt.get(hex.terrain);
      const faction = factions[hex.owner];
      const marked = state.solo?.marked?.includes(hex.id);
      const cube = hex.soloCube || state.solo?.cubes?.includes(hex.id);
      const fleet = fleetAt(state, hex.id);
      const wyrmToken = state.wyrmTokens?.includes(hex.id);
      const emberCount = hex.terrain === 'volcano' && (state.emberStacks?.[hex.id] > 1) ? state.emberStacks[hex.id] : 0;
      const pieceLabel = hex.building === 'landscape' ? (globalThis.FrontierLandscapes?.catalog?.[hex.owner]?.name || pieces.landscape) :
        hex.building === 'shipyard' && trader(hex.owner) ? '市场' : pieces[hex.building];
      const label = [
        hex.id, terrain.name,
        emberCount ? '火山叠层 ×' + emberCount : null,
        faction && hex.building ? labelOf(hex.owner) + (hex.pieceSlot ? '(' + hex.pieceSlot + '色)' : '') + pieceLabel : null,
        wyrmToken ? '古龙之裔水上魔力筹码' : null,
        ...fleet.map(it => labelOf(it.id) + it.name + (it.count > 1 ? ' ×' + it.count : '')),
        marked ? labelOf(state.solo.bot) + '标记建筑' : null,
        cube ? labelOf(state.solo.bot) + '工人方块' : null,
        legal ? actionLabel : null
      ].filter(Boolean).join(' · ');

      const isRiver = hex.terrain === 'river';
      const isAiSpot = aiSet.has(hex.id);
      const isLeechSource = leechSource === hex.id;
      const g = el('g', {
        class: ['hex', isRiver ? 'river-hex' : 'land-hex', legal && 'legal', chosen && 'selected', isAiSpot && 'ai-spot', isLeechSource && 'leech-source'].filter(Boolean).join(' '),
        'data-cell': hex.id, 'data-terrain': hex.terrain, 'data-building': hex.building || '',
        'data-owner': hex.owner || '', transform: 'translate(' + x + ' ' + y + ')',
        role: interactive ? 'button' : 'img', tabindex: interactive ? 0 : -1, 'aria-label': label
      });
      if (isAiSpot) g.dataset.aiSpot = 'true';
      if (isLeechSource) g.dataset.leechSource = 'true';
      if (interactive) g.setAttribute('aria-pressed', chosen);
      g.append(el('title', {}, label));
      g.append(el('polygon', { points: shape, fill: terrain.hex }));

      if (iceOrFire[hex.terrain]) {
        drawWildLand(g, hex.terrain);
      } else {
        g.append(el('image', {
          href: TerraArt.url(hex.terrain, 'source'),
          x: -width * 0.84, y: -radius * 1.19, width: width * 1.68, height: radius * 2.38,
          preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#tile-silhouette)', 'pointer-events': 'none'
        }));
      }

      // Die-cut punchboard bevel highlight & shadow on land hexes
      if (!isRiver) {
        g.append(
          el('polyline', { points: topLeftBevel, fill: 'none', stroke: '#fff6dc', 'stroke-opacity': '0.42', 'stroke-width': '1.6', 'pointer-events': 'none' }),
          el('polyline', { points: bottomRightShade, fill: 'none', stroke: '#1c1209', 'stroke-opacity': '0.45', 'stroke-width': '2', 'pointer-events': 'none' })
        );
      }

      if (hex.owner && hex.building) {
        const size = hex.building === 'sanctuary' ? 78 : hex.building === 'stronghold' ? 76 : hex.building === 'temple' ? 74 : hex.building === 'trading-post' ? 68 : 64;
        const tone = pieceColor(state, hex.owner, hex);
        if (hex.owner === 'selkies' && isRiver && hex.building === 'dwelling') {
          g.dataset.riverDwelling = 'true';
          g.append(el('ellipse', { cx: 0, cy: 12, rx: 23, ry: 8.5, fill: '#d1f2fc', stroke: '#24657a', 'stroke-width': 1.8, 'pointer-events': 'none' }));
        }
        if (hex.building === 'landscape') {
          drawLandscape(g, hex.owner, tone);
        } else if (hex.building === 'shipyard') {
          const market = trader(hex.owner);
          g.append(
            el('ellipse', { cx: 0, cy: 14, rx: 22, ry: 7, fill: '#170f08', 'fill-opacity': '0.38', 'pointer-events': 'none' }),
            el('path', {
              class: 'piece',
              d: market
                ? 'M-20 -4 L-15 -17 H15 L20 -4 L17 -1 V13 H-17 V-1 Z M-9 10 H9 V1 H-9 Z'
                : 'M-22 6 L-17 -9 L-6 -18 L6 -9 V-3 L14 -11 L20 -4 V7 L13 13 H-14 Z',
              fill: paint[tone] || '#768089', stroke: '#231911', 'stroke-width': 2.2, 'fill-rule': 'evenodd', 'stroke-linejoin': 'round'
            }),
            el('path', {
              d: market
                ? 'M-18 -4 H18 M-8 -16 L-10 -4 M2 -16 V-4 M9 -16 L12 -4'
                : 'M-15 -6 L-6 -13 L3 -6 M-18 6 H17 M-14 10 H13',
              fill: 'none', stroke: '#fae8c3', 'stroke-width': 2, 'stroke-linecap': 'round'
            })
          );
        } else {
          g.append(paintedPiece(tone + '-' + hex.building, {
            x: -size / 2, y: -size / 2 - 5, width: size, height: size, class: 'piece'
          }));
        }
        if (hex.owner === 'changelings' && hex.pieceSlot) {
          g.dataset.pieceSlot = hex.pieceSlot;
          const badge = el('g', { class: 'changeling-slot-badge', transform: 'translate(-18 -17)', 'pointer-events': 'none' });
          badge.append(
            el('circle', { r: 7.8, fill: paint[tone] || '#768089', stroke: '#fae29c', 'stroke-width': 1.8 }),
            el('text', { x: 0, y: 3.2, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 'bold', fill: '#ffffff' }, hex.pieceSlot)
          );
          g.append(badge);
        }
      }

      if (emberCount) {
        g.dataset.emberStacks = String(emberCount);
        const eb = el('g', { class: 'ember-stack-badge', transform: 'translate(18 -17)', 'pointer-events': 'none' });
        eb.append(
          el('circle', { r: 8.8, fill: '#a62b14', stroke: '#fae29c', 'stroke-width': 1.8 }),
          el('text', { x: 0, y: 3.3, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 'bold', fill: '#fff9e6' }, '×' + emberCount)
        );
        g.append(eb);
      }

      if (wyrmToken) {
        g.dataset.wyrmToken = 'true';
        const wt = el('g', { class: 'wyrm-token', transform: 'translate(0 -15)', 'pointer-events': 'none' });
        wt.append(
          el('circle', { r: 10, fill: '#69219c', stroke: '#fae29c', 'stroke-width': 2.2 }),
          el('polygon', { points: '0,-6 5,0 0,6 -5,0', fill: '#e8b5ff' })
        );
        g.append(wt);
      }

      if (marked) {
        g.dataset.soloMark = 'true';
        g.append(el('path', { d: 'M13 -19 h11 l-2.5 4.5 l2.5 4.5 h-11 z M13 -20 v17', fill: '#f0be41', stroke: '#2c1d0b', 'stroke-width': 1.8, 'pointer-events': 'none' }));
      }
      if (cube) {
        const tone = pieceColor(state, state.solo.bot);
        g.dataset.soloCube = 'true';
        g.append(el('path', { d: 'M-8 -4 0 -9 8 -4 8 5 0 10 -8 5ZM-8 -4 0 1 8 -4M0 1V10', fill: paint[tone], stroke: '#fff4d6', 'stroke-width': 1.7, 'pointer-events': 'none' }));
      }

      for (const [k, group] of [fleet.filter(it => it.kind !== 'ship'), fleet.filter(it => it.kind === 'ship')].entries()) {
        const span = Math.min(15, 60 / Math.max(1, group.length - 1));
        group.forEach((item, j) => g.append(fleetMark(item, pieceColor(state, item.id), (j - (group.length - 1) / 2) * span, k ? 15 : -16)));
      }

      const labelY = state.bridgeSites && isRiver ? 4 : radius * 0.65;
      g.append(el('text', {
        class: 'hex-label' + (isRiver ? ' river-label' : ''),
        x: 0, y: labelY, 'font-size': 10.5, 'text-anchor': 'middle'
      }, hex.id));

      g.append(el('polygon', { points: shape, class: 'hex-edge', transform: 'scale(.965)' }));

      if (legal) {
        const mark = el('g', { class: 'legal-beacon', transform: 'translate(0 -29)', 'pointer-events': 'none', 'aria-hidden': 'true' });
        mark.append(
          el('circle', { r: 8, fill: '#1c5e3a', stroke: '#fae29c', 'stroke-width': 2 }),
          el('path', { d: 'M-3.2 0 H3.2 M0 -3.2 V3.2', fill: 'none', stroke: '#fff9e6', 'stroke-width': 1.9, 'stroke-linecap': 'round' })
        );
        g.append(mark);
      }

      if (isLeechSource) {
        const ls = el('g', { class: 'leech-source-mark', 'pointer-events': 'none', 'aria-hidden': 'true' });
        ls.append(
          el('polygon', { points: shape, class: 'leech-source-ring', transform: 'scale(.93)' }),
          el('rect', { x: -19, y: 17, width: 38, height: 14, rx: 7, fill: '#4c1d70', stroke: '#ffe285', 'stroke-width': 1.6 }),
          el('text', { x: 0, y: 27, 'text-anchor': 'middle', 'font-size': 9.2, 'font-weight': '700', fill: '#fff8e6' }, '⚡魔源')
        );
        g.append(ls);
      } else if (isAiSpot) {
        const sp = el('g', { class: 'ai-spot-mark', 'pointer-events': 'none', 'aria-hidden': 'true' });
        sp.append(
          el('polygon', { points: shape, class: 'ai-spot-ring', transform: 'scale(.93)' }),
          el('rect', { x: -16, y: 17, width: 32, height: 13.5, rx: 6.5, fill: '#8a4608', stroke: '#ffe794', 'stroke-width': 1.5 }),
          el('text', { x: 0, y: 26.8, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': '700', fill: '#fff8e6' }, '刚动')
        );
        g.append(sp);
      }

      g.append(el('polygon', { points: shape, class: 'hex-hit' }));
      if (interactive) {
        g.addEventListener('click', () => onPick(hex.id));
        g.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(hex.id); }
        });
      }
      if (onHover) {
        g.addEventListener('pointerenter', () => onHover(hex.id));
        g.addEventListener('pointerleave', () => onHover(null));
      }
      contents.append(g);
    }

    if (state.fleet) {
      const byId = new Map(state.board.map((h, i) => [h.id, centers[i]]));
      const canals = state.canals || globalThis.FrontierMerchantsMap?.canals(state.fireIce.map) || [];
      for (const { a, b } of canals) {
        const c = byId.get(a), d = byId.get(b);
        if (!c || !d) continue;
        const x = (c[0] + d[0]) / 2, y = (c[1] + d[1]) / 2, angle = Math.atan2(d[1] - c[1], d[0] - c[0]) * 180 / Math.PI;
        const g = el('g', { 'data-canal': a + ':' + b, transform: 'translate(' + x + ' ' + y + ') rotate(' + angle + ')', 'pointer-events': 'none', role: 'img', 'aria-label': '运河 ' + a + ' 至 ' + b });
        g.append(
          el('path', { d: 'M-23 0 H23', stroke: '#4a3319', 'stroke-width': 9, 'stroke-linecap': 'round' }),
          el('path', { d: 'M-22 0 H22', stroke: '#276780', 'stroke-width': 6, 'stroke-linecap': 'round' }),
          el('path', { d: 'M-19 0 H19', stroke: '#aee8f5', 'stroke-width': 2.2, 'stroke-dasharray': '4 3', 'stroke-linecap': 'round' })
        );
        contents.append(g);
      }
    }

    if (state.bridgeSites) {
      const byId = new Map(state.board.map((h, i) => [h.id, centers[i]]));
      const pairKey = (a, b) => a < b ? a + ':' + b : b + ':' + a;
      const built = new Map((state.bridges || []).map(b => [pairKey(b.a, b.b), b]));
      const preview = bridgePreview && pairKey(bridgePreview.a, bridgePreview.b);
      const landSites = globalThis.FrontierLandscapes?.landBridgeSites?.(state) || [];
      const seenSites = new Set(state.bridgeSites.map(s => pairKey(s.a, s.b)));
      const extraBuilt = (state.bridges || [])
        .filter(b => !seenSites.has(pairKey(b.a, b.b)) && !landSites.some(s => pairKey(s.a, s.b) === pairKey(b.a, b.b)))
        .map(b => ({ a: b.a, b: b.b, landBridge: true }));

      for (const site of [...state.bridgeSites, ...landSites, ...extraBuilt]) {
        const { a, b, landBridge } = site;
        const c = byId.get(a), d = byId.get(b);
        if (!c || !d) continue;
        const dx = d[0] - c[0], dy = d[1] - c[1], key = pairKey(a, b), bridge = built.get(key);
        let angle = Math.atan2(dy, dx) * 180 / Math.PI;
        if (angle > 90) angle -= 180; else if (angle < -90) angle += 180;
        const long = Math.max(24, Math.hypot(dx, dy) - radius * 1.25);
        const kindWord = landBridge ? '陆桥' : '桥';
        const g = el('g', {
          'data-bridge-site': key,
          ...(landBridge ? { 'data-land-bridge': 'true' } : {}),
          transform: 'translate(' + ((c[0] + d[0]) / 2) + ' ' + ((c[1] + d[1]) / 2) + ') rotate(' + angle + ')',
          'pointer-events': 'none', role: 'img',
          'aria-label': a + ' 至 ' + b + ' ' + (bridge ? factions[bridge.owner].name + kindWord : kindWord + '桩')
        });
        if (bridge || preview === key) {
          if (bridge) {
            g.setAttribute('data-bridge-owner', bridge.owner);
            g.setAttribute('data-bridge-a', a);
            g.setAttribute('data-bridge-b', b);
          } else {
            g.setAttribute('data-bridge-preview', 'true');
          }
          const owner = bridge?.owner || bridgePreview.owner;
          g.append(paintedPiece(pieceColor(state, owner) + '-bridge', {
            x: -long * 0.56, y: -long * 0.54, width: long * 1.12, height: long * 1.08,
            transform: 'rotate(-11)', opacity: bridge ? 1 : 0.78
          }));
        } else {
          for (const side of [-1, 1]) {
            const g2 = el('g', { transform: 'translate(' + side * (long * 0.40) + ' 0) rotate(' + (side > 0 ? 180 : 0) + ')' });
            g2.append(
              el('path', { d: 'M-3.5 -5.5 h7 v11 h-7 z', fill: '#baa279', stroke: '#3d2e19', 'stroke-width': 1.3 }),
              el('circle', { cx: 1.5, cy: -3, r: 1.5, fill: '#d9ab43' }),
              el('circle', { cx: 1.5, cy: 3, r: 1.5, fill: '#d9ab43' })
            );
            g.append(g2);
          }
        }
        contents.append(g);
      }
    }

    svg.replaceChildren(contents);
    if (focus) svg.querySelector('[data-cell="' + focus + '"]')?.focus({ preventScroll: true });
  }

  globalThis.FrontierBoard = Object.freeze({ draw, pieceColor, pieceArt });
})();
