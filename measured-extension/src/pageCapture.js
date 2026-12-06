/**
 * Phase 452 (Dan, 2026-10-20): "Save page for testing", developer mode only.
 *
 * The stores that fail on Dan's phone are the ones whose live pages our test
 * browsers can't load (bot checks), and our frozen pages were captured by those
 * same browsers. This file turns the page the card just read, on the phone (or
 * a computer), into one file the benchmark can replay through the reader
 * (benchmark/phone-captures.js), scrubbed on the device before anything is
 * saved.
 *
 * Put on the page only in developer mode, when a capture or a self-check scan
 * is asked for (popup.js captureThisPage(), the Shop tab's "Save page for
 * testing", ios/App/ShopBrowser.swift capturePage()), with
 * src/pageCaptureLib.js before it. It is never one of the page scripts every
 * card puts on a page (src/pageScripts.js PAGE_SCRIPT_FILES), so a shopper's
 * page never runs a line of it. Safe to put on a page twice.
 *
 * What a capture holds: the page as the card read it (a copy of the document at
 * that moment: the controls' state, the styles written by script, the page's
 * own product data and the copies src/pageChildStock.js made of Target's
 * answers, all in the document), the store data the reader fetched for it (the
 * Shopify record, a store's size-and-stock answer, Target's chart page;
 * recorded by content.js in developer mode only), the reader's own answer
 * (sizes, stock, brand, style: the page's facts, never a card) and its
 * diagnostics, the address, the road (Shop tab, Safari, Chrome, Firefox), the
 * screen, the time, and what set it off (the button, or a self-check).
 *
 * What it never holds: her measurements or the card she saw (nothing here reads
 * storage, and Measured Size's own marks on the page, the size pill, its sheet
 * and "Show me on the page", are taken out of the copy); cookies or storage
 * (never read); and, scrubbed from the copy before it is saved, account names
 * and greetings, addresses, ZIP codes and store locations, cart contents and
 * counts, order and loyalty details: minimizePage() (the benchmark's own,
 * src/pageCaptureLib.js) drops the page's header, footer, navigation, account,
 * location, delivery, pickup, cart and recommendation modules and every script
 * but the product data the reader uses; scrubText() takes out tokens, e-mail
 * addresses and every name a greeting on the page used; scrubPersonal() below
 * the ZIPs, cart counts and order numbers left in the text. Then the
 * personal-data check's own patterns (benchmark/check-personal-data.js) run
 * over everything the file would hold, and on any hit, or any greeting or
 * address left, nothing is saved: the capture says why instead.
 */
// eslint-disable-next-line no-var
var __measuredCaptureFormat = 'measured-capture';

