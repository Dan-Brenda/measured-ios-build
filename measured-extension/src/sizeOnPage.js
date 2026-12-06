/**
 * Measured — "Show me on the page" (Phase 416, Dan's decision, 2026-10-09).
 *
 * Once she has her size, she still has to find it in the store's size picker.
 * The card's "Show me on the page" button scrolls the store's page to her size
 * option and outlines it in the rose accent for a few seconds. Two rules, both
 * Dan's:
 *
 *   - Never click, select or change anything on the store's page. This file
 *     only scrolls and draws an outline in a layer of its own over the page
 *     (fixed, pointer-events none, in a closed shadow root), which takes no
 *     space and touches no store element. The layer goes on her next tap or
 *     key, or after SHOW_SIZE_MS. Reduced motion: no smooth scroll, no pulse.
 *   - Never guess. The button is offered only where the size the card names
 *     is exactly one option the page shows (locateSizeOnPage() answers found),
 *     and outlines only that.
 *
 * What counts as her size's option, from what the card names (the popup's
 * `target`):
 *
 *   texts    - the size as the card's headline prints it, and the listing's
 *              own option it is (popup.js data-listing-option): one option
 *              on the page whose own visible text is one of these, compared
 *              with spaces removed and case ignored. Exactly one, visible, in
 *              a row of two or more size options, outside the store's header,
 *              navigation, footer and any block that names itself another
 *              product (content.js isInOtherProductBlock(), the size readers'
 *              own rule).
 *   band,cup - where no single option prints it, a band row and a cup row
 *              (Target's and JCPenney's "Band" and "Cup" chips): exactly one
 *              visible row whose options are all bands, holding her band once,
 *              and exactly one whose options are all cup letters, holding her
 *              cup once. Both are outlined.
 *
 * An option inside a closed list (a <select>, a folded swatch row) is not
 * shown, so it is not found and the button is not offered.
 *
 * Plain script, loaded with the page scripts after content.js's helpers'
 * modules; the helpers it uses from content.js (readVisibleText,
 * isInOtherProductBlock) are looked up when it runs, so it also runs alone
 * in content.dom.test.html. Exports for node.
 */

var SHOW_SIZE_MS = 4000;
// The longest the few seconds wait to start for the page to have focus again.
var SHOW_SIZE_START_LATE_MS = 2000;
var SHOW_SIZE_LAYER_ID = 'measured-size-show-on-page';
// The rose accent (popup.css --accent), with a white halo so it reads on a dark page too.
var SHOW_SIZE_RING = '#C0687A';

// The page's own option controls, the elements content.js's size reader
// harvests (readSizeSelectorCandidates()).
var SIZE_OPTION_SELECTOR = 'button, [role="radio"], [role="option"], li, label, a[data-option-value-id]';
var SIZE_OPTION_CHROME = 'header, nav, footer, [role="navigation"], [role="banner"], [role="contentinfo"]';

function _sopCompact(text) {
  return String(text == null ? '' : text).replace(/\s+/g, '').toUpperCase();
}

function _sopText(el) {
  if (typeof readVisibleText === 'function') return readVisibleText(el);
  return String((el && (el.innerText != null ? el.innerText : el.textContent)) || '').replace(/\s+/g, ' ').trim();
}

// Rendered and taking space: not display:none (or inside it), not hidden, not zero-sized.
function _sopShown(el, win) {
  if (!el || !el.getClientRects || el.getClientRects().length === 0) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  const style = (win || window).getComputedStyle(el);
  return style.visibility !== 'hidden' && style.visibility !== 'collapse' && Number(style.opacity) !== 0;
}

function _sopExcluded(el, siteConfig) {
  if (el.closest(SIZE_OPTION_CHROME)) return true;
  if (typeof isInOtherProductBlock === 'function') {
    try { return isInOtherProductBlock(el, siteConfig); } catch (err) { return false; }
  }
  return false;
}

// Short, size-like option text: what a size row's options print.
function _sopOptionLike(text) {
  const t = String(text || '').trim();
  return t.length > 0 && t.length <= 24;
}

