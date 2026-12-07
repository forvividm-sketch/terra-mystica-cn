'use strict';

// Palette definitions for all 9 lacquered wooden piece colors (7 base + white ice + orange volcano)
const PALETTES = {
  green:  { hi: '#78c289', mid: '#3a7d4e', lo: '#225231', deep: '#122e1b', rim: '#bce8c4', name: '森林绿' },
  yellow: { hi: '#fae078', mid: '#d6a124', lo: '#9c6e0c', deep: '#593c04', rim: '#fff3b8', name: '沙漠金' },
  blue:   { hi: '#7db6ed', mid: '#3872ad', lo: '#204975', deep: '#102842', rim: '#c4e1ff', name: '湖泊蓝' },
  brown:  { hi: '#cfa074', mid: '#916038', lo: '#613c1e', deep: '#38200d', rim: '#f0d5b8', name: '平原棕' },
  red:    { hi: '#eb7b6a', mid: '#b53d2e', lo: '#7d2319', deep: '#47110b', rim: '#ffc4ba', name: '荒原红' },
  black:  { hi: '#7b7287', mid: '#463e52', lo: '#292333', deep: '#15111c', rim: '#bdb4c9', name: '沼泽黑' },
  gray:   { hi: '#b8c1c8', mid: '#768089', lo: '#4d555d', deep: '#2b3036', rim: '#e3e9ed', name: '山岩灰' },
  white:  { hi: '#ffffff', mid: '#dcecf2', lo: '#9cbcc9', deep: '#4f7282', rim: '#ffffff', name: '冰晶白' },
  orange: { hi: '#ffb35c', mid: '#e06219', lo: '#9c3806', deep: '#541b02', rim: '#ffe0b5', name: '熔岩橙' }
};

const CULT_PALETTES = {
  fire:  { hi: '#ff8759', mid: '#c43e22', lo: '#781d0d', bg: '#fceddf', ink: '#5e180b', label: '火教' },
  water: { hi: '#6ec4e8', mid: '#267299', lo: '#13425c', bg: '#e3f3fa', ink: '#10384f', label: '水教' },
  earth: { hi: '#cfa363', mid: '#87622b', lo: '#523914', bg: '#f5ebd9', ink: '#473110', label: '地教' },
  air:   { hi: '#b5c0de', mid: '#647091', lo: '#3a4259', bg: '#eceff7', ink: '#2c3347', label: '风教' }
};

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function pieceDefs(uid, p) {
  return `
    <defs>
      <radialGradient id="${uid}-sh" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#140c06" stop-opacity="0.52"/>
        <stop offset="65%" stop-color="#140c06" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#140c06" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${uid}-roofL" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p.hi}"/>
        <stop offset="65%" stop-color="${p.mid}"/>
        <stop offset="100%" stop-color="${p.lo}"/>
      </linearGradient>
      <linearGradient id="${uid}-roofR" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p.mid}"/>
        <stop offset="100%" stop-color="${p.deep}"/>
      </linearGradient>
      <linearGradient id="${uid}-wallL" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#f5ead4"/>
        <stop offset="100%" stop-color="#d4c09c"/>
      </linearGradient>
      <linearGradient id="${uid}-wallR" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#cbb58e"/>
        <stop offset="100%" stop-color="#9e8762"/>
      </linearGradient>
      <linearGradient id="${uid}-stone" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#aba090"/>
        <stop offset="55%" stop-color="#7d7365"/>
        <stop offset="100%" stop-color="#524a3f"/>
      </linearGradient>
      <linearGradient id="${uid}-gold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fff0a8"/>
        <stop offset="45%" stop-color="#d9ab43"/>
        <stop offset="100%" stop-color="#7d5814"/>
      </linearGradient>
      <radialGradient id="${uid}-win" cx="50%" cy="40%" r="60%">
        <stop offset="0%" stop-color="#fff7bd"/>
        <stop offset="55%" stop-color="#f5a623"/>
        <stop offset="100%" stop-color="#9c4d08"/>
      </radialGradient>
    </defs>`;
}

