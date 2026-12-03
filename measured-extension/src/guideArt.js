/**
 * Phase 470 (Dan's decisions, 2026-11-04): the pictures that ship in 1.0.8. The Breast shape guide's eight abstract
 * icons, soft shapes in the app's own palette on a tinted tile: they read as a diagram, not a body, with no skin
 * tone, no nipple and no detail. And "How should it fit?"'s small marks, look (b). No body or bra is drawn: every
 * such drawing is in docs/archive/phase470-drawings/, unused, and ILLUSTRATION_BRIEF.md asks a professional for them.
 *
 * Every path uses absolute M, C, L and Z only, so the app draws the same numbers (ios/App/GuideData.swift, generated
 * by audits/guide-data-swift.js; ios/ios.test.js holds the two together).
 */
const GUIDE_ART_SIZE = 64;
const GUIDE_K = 0.5523;

const _gaN = (n) => Math.round(n * 100) / 100;

/** A circle, as four curves. */
function _gaCircle(cx, cy, r) {
  const k = _gaN(r * GUIDE_K);
  const p = (x, y) => `${_gaN(x)} ${_gaN(y)}`;
  return `M${p(cx + r, cy)} C${p(cx + r, cy + k)} ${p(cx + k, cy + r)} ${p(cx, cy + r)} C${p(cx - k, cy + r)} ${p(cx - r, cy + k)} ${p(cx - r, cy)} C${p(cx - r, cy - k)} ${p(cx - k, cy - r)} ${p(cx, cy - r)} C${p(cx + k, cy - r)} ${p(cx + r, cy - k)} ${p(cx + r, cy)} Z`;
}

/** A rounded bar. */
function _gaBar(x, y, w, h, r) {
  const k = _gaN(r * (1 - GUIDE_K));
  const p = (a, b) => `${_gaN(a)} ${_gaN(b)}`;
  const x2 = x + w;
  const y2 = y + h;
  return `M${p(x + r, y)} L${p(x2 - r, y)} C${p(x2 - k, y)} ${p(x2, y + k)} ${p(x2, y + r)} L${p(x2, y2 - r)} C${p(x2, y2 - k)} ${p(x2 - k, y2)} ${p(x2 - r, y2)} L${p(x + r, y2)} C${p(x + k, y2)} ${p(x, y2 - k)} ${p(x, y2 - r)} L${p(x, y + r)} C${p(x, y + k)} ${p(x + k, y)} ${p(x + r, y)} Z`;
}

/** A drop, wide at the bottom. */
function _gaDropDown(x) {
  return `M${x} 16 C${x + 5} 23 ${x + 12} 29 ${x + 12} 38 C${x + 12} 44.63 ${x + 6.63} 50 ${x} 50 C${x - 6.63} 50 ${x - 12} 44.63 ${x - 12} 38 C${x - 12} 29 ${x - 5} 23 ${x} 16 Z`;
}

/** A drop, wide at the top. */
function _gaDropUp(x) {
  return `M${x} 48 C${x + 5} 41 ${x + 12} 35 ${x + 12} 26 C${x + 12} 19.37 ${x + 6.63} 14 ${x} 14 C${x - 6.63} 14 ${x - 12} 19.37 ${x - 12} 26 C${x - 12} 35 ${x - 5} 41 ${x} 48 Z`;
}

const _ga = (kind, d) => ({ kind, d });

// Dan's change: Round's two shapes stand clearly apart; Close-set's overlap, with arrows pointing inward.
const ICON_GEOMETRY = {
  round: { r: 11, left: 18, right: 46, gap: 46 - 18 - 22 },
  close: { r: 11, left: 24, right: 40, gap: 40 - 24 - 22 },
};