/**
 * The page's visible option controls, each once: the innermost where one
 * option sits inside another with the same text (a <li> around its <button>).
 */
function _sopOptions(doc, win, siteConfig) {
  const extra = (siteConfig && Array.isArray(siteConfig.sizeOptionSelectors)) ? siteConfig.sizeOptionSelectors : [];
  let nodes = [];
  try {
    nodes = Array.from(doc.querySelectorAll([SIZE_OPTION_SELECTOR, ...extra].join(', ')));
  } catch (err) {
    nodes = Array.from(doc.querySelectorAll(SIZE_OPTION_SELECTOR));
  }
  const options = nodes
    .filter((el) => _sopShown(el, win) && !_sopExcluded(el, siteConfig))
    .map((el) => ({ el, text: _sopText(el) }))
    .filter((o) => _sopOptionLike(o.text));
  // Amazon's swatches that print a price or a stock line beside the size
  // (siteAdapters.js slottedSizeSwatches): each is named by its own title.
  const slotted = siteConfig && siteConfig.slottedSizeSwatches;
  if (slotted) {
    try {
      doc.querySelectorAll(slotted.row).forEach((row) => {
        row.querySelectorAll(slotted.option).forEach((el) => {
          const title = el.querySelector(slotted.label);
          const text = title ? String(title.textContent || '').replace(/\s+/g, ' ').trim() : '';
          if (text && _sopOptionLike(text) && _sopShown(el, win) && !_sopExcluded(el, siteConfig)) options.push({ el, text });
        });
      });
    } catch (err) {
      // A selector the page can't parse leaves the swatches out, never the rest.
    }
  }
  const set = new Set(options.map((o) => o.el));
  return options.filter((o) => !options.some((other) => other.el !== o.el && o.el.contains(other.el) && set.has(other.el)
    && _sopCompact(other.text) === _sopCompact(o.text)));
}

/**
 * The row an option sits in: the nearest ancestor (up to four levels) that
 * holds two or more of the page's visible options. Null where it stands alone.
 */
function _sopRow(option, optionEls) {
  let node = option.el.parentElement;
  for (let depth = 0; node && depth < 4; depth += 1, node = node.parentElement) {
    let count = 0;
    for (const el of optionEls) {
      if (node.contains(el)) count += 1;
      if (count >= 2) return node;
    }
  }
  return null;
}

var _SOP_BAND = /^(2[6-9]|[3-5]\d)$/;
// A cup letter as a cup row prints it: "A" to "O", the doubled UK cups, "DD",
// "DDD", "DDDD", "AA". Never a letter size ("S", "M", "L", "XL").
var _SOP_CUP = /^(AA|A|B|C|D{1,4}|E|F{1,2}|G{1,2}|H{1,2}|I|J{1,2}|K{1,2}|L{1,2}|N|O)$/;

/**
 * @param {Document} doc
 * @param {{texts?:string[], band?:number|null, cup?:string|null}} target
 * @param {{win?:Window, siteConfig?:object}} [opts]
 * @returns {{found:boolean, how?:string, elements?:Element[], labels?:string[], reason?:string}}
 *   labels: each option's text as matched (a slotted swatch's own title, not its price)
 */