function renderSculptSvg(type, colorKey, title = '') {
  const p = PALETTES[colorKey] || PALETTES.green;
  const uid = `sc-${type}-${colorKey}`;
  const defs = pieceDefs(uid, p);
  let body = '';

  if (type === 'dwelling') {
    body = `
      <ellipse cx="224" cy="374" rx="132" ry="42" fill="url(#${uid}-sh)"/>
      <!-- Stone Plinth -->
      <path d="M108 326 L224 378 L340 326 L340 302 L224 352 L108 302 Z" fill="url(#${uid}-stone)" stroke="#292018" stroke-width="5" stroke-linejoin="round"/>
      <!-- Left & Right Timbered Walls -->
      <path d="M118 306 L224 352 L224 236 L118 194 Z" fill="url(#${uid}-wallL)" stroke="#292018" stroke-width="5" stroke-linejoin="round"/>
      <path d="M224 352 L330 306 L330 194 L224 236 Z" fill="url(#${uid}-wallR)" stroke="#292018" stroke-width="5" stroke-linejoin="round"/>
      <!-- Half-timber beams -->
      <path d="M118 248 L224 292 M170 215 L170 328 M278 215 L278 328" stroke="#54381e" stroke-width="6" stroke-linecap="round"/>
      <!-- Arched Door & Glowing Window -->
      <path d="M256 338 V276 A18 18 0 0 1 292 276 V322 Z" fill="#4f3119" stroke="#292018" stroke-width="4.5"/>
      <circle cx="283" cy="303" r="4" fill="url(#${uid}-gold)"/>
      <rect x="148" y="242" width="38" height="44" rx="6" transform="skewY(21)" fill="url(#${uid}-win)" stroke="#382310" stroke-width="4.5"/>
      <path d="M167 249 V293 M148 271 L186 286" stroke="#382310" stroke-width="3.5"/>
      <!-- Stone Chimney -->
      <path d="M276 112 L308 124 V196 L276 184 Z" fill="url(#${uid}-stone)" stroke="#292018" stroke-width="5" stroke-linejoin="round"/>
      <ellipse cx="292" cy="112" rx="18" ry="7" fill="#524a3f" stroke="#292018" stroke-width="4"/>
      <!-- Steep Lacquered Pitched Roof -->
      <path d="M92 204 L224 96 L224 246 L92 204 Z" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M224 96 L356 204 L224 246 Z" fill="url(#${uid}-roofR)" stroke="${p.deep}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M98 201 L224 102 L350 201" fill="none" stroke="${p.rim}" stroke-width="4" stroke-linecap="round" opacity="0.85"/>
      <!-- Gable Finial -->
      <circle cx="224" cy="92" r="11" fill="url(#${uid}-gold)" stroke="#292018" stroke-width="4"/>`;
  } else if (type === 'trading-post') {
    body = `
      <ellipse cx="224" cy="382" rx="154" ry="46" fill="url(#${uid}-sh)"/>
      <!-- Wide Courtyard Stone Plinth -->
      <path d="M82 332 L224 388 L366 332 L366 306 L224 360 L82 306 Z" fill="url(#${uid}-stone)" stroke="#292018" stroke-width="5" stroke-linejoin="round"/>
      <!-- Ground Warehouse & Upper Guildhall -->
      <path d="M96 310 L224 360 V206 L96 162 Z" fill="url(#${uid}-wallL)" stroke="#292018" stroke-width="5" stroke-linejoin="round"/>
      <path d="M224 360 L352 310 V162 L224 206 Z" fill="url(#${uid}-wallR)" stroke="#292018" stroke-width="5" stroke-linejoin="round"/>
      <!-- Overhanging Upper Timber Band -->
      <path d="M88 228 L224 276 L360 228" fill="none" stroke="#4f3319" stroke-width="8" stroke-linecap="round"/>
      <!-- Twin Windows Upstairs -->
      <rect x="128" y="182" width="30" height="36" rx="4" transform="skewY(19)" fill="url(#${uid}-win)" stroke="#382310" stroke-width="4"/>
      <rect x="174" y="182" width="30" height="36" rx="4" transform="skewY(19)" fill="url(#${uid}-win)" stroke="#382310" stroke-width="4"/>
      <rect x="252" y="268" width="34" height="38" rx="4" transform="skewY(-19)" fill="url(#${uid}-win)" stroke="#382310" stroke-width="4"/>
      <!-- Market Awning Stall on Left Front -->
      <path d="M78 274 L198 320 L218 292 L98 246 Z" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M108 250 L88 278 M138 262 L118 290 M168 273 L148 301 M198 285 L178 313" stroke="#fff6e0" stroke-width="5"/>
      <!-- Stepped Merchant Roof + Dormer -->
      <path d="M76 170 L224 72 L224 218 Z" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M224 72 L372 170 L224 218 Z" fill="url(#${uid}-roofR)" stroke="${p.deep}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M84 168 L224 78 L364 168" fill="none" stroke="${p.rim}" stroke-width="4" opacity="0.85"/>
      <!-- Hanging Guild Coin Sign -->
      <path d="M348 214 L382 204 M374 206 V232" stroke="#382310" stroke-width="5" stroke-linecap="round"/>
      <circle cx="374" cy="246" r="15" fill="url(#${uid}-gold)" stroke="#382310" stroke-width="4"/>`;
  } else if (type === 'temple') {
    body = `
      <ellipse cx="224" cy="384" rx="152" ry="46" fill="url(#${uid}-sh)"/>
      <!-- 3-Step Classical Marble/Stone Podium -->
      <path d="M78 340 L224 392 L370 340 L354 314 L224 362 L94 314 Z" fill="url(#${uid}-stone)" stroke="#292018" stroke-width="5" stroke-linejoin="round"/>
      <path d="M98 314 L224 360 L350 314 L336 292 L224 334 L112 292 Z" fill="#cfc3ae" stroke="#292018" stroke-width="4.5" stroke-linejoin="round"/>
      <!-- Inner Sanctum Core -->
      <rect x="142" y="192" width="164" height="118" rx="6" fill="#3a2a1e" stroke="#292018" stroke-width="5"/>
      <path d="M196 310 V232 A28 28 0 0 1 252 232 V310 Z" fill="url(#${uid}-win)" stroke="#292018" stroke-width="4.5"/>
      <!-- 4 Fluted Temple Columns -->
      <rect x="122" y="196" width="24" height="108" rx="4" fill="url(#${uid}-wallL)" stroke="#292018" stroke-width="4.5"/>
      <rect x="172" y="208" width="24" height="108" rx="4" fill="url(#${uid}-wallL)" stroke="#292018" stroke-width="4.5"/>
      <rect x="252" y="208" width="24" height="108" rx="4" fill="url(#${uid}-wallR)" stroke="#292018" stroke-width="4.5"/>
      <rect x="302" y="196" width="24" height="108" rx="4" fill="url(#${uid}-wallR)" stroke="#292018" stroke-width="4.5"/>
      <!-- Classical Entablature & Pediment -->
      <path d="M104 198 H344 L332 176 H116 Z" fill="url(#${uid}-wallL)" stroke="#292018" stroke-width="5" stroke-linejoin="round"/>
      <!-- Ribbed Lacquered Dome -->
      <path d="M126 176 C126 92, 224 66, 224 66 L224 176 Z" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M224 66 C224 66, 322 92, 322 176 L224 176 Z" fill="url(#${uid}-roofR)" stroke="${p.deep}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M174 176 C174 112, 224 70, 224 70 C224 70, 274 112, 274 176" fill="none" stroke="${p.rim}" stroke-width="3.5" opacity="0.75"/>
      <!-- Gilded Sun Spire -->
      <path d="M224 28 L234 56 L224 70 L214 56 Z" fill="url(#${uid}-gold)" stroke="#292018" stroke-width="4"/>
      <circle cx="224" cy="58" r="10" fill="url(#${uid}-gold)" stroke="#292018" stroke-width="3.5"/>`;
  } else if (type === 'stronghold') {
    body = `
      <ellipse cx="224" cy="388" rx="168" ry="48" fill="url(#${uid}-sh)"/>
      <!-- Heavy Fortress Bastion Base -->
      <path d="M68 334 L224 392 L380 334 L368 298 L224 352 L80 298 Z" fill="url(#${uid}-stone)" stroke="#231b14" stroke-width="5.5" stroke-linejoin="round"/>
      <!-- Central Keep -->
      <rect x="148" y="132" width="152" height="196" fill="url(#${uid}-wallL)" stroke="#231b14" stroke-width="5.5"/>
      <rect x="224" y="132" width="76" height="196" fill="url(#${uid}-wallR)" stroke="#231b14" stroke-width="5"/>
      <!-- Keep Lacquered Crown Roof & Battlements -->
      <path d="M138 136 L224 68 L310 136 Z" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M224 68 L310 136 H224 Z" fill="url(#${uid}-roofR)" stroke="${p.deep}" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M136 136 H162 V154 H184 V136 H212 V154 H236 V136 H264 V154 H286 V136 H312 V166 H136 Z" fill="url(#${uid}-stone)" stroke="#231b14" stroke-width="4.5"/>
      <!-- Left & Right Flanking Turrets -->
      <rect x="82" y="178" width="68" height="146" rx="6" fill="url(#${uid}-wallL)" stroke="#231b14" stroke-width="5"/>
      <rect x="298" y="178" width="68" height="146" rx="6" fill="url(#${uid}-wallR)" stroke="#231b14" stroke-width="5"/>
      <path d="M70 182 L116 118 L162 182 Z" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M286 182 L332 118 L378 182 Z" fill="url(#${uid}-roofR)" stroke="${p.deep}" stroke-width="5.5" stroke-linejoin="round"/>
      <!-- Portcullis Gatehouse -->
      <path d="M184 352 V252 A40 40 0 0 1 264 252 V352 Z" fill="#2c1d12" stroke="url(#${uid}-gold)" stroke-width="5.5"/>
      <path d="M204 240 V350 M224 234 V350 M244 240 V350 M186 276 H262 M186 308 H262" stroke="#8c7d6b" stroke-width="4"/>
      <!-- Turret Slit Windows -->
      <rect x="108" y="218" width="16" height="38" rx="6" fill="url(#${uid}-win)" stroke="#231b14" stroke-width="3.5"/>
      <rect x="324" y="218" width="16" height="38" rx="6" fill="url(#${uid}-win)" stroke="#231b14" stroke-width="3.5"/>
      <!-- Flying Faction Banner -->
      <path d="M224 24 V70" stroke="#231b14" stroke-width="5" stroke-linecap="round"/>
      <path d="M226 28 L292 42 L272 56 L292 68 L226 64 Z" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="4" stroke-linejoin="round"/>`;
  } else if (type === 'sanctuary') {
    body = `
      <ellipse cx="224" cy="386" rx="158" ry="46" fill="url(#${uid}-sh)"/>
      <!-- Stepped Cathedral Foundation -->
      <path d="M84 338 L224 390 L364 338 L352 308 L224 356 L96 308 Z" fill="url(#${uid}-stone)" stroke="#231b14" stroke-width="5" stroke-linejoin="round"/>
      <!-- Flanking Cloister Wings -->
      <path d="M98 312 L166 336 V228 L98 206 Z" fill="url(#${uid}-wallL)" stroke="#231b14" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M350 312 L282 336 V228 L350 206 Z" fill="url(#${uid}-wallR)" stroke="#231b14" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M88 210 L166 164 V232 Z" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="5" stroke-linejoin="round"/>
      <path d="M360 210 L282 164 V232 Z" fill="url(#${uid}-roofR)" stroke="${p.deep}" stroke-width="5" stroke-linejoin="round"/>
      <!-- Grand Central Nave -->
      <path d="M160 344 L224 366 L288 344 V166 L224 134 L160 166 Z" fill="url(#${uid}-wallL)" stroke="#231b14" stroke-width="5.5" stroke-linejoin="round"/>
      <!-- Soaring Cathedral Spire -->
      <path d="M150 172 L224 44 L224 188 Z" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M224 44 L298 172 L224 188 Z" fill="url(#${uid}-roofR)" stroke="${p.deep}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M158 168 L224 52 L290 168" fill="none" stroke="${p.rim}" stroke-width="3.8" opacity="0.85"/>
      <!-- Illuminated Rose Window & Gothic Portal -->
      <circle cx="224" cy="222" r="28" fill="url(#${uid}-win)" stroke="url(#${uid}-gold)" stroke-width="5.5"/>
      <path d="M224 194 V250 M196 222 H252 M204 202 L244 242 M244 202 L204 242" stroke="#47280a" stroke-width="3"/>
      <path d="M198 356 V288 Q224 262 250 288 V356 Z" fill="#3b2312" stroke="url(#${uid}-gold)" stroke-width="4.5"/>
      <!-- Radiant Halo Star Finial -->
      <path d="M224 14 L231 32 L250 38 L231 44 L224 62 L217 44 L198 38 L217 32 Z" fill="url(#${uid}-gold)" stroke="#231b14" stroke-width="3.5"/>`;
  } else if (type === 'bridge') {
    body = `
      <ellipse cx="224" cy="322" rx="176" ry="38" fill="url(#${uid}-sh)"/>
      <!-- Stone Bridgehead Piers -->
      <path d="M46 286 L108 312 V236 L46 214 Z" fill="url(#${uid}-stone)" stroke="#231b14" stroke-width="5" stroke-linejoin="round"/>
      <path d="M340 312 L402 286 V214 L340 236 Z" fill="url(#${uid}-stone)" stroke="#231b14" stroke-width="5" stroke-linejoin="round"/>
      <!-- Arched Timber & Lacquer Span -->
      <path d="M52 222 Q224 134 396 222 L396 276 Q224 184 52 276 Z" fill="url(#${uid}-roofR)" stroke="${p.deep}" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M44 202 Q224 114 404 202 L388 232 Q224 148 60 232 Z" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="5.5" stroke-linejoin="round"/>
      <!-- Parapet Posts & Brass Finials -->
      <rect x="74" y="164" width="18" height="58" rx="4" fill="url(#${uid}-roofL)" stroke="#231b14" stroke-width="4"/>
      <rect x="215" y="132" width="18" height="54" rx="4" fill="url(#${uid}-roofL)" stroke="#231b14" stroke-width="4"/>
      <rect x="356" y="164" width="18" height="58" rx="4" fill="url(#${uid}-roofL)" stroke="#231b14" stroke-width="4"/>
      <circle cx="83" cy="160" r="9" fill="url(#${uid}-gold)" stroke="#231b14" stroke-width="3.5"/>
      <circle cx="224" cy="128" r="10" fill="url(#${uid}-gold)" stroke="#231b14" stroke-width="3.5"/>
      <circle cx="365" cy="160" r="9" fill="url(#${uid}-gold)" stroke="#231b14" stroke-width="3.5"/>`;
  } else if (type === 'priest') {
    body = `
      <ellipse cx="224" cy="390" rx="108" ry="34" fill="url(#${uid}-sh)"/>
      <!-- Turned Wooden Pedestal Base -->
      <ellipse cx="224" cy="368" rx="88" ry="26" fill="${p.deep}" stroke="#1f150e" stroke-width="5"/>
      <ellipse cx="224" cy="356" rx="80" ry="22" fill="url(#${uid}-roofL)" stroke="#1f150e" stroke-width="4.5"/>
      <!-- Flowing Vestments Robe -->
      <path d="M150 354 C156 268, 174 206, 194 176 H254 C274 206, 292 268, 298 354 Q224 378 150 354 Z" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M224 176 H254 C274 206, 292 268, 298 354 Q260 368 224 366 Z" fill="url(#${uid}-roofR)" opacity="0.65"/>
      <!-- Gold Ceremonial Stole -->
      <path d="M204 178 L194 358 L224 366 L254 358 L244 178 Z" fill="url(#${uid}-gold)" stroke="#3b2608" stroke-width="4"/>
      <path d="M224 214 V286 M206 244 H242" stroke="#5e3a0a" stroke-width="5" stroke-linecap="round"/>
      <!-- Turned-Wood Head & Mitered Hood -->
      <circle cx="224" cy="132" r="44" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="6"/>
      <circle cx="224" cy="134" r="30" fill="url(#${uid}-wallL)" stroke="#3b2608" stroke-width="4"/>
      <path d="M196 102 L224 58 L252 102 Q224 114 196 102 Z" fill="url(#${uid}-gold)" stroke="#291c08" stroke-width="4.5" stroke-linejoin="round"/>
      <!-- Shepherd's Crozier Staff -->
      <path d="M306 364 V134 C306 94, 268 94, 272 126 C275 144, 294 142, 292 126" fill="none" stroke="url(#${uid}-gold)" stroke-width="10" stroke-linecap="round"/>
      <path d="M306 364 V134 C306 94, 268 94, 272 126" fill="none" stroke="#3b2608" stroke-width="3" stroke-linecap="round"/>`;
  } else if (type === 'track-marker') {
    body = `
      <ellipse cx="224" cy="322" rx="154" ry="52" fill="url(#${uid}-sh)"/>
      <!-- Cylinder Side Wall -->
      <path d="M84 224 V288 A140 62 0 0 0 364 288 V224 Z" fill="url(#${uid}-roofR)" stroke="${p.deep}" stroke-width="6" stroke-linejoin="round"/>
      <!-- Top Lacquered Face -->
      <ellipse cx="224" cy="224" rx="140" ry="62" fill="url(#${uid}-roofL)" stroke="${p.deep}" stroke-width="6"/>
      <ellipse cx="224" cy="224" rx="114" ry="48" fill="none" stroke="${p.rim}" stroke-width="4" opacity="0.8"/>
      <!-- Inlaid Brass Compass Star -->
      <path d="M224 184 L238 214 L282 224 L238 234 L224 264 L210 234 L166 224 L210 214 Z" fill="url(#${uid}-gold)" stroke="#3b2608" stroke-width="3.5" stroke-linejoin="round"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="448" viewBox="0 0 448 448" role="img"><title>${esc(title || type)}</title>${defs}${body}</svg>`;
}

function renderTokenSvg(id, title = '') {
  const uid = `tk-${id}`;
  if (id.startsWith('coin-')) {
    const val = id.split('-')[1];
    const tone = val === '5'
      ? { hi: '#fff6b3', mid: '#e3ae30', lo: '#8c5d08', rim: '#543502' }
      : val === '2'
      ? { hi: '#ffffff', mid: '#b8c4cf', lo: '#647280', rim: '#323b45' }
      : { hi: '#ffd4b0', mid: '#c97642', lo: '#783914', rim: '#421d07' };
    return `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="448" viewBox="0 0 448 448" role="img"><title>${esc(title)}</title>
      <defs>
        <radialGradient id="${uid}-sh" cx="50%" cy="54%" r="48%"><stop offset="0%" stop-color="#140c06" stop-opacity="0.48"/><stop offset="100%" stop-color="#140c06" stop-opacity="0"/></radialGradient>
        <linearGradient id="${uid}-face" x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stop-color="${tone.hi}"/><stop offset="50%" stop-color="${tone.mid}"/><stop offset="100%" stop-color="${tone.lo}"/>
        </linearGradient>
      </defs>
      <circle cx="224" cy="242" r="176" fill="url(#${uid}-sh)"/>
      <circle cx="224" cy="224" r="164" fill="url(#${uid}-face)" stroke="${tone.rim}" stroke-width="10"/>
      <circle cx="224" cy="224" r="138" fill="none" stroke="${tone.rim}" stroke-width="5" stroke-dasharray="12 8" opacity="0.65"/>
      <circle cx="224" cy="224" r="118" fill="none" stroke="${tone.hi}" stroke-width="4" opacity="0.8"/>
      <path d="M136 268 C118 210, 142 146, 188 126 M312 268 C330 210, 306 146, 260 126" fill="none" stroke="${tone.rim}" stroke-width="8" stroke-linecap="round" opacity="0.55"/>
      <text x="224" y="278" text-anchor="middle" font-family="Georgia, 'Songti SC', serif" font-size="164" font-weight="700" fill="${tone.rim}" stroke="${tone.hi}" stroke-width="4">${val}</text>
    </svg>`;
  }
  if (id === 'worker') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="448" viewBox="0 0 448 448" role="img"><title>${esc(title)}</title>
      <defs>
        <radialGradient id="${uid}-sh" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#140c06" stop-opacity="0.5"/><stop offset="100%" stop-color="#140c06" stop-opacity="0"/></radialGradient>
        <linearGradient id="${uid}-top" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fff3d6"/><stop offset="100%" stop-color="#deb881"/></linearGradient>
        <linearGradient id="${uid}-left" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#d9ad6f"/><stop offset="100%" stop-color="#ab7a3e"/></linearGradient>
        <linearGradient id="${uid}-right" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#b58347"/><stop offset="100%" stop-color="#784f20"/></linearGradient>
      </defs>
      <ellipse cx="224" cy="378" rx="146" ry="42" fill="url(#${uid}-sh)"/>
      <path d="M224 76 L362 148 L224 220 L86 148 Z" fill="url(#${uid}-top)" stroke="#42280e" stroke-width="7" stroke-linejoin="round"/>
      <path d="M86 148 L224 220 V372 L86 296 Z" fill="url(#${uid}-left)" stroke="#42280e" stroke-width="7" stroke-linejoin="round"/>
      <path d="M224 220 L362 148 V296 L224 372 Z" fill="url(#${uid}-right)" stroke="#42280e" stroke-width="7" stroke-linejoin="round"/>
      <!-- Burnished Pickaxe/Hammer Craftsman Brand -->
      <path d="M132 232 L182 308 M124 252 Q156 218 192 246" fill="none" stroke="#5c3612" stroke-width="11" stroke-linecap="round"/>
      <path d="M224 84 L350 150" fill="none" stroke="#ffffff" stroke-width="4" opacity="0.65"/>
    </svg>`;
  }
  if (id === 'power') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="448" viewBox="0 0 448 448" role="img"><title>${esc(title)}</title>
      <defs>
        <radialGradient id="${uid}-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#e5b8ff" stop-opacity="0.8"/><stop offset="65%" stop-color="#7c3aa8" stop-opacity="0.25"/><stop offset="100%" stop-color="#411463" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="${uid}-gemL" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#f7dcff"/><stop offset="50%" stop-color="#b85ef0"/><stop offset="100%" stop-color="#69219c"/></linearGradient>
        <linearGradient id="${uid}-gemR" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#9c3fd9"/><stop offset="100%" stop-color="#3c0d63"/></linearGradient>
      </defs>
      <circle cx="224" cy="228" r="186" fill="url(#${uid}-glow)"/>
      <!-- Brass Bezel Setting -->
      <circle cx="224" cy="232" r="146" fill="#32114a" stroke="#c99b3b" stroke-width="12"/>
      <!-- Faceted Amethyst Crystal -->
      <path d="M224 54 L336 156 L298 348 L224 394 L150 348 L112 156 Z" fill="url(#${uid}-gemL)" stroke="#2b0947" stroke-width="7" stroke-linejoin="round"/>
      <path d="M224 54 L336 156 L298 348 L224 394 Z" fill="url(#${uid}-gemR)" opacity="0.72"/>
      <path d="M224 106 L288 176 L264 316 L224 348 L184 316 L160 176 Z" fill="#e8b5ff" opacity="0.45"/>
      <path d="M224 54 V394 M112 156 L224 196 L336 156 M150 348 L224 294 L298 348" fill="none" stroke="#fae8ff" stroke-width="3.5" opacity="0.75"/>
      <circle cx="188" cy="148" r="14" fill="#ffffff" opacity="0.88"/>
    </svg>`;
  }
  if (id.startsWith('bowl-')) {
    const num = Number(id.split('-')[1]);
    const roman = ['Ⅰ', 'Ⅱ', 'Ⅲ'][num - 1];
    const gems = num === 1 ? [[224, 206]] : num === 2 ? [[188, 208], [260, 208]] : [[176, 214], [224, 188], [272, 214]];
    return `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="448" viewBox="0 0 448 448" role="img"><title>${esc(title)}</title>
      <defs>
        <linearGradient id="${uid}-rim" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fae29c"/><stop offset="50%" stop-color="#bf8e30"/><stop offset="100%" stop-color="#61420c"/></linearGradient>
        <radialGradient id="${uid}-well" cx="50%" cy="45%" r="55%"><stop offset="0%" stop-color="#4d246e"/><stop offset="100%" stop-color="#1d0b2e"/></radialGradient>
      </defs>
      <ellipse cx="224" cy="248" rx="176" ry="128" fill="url(#${uid}-rim)" stroke="#2e1d05" stroke-width="8"/>
      <ellipse cx="224" cy="222" rx="154" ry="104" fill="url(#${uid}-well)" stroke="#fae29c" stroke-width="5"/>
      ${gems.map(([gx, gy]) => `<g transform="translate(${gx} ${gy})"><circle r="34" fill="#b85ef0" stroke="#fae8ff" stroke-width="4"/><circle cx="-10" cy="-10" r="9" fill="#ffffff" opacity="0.85"/></g>`).join('')}
      <rect x="168" y="308" width="112" height="68" rx="16" fill="#2b173d" stroke="url(#${uid}-rim)" stroke-width="6"/>
      <text x="224" y="357" text-anchor="middle" font-family="Georgia, serif" font-size="48" font-weight="700" fill="#fff0b8">${roman}</text>
    </svg>`;
  }
  if (id === 'action-used') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="448" viewBox="0 0 448 448" role="img"><title>${esc(title)}</title>
      <polygon points="148,44 300,44 404,148 404,300 300,404 148,404 44,300 44,148" fill="#8f241b" stroke="#d9ab43" stroke-width="14" stroke-linejoin="round"/>
      <polygon points="164,72 284,72 376,164 376,284 284,376 164,376 72,284 72,164" fill="none" stroke="#f7cfa6" stroke-width="4" opacity="0.7"/>
      <path d="M148 148 L300 300 M300 148 L148 300" stroke="#fff0d4" stroke-width="26" stroke-linecap="round"/>
    </svg>`;
  }
  if (id === 'first-player') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="448" viewBox="0 0 448 448" role="img"><title>${esc(title)}</title>
      <circle cx="224" cy="224" r="176" fill="#234734" stroke="#d9ab43" stroke-width="14"/>
      <circle cx="224" cy="224" r="148" fill="none" stroke="#fae29c" stroke-width="4" opacity="0.7"/>
      <path d="M124 296 L152 152 L224 212 L296 152 L324 296 Z" fill="#e8b846" stroke="#472d06" stroke-width="8" stroke-linejoin="round"/>
      <rect x="124" y="296" width="200" height="32" rx="8" fill="#c48f22" stroke="#472d06" stroke-width="6"/>
      <circle cx="152" cy="142" r="14" fill="#fff3b8" stroke="#472d06" stroke-width="5"/>
      <circle cx="224" cy="126" r="18" fill="#d94536" stroke="#472d06" stroke-width="5"/>
      <circle cx="296" cy="142" r="14" fill="#fff3b8" stroke="#472d06" stroke-width="5"/>
    </svg>`;
  }
  // hundred-vp or end-of-game
  const badgeText = id === 'hundred-vp' ? '+100' : '终局';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="448" viewBox="0 0 448 448" role="img"><title>${esc(title)}</title>
    <polygon points="224,32 390,128 390,320 224,416 58,320 58,128" fill="#2c4d3b" stroke="#d9ab43" stroke-width="14" stroke-linejoin="round"/>
    <polygon points="224,62 364,143 364,305 224,386 84,305 84,143" fill="none" stroke="#fae29c" stroke-width="4"/>
    <text x="224" y="252" text-anchor="middle" font-family="Georgia, 'Songti SC', serif" font-size="96" font-weight="700" fill="#fff2bd">${badgeText}</text>
  </svg>`;
}

// Bespoke central emblem motifs for factions inside ornate brass portrait medallions
const FACTION_MOTIFS = {
  witches: `<path d="M132 268 Q224 244 316 268 L286 240 L248 110 L194 148 L210 172 L168 240 Z" fill="#2c1d36" stroke="#fae29c" stroke-width="6" stroke-linejoin="round"/><path d="M266 138 A38 38 0 1 1 236 196 A28 28 0 1 0 266 138 Z" fill="#fff2ab"/>`,
  auren: `<path d="M224 334 V188 M224 238 L178 194 M224 222 L272 182" stroke="#5c3a1b" stroke-width="14" stroke-linecap="round"/><circle cx="224" cy="168" r="68" fill="#58ab6e" stroke="#e8f7c8" stroke-width="5"/><circle cx="174" cy="196" r="44" fill="#438c57"/><circle cx="274" cy="196" r="44" fill="#438c57"/><path d="M224 108 L236 138 L268 144 L242 164 L248 196 L224 178 L200 196 L206 164 L180 144 L212 138 Z" fill="#fff3b0"/>`,
  engineers: `<circle cx="224" cy="224" r="68" fill="none" stroke="#fae29c" stroke-width="24" stroke-dasharray="28 15"/><circle cx="224" cy="224" r="44" fill="#424952" stroke="#fae29c" stroke-width="6"/><path d="M188 296 L224 148 L260 296 M198 256 H250" fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  dwarves: `<path d="M144 176 L304 176 M224 140 V318" stroke="#e8c87d" stroke-width="16" stroke-linecap="round"/><path d="M138 192 Q224 128 310 192 L292 214 Q224 166 156 214 Z" fill="#d4dde6" stroke="#2c333a" stroke-width="6"/><path d="M192 252 L224 322 L256 252 Z" fill="#d99552" stroke="#3b2310" stroke-width="5"/>`,
  nomads: `<circle cx="224" cy="186" r="56" fill="#ffdf73" opacity="0.9"/><path d="M116 292 Q178 232 246 276 Q296 244 334 292 Z" fill="#d99526" stroke="#4f3206" stroke-width="6"/><path d="M156 252 C190 150, 290 150, 298 220 C268 188, 206 196, 156 252 Z" fill="#fff7d6"/>`,
  fakirs: `<path d="M128 248 Q184 212 224 244 T320 236 L298 286 Q244 260 196 286 T112 278 Z" fill="#c9382b" stroke="#fae29c" stroke-width="6"/><path d="M150 258 Q224 236 288 258" fill="none" stroke="#fae29c" stroke-width="5" stroke-dasharray="10 6"/><path d="M224 122 L236 154 L268 164 L236 174 L224 206 L212 174 L180 164 L212 154 Z" fill="#fff5b8"/>`,
  'chaos-magicians': `<path d="M154 296 C126 212, 168 128, 224 116 C198 164, 212 206, 250 196 C288 186, 286 132, 256 118 C318 138, 332 228, 282 296 Z" fill="#ff7340" stroke="#fff0b8" stroke-width="5"/><circle cx="224" cy="232" r="26" fill="#d98cff" stroke="#ffffff" stroke-width="4"/>`,
  giants: `<path d="M138 296 L168 168 L224 138 L280 168 L310 296 Z" fill="#7d3b2e" stroke="#fae29c" stroke-width="6" stroke-linejoin="round"/><path d="M168 168 C130 132, 134 98, 166 108 M280 168 C318 132, 314 98, 282 108" fill="none" stroke="#f5ead4" stroke-width="14" stroke-linecap="round"/>`,
  swarmlings: `<circle cx="224" cy="176" r="34" fill="#8ad4ff" stroke="#ffffff" stroke-width="5"/><circle cx="168" cy="248" r="30" fill="#63b5ed" stroke="#ffffff" stroke-width="5"/><circle cx="280" cy="248" r="30" fill="#63b5ed" stroke="#ffffff" stroke-width="5"/><path d="M132 302 Q178 274 224 302 T316 302" fill="none" stroke="#c7eeff" stroke-width="10" stroke-linecap="round"/>`,
  mermaids: `<path d="M224 114 V316 M174 162 C174 204, 224 208, 224 208 C224 208, 274 204, 274 162" fill="none" stroke="#fae29c" stroke-width="12" stroke-linecap="round"/><path d="M174 162 L166 132 L188 152 M224 114 L214 138 H234 Z M274 162 L282 132 L260 152" fill="#fae29c"/><path d="M142 292 Q184 264 224 292 T306 292" fill="none" stroke="#9ee6ff" stroke-width="10" stroke-linecap="round"/>`,
  halflings: `<circle cx="224" cy="232" r="76" fill="#5ca356" stroke="#fae29c" stroke-width="8"/><circle cx="224" cy="232" r="52" fill="#b86b2b" stroke="#3b2009" stroke-width="6"/><circle cx="224" cy="232" r="10" fill="#fae29c"/><path d="M224 156 V118 M204 128 Q224 106 244 128" fill="none" stroke="#a7e887" stroke-width="8" stroke-linecap="round"/>`,
  cultists: `<path d="M150 308 L184 148 Q224 108 264 148 L298 308 Z" fill="#54331d" stroke="#fae29c" stroke-width="6" stroke-linejoin="round"/><path d="M224 156 C252 198, 248 242, 224 262 C200 242, 196 198, 224 156 Z" fill="#ff8833" stroke="#fff3b0" stroke-width="4"/>`,
  alchemists: `<path d="M198 124 H250 M210 124 V178 L288 288 A24 24 0 0 1 268 322 H180 A24 24 0 0 1 160 288 L238 178 V124" fill="#3a294a" stroke="#fae29c" stroke-width="8" stroke-linejoin="round"/><path d="M174 274 H274 L282 292 A14 14 0 0 1 268 310 H180 A14 14 0 0 1 166 292 Z" fill="#ebba34"/><circle cx="216" cy="244" r="9" fill="#fff5b8"/><circle cx="242" cy="220" r="6" fill="#fff5b8"/>`,
  darklings: `<path d="M224 108 L268 188 L224 332 L180 188 Z" fill="#8b47cc" stroke="#f0d4ff" stroke-width="6" stroke-linejoin="round"/><path d="M224 108 V332 M180 188 H268" stroke="#f5e0ff" stroke-width="4" opacity="0.75"/>`
};