const SHAPE_ICONS = {
  round: [_ga('form', _gaCircle(ICON_GEOMETRY.round.left, 32, 11)), _ga('form', _gaCircle(ICON_GEOMETRY.round.right, 32, 11))],
  bottom: [_ga('form', _gaDropDown(19)), _ga('form', _gaDropDown(45))],
  top: [_ga('form', _gaDropUp(19)), _ga('form', _gaDropUp(45))],
  close: [
    _ga('form', _gaCircle(ICON_GEOMETRY.close.left, 32, 11)),
    _ga('form', _gaCircle(ICON_GEOMETRY.close.right, 32, 11)),
    _ga('gapLine', 'M3 32 L10 32 M7 29 L10 32 L7 35 M61 32 L54 32 M57 29 L54 32 L57 35'),
  ],
  side: [_ga('form', _gaCircle(14, 32, 9.5)), _ga('form', _gaCircle(50, 32, 9.5)), _ga('gapLine', 'M27 32 L37 32 M30 29 L27 32 L30 35 M34 29 L37 32 L34 35')],
  projected: [_ga('form2', _gaBar(16, 12, 4, 40, 2)), _ga('form', 'M20 18 C40 18 52 26 52 32 C52 38 40 46 20 46 Z')],
  closer: [_ga('form2', _gaBar(16, 12, 4, 40, 2)), _ga('form', 'M20 18 C28 20 35 26 35 32 C35 38 28 44 20 46 Z')],
  uneven: [_ga('form', _gaCircle(21, 32, 13)), _ga('form', _gaCircle(47, 32, 9.5))],
};
const SHAPE_ICON_IDS = Object.keys(SHAPE_ICONS);

// Look (b) (Dan, 2026-11-04, 11 pm): one small mark for each sign of "How should it fit?", no bra and no body. A
// screen reader skips them, as each repeats its row's words. Drawn in a 24 x 24 box.
const FIT_MARKS = {
  F4: 'M12 20 L12 5 M6 11 L12 5 L18 11',
  F5: 'M5 18 C5 10 10 6 16 6 M9 18 C9 13 12 11 16 11',
  F6: 'M4 17 L20 17 M12 13 L12 4 M8 8 L12 4 L16 8',
  F7: 'M4 8 C5 16 9 19 12 19 C15 19 19 16 20 8 M12 5 L12 12',
  F8: 'M5 19 C14 18 18 13 19 5 M14 8 L19 5 L21 11',
  F9: 'M12 4 L12 20 M3 12 L9 12 M15 12 L21 12 M6 9 L3 12 L6 15 M18 9 L21 12 L18 15',
  F10: 'M12 3 L12 14 M7 10 L12 15 L17 10 M5 20 L19 20',
  F11: 'M7 4 L18 18 M12 18 L18 18 L18 12',
  F12: 'M3 8 C6 5 9 11 12 8 C15 5 18 11 21 8 M3 16 C6 13 9 19 12 16 C15 13 18 19 21 16',
  F13: 'M3 12 L21 12 M7 5 L12 10 L17 5 M7 19 L12 14 L17 19',
};

/** A sign's small mark, hidden from screen readers. */
function fitMarkElement(doc, id) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'fitMark');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = doc.createElementNS(ns, 'path');
  path.setAttribute('d', FIT_MARKS[id]);
  svg.appendChild(path);
  return svg;
}

/** A picture as an SVG element, built without innerHTML; its colors are the page's. */
function guideArtElement(doc, parts, alt, className) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('class', `guideArt ${className || ''}`.trim());
  svg.setAttribute('viewBox', `0 0 ${GUIDE_ART_SIZE} ${GUIDE_ART_SIZE}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', alt);
  svg.setAttribute('focusable', 'false');
  const tile = doc.createElementNS(ns, 'rect');
  tile.setAttribute('class', 'guideTile');
  tile.setAttribute('width', String(GUIDE_ART_SIZE));
  tile.setAttribute('height', String(GUIDE_ART_SIZE));
  tile.setAttribute('rx', '14');
  svg.appendChild(tile);
  parts.forEach((part) => {
    const path = doc.createElementNS(ns, 'path');
    path.setAttribute('class', `guidePart ${part.kind}`);
    path.setAttribute('d', part.d);
    svg.appendChild(path);
  });
  return svg;
}

/** The same picture as text, for a page written whole (the mockup). */
function guideArtMarkup(parts, alt, className) {
  return `<svg class="guideArt ${className || ''}" viewBox="0 0 ${GUIDE_ART_SIZE} ${GUIDE_ART_SIZE}" role="img" aria-label="${alt}"><rect class="guideTile" width="${GUIDE_ART_SIZE}" height="${GUIDE_ART_SIZE}" rx="14"/>${parts.map((p) => `<path class="guidePart ${p.kind}" d="${p.d}"/>`).join('')}</svg>`;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { GUIDE_ART_SIZE, ICON_GEOMETRY, SHAPE_ICONS, SHAPE_ICON_IDS, FIT_MARKS, fitMarkElement, guideArtElement, guideArtMarkup };
}