(function measuredCaptureSetup() {
  const FORMAT_VERSION = 1;
  // Measured Size's own marks on the page: never the page's, never saved.
  const OWN_MARKS = ['measuredChartBridge', 'measured-size-pill', 'measured-size-sheet', 'measured-size-show-on-page'];
  // The copies of Target's answers src/pageChildStock.js writes: the page's data, which the reader uses.
  const OWN_DATA = ['measured-page-child-stock', 'measured-page-variation-tree'];
  // A greeting naming her ("Hi, Dan", "Welcome back, Dan"), and words that follow a greeting but name no one.
  // The greeting's words in either case; the name with its capital (so "Hello there" names no one).
  const GREETING = /\b(?:[Hh]i|HI|[Hh]ello|HELLO|[Hh]ey|[Ww]elcome(?: [Bb]ack)?|WELCOME(?: BACK)?|[Gg]ood (?:[Mm]orning|[Aa]fternoon|[Ee]vening)|[Tt]hanks|[Tt]hank [Yy]ou)[,!]?\s+([A-Z][A-Za-z'\u2019-]{1,24})\b/g;
  const NOT_A_NAME = new Set(['to', 'there', 'back', 'shopper', 'guest', 'friend', 'everyone', 'all', 'beautiful', 'gorgeous', 'in', 'our', 'your', 'the', 'and', 'for', 'new', 'again', 'home', 'babe', 'love', 'lovely', 'bestie', 'you', 'customer', 'member', 'sign', 'log']);
  // A street address, as an account or store module prints it.
  const STREET = /\b\d{2,6}\s+(?:[A-Z][a-z]+\s){1,3}(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Ct|Court|Pl|Place|Pkwy|Parkway|Hwy|Highway)\b\.?/g;

  // Phase 455 (Dan's build 96: Amazon pages refused while he was signed in, and his one signed-in Amazon page that
  // saved kept a "Buy it again" block): a signed-in store's account blocks, by their ids (Amazon's, which its
  // phone and computer pages share) and by the words they open with (any store).
  const ACCOUNT_IDS = /^(?:nav-(?:belt|main|greeting[\w-]*|link-accountList[\w-]*|link-yourAccount[\w-]*|button-avatar[\w-]*|logobar-greeting[\w-]*|global-location[\w-]*|cart-count[\w-]*|orders[\w-]*|your-amazon[\w-]*)|navbar(?:-main)?|glow-ingress[\w-]*|contextualIngressPt[\w-]*|hmenu-[\w-]+|rhf(?:-[\w-]+)?|orderInformationGroup[\w-]*|[\w-]*[Ii]nstantOrderUpdate[\w-]*|[\w-]*[Bb]uy[-_]?[Aa]gain[\w-]*|yourOrders[\w-]*|your-orders[\w-]*|recentlyViewed[\w-]*|recently-viewed[\w-]*|browsing-?[Hh]istory[\w-]*)$/;
  const ACCOUNT_WORDS = /^(?:buy it again|your browsing history|inspired by your browsing history|related to items you(?:'|\u2019)ve viewed|your recently viewed items|recently viewed(?: items)?|you (?:last )?purchased this|last purchased|you bought this|ordered on|keep shopping for|pick up where you left off|your orders|your lists?)\b/i;
  // Kept whatever its words: what the reader sizes the product from.
  const KEEP = 'h1, select, option, #productTitle, #title, #twister, #variation_size_name, [id*="add-to-cart" i], [id*="addToCart" i], [name*="add-to-cart" i], [class*="add-to-cart" i], input[type="radio"], [role="radiogroup"], [role="listbox"], script[type="application/ld+json"], table';
  // "Deliver to Dan - Springfield 00501", "Delivering to Springfield 00501 - Update location": her name, town and ZIP.
  const DELIVER_TO = /\b(?:Deliver(?:ing)?|Ship(?:ping)?) to\b/i;
  const DELIVER_NAME = /\b(?:Deliver(?:ing)?|Ship(?:ping)?) to\s+([A-Z][A-Za-z'\u2019-]{1,24})\s*[-\u2013\u2014|]/g;

  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

  // -------------------------------------------------------------------------
  // The copy of the page
  // -------------------------------------------------------------------------

  /**
   * A copy of the page as it is now, in a document of its own, frozen as
   * benchmark/lib/freeze.js freezes a page for a snapshot (the same five steps),
   * but on the copy: the page she is looking at is never changed. The copy is
   * made with cloneNode, which carries attributes only, so each element's live
   * state (a checked radio, a selected option, a disabled button, an open
   * disclosure, an image's box) is read from the page and written onto its
   * copy, element by element.
   *
   * Phase 455: the copy is made straight into a document of its own, which has
   * no custom-element registry, so none of the store's own elements runs its
   * constructor on the copy. Cloned in the page's document, they did:
   * ThirdLove's (35 elements of its own) adds a button and its icon to each copy
   * as it is made, five elements the page doesn't have, so the copy no longer
   * lined up with the page and every ThirdLove page was refused, in Safari and
   * Chrome alike ("the copy of the page does not line up with the page", Dan's
   * build 96).
   */
  function copyOfPage(doc) {
    const stats = { cssomStyles: 0, adoptedSheets: 0, frozenScripts: 0, shadowRoots: 0, imgsSized: 0, ownMarksRemoved: 0, typedValuesLeft: 0 };
    const live = doc.documentElement;
    const liveAll = [live, ...live.querySelectorAll('*')];
    // A document with no browsing context, so nothing in it runs, loads or upgrades.
    const own = doc.implementation.createHTMLDocument('');
    const copy = own.importNode(live, true);
    const copyAll = [copy, ...copy.querySelectorAll('*')];
    if (liveAll.length !== copyAll.length) throw new Error('the copy of the page does not line up with the page');
    const indexOf = new Map(liveAll.map((el, i) => [el, i]));
    const setFlag = (el, name, on) => { if (on) el.setAttribute(name, ''); else el.removeAttribute(name); };

    liveAll.forEach((el, i) => {
      const to = copyAll[i];
      const tag = el.tagName;
      if (tag === 'INPUT') {
        const type = (el.type || '').toLowerCase();
        if (type === 'checkbox' || type === 'radio') setFlag(to, 'checked', el.checked);
        // Only values the page set, never what she typed: a search box, a ZIP or e-mail field keeps
        // the value the store served it with (freeze.js copies every value; a phone capture doesn't).
        else if (type === 'hidden' || type === 'button' || type === 'submit' || type === 'reset') to.setAttribute('value', el.value);
        else if (type === 'password') to.removeAttribute('value');
        else if (el.value && el.value !== (el.getAttribute('value') || '')) stats.typedValuesLeft += 1;
      }
      if (tag === 'OPTION') setFlag(to, 'selected', el.selected);
      if ('disabled' in el && /^(INPUT|OPTION|BUTTON|SELECT|TEXTAREA|FIELDSET|OPTGROUP)$/.test(tag)) setFlag(to, 'disabled', el.disabled);
      if (tag === 'DETAILS' || tag === 'DIALOG') setFlag(to, 'open', el.open);
      if (tag === 'IMG' && !(el.hasAttribute('width') && el.hasAttribute('height'))) {
        const box = el.getBoundingClientRect();
        if (box.width > 0 && box.height > 0) {
          to.setAttribute('width', String(Math.round(box.width)));
          to.setAttribute('height', String(Math.round(box.height)));
          stats.imgsSized += 1;
        }
      }
      // Open shadow roots, written declaratively, as freeze.js serialises them.
      if (el.shadowRoot && OWN_MARKS.indexOf(el.id) === -1) {
        const template = to.ownerDocument.createElement('template');
        template.setAttribute('shadowrootmode', 'open');
        // Its nodes cloned in, never its markup parsed (web-ext lint: no innerHTML).
        Array.from(el.shadowRoot.childNodes).forEach((child) => template.content.appendChild(to.ownerDocument.importNode(child, true)));
        to.insertBefore(template, to.firstChild);
        stats.shadowRoots += 1;
      }
    });

    // Rules inserted through the CSSOM, written back into their <style>.
    const sheetText = (sheet) => { try { return Array.from(sheet.cssRules).map((rule) => rule.cssText).join('\n'); } catch (err) { return null; } };
    Array.from(doc.styleSheets).forEach((sheet) => {
      const node = sheet.ownerNode;
      if (!node || node.tagName !== 'STYLE' || !indexOf.has(node)) return;
      const text = sheetText(sheet);
      if (text === null) return;
      if ((node.textContent || '').trim().length < text.length * 0.5) {
        copyAll[indexOf.get(node)].textContent = text;
        stats.cssomStyles += 1;
      }
    });
    const head = copy.querySelector('head');
    (doc.adoptedStyleSheets || []).forEach((sheet) => {
      const text = sheetText(sheet);
      if (!text || !head) return;
      const style = copy.ownerDocument.createElement('style');
      style.setAttribute('data-measured-adopted', '');
      style.textContent = text;
      head.appendChild(style);
      stats.adoptedSheets += 1;
    });

    // The page's executable scripts, kept as text and made inert.
    const EXECUTABLE = new Set(['', 'text/javascript', 'application/javascript', 'module', 'text/ecmascript', 'application/ecmascript']);
    copy.querySelectorAll('script').forEach((script) => {
      const type = (script.getAttribute('type') || '').trim().toLowerCase();
      if (!EXECUTABLE.has(type)) return;
      script.setAttribute('data-measured-type', type || 'default');
      script.setAttribute('type', 'text/measured-frozen');
      stats.frozenScripts += 1;
    });
    copy.querySelectorAll('link[rel~="preload"], link[rel~="prefetch"], link[rel~="modulepreload"], link[rel~="preconnect"], link[rel~="dns-prefetch"]').forEach((link) => link.remove());

    // Measured Size's own marks: the size pill (which shows her size), its sheet, the outline.
    copy.querySelectorAll('[id]').forEach((el) => {
      const id = el.id || '';
      if (OWN_DATA.indexOf(id) !== -1) return;
      if (OWN_MARKS.indexOf(id) !== -1 || /^measured[-A-Z]/.test(id)) { el.remove(); stats.ownMarksRemoved += 1; }
    });

    // Into its document, so minimizePage() works on connected elements; nothing in it runs or loads.
    own.replaceChild(copy, own.documentElement);
    const doctype = doc.doctype
      ? `<!DOCTYPE ${doc.doctype.name}${doc.doctype.publicId ? ` PUBLIC "${doc.doctype.publicId}"` : ''}${doc.doctype.systemId ? ` "${doc.doctype.systemId}"` : ''}>`
      : '';
    stats.viewport = { width: window.innerWidth, height: window.innerHeight };
    return { own, doctype, stats };
  }

  // -------------------------------------------------------------------------
  // The scrub
  // -------------------------------------------------------------------------

  /**
   * Phase 455: a signed-in store's account blocks, taken out of the copy before
   * minimizePage() runs: Amazon's by their ids (the greeting, "Deliver to" her
   * name and ZIP, the menu with her name, recently viewed, the order
   * information group), and on any store each block that opens with account
   * words ("Buy it again", "Your browsing history", "Last purchased", "Ordered
   * on", ...); and every short line that says where she has things delivered
   * ("Deliver to Dan - Springfield 00501") written as "Deliver to [removed]".
   * Nothing the reader sizes the product from is taken (KEEP): a block holding
   * one loses only its account words. Returns what was taken, by kind.
   */
  function dropAccountBlocks(own) {
    const removed = { byId: 0, byWords: 0, wordsOnly: 0, deliverTo: 0 };
    const keeps = (el) => el.matches(KEEP) || !!el.querySelector(KEEP);
    Array.from(own.querySelectorAll('[id]')).forEach((el) => {
      if (!el.isConnected || !ACCOUNT_IDS.test(el.id || '') || keeps(el)) return;
      el.remove();
      removed.byId += 1;
    });
    // A heading or label whose own words are account words: the block it heads goes (the nearest widget,
    // carousel or section above it, at most six levels up), or, where that holds the product, the words alone.
    const BLOCK = '.celwidget, [cel_widget_id], [data-csa-c-slot-id], [data-component-type], [class*="carousel" i], [class*="shoveler" i], section, aside';
    Array.from(own.querySelectorAll('h1, h2, h3, h4, h5, h6, span, div, p, a, li, button, header, strong, b')).forEach((el) => {
      if (!el.isConnected || el.childElementCount > 3) return;
      const words = clean(el.textContent);
      if (!words || words.length > 60 || !ACCOUNT_WORDS.test(words)) return;
      let block = null;
      for (let n = el.parentElement, i = 0; n && i < 6 && n.tagName !== 'BODY'; n = n.parentElement, i += 1) {
        if (n.matches(BLOCK)) { block = n; break; }
      }
      if (block && !keeps(block)) { block.remove(); removed.byWords += 1; return; }
      if (!keeps(el)) { el.remove(); removed.wordsOnly += 1; }
    });
    // "Deliver to ..." lines naming her, her town or her ZIP: the outermost short element saying it.
    const says = (el) => {
      const text = clean(el.textContent);
      return text.length <= 120 && /^(?:Deliver(?:ing)?|Ship(?:ping)?) to\b/i.test(text) && (/\b\d{5}\b/.test(text) || new RegExp(DELIVER_NAME.source).test(text));
    };
    Array.from(own.querySelectorAll('*')).forEach((el) => {
      if (!el.isConnected || keeps(el) || !says(el) || (el.parentElement && says(el.parentElement))) return;
      el.textContent = `${clean(el.textContent).match(/^(?:Deliver(?:ing)?|Ship(?:ping)?) to/i)[0]} [removed]`;
      removed.deliverTo += 1;
    });
    return removed;
  }

  /** Phase 455: names a "Deliver to" line uses ("Deliver to Dan - Springfield 00501"): taken out everywhere, as greetings' are. */
  function deliveryNames(text) {
    const names = new Set();
    for (const m of String(text).matchAll(DELIVER_NAME)) {
      if (!NOT_A_NAME.has(m[1].toLowerCase())) names.add(m[1]);
    }
    return [...names];
  }

  /** Names a greeting on the page used ("Hi, Dan"): each is taken out of everything saved. */
  function greetedNames(text) {
    const names = new Set();
    for (const m of String(text).matchAll(GREETING)) {
      const name = m[1];
      // "thanks, I'll" and "Hi I'm" name no one.
      if (!NOT_A_NAME.has(name.toLowerCase()) && !/^I(?:'|\u2019|$)/.test(name)) names.add(name);
    }
    return [...names];
  }

  /**
   * What scrubText() doesn't take out: a ZIP printed beside delivery words, a
   * cart's count, an order or loyalty number. Returns the text and what was
   * taken out, by kind.
   */
  function scrubPersonal(text) {
    const removed = { zip: 0, cart: 0, order: 0, loyalty: 0 };
    let out = String(text);
    out = out.replace(/((?:ship(?:s|ping)? to|deliver(?:y|ing)? to|pick ?up (?:at|near|in)|your (?:zip|store)|zip code|near|store near|in stock near|available near|nearest store)\W{0,20})(\d{5})(?:-\d{4})?\b/gi, (m, words) => { removed.zip += 1; return `${words}[removed]`; });
    // A count, never a size: "bag 34DD" and "Add to bag" are the product's words.
    out = out.replace(/(?<!\bto\s)\b((?:cart|bag|basket)\s*[:(\[]?\s*)(\d{1,3})(?![\dA-Za-z])(\s*[)\]]?\s*(?:items?)?)/gi, (m, before, n, after) => { removed.cart += 1; return `${before}[removed]${after}`; });
    out = out.replace(/\b(\d{1,3})(\s+items?\s+in\s+(?:your\s+)?(?:cart|bag|basket))/gi, (m, n, after) => { removed.cart += 1; return `[removed]${after}`; });
    out = out.replace(/\b(order\s*(?:#|number|no\.?)\s*:?\s*)([A-Z0-9-]{5,})/gi, (m, before) => { removed.order += 1; return `${before}[removed]`; });
    out = out.replace(/\b((?:rewards?|loyalty|member|points?)\s*(?:balance|number|#|id)?\s*:?\s*)(\d[\d,]{2,})\b/gi, (m, before) => { removed.loyalty += 1; return `${before}[removed]`; });
    // A street address: hers in an account module minimizePage() missed, or the store's own (Alo Yoga's
    // head office in its structured data). The reader never reads one.
    removed.address = 0;
    out = out.replace(new RegExp(STREET.source, 'g'), () => { removed.address += 1; return '[address removed]'; });
    return { text: out, removed };
  }

  /** An address with its query keys that name a store, place or session taken out, as finalize.js scrubUrl() does. */
  function scrubAddress(url) {
    try {
      const u = new URL(url);
      [...u.searchParams.keys()].forEach((k) => {
        if (/token|session|sid|auth|zip|postal|store|geo|lat|lng|lon|location|email|user|customer|account|cart|order/i.test(k)) u.searchParams.set(k, 'removed');
      });
      return u.toString();
    } catch (err) {
      return String(url || '');
    }
  }

  /**
   * Every hit the personal-data check's own patterns, a greeting or a street
   * address would make on what is about to be saved. Any hit and nothing is
   * saved.
   */
  function whatIsLeft(text, names) {
    const lib = MeasuredCaptureLib;
    const hits = [];
    for (const p of lib.PERSONAL_PATTERNS) {
      const re = new RegExp(p.re.source, p.re.flags);
      for (const m of text.matchAll(re)) {
        if (p.keep && !p.keep(m[0])) continue;
        hits.push(p.name);
        break;
      }
    }
    if (greetedNames(text).length) hits.push('a greeting naming someone');
    if (new RegExp(STREET.source, 'g').test(text)) hits.push('a street address');
    // Phase 455: a signed-in store's account block or a "Deliver to" line dropAccountBlocks() couldn't take out.
    if (/>\s*(?:Buy it again|Your browsing history|You (?:last )?purchased this|Last purchased)\b/i.test(text)) hits.push('an account block (purchase or browsing history)');
    if (deliveryNames(text).length || /\b(?:Deliver(?:ing)?|Ship(?:ping)?) to\b[^<>"\n]{0,60}?\b\d{5}\b/i.test(text)) hits.push('a "Deliver to" name, town or ZIP');
    names.forEach((name) => { if (new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text)) hits.push('a name a greeting used'); });
    return hits;
  }

  /** Scrubs any JSON-safe value's strings. */
  function scrubValue(value, scrub, depth) {
    if (depth > 12) return null;
    if (typeof value === 'string') return scrub(value);
    if (Array.isArray(value)) return value.map((v) => scrubValue(v, scrub, depth + 1));
    if (value && typeof value === 'object') {
      const out = {};
      Object.keys(value).forEach((k) => {
        // The card and anything of hers are never part of a capture, whatever a record carries.
        // Phase 460: nor the size she wears now, when she measured, or the line she dismissed.
        if (/^(recommendation|measurements|underbust|bust|card|decision|her[A-Z]\w*|measuredWearNow|measuredMeasuredAt|measuredAgeLineDismissed)$/.test(k)) return;
        out[k] = scrubValue(value[k], scrub, depth + 1);
      });
      return out;
    }
    return value;
  }

  // -------------------------------------------------------------------------
  // The page's size buttons, read on their own (for the self-checks)
  // -------------------------------------------------------------------------

  const BAND_CUP = /^(2[6-9]|[3-5]\d)\s?(AA|[A-K]|DD|DDD|DDDD|[A-K]{2}|[A-K]\/[A-K]{1,2})$/i;
  const BAND = /^(2[6-9]|[3-5]\d)$/;
  const CUP = /^(AA|[A-K]|DD|DDD|DDDD|[A-K]{2}|[A-K]\/[A-K]{1,2})$/i;
  // Phase 490 (Dan's batch 9): every pair of letter sizes, not only S/M, M/L and L/XL (TJ Maxx's Free People
  // Heirloom draws XS/S and M/L, and the scan recorded M/L alone), and the short spellings SM, MD and LG (Marshalls
  // draws Under Armour's sizes "Md" and "Lg").
  const LETTER_ONE = '(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL|[1-5]X)';
  const LETTER = new RegExp(`^(?:XXS|XS|S|M|L|XL|XXL|XXXL|2XL|3XL|4XL|5XL|[1-5]X|SM|MD|LG|Small|Medium|Large|X-Large|XX-Large|XXX-Large|${LETTER_ONE}\\/${LETTER_ONE})$`, 'i');
  const isLetterSizeText = (text) => typeof text === 'string' && LETTER.test(text);
  const SOLD_WORDS = /(?:out of stock|sold out|unavailable|not available|no longer available|notify me)/i;
  const SOLD_CLASS = /(?:^|[\s_-])(?:sold[\s_-]?out|soldout|unavailable|out[\s_-]?of[\s_-]?stock|oos|disabled|is-disabled|crossed|strike|struck|not[\s_-]?available|inactive)(?:[\s_-]|$)/i;
  // Phase 463: and Soma's `selectedSize` (Dan's batch 4 recorded no band selected on any Soma page).
  const SELECTED_CLASS = /(?:^|[\s_-])(?:selected|selectedsize|is-selected|active|is-active|checked|is-checked|current)(?:[\s_-]|$)/i;

  /**
   * The size buttons the page shows, read without the reader: each control
   * whose own words are a band and cup ("34DD", "34DD - Out of Stock"), a band,
   * a cup or a letter size, whether it is marked sold out (disabled, struck,
   * crossed, or saying so) and whether it is selected; and the colour on
   * screen, where the page marks one. The self-checks (src/selfChecks.js)
   * compare the card with it. Reads only; changes nothing.
   */
  function scanSizeButtons(doc) {
    const d = doc || document;
    const seen = new Map();
    const shown = (el) => {
      const box = el.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return false;
      const style = getComputedStyle(el);
      return style.visibility !== 'hidden' && style.display !== 'none';
    };
    const inOwnMarks = (el) => OWN_MARKS.some((id) => { const host = d.getElementById(id); return host && host.contains(el); });
    const candidates = d.querySelectorAll('button, [role="button"], [role="radio"], [role="option"], [role="menuitemradio"], label, a, li, option, span[class*="size" i], div[class*="size" i][class*="option" i], div[class*="swatch" i]');
    // Phase 456 (Phase 455's C6): a store's own disabled border, where its design system names one
    // (Nordstrom's `--ndls-color-border-disabled`, drawn on a sold-out size's label as its ::after
    // border); read as a colour, so a renamed class doesn't hide it.
    const disabledBorder = (() => {
      let token = '';
      try { token = (getComputedStyle(d.documentElement).getPropertyValue('--ndls-color-border-disabled') || '').trim(); } catch (err) { token = ''; }
      const hex = token.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
      if (!hex) return null;
      const h = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
      return `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`;
    })();
    candidates.forEach((el) => {
      if (el.childElementCount > 4 || inOwnMarks(el)) return;
      // Phase 456 (C6): never the store's menus (next's "sale by size" links, on every page) or a rating's count
      // (JCPenney's "Total Ratings: 57" in its recommendations, read as band 57).
      if (el.closest('nav, header, footer, [role="navigation"], [role="menu"], [role="menubar"]')) return;
      if (/rating|review/i.test(`${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`)
        || (el.querySelector && el.querySelector('[aria-label*="rating" i], [aria-label*="review" i], [title*="rating" i], [title*="review" i]'))) return;
      const own = clean(el.getAttribute('aria-label') || el.textContent);
      if (!own || own.length > 40) return;
      const soldWords = SOLD_WORDS.test(own);
      // "Band Size, 34, selected", "Cup Size, DDD - Out of Stock", "Size: 34DD (sold out)": the size alone, and
      // which row the words name.
      let label = own;
      for (let i = 0; i < 4; i += 1) {
        const before = label;
        label = label.replace(/\s*[-\u2013\u2014,(]?\s*(?:out of stock|sold out|unavailable|not available|no longer available|notify me|low stock|only \d+ left|selected|currently selected|in stock)\s*\)?\s*$/i, '');
        if (label === before) break;
      }
      label = label.replace(/^(?:select|choose|pick)\s+/i, '');
      const row = (label.match(/^(band|cup)\b/i) || [])[1];
      label = clean(label.replace(/^(?:band|cup)?\s*size\s*[,:]?\s*/i, ''));
      // A store's own letter with ours beside it (ThirdLove's "E (DD)", "F (DDD)"): the store's own.
      if (/^\S.*?\s*\([^)]*\)$/.test(label)) label = clean(label.replace(/\s*\([^)]*\)$/, ''));
      let kind = null;
      if (BAND_CUP.test(label)) kind = 'band-cup';
      else if (LETTER.test(label) && !row) kind = 'letter';
      // Phase 456 (C6): a band is an even number.
      else if (BAND.test(label) && Number(label) % 2 === 0 && row !== 'cup') kind = 'band';
      else if (CUP.test(label) && label.length <= 4 && label === label.toUpperCase() && row !== 'band') kind = 'cup';
      if (!kind) return;
      // An option has no box of its own: it counts where its select is shown (La Senza keeps a hidden select of every
      // variant, its unavailable ones disabled, which no shopper sees).
      if (el.tagName === 'OPTION' ? !(el.closest('select') && shown(el.closest('select'))) : !shown(el)) return;
      const cls = typeof el.className === 'string' ? el.className : '';
      let struck = false;
      try { struck = /line-through/.test(getComputedStyle(el).textDecorationLine || getComputedStyle(el).textDecoration || ''); } catch (err) { struck = false; }
      let disabledDrawn = false;
      if (disabledBorder) { try { disabledDrawn = (getComputedStyle(el, '::after').boxShadow || '').indexOf(disabledBorder) !== -1; } catch (err) { disabledDrawn = false; } }
      const soldOut = soldWords || struck || disabledDrawn || el.disabled === true || el.getAttribute('aria-disabled') === 'true'
        || SOLD_CLASS.test(cls) || SOLD_WORDS.test(el.getAttribute('title') || '');
      // Target says it in the chip's label only ("Band Size, 34, selected").
      const selected = /[,(]\s*(?:currently\s+)?selected\)?\s*$/i.test(own) || el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-pressed') === 'true'
        || el.getAttribute('aria-selected') === 'true' || el.selected === true || SELECTED_CLASS.test(cls)
        || !!(el.querySelector && el.querySelector('input:checked'));
      const key = `${kind}|${label.toUpperCase()}`;
      const before = seen.get(key);
      if (before) {
        before.soldOut = before.soldOut || soldOut;
        before.selected = before.selected || selected;
      } else {
        seen.set(key, { label, kind, soldOut, selected });
      }
    });
    const controls = [...seen.values()];
    const count = (kind) => controls.filter((c) => c.kind === kind).length;
    // The colour on screen: a selected swatch's name, or the words beside "Color:".
    let colour = '';
    const swatch = d.querySelector('[aria-label*="color" i][aria-checked="true"], [aria-label*="colour" i][aria-checked="true"], [aria-label*="color" i][aria-pressed="true"], [class*="swatch" i][class*="selected" i], [class*="color" i][aria-current="true"]');
    if (swatch) colour = clean(swatch.getAttribute('aria-label') || swatch.getAttribute('title') || swatch.textContent).slice(0, 60);
    if (!colour) {
      const m = clean(d.body ? d.body.innerText : '').match(/\b(?:colou?r)\s*:\s*([A-Za-z][A-Za-z /-]{1,40}?)(?:\s{2,}|\s(?:size|select|qty|quantity)\b|$)/i);
      if (m) colour = clean(m[1]);
    }
    return {
      controls,
      bandCup: count('band-cup'),
      bands: count('band'),
      cups: count('cup'),
      letters: count('letter'),
      showsSizes: count('band-cup') >= 2 || count('letter') >= 2 || (count('band') >= 2 && count('cup') >= 2),
      colour,
      address: `${location.origin}${location.pathname}`,
    };
  }

  // -------------------------------------------------------------------------
  // The capture
  // -------------------------------------------------------------------------

  async function gzipBase64(text) {
    if (typeof CompressionStream !== 'function') return { encoding: 'json', data: text };
    try {
      const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
      const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return { encoding: 'gzip-base64', data: btoa(binary) };
    } catch (err) {
      // Firefox's content scripts refuse a stream piped across its wrappers ("Permission denied to
      // access property constructor"): the file is saved as plain JSON there.
      return { encoding: 'json', data: text };
    }
  }

  /**
   * The page's linked stylesheets: each one's rules where the browser lets the
   * page read them (its own site's, or one served to be read), else its address
   * alone, which benchmark/phone-captures.js import fetches on the computer that
   * imports it. Nothing is fetched here.
   */
  function stylesheetsOf(doc) {
    const out = [];
    let total = 0;
    Array.from(doc.styleSheets).forEach((sheet) => {
      const node = sheet.ownerNode;
      if (!node || node.tagName !== 'LINK' || !sheet.href) return;
      let text = null;
      try { text = Array.from(sheet.cssRules).map((rule) => rule.cssText).join('\n'); } catch (err) { text = null; }
      if (text && total + text.length > 4000000) text = null;
      if (text) total += text.length;
      out.push({ url: sheet.href, text });
    });
    return out;
  }

  function screenOf() {
    return {
      width: (window.screen && window.screen.width) || null,
      height: (window.screen && window.screen.height) || null,
      pixelRatio: window.devicePixelRatio || 1,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      touchPoints: (navigator && navigator.maxTouchPoints) || 0,
    };
  }

  /** The browser's engine and version, without the rest of its user agent. */
  function engineOf() {
    const ua = String((navigator && navigator.userAgent) || '');
    const pick = (re) => { const m = ua.match(re); return m ? m[1] : null; };
    const device = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : (/iPhone/.test(ua) ? 'iPhone' : (/Android/.test(ua) ? 'Android' : 'computer'));
    if (/Firefox\//.test(ua)) return { engine: 'Gecko', browser: 'Firefox', version: pick(/Firefox\/(\d+)/), device };
    if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) return { engine: 'Blink', browser: 'Chrome', version: pick(/Chrome\/(\d+)/), device };
    if (/Edg\//.test(ua)) return { engine: 'Blink', browser: 'Edge', version: pick(/Edg\/(\d+)/), device };
    return { engine: 'WebKit', browser: 'Safari', version: pick(/Version\/(\d+(?:\.\d+)?)/) || pick(/OS (\d+)_/), device };
  }

  const stampOf = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z').replace('T', '-');

  /**
   * The capture: the page as the card read it, scrubbed, as one file's
   * contents (gzipped JSON, in base64), or why nothing was saved.
   *
   * @param {object} options - { road: 'shop-tab'|'safari'|'chrome'|'firefox'|..., trigger: { kind: 'button'|'self-check', check?, detail? }, extensionVersion? }
   * @returns {Promise<{ok: true, name, bytes, encoding, data, summary} | {ok: false, reason, left?}>}
   */
  async function capturePage(options) {
    const opts = options || {};
    if (typeof MeasuredCaptureLib === 'undefined') return { ok: false, reason: 'the scrub (src/pageCaptureLib.js) is not on the page' };
    const lib = MeasuredCaptureLib;
    const now = new Date();
    let copy;
    try {
      copy = copyOfPage(document);
    } catch (err) {
      return { ok: false, reason: `the page couldn't be copied (${(err && err.message) || err})` };
    }
    // Phase 455: the names a "Deliver to" line uses, read from the page's own words before anything is dropped;
    // then a signed-in store's account blocks taken out of the copy.
    const pageWords = `${document.title} ${document.body ? document.body.innerText : ''}`;
    const deliverNames = deliveryNames(pageWords);
    const account = dropAccountBlocks(copy.own);
    const minimized = lib.minimizePage(copy.own);
    // What the reader read, from content.js (developer mode recorded its fetches).
    const context = typeof globalThis.__measuredCaptureContext === 'function' ? globalThis.__measuredCaptureContext() : null;
    const bodies = (context && Array.isArray(context.fetches) ? context.fetches : []).filter((f) => f && typeof f.body === 'string');
    // Every name a greeting uses anywhere the file would hold (hers in an account greeting; another
    // shopper's in a review or the store's reply to one, "Hi Rena"), taken out everywhere.
    const names = [...new Set([...deliverNames, ...[
      pageWords, minimized.html, ...bodies.map((f) => f.body),
      context && context.answer ? JSON.stringify(context.answer) : '', context && context.diagnostics ? JSON.stringify(context.diagnostics) : '',
    ].flatMap((t) => [...greetedNames(t), ...deliveryNames(t)])])];
    // Phase 456 (Phase 455's C5): the page's own host names, and those of its stylesheets and the store data the
    // reader fetched, are never touched by the names' scrub. A greeted word inside one (Evelyn & Bobbie's own
    // address) was taken out of the stylesheet links too, so the saved page loaded none of its stylesheets, stayed
    // hidden and read no size. The name is still taken out everywhere else.
    const hostsKept = [...new Set([location.hostname, ...stylesheetsOf(document).map((s) => s.url), ...bodies.map((f) => f.url)]
      .map((u) => { try { return new URL(u, location.href).hostname; } catch (err) { return ''; } })
      .filter(Boolean).flatMap((h) => [h, h.replace(/^www\./, '')]))].sort((a, b) => b.length - a.length);
    const keepHosts = (text, fn) => {
      if (!hostsKept.length || !names.length) return fn(String(text));
      // Never an e-mail address's domain ("help@<host>"): the address is scrubbed whole.
      const re = new RegExp(`((?<![@\\w.-])(?:${hostsKept.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}))`, 'gi');
      return String(text).split(re).map((part, i) => (i % 2 ? part : fn(part))).join('');
    };
    const scrub = (text) => scrubPersonal(keepHosts(text, (t) => lib.scrubText(t, names))).text;
    const htmlScrub = scrubPersonal(keepHosts(minimized.html, (t) => lib.scrubText(t, names)));
    const html = copy.doctype ? `${copy.doctype}\n${htmlScrub.text.replace(/^<!DOCTYPE[^>]*>\s*/i, '')}` : htmlScrub.text;
    const fetched = bodies.map((f) => ({ url: scrubAddress(f.url), status: f.status, contentType: f.contentType || '', body: scrub(f.body), kind: 'extension-fetch' }));
    const reader = context ? {
      ran: !!context.answer || !!context.diagnostics,
      status: context.status || null,
      fetchesRecorded: context.recording === true,
      answer: context.answer ? scrubValue(JSON.parse(JSON.stringify(context.answer)), scrub, 0) : null,
      diagnostics: context.diagnostics ? scrubValue(JSON.parse(JSON.stringify(context.diagnostics)), scrub, 0) : null,
    } : { ran: false, note: "the reader hadn't run on this page when it was saved" };

    const capture = {
      format: 'measured-capture',
      version: FORMAT_VERSION,
      capturedAt: now.toISOString(),
      extensionVersion: opts.extensionVersion || null,
      road: opts.road || 'unknown',
      browser: engineOf(),
      screen: screenOf(),
      trigger: opts.trigger && typeof opts.trigger === 'object'
        ? { kind: opts.trigger.kind === 'self-check' ? 'self-check' : 'button', ...(opts.trigger.check ? { check: String(opts.trigger.check) } : {}), ...(opts.trigger.detail ? { detail: scrub(String(opts.trigger.detail)).slice(0, 300) } : {}) }
        : { kind: 'button' },
      page: { url: scrubAddress(location.href), title: scrub(document.title), html },
      resources: fetched,
      stylesheets: stylesheetsOf(document).map((s) => ({ url: scrubAddress(s.url), text: s.text })),
      reader,
      sizeButtons: scanSizeButtons(document),
      scrub: {
        by: 'src/pageCaptureLib.js minimizePage() and scrubText() (the benchmark\'s own), src/pageCapture.js scrubPersonal()',
        minimize: minimized.stats,
        freeze: copy.stats,
        removed: { ...htmlScrub.removed, greetedNames: names.length },
        account,
      },
    };
    const text = JSON.stringify(capture);
    // The personal-data check's own patterns over everything the file would hold, each string as it is
    // written (in the JSON, a label's quotes are escaped and its patterns would never meet them).
    const strings = [];
    const collect = (v) => { if (typeof v === 'string') strings.push(v); else if (Array.isArray(v)) v.forEach(collect); else if (v && typeof v === 'object') Object.keys(v).forEach((k) => { strings.push(k); collect(v[k]); }); };
    collect(capture);
    const left = whatIsLeft(strings.join('\n'), names);
    if (left.length) {
      return { ok: false, reason: "this page couldn't be scrubbed with confidence, so nothing was saved", left: [...new Set(left)] };
    }
    const packed = await gzipBase64(text);
    const host = (location.hostname || 'page').replace(/^www\./, '').replace(/[^a-z0-9.-]/gi, '');
    const name = `measured-capture-${host}-${stampOf(now)}${packed.encoding === 'gzip-base64' ? '.json.gz' : '.json'}`;
    return {
      ok: true,
      name,
      encoding: packed.encoding,
      data: packed.data,
      bytes: packed.encoding === 'gzip-base64' ? Math.floor(packed.data.length * 3 / 4) : packed.data.length,
      summary: { host, title: capture.page.title.slice(0, 120), road: capture.road, trigger: capture.trigger, capturedAt: capture.capturedAt },
    };
  }

  globalThis.__measuredCapturePage = capturePage;
  globalThis.__measuredScanSizeButtons = scanSizeButtons;
  // For the tests (src/pageCapture.test.js, benchmark/phone-captures.js): the parts on their own.
  globalThis.__measuredCaptureParts = { copyOfPage, greetedNames, deliveryNames, dropAccountBlocks, ACCOUNT_IDS, scrubPersonal, scrubAddress, whatIsLeft, scanSizeButtons, isLetterSizeText };
}());