function renderBustSvg(id, colorKey, title = '') {
  const slug = id.replace(/^faction-bust-/, '');
  const p = PALETTES[colorKey] || PALETTES.brown;
  const uid = `bust-${slug}`;
  const custom = FACTION_MOTIFS[slug];
  // Distinctive geometric-heraldic crest for expansion & fan factions based on their slug hash + theme
  let motif = custom;
  if (!motif) {
    if (slug === 'ice-maidens' || slug === 'snow-shamans' || slug === 'selkies' || slug === 'yetis') {
      motif = `<path d="M224 112 V336 M128 168 L320 280 M320 168 L128 280" stroke="#ffffff" stroke-width="12" stroke-linecap="round"/>
               <polygon points="224,136 266,224 224,312 182,224" fill="#bfefff" stroke="#3c6778" stroke-width="6"/>`;
    } else if (slug === 'dragonlords' || slug === 'acolytes' || slug === 'firewalkers' || slug === 'kingdom-of-ember') {
      motif = `<path d="M224 106 C284 166, 306 238, 256 312 C248 272, 224 256, 224 256 C224 256, 200 272, 192 312 C142 238, 164 166, 224 106 Z" fill="#ff6e1a" stroke="#fff0a6" stroke-width="7"/>
               <circle cx="224" cy="228" r="26" fill="#fff5b8"/>`;
    } else {
      // Unique heraldic crest derived from faction name initial / symbol
      const char = (title || slug).replace(/ · 半身像$/, '').slice(0, 1);
      motif = `<polygon points="224,108 312,162 292,282 224,332 156,282 136,162" fill="${p.deep}" stroke="#fae29c" stroke-width="7" stroke-linejoin="round"/>
               <text x="224" y="256" text-anchor="middle" font-family="'Songti SC', Georgia, serif" font-size="112" font-weight="700" fill="#fff4cc">${esc(char)}</text>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="448" viewBox="0 0 448 448" role="img"><title>${esc(title || slug)}</title>
    <defs>
      <radialGradient id="${uid}-bg" cx="50%" cy="38%" r="62%">
        <stop offset="0%" stop-color="${p.hi}"/><stop offset="58%" stop-color="${p.mid}"/><stop offset="100%" stop-color="${p.deep}"/>
      </radialGradient>
      <linearGradient id="${uid}-brass" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fff0ad"/><stop offset="50%" stop-color="#c99732"/><stop offset="100%" stop-color="#5e400b"/>
      </linearGradient>
    </defs>
    <circle cx="224" cy="224" r="196" fill="url(#${uid}-brass)" stroke="#2b1c04" stroke-width="10"/>
    <circle cx="224" cy="224" r="166" fill="url(#${uid}-bg)" stroke="#2b1c04" stroke-width="8"/>
    <circle cx="224" cy="224" r="150" fill="none" stroke="#fff3c4" stroke-width="3.5" opacity="0.65"/>
    ${[0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
      const rad = deg * Math.PI / 180;
      return `<circle cx="${(224 + 181 * Math.cos(rad)).toFixed(1)}" cy="${(224 + 181 * Math.sin(rad)).toFixed(1)}" r="6.5" fill="#fff5c2" stroke="#473008" stroke-width="2.5"/>`;
    }).join('')}
    ${motif}
  </svg>`;
}

// Seamless illustrated cartography on 128 x 110.8513 (clipped cleanly by pointy-top or flat-top hexes)
function renderLandSvg(id, title = '') {
  const W = 128, H = 110.8513;
  const uid = `land-${id}`;
  const hexClip = `M32 0H96L128 55.4256 96 110.8513H32L0 55.4256Z`;

  const TERRAIN_ART = {
    forest: {
      bg1: '#4d8f59', bg2: '#255432',
      inner: `
        <path d="M-10 78 Q42 56 84 68 T138 62 V120 H-10 Z" fill="#1e4529" opacity="0.55"/>
        <g fill="#2d6639" stroke="#16381e" stroke-width="1.4">
          <path d="M36 22 L22 48 H50 Z M36 34 L19 62 H53 Z"/>
          <path d="M88 20 L74 46 H102 Z M88 32 L71 60 H105 Z"/>
          <path d="M62 34 L44 66 H80 Z M62 48 L41 82 H83 Z" fill="#3c824a"/>
          <path d="M32 54 L16 84 H48 Z" fill="#357542"/>
          <path d="M94 52 L78 82 H110 Z" fill="#357542"/>
        </g>
        <path d="M62 36 L50 58 M88 22 L79 40 M36 24 L28 42" stroke="#a6e39d" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>`
    },
    mountains: {
      bg1: '#9aa4ad', bg2: '#5a636b',
      inner: `
        <path d="M12 88 L46 32 L76 88 Z" fill="#6b757e" stroke="#353b40" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M56 90 L90 28 L120 90 Z" fill="#636d75" stroke="#353b40" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M28 94 L64 20 L102 94 Z" fill="#828d96" stroke="#2c3238" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M64 20 L102 94 H64 Z" fill="#525b63" opacity="0.65"/>
        <!-- Snow Caps -->
        <path d="M64 20 L50 48 L58 44 L64 52 L71 43 L78 48 Z" fill="#f5fbff"/>
        <path d="M46 32 L37 50 L46 47 L54 51 Z M90 28 L81 47 L90 44 L98 48 Z" fill="#e8f3fa"/>`
    },
    wasteland: {
      bg1: '#cc624d', bg2: '#853124',
      inner: `
        <path d="M-8 74 Q36 56 76 66 T136 58 V120 H-8 Z" fill="#692318" opacity="0.55"/>
        <path d="M22 68 L34 42 H58 L70 68 Z" fill="#a84332" stroke="#4f180f" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M68 76 L80 48 H100 L110 76 Z" fill="#913526" stroke="#4f180f" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M34 42 H58 M80 48 H100" stroke="#f7a88f" stroke-width="2" stroke-linecap="round"/>
        <path d="M26 84 L48 76 L62 88 L86 80" fill="none" stroke="#47150d" stroke-width="1.6" stroke-linecap="round"/>`
    },
    desert: {
      bg1: '#f0ca62', bg2: '#bd8924',
      inner: `
        <path d="M-8 66 Q38 42 78 58 T136 50 V120 H-8 Z" fill="#d99f2e" opacity="0.7"/>
        <path d="M-8 84 Q48 58 92 76 T138 70 V120 H-8 Z" fill="#b87d19" opacity="0.65"/>
        <path d="M-4 66 Q38 42 78 58 M4 84 Q48 58 92 76" fill="none" stroke="#fff2b5" stroke-width="2" stroke-linecap="round"/>
        <!-- Tiny Oasis Palm -->
        <path d="M84 68 Q86 54 82 46" fill="none" stroke="#5e3d14" stroke-width="2" stroke-linecap="round"/>
        <path d="M82 46 Q74 44 72 50 M82 46 Q82 38 88 40 M82 46 Q90 45 92 51" fill="none" stroke="#3c7a44" stroke-width="2" stroke-linecap="round"/>`
    },
    plains: {
      bg1: '#cca06e', bg2: '#8c5e35',
      inner: `
        <path d="M-8 64 Q44 44 86 56 T136 48 V120 H-8 Z" fill="#a87646" opacity="0.6"/>
        <path d="M18 76 Q58 58 112 72 M22 86 Q64 68 114 82" fill="none" stroke="#f2d5a7" stroke-width="1.8" stroke-linecap="round" opacity="0.75"/>
        <!-- Golden Wheat Sheaves -->
        <g stroke="#ffe6a3" stroke-width="1.6" stroke-linecap="round">
          <path d="M42 62 L38 46 M42 62 L43 44 M42 62 L48 47"/>
          <path d="M82 58 L78 43 M82 58 L83 41 M82 58 L88 44"/>
        </g>`
    },
    swamp: {
      bg1: '#595063', bg2: '#2d2736',
      inner: `
        <ellipse cx="64" cy="66" rx="42" ry="18" fill="#23383b" opacity="0.8"/>
        <ellipse cx="58" cy="64" rx="26" ry="9" fill="none" stroke="#75a39e" stroke-width="1.2" opacity="0.6"/>
        <!-- Gnarled Cypress & Reeds -->
        <path d="M38 74 C40 56, 34 44, 28 36 M40 56 L50 44 M39 50 L30 46" fill="none" stroke="#221c26" stroke-width="3" stroke-linecap="round"/>
        <path d="M86 72 V54 M90 74 V56 M82 74 V58" stroke="#6d8c5e" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="52" cy="48" r="2.5" fill="#b8ffdb" opacity="0.85"/>
        <circle cx="74" cy="54" r="2" fill="#b8ffdb" opacity="0.75"/>`
    },
    lakes: {
      bg1: '#5c97cf', bg2: '#285a8c',
      inner: `
        <ellipse cx="64" cy="56" rx="44" ry="28" fill="#1e4975" opacity="0.65"/>
        <ellipse cx="64" cy="56" rx="34" ry="20" fill="#3a7ab8" stroke="#9fd4ff" stroke-width="1.4" opacity="0.85"/>
        <path d="M44 54 Q54 50 64 54 T84 54 M48 63 Q58 59 68 63" fill="none" stroke="#d9f2ff" stroke-width="1.5" stroke-linecap="round" opacity="0.8"/>
        <ellipse cx="78" cy="48" rx="9" ry="5" fill="#4c8754" stroke="#f0e2be" stroke-width="1.2"/>`
    },
    river: {
      bg1: '#428ca8', bg2: '#225970',
      inner: `
        <path d="M-8 42 Q32 30 64 42 T136 42 M-8 58 Q32 46 64 58 T136 58 M-8 74 Q32 62 64 74 T136 74" fill="none" stroke="#8fd6eb" stroke-width="1.5" stroke-linecap="round" opacity="0.48"/>`
    }
  };

  // 14 Base Special Landscapes use their faction's home terrain + an ornate golden shrine/landmark centerpiece
  const FACTION_HOME = {
    auren: 'forest', witches: 'forest', dwarves: 'mountains', engineers: 'mountains',
    'chaos-magicians': 'wasteland', giants: 'wasteland', fakirs: 'desert', nomads: 'desert',
    cultists: 'plains', halflings: 'plains', alchemists: 'swamp', darklings: 'swamp',
    mermaids: 'river', swarmlings: 'lakes'
  };

  const baseKey = TERRAIN_ART[id] ? id : (FACTION_HOME[id] || 'plains');
  const t = TERRAIN_ART[baseKey];
  const isSpecial = !TERRAIN_ART[id];

  const specialLandmark = isSpecial ? `
    <g transform="translate(64 55)">
      <circle r="24" fill="#231911" fill-opacity="0.45" stroke="#fae29c" stroke-width="2"/>
      <polygon points="0,-18 16,-6 10,15 -10,15 -16,-6" fill="#e3b144" stroke="#3b2608" stroke-width="1.8"/>
      <circle r="6" fill="#fff7cc"/>
    </g>` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img"><title>${esc(title || id)}</title>
    <defs>
      <clipPath id="${uid}-clip"><path d="${hexClip}"/></clipPath>
      <radialGradient id="${uid}-bg" cx="42%" cy="36%" r="68%">
        <stop offset="0%" stop-color="${t.bg1}"/><stop offset="100%" stop-color="${t.bg2}"/>
      </radialGradient>
    </defs>
    <g clip-path="url(#${uid}-clip)">
      <rect x="0" y="0" width="${W}" height="${H}" fill="url(#${uid}-bg)"/>
      ${t.inner}
      ${specialLandmark}
      <path d="${hexClip}" fill="none" stroke="#241911" stroke-opacity="0.45" stroke-width="3"/>
      <path d="M2 55.4 L33 2 H95" fill="none" stroke="#fff6dc" stroke-opacity="0.42" stroke-width="1.8"/>
    </g>
  </svg>`;
}

// Crisp illuminated vellum & brass tiles (256x256 SVG -> also rendered at 448x448 sprite)
function renderTileSvg(entry) {
  const { id, type, name = '', effect = '' } = entry;
  const uid = `tile-${id}`;
  const shortTitle = name.replace(/^(奖励卷|回合牌|神恩|城镇)\s*·\s*/, '');

  if (type === 'bonus') {
    const passMatch = /(\d+)\s*分/.exec(effect);
    const vpBadge = passMatch ? `+${passMatch[1]}分` : '特殊';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" role="img"><title>${esc(name)}</title><desc>${esc(effect)}</desc>
      <defs>
        <linearGradient id="${uid}-vel" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fbf3df"/><stop offset="50%" stop-color="#efe0be"/><stop offset="100%" stop-color="#dec79b"/>
        </linearGradient>
        <linearGradient id="${uid}-wood" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#8c542b"/><stop offset="50%" stop-color="#593114"/><stop offset="100%" stop-color="#331a08"/>
        </linearGradient>
      </defs>
      <!-- Mahogany Scroll Rollers & Brass Caps -->
      <rect x="20" y="14" width="216" height="22" rx="10" fill="url(#${uid}-wood)" stroke="#241205" stroke-width="3.5"/>
      <rect x="20" y="220" width="216" height="22" rx="10" fill="url(#${uid}-wood)" stroke="#241205" stroke-width="3.5"/>
      <rect x="12" y="16" width="16" height="18" rx="4" fill="#d9ab43" stroke="#3b2608" stroke-width="2.5"/>
      <rect x="228" y="16" width="16" height="18" rx="4" fill="#d9ab43" stroke="#3b2608" stroke-width="2.5"/>
      <rect x="12" y="222" width="16" height="18" rx="4" fill="#d9ab43" stroke="#3b2608" stroke-width="2.5"/>
      <rect x="228" y="222" width="16" height="18" rx="4" fill="#d9ab43" stroke="#3b2608" stroke-width="2.5"/>
      <!-- Parchment Body -->
      <rect x="34" y="34" width="188" height="188" fill="url(#${uid}-vel)" stroke="#8c6830" stroke-width="4"/>
      <rect x="42" y="42" width="172" height="172" fill="none" stroke="#bfa065" stroke-width="1.8"/>
      <!-- Header Banner -->
      <rect x="48" y="50" width="160" height="36" rx="6" fill="#234532" stroke="#c99b3b" stroke-width="2.5"/>
      <text x="128" y="75" text-anchor="middle" font-family="'Songti SC', Georgia, serif" font-size="21" font-weight="700" fill="#fff2c2">${esc(shortTitle)}</text>
      <!-- Divider & Center Crest -->
      <circle cx="128" cy="130" r="32" fill="#e8d4ab" stroke="#9e7832" stroke-width="3"/>
      <text x="128" y="138" text-anchor="middle" font-family="Georgia, 'Microsoft YaHei', sans-serif" font-size="22" font-weight="700" fill="#593814">${esc(vpBadge)}</text>
      <!-- Crimson Wax Seal -->
      <circle cx="188" cy="192" r="18" fill="#a6281c" stroke="#59110a" stroke-width="3"/>
      <circle cx="188" cy="192" r="11" fill="none" stroke="#f2a799" stroke-width="1.5"/>
      <text x="114" y="196" text-anchor="middle" font-family="'Microsoft YaHei', sans-serif" font-size="16" font-weight="700" fill="#4a351d">奖励卷轴</text>
    </svg>`;
  }

  if (type === 'round') {
    const vpMatch = /(\d+)\s*分/.exec(effect);
    const vpNum = vpMatch ? `+${vpMatch[1]}` : '+2';
    const cultKey = id.includes('fire') || id === 'ms-r01' || id === 'ms-r05' || id === 'ms-r09' ? 'fire'
      : id.includes('water') || id === 'ms-r02' || id === 'ms-r06' || id === 'ms-r10' ? 'water'
      : id.includes('air') || id === 'ms-r04' || id === 'ms-r08' || id === 'ms-r12' ? 'air' : 'earth';
    const cp = CULT_PALETTES[cultKey];
    return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" role="img"><title>${esc(name)}</title><desc>${esc(effect)}</desc>
      <rect x="14" y="28" width="228" height="200" rx="18" fill="#f5e9ce" stroke="#9e7832" stroke-width="7"/>
      <path d="M128 34 V222" stroke="#9e7832" stroke-width="4" stroke-dasharray="6 4"/>
      <rect x="22" y="36" width="212" height="40" rx="10" fill="#213d2d"/>
      <text x="128" y="63" text-anchor="middle" font-family="'Songti SC', Georgia, serif" font-size="22" font-weight="700" fill="#fae6b0">${esc(shortTitle)}</text>
      <!-- Left: Action VP Shield -->
      <polygon points="74,94 110,110 104,166 74,188 44,166 38,110" fill="#2c5740" stroke="#d9ab43" stroke-width="4"/>
      <text x="74" y="150" text-anchor="middle" font-family="Georgia, sans-serif" font-size="34" font-weight="700" fill="#fff5c4">${vpNum}</text>
      <text x="74" y="210" text-anchor="middle" font-family="'Microsoft YaHei', sans-serif" font-size="15" font-weight="700" fill="#3d2c18">行动计分</text>
      <!-- Right: Cult End-of-Round Reward -->
      <circle cx="182" cy="140" r="40" fill="${cp.mid}" stroke="#fae29c" stroke-width="4.5"/>
      <text x="182" y="150" text-anchor="middle" font-family="'Songti SC', serif" font-size="26" font-weight="700" fill="#ffffff">${id === 'round-temple' ? '驻教' : cp.label}</text>
      <text x="182" y="210" text-anchor="middle" font-family="'Microsoft YaHei', sans-serif" font-size="15" font-weight="700" fill="#3d2c18">${id === 'round-temple' ? '每祭司2币' : '轮末奖励'}</text>
    </svg>`;
  }

  if (type === 'favor') {
    const cultKey = id.includes('fire') ? 'fire' : id.includes('water') ? 'water' : id.includes('air') ? 'air' : 'earth';
    const steps = id.endsWith('-3') ? 3 : id.endsWith('-2') || id.startsWith('ms-f-') ? 2 : 1;
    const cp = CULT_PALETTES[cultKey];
    return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" role="img"><title>${esc(name)}</title><desc>${esc(effect)}</desc>
      <ellipse cx="128" cy="128" rx="102" ry="116" fill="${cp.bg}" stroke="#b88d35" stroke-width="8"/>
      <path d="M32 108 A96 108 0 0 1 224 108 Z" fill="${cp.mid}" stroke="#b88d35" stroke-width="5"/>
      <ellipse cx="128" cy="128" rx="90" ry="104" fill="none" stroke="#d9b76c" stroke-width="2.5"/>
      <!-- Cult Step Orbs -->
      ${Array.from({ length: steps }, (_, i) => {
        const cx = 128 + (i - (steps - 1) / 2) * 38;
        return `<circle cx="${cx}" cy="68" r="14" fill="#fff4bd" stroke="${cp.lo}" stroke-width="3.5"/>`;
      }).join('')}
      <text x="128" y="156" text-anchor="middle" font-family="'Songti SC', Georgia, serif" font-size="25" font-weight="700" fill="${cp.ink}">${esc(shortTitle)}</text>
      <text x="128" y="194" text-anchor="middle" font-family="'Microsoft YaHei', sans-serif" font-size="18" font-weight="700" fill="${cp.mid}">${cp.label} +${steps}</text>
    </svg>`;
  }

  // Town hexagonal crest
  const vpMatch = /(\d+)\s*分/.exec(effect);
  const vpVal = entry.vp || (vpMatch ? vpMatch[1] : '7');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" role="img"><title>${esc(name)}</title><desc>${esc(effect)}</desc>
    <polygon points="128,12 232,70 232,186 128,244 24,186 24,70" fill="#f7ebd0" stroke="#b88928" stroke-width="9" stroke-linejoin="round"/>
    <polygon points="128,26 218,77 218,179 128,230 38,179 38,77" fill="none" stroke="#7d5814" stroke-width="3"/>
    <!--VP Shield-->
    <circle cx="128" cy="96" r="42" fill="#234734" stroke="#e0b243" stroke-width="5"/>
    <text x="128" y="112" text-anchor="middle" font-family="Georgia, serif" font-size="46" font-weight="700" fill="#fff4bd">${vpVal}</text>
    <text x="128" y="172" text-anchor="middle" font-family="'Songti SC', Georgia, serif" font-size="23" font-weight="700" fill="#382510">${esc(shortTitle)}</text>
    <text x="128" y="204" text-anchor="middle" font-family="'Microsoft YaHei', sans-serif" font-size="15" font-weight="700" fill="#855b14">${id === 'town-two-keys' ? '双城钥 · 四教+2' : '城钥 ×1'}</text>
  </svg>`;
}

module.exports = { PALETTES, CULT_PALETTES, renderSculptSvg, renderTokenSvg, renderBustSvg, renderLandSvg, renderTileSvg };