function locateSizeOnPage(doc, target, opts = {}) {
  const win = opts.win || (typeof window !== 'undefined' ? window : null);
  const siteConfig = opts.siteConfig !== undefined ? opts.siteConfig
    : ((typeof SITE_ADAPTERS !== 'undefined' && doc.location) ? SITE_ADAPTERS[doc.location.hostname] : null);
  const texts = [...new Set(((target && target.texts) || []).map(_sopCompact).filter(Boolean))];
  if (!texts.length && !(target && target.band && target.cup)) return { found: false, reason: 'no-size-named' };

  const options = _sopOptions(doc, win, siteConfig);
  const optionEls = options.map((o) => o.el);
  const inRow = (o) => !!_sopRow(o, optionEls);

  // Her size as one option.
  const whole = options.filter((o) => texts.includes(_sopCompact(o.text)) && inRow(o));
  if (whole.length === 1) return { found: true, how: 'option', elements: [whole[0].el], labels: [whole[0].text] };
  if (whole.length > 1) return { found: false, reason: 'more-than-one-option' };

  // Her band and her cup, each in a row of its own kind.
  const band = target && target.band != null ? String(target.band) : null;
  const cup = target && target.cup ? _sopCompact(target.cup) : null;
  if (!band || !cup) return { found: false, reason: 'not-on-the-page' };
  const rows = new Map();
  options.forEach((o) => {
    const row = _sopRow(o, optionEls);
    if (!row) return;
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(o);
  });
  // A row counts once, at its innermost: an outer box holding both rows is not a row.
  const kindOf = (list) => {
    const values = list.map((o) => _sopCompact(o.text));
    if (values.length >= 2 && values.every((v) => _SOP_BAND.test(v))) return 'band';
    if (values.length >= 2 && values.every((v) => _SOP_CUP.test(v))) return 'cup';
    return null;
  };
  const bandRows = [];
  const cupRows = [];
  rows.forEach((list, row) => {
    const kind = kindOf(list);
    if (kind === 'band') bandRows.push({ row, list });
    if (kind === 'cup') cupRows.push({ row, list });
  });
  if (bandRows.length !== 1 || cupRows.length !== 1) return { found: false, reason: 'no-single-band-and-cup-row' };
  const bandEls = bandRows[0].list.filter((o) => _sopCompact(o.text) === band);
  const cupEls = cupRows[0].list.filter((o) => _sopCompact(o.text) === cup);
  if (bandEls.length !== 1 || cupEls.length !== 1) return { found: false, reason: 'band-or-cup-not-on-the-page' };
  return { found: true, how: 'band-and-cup', elements: [bandEls[0].el, cupEls[0].el], labels: [bandEls[0].text, cupEls[0].text] };
}

function _sopReducedMotion(win) {
  try {
    return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (err) {
    return false;
  }
}

// Phase 423 (the Gap leftover Phase 422 found): kept across a second copy of
// this file. On Gap the manifest declares the page scripts and the card puts
// them in too; where her tap came before the page finished loading, the
// declared copy arrives after an outline is drawn, and `var _sopActive = null`
// forgot it: hideSizeOnPage() found nothing to hide, and the outline's own
// timer and her tap, which checked it against `_sopActive`, left it on screen
// until the page changed. A second copy keeps the first's outline, and every
// outline removes itself in any case (showSizeOnPage()).
if (typeof _sopActive === 'undefined') var _sopActive = null;

/** Removes the outline, if one is showing. */
function hideSizeOnPage() {
  if (!_sopActive) return;
  const active = _sopActive;
  _sopActive = null;
  active.stop();
}

/**
 * Scrolls her size's option into the middle of the page and outlines it (and
 * her cup's, on a band and cup page) for SHOW_SIZE_MS, or until her next tap
 * or key. Nothing on the store's page is clicked, focused, selected or
 * restyled.
 *
 * @param {Element[]} elements - locateSizeOnPage()'s elements
 * @param {{win?:Window, durationMs?:number}} [opts]
 * @returns {{shown:boolean, reducedMotion:boolean}}
 */
function showSizeOnPage(elements, opts = {}) {
  const win = opts.win || window;
  const doc = win.document;
  hideSizeOnPage();
  const els = (elements || []).filter(Boolean);
  if (!els.length) return { shown: false, reducedMotion: false };
  const reducedMotion = _sopReducedMotion(win);

  const behavior = reducedMotion ? 'auto' : 'smooth';
  if (els.length === 1) {
    els[0].scrollIntoView({ block: 'center', inline: 'nearest', behavior });
  } else {
    // Her band and her cup, both on screen (a landscape phone has room for
    // little): each brought into its own row's view, then the two centred
    // together where they fit, else her band centred.
    els.forEach((el) => el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' }));
    const rects = els.map((el) => el.getBoundingClientRect());
    const top = Math.min(...rects.map((r) => r.top));
    const bottom = Math.max(...rects.map((r) => r.bottom));
    if (bottom - top < win.innerHeight - 40) win.scrollBy({ top: (top + bottom) / 2 - win.innerHeight / 2, behavior });
    else els[0].scrollIntoView({ block: 'center', inline: 'nearest', behavior });
  }

  // The layer: fixed over the viewport, takes no space, takes no taps.
  const host = doc.createElement('div');
  host.id = SHOW_SIZE_LAYER_ID;
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;inset:0;width:0;height:0;margin:0;padding:0;border:0;pointer-events:none;z-index:2147483647;';
  const shadow = host.attachShadow ? host.attachShadow({ mode: 'closed' }) : host;
  const style = doc.createElement('style');
  style.textContent = [
    `.ring{position:fixed;box-sizing:border-box;border-radius:8px;pointer-events:none;`,
    `border:3px solid ${SHOW_SIZE_RING};box-shadow:0 0 0 3px rgba(255,255,255,.95),0 0 0 6px rgba(192,104,122,.35);}`,
    reducedMotion ? '' : '.ring{animation:measured-pulse 1s ease-in-out 2;}@keyframes measured-pulse{50%{box-shadow:0 0 0 3px rgba(255,255,255,.95),0 0 0 10px rgba(192,104,122,.25);}}',
  ].join('');
  shadow.appendChild(style);
  const rings = els.map(() => {
    const ring = doc.createElement('div');
    ring.className = 'ring';
    shadow.appendChild(ring);
    return ring;
  });
  (doc.documentElement || doc.body).appendChild(host);

  // The rings follow their options while the page scrolls.
  let frame = null;
  const place = () => {
    els.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const ring = rings[i];
      ring.style.left = `${r.left - 5}px`;
      ring.style.top = `${r.top - 5}px`;
      ring.style.width = `${r.width + 10}px`;
      ring.style.height = `${r.height + 10}px`;
      ring.style.display = (r.width > 0 && r.height > 0) ? 'block' : 'none';
    });
    frame = win.requestAnimationFrame(place);
  };
  place();

  const stop = () => {
    if (frame != null) win.cancelAnimationFrame(frame);
    win.clearTimeout(timer);
    win.clearTimeout(startLate);
    win.removeEventListener('focus', begin);
    win.removeEventListener('pointerdown', onTap, true);
    win.removeEventListener('touchstart', onTap, true);
    win.removeEventListener('keydown', onTap, true);
    if (host.parentNode) host.parentNode.removeChild(host);
  };
  // Phase 423: this outline goes on its own timer or her tap whatever
  // `_sopActive` says now (a second copy of this file may have replaced it).
  const onTap = () => {
    if (_sopActive && _sopActive.host === host) _sopActive = null;
    stop();
  };
  // Her few seconds start once she can see the page: when it has focus again
  // (the card closed; Firefox for Android takes a second or two to close its
  // card, and runs the page's timers meanwhile), or at most START_LATE_MS
  // after her tap where the browser never says.
  let timer = null;
  let startLate = null;
  const begin = () => {
    if (timer != null) return;
    win.clearTimeout(startLate);
    win.removeEventListener('focus', begin);
    timer = win.setTimeout(onTap, opts.durationMs != null ? opts.durationMs : SHOW_SIZE_MS);
  };
  let focused = false;
  try { focused = doc.hasFocus(); } catch (err) { focused = false; }
  if (focused) begin();
  else {
    win.addEventListener('focus', begin);
    startLate = win.setTimeout(begin, SHOW_SIZE_START_LATE_MS);
  }
  // Listened to, never stopped: her tap still reaches the page as it would.
  win.addEventListener('pointerdown', onTap, { capture: true, passive: true });
  win.addEventListener('touchstart', onTap, { capture: true, passive: true });
  win.addEventListener('keydown', onTap, { capture: true, passive: true });
  _sopActive = { host, stop };
  return { shown: true, reducedMotion };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { locateSizeOnPage, showSizeOnPage, hideSizeOnPage, SHOW_SIZE_MS, SHOW_SIZE_LAYER_ID, SIZE_OPTION_SELECTOR };
}
