/**
 * Phase 513 (SU-10 and SU-11; Dan's words in RULEBOOK 497.11, 509.8, 512.1, 512.9 to 512.12): her swim and underwear
 * sizes in the app, with the swimUnderwear flag on only. Home's tab card, My sizes' Swim and Underwear, and the scanner's
 * Beta answers all come from here, so the three never disagree.
 *
 * Nothing here sizes anyone on its own: every size is src/bodySizing.js's sizeForBody() (in the calculator's built file,
 * which My sizes already runs), on the swim and underwear charts on file, through src/garmentCard.js's own steps (the
 * brand's chart for the garment, the reason under the badge, the "Why", the matching of a chart's size to a label), the
 * very code the popup's swim and underwear card runs. ios/scripts/stage.js writes it into MySizes/garments.js behind the
 * charts and their brands (MEASURED_APPAREL), src/garmentCard.js, src/addHipsPiece.js and src/wrongSizeReport.js, and
 * the app loads it only with the flag on (ios/App/MySizesEngine.swift). With the flag off it never runs, so nothing
 * here can move a bra answer, and the scanner's bra path is today's (ios/scan/answers.js asks scanGarmentsOn() first).
 *
 * The Beta's rule (Dan, 2026-11-15; RULEBOOK 509.8): a swim or underwear tag read in a store is Good Match at most.
 *
 * The functions Swift calls take and return JSON text. Internal names carry `mg`, as the bundle shares one scope.
 * Node-testable through ios/mySizes.test.js and ios/scan.test.js, which load the staged files as the app does.
 */

// Every word, as approved (RULEBOOK 497.11, 512.1, 512.10 to 512.12), word for word.
const MY_GARMENT_WORDS = Object.freeze({
  // Home's tab card (512.1, 512.11).
  tabBra: 'Bra',
  tabSwim: 'Swim',
  tabUnderwear: 'Underwear',
  yourMeasuredSize: 'Your Measured Size',
  yourMeasuredSizes: 'Your Measured Sizes',
  info: "Your Measured Size comes from your measurements. On each listing, Measured Size translates it into that brand's size, so the label can change.",
  infoLabel: 'About your Measured Size',
  yourMeasurements: 'Your measurements',
  swimNoHips: 'Swim bottoms are sized by your hips.',
  underwearNoHips: 'Underwear is sized by your hips.',
  addHips: 'Add your hips',
  // Phase 518 (N12 and N13, "1.1.0 audit fixes: words"): a one-piece that needs her waist and hips, and no brand, a body
  // past the standard sizes ("Your [63"] hips are past standard [underwear] sizes.").
  onePieceNoWaistHips: 'One-pieces are sized by your bust, waist and hips.',
  addWaistHips: 'Add your waist and hips',
  outsideStandard: 'Outside standard sizes',
  // My sizes (497.11, 512.12).
  tabsBras: 'Bras',
  swimTops: 'Swim tops',
  swimBottoms: 'Swim bottoms',
  onePieces: 'One-pieces',
  underwear: 'Underwear',
  atEachBrand: 'At each brand',
  top: 'Top',
  bottom: 'Bottom',
  onePiece: 'One-piece',
  addWaistHipsLine: 'For swim and underwear sizes, add your waist and hips.',
  addWaistHipsLink: 'Add waist and hips',
  // Saved's kinds (497.11).
  kinds: Object.freeze({ bra: 'Bra', swim_top: 'Swim top', swim_bottom: 'Swim bottom', one_piece: 'One-piece', swim_set: 'Swim set', underwear: 'Underwear' }),
});

// The scanner's swim and underwear words (512.9, 512.10), word for word. Phase 541 (Dan, 2026-12-05): "Beta" removed
// everywhere a shopper sees it; the rule behind it (Good Match at most, 509.8) stays.
const SCAN_GARMENT_WORDS = Object.freeze({
  whatHolding: 'What are you holding?',
  aBra: 'A bra',
  aSwimTop: 'A swim top',
  aSwimBottom: 'A swim bottom',
  aOnePiece: 'A one-piece',
  underwear: 'Underwear',
  notSized: 'Not sized here',
  notSizedLine: "This tag says {words}. Measured Size sizes bras, swimwear and underwear, so there's no size for this here.",
  // Dan, 2026-11-21 (docs/archive/ANSWERS_513_RUN.md; RULEBOOK 513.11): "Something else" to "What are you holding?".
  somethingElse: "Measured Size sizes bras, swimwear and underwear, so it doesn't name a size for this.",
  yourSize: 'Your size',
  lookFor: 'Not your size. Look for',
  yourUsualSize: 'Your usual size',
  herLine: 'This is your size at {Brand}.',
  anotherLine: 'This tag is {tag}. Your size at {Brand} is {size}.',
  usualLine: 'This tag is {tag}. No chart from {Brand} on file, so try it on.',
  setSizes: 'Top {top} · Bottom {bottom}',
  report: 'Report a wrong answer',
  reportSubject: 'A wrong answer from the scanner',
  reportBrand: 'Brand on the tag: {Brand}',
  reportSize: 'Size on the tag: {size}',
  reportSaid: 'Measured Size said: {answer}, {badge}',
  reportWrong: 'What was wrong (optional):',
  addMyMeasurements: 'Add my measurements',
  // 512.9: the scanner's bra-only lines, with the flag on.
  hint: "Point at the brand's tag or the size label sewn inside.",
  brandFoundDetail: "It's on the label sewn inside.",
  couldNotReadLine: 'Try the size label sewn inside, turn on the light, or type it.',
  // The same line where the phone has no light (today's second form, "the band" dropped as 512.9 drops it).
  couldNotReadLineNoLight: 'Try the size label sewn inside, move to better light, or type it.',
  homeLine: "Hold a tag to the camera. See if it's your size.",
  homeHint: 'Opens the camera to read a tag.',
});

const MY_GARMENT_ORDER = ['swim_top', 'swim_bottom', 'one_piece', 'underwear'];
const MY_GARMENT_ROW_WORDS = { swim_top: MY_GARMENT_WORDS.swimTops, swim_bottom: MY_GARMENT_WORDS.swimBottoms, one_piece: MY_GARMENT_WORDS.onePieces, underwear: MY_GARMENT_WORDS.underwear };
const MY_GARMENT_PIECE_WORDS = { swim_top: MY_GARMENT_WORDS.top, swim_bottom: MY_GARMENT_WORDS.bottom, one_piece: MY_GARMENT_WORDS.onePiece, underwear: null };
const MY_GARMENT_TONES = { 'Best Match': 'great', 'Strong Match': 'good', 'Good Match': 'likely', 'Fair Match': 'uncertain' };

function _mgFill(template, values) {
  return template.replace(/\{(\w+)\}/g, (m, key) => (values[key] == null ? m : String(values[key])));
}

function _mgData() {
  return typeof MEASURED_APPAREL !== 'undefined' && MEASURED_APPAREL && Array.isArray(MEASURED_APPAREL.charts) ? MEASURED_APPAREL : { charts: [], brands: [] };
}

function _mgParse(text) {
  try { return JSON.parse(text); } catch (err) { return null; }
}

/** Her saved measurements, whole (waist and hips included), where the form would take her underbust and bust; else null. */
function _mgSaved(saved) {
  return saved && typeof saved === 'object' && myMeasurements(saved) ? saved : null;
}

function _mgBraSize(saved) {
  try { return calculateSize(saved.underbust, saved.bust).label; } catch (err) { return null; }
}

/** The badge a size shows with no listing in front of her: Best Match only with stock seen, so Strong Match at most. */
function _mgRating(ceiling, ...caps) {
  return _gcBadge(ceiling, null, ...caps).text;
}

function _mgCell(rating) {
  return { badge: rating, tone: MY_GARMENT_TONES[rating] || 'uncertain' };
}

/** The usual conversion for one garment (no brand): the size most charts on file give her, Fair Match. */
function _mgUsual(saved, garment, braSize) {
  const a = _gcEngine.sizeForBody({ garment, measurements: saved, braSize, chart: null, consensusCharts: _mgData().charts, labelSystem: 'letter' });
  if (!a.ok && a.refusal === 'missing_measurement') {
    // Phase 518 (N12): a one-piece names what to add.
    const onePiece = garment === 'one_piece' && a.missing.some((k) => k === 'waist' || k === 'hips');
    return { missing: a.missing, ...(onePiece ? { ask: { line: MY_GARMENT_WORDS.onePieceNoWaistHips, link: MY_GARMENT_WORDS.addWaistHips } } : {}) };
  }
  if (!a.ok && a.reason === 'too_few_charts') {
    // Phase 518 (N13): the site's and the API's words for it (src/garmentCard.js).
    const why = garmentPastStandardWhy(a, { measurements: saved, unit: saved && saved.unit === 'cm' ? 'cm' : 'in' }, garment);
    if (why) return { refused: 'outside_standard_sizes', badge: MY_GARMENT_WORDS.outsideStandard, why };
  }
  if (!a.ok) return { refused: a.refusal };
  // Phase 523 (UX-7, C; Dan, 2026-11-26): her own size stands alone, with no badge and no line under it. The same size,
  // from the same engine; brand rows keep their badges.
  return { size: a.size };
}

/** One brand's size for one garment, on its chart for it (none where it has none, or two product charts and no general one). */
function _mgBrandCell(saved, brand, garment, braSize) {
  const answerFor = (c) => _gcEngine.sizeForBody({ garment, measurements: saved, braSize, chart: c });
  const chosen = chooseGarmentChart(_mgData().charts, brand.id, garment, [], answerFor);
  if (!chosen.chart) return null;
  let a = answerFor(chosen.chart);
  // Phase 518 (the 1.1.0 audit; the known item, Dan 2026-11-21): the site's and the fit API's rule (515.3, Dan's answer 6
  // at Phase 515's Stage 1): where the chart chosen has no size for her, the brand's other general charts for the garment
  // are tried in the record's order, the first that sizes her answering (Anne Cole's plus chart for a body past its
  // misses). A chart one product prints (`applies_to`, `product_chart`) is never tried (MERGE_488, answer 3).
  if (!a.ok && a.refusal !== 'missing_measurement' && a.refusal !== 'out_of_scope') {
    const others = _mgData().charts.filter((c) => c !== chosen.chart && c.brand_id === brand.id && !c.applies_to && c.product_chart !== true
      && (c.garment === garment || (c.garments || []).includes(garment)));
    for (const c of others) {
      const other = answerFor(c);
      if (other.ok) { a = other; break; }
    }
  }
  const piece = MY_GARMENT_PIECE_WORDS[garment];
  if (!a.ok) {
    // Phase 520 (the 1.1.0 audit, F6.5; RULEBOOK words N11, N12): the piece says what it needs, in Home's link words ("Add
    // your hips"; a one-piece, or a piece that needs her waist, "Add your waist and hips"); it was drawn as nothing.
    if (a.refusal === 'missing_measurement') {
      const both = garment === 'one_piece' || a.missing.includes('waist');
      return { garment, piece, missing: a.missing, ask: both ? MY_GARMENT_WORDS.addWaistHips : MY_GARMENT_WORDS.addHips };
    }
    return { garment, piece, size: null, ..._mgCell(null), badge: GARMENT_CARD_WORDS.badgeNotOnChart, tone: 'warn' };
  }
  return { garment, piece, size: a.size, ..._mgCell(_mgRating(a.ratingCeiling)) };
}

/** The brands with a chart for these garments, A to Z by name, each with its cells. */
function _mgBrandRows(saved, garments, braSize) {
  const data = _mgData();
  return (data.brands || [])
    .map((brand) => ({ id: brand.id, name: brand.name, cells: garments.map((g) => _mgBrandCell(saved, brand, g, braSize)).filter(Boolean) }))
    .filter((row) => row.cells.length)
    .sort((x, y) => x.name.localeCompare(y.name))
    .map((row) => ({ ...row, search: [row.name, ...(((data.brands || []).find((b) => b.id === row.id) || {}).aliases || [])].join(' ').toLowerCase(),
      accessibility: [row.name, ...row.cells.map((c) => [c.piece, c.size, c.badge, c.ask].filter(Boolean).join(' '))].join(', ') }));
}

/**
 * My sizes' Swim and Underwear (RULEBOOK 497.11, 512.12), and Home's tab card (512.11): her usual sizes for each
 * garment (the usual conversion; Phase 523, C: alone, with no badge and no line under them), what each needs that she
 * hasn't saved, and each brand with a chart.
 *
 * @param {string} savedJson - her saved measurements
 * @returns {string} JSON: { ok, usual: { swim_top, swim_bottom, one_piece, underwear }, needsWaistHips,
 *   swim: [rows], underwear: [rows], words }
 */
function mySizesGarments(savedJson) {
  const saved = _mgSaved(_mgParse(savedJson));
  if (!saved) return JSON.stringify({ ok: false });
  const braSize = _mgBraSize(saved);
  const usual = {};
  MY_GARMENT_ORDER.forEach((g) => { usual[g] = { garment: g, title: MY_GARMENT_ROW_WORDS[g], ..._mgUsual(saved, g, braSize) }; });
  const has = (key) => typeof hasOptionalMeasurement === 'function' ? hasOptionalMeasurement(saved, key) : Number.isFinite(saved[key]);
  const swim = _mgBrandRows(saved, ['swim_top', 'swim_bottom', 'one_piece'], braSize);
  const underwear = _mgBrandRows(saved, ['underwear'], braSize);
  return JSON.stringify({
    ok: true,
    usual,
    needsWaistHips: !has('waist') && !has('hips'),
    swim,
    underwear,
    // Phase 523, Stage 2 (D; Dan, 2026-11-27): each tab grouped by the size each brand gives her (answers.js myGroupTab()).
    groups: typeof myGroupTab === 'function' ? { swim: _mgGroups(swim, usual, ['swim_top', 'swim_bottom', 'one_piece']), underwear: _mgGroups(underwear, usual, ['underwear']) } : null,
  });
}

/**
 * Phase 523, Stage 2 (D): a tab's brands grouped by the size each gives her, a section for each garment (Swim's under
 * its pieces' headings, Underwear's "At each brand"). A piece that asks for a measurement she hasn't saved is grouped
 * under what it asks; a piece with no size is a refusal, named with its piece.
 */
function _mgGroups(rows, usual, garments) {
  return myGroupTab(garments.map((g) => ({
    key: g,
    heading: garments.length > 1 ? usual[g].title : MY_GARMENT_WORDS.atEachBrand,
    items: rows.flatMap((r) => r.cells.filter((c) => c.garment === g).map((c) => ({ id: r.id, name: r.name, piece: null,
      refPiece: c.piece || null, size: c.size || null, badge: c.badge || null, tone: c.tone || 'neutral', varies: false,
      headline: null, ask: c.size ? null : (c.ask || null), reason: null }))),
  })));
}

/** Home's tab card, the three tabs' words and sizes (RULEBOOK 512.1, 512.11). */
function mySizesHomeCard(savedJson) {
  const saved = _mgSaved(_mgParse(savedJson));
  if (!saved) return JSON.stringify({ ok: false });
  const braSize = _mgBraSize(saved);
  const W = MY_GARMENT_WORDS;
  const top = _mgUsual(saved, 'swim_top', braSize);
  const bottom = _mgUsual(saved, 'swim_bottom', braSize);
  const underwear = _mgUsual(saved, 'underwear', braSize);
  const needsHips = (u) => !!(u.missing && u.missing.includes('hips'));
  return JSON.stringify({
    ok: true,
    tabs: [W.tabBra, W.tabSwim, W.tabUnderwear],
    info: W.info,
    infoLabel: W.infoLabel,
    yourMeasurements: W.yourMeasurements,
    bra: { label: W.yourMeasuredSize, size: braSize },
    // Phase 520 (the 1.1.0 audit, F6.6; RULEBOOK words N13): where the usual conversion refuses (a body past the standard
    // sizes), its badge, "Outside standard sizes", in the size's place; the tab showed an empty place.
    swim: { label: W.yourMeasuredSizes, top: top.size || null, bottom: bottom.size || null, topWord: W.top, bottomWord: W.bottom,
      topBadge: top.size ? null : top.badge || null, bottomBadge: bottom.size ? null : bottom.badge || null,
      ask: needsHips(bottom) ? { line: W.swimNoHips, link: W.addHips } : null },
    underwear: { label: W.yourMeasuredSize, size: underwear.size || null, badge: underwear.size ? null : underwear.badge || null,
      ask: needsHips(underwear) ? { line: W.underwearNoHips, link: W.addHips } : null },
  });
}

/** Saved's kind word for an entry's kind (497.11), or null. */
function mySizesKindWord(kind) {
  return MY_GARMENT_WORDS.kinds[kind] || null;
}

// ---------------------------------------------------------------------------
// The scanner's Beta (SU-11; RULEBOOK 509.8, 512.9, 512.10).

/** The scanner asks this before any swim or underwear step: true only where this file is loaded (the flag on). */
function scanGarmentsOn() {
  return true;
}

// What a tag's words say it is, with the flag on (Phase 510's words for each garment, as a tag prints them).
const SCAN_GARMENT_KINDS = [
  ['swim_set', /\b(bikini\s?sets?|swim\s?sets?|tankini\s?sets?)\b/i],
  ['swim_top', /\b(swim\s?tops?|bikini\s?tops?|swim\s?bras?|tankinis?|tankini\s?tops?)\b/i],
  ['swim_bottom', /\b(swim\s?bottoms?|bikini\s?bottoms?|swim\s?briefs?|swim\s?skirts?|skirtinis?)\b/i],
  ['one_piece', /\b(one[\s-]?piece|monokinis?|swim\s?dress(es)?|swimsuits?|bathing\s?suits?)\b/i],
  ['underwear', /\b(period underwear|underwear|panties|panty|briefs?|hipsters?|thongs?|boy\s?shorts?|boyshorts?|tangas?|knickers|undies)\b/i],
];
// The kinds Measured Size doesn't size, as a tag prints them (512.9's "Not sized here").
// The 1.1.0 audit (F2.6): girls', juniors', kids' and boys' tags too (510.4's who-it-is-for refusals); never "boy short".
const SCAN_NOT_SIZED_WORDS = /\b(leggings|shapewear|shaper|bodysuits?|cover[\s-]?ups?|rash\s?guards?|board\s?shorts?|sleepwear|pajamas?|pyjamas?|nightgowns?|night\s?shirts?|robes?|maternity|mastectomy|men'?s|boys'?|boy's|girls'?|girl's|juniors'?|junior's|kids'?|kid's|toddlers?)(?![a-z])/i;

/**
 * What a tag's lines say it is: a garment, a kind it doesn't size, or nothing (a "bikini" alone, as Phase 510's gate
 * reads it, names neither swim nor underwear).
 */
function scanGarmentOf(lines) {
  let refused = null;
  let garment = null;
  (Array.isArray(lines) ? lines : []).forEach((raw) => {
    const line = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!line || SCAN_CARE_WORDS.test(line)) return;
    if (!refused && SCAN_NOT_SIZED_WORDS.test(line)) refused = scanGarmentPhrase(line);
    if (!garment) {
      const hit = SCAN_GARMENT_KINDS.find(([, re]) => re.test(line));
      if (hit) garment = hit[0];
    }
  });
  return { garment, refused };
}

let _mgScanIndexCache = null;
/** The names a swim or underwear chart's brand goes by (its record's name and aliases, and the chart's own names). */
function _mgScanIndex() {
  if (_mgScanIndexCache) return _mgScanIndexCache;
  const data = _mgData();
  const keys = new Map();
  const add = (name, brand) => { const key = scanKey(name); if (key && key.length >= 3 && !keys.has(key)) keys.set(key, brand); };
  (data.brands || []).forEach((b) => [b.name, ...(b.aliases || [])].forEach((n) => add(n, { id: b.id, name: b.name })));
  (data.charts || []).forEach((c) => {
    const brand = (data.brands || []).find((b) => b.id === c.brand_id);
    if (brand) (c.names || []).forEach((n) => add(n, { id: brand.id, name: brand.name }));
  });
  _mgScanIndexCache = keys;
  return keys;
}

// The 1.1.0 audit (F2.8): a chart's name that is also a colour ("PINK") names the brand only as the whole line (its
// logo), never inside "COLOR: PINK" or "HOT PINK" (Dan's answer 7, SWIM_UNDERWEAR_PLAN.md: never the colour).
const SCAN_GARMENT_WHOLE_LINE_KEYS = new Set(['pink']);

/** The swim or underwear brand a tag names, and its name as the tag spells it (its key): the longest name at each place. */
function _mgScanGarmentHit(lines) {
  const keys = _mgScanIndex();
  for (const raw of (Array.isArray(lines) ? lines : [])) {
    const words = scanWords(raw);
    const whole = words.join('');
    for (let i = 0; i < words.length; i++) {
      for (let j = Math.min(words.length, i + 6); j > i; j--) {
        const key = words.slice(i, j).join('');
        const brand = keys.get(key);
        if (!brand) continue;
        if ((SCAN_WHOLE_LINE_KEYS.has(key) || SCAN_GARMENT_WHOLE_LINE_KEYS.has(key)) && key !== whole) continue;
        return { brand, key };
      }
    }
  }
  return null;
}

/** The swim or underwear brand a tag names: the longest name at each place, whole words only, as the bra list is read. */
function scanGarmentBrand(lines) {
  const hit = _mgScanGarmentHit(lines);
  return hit ? hit.brand : null;
}

/** "This tag: [Brand] [size]"'s brand: the swim and underwear record the bra list's brand stands for, where it has one. */
function _mgGarmentBrand(found, lines) {
  const data = _mgData();
  // The 1.1.0 audit (F11.2): a swim or underwear brand whose name holds the bra list's ("Adored by Adore Me" holds
  // "Adore Me") is its own brand (Dan, 2026-11-13), never the shorter one's.
  const longer = found && found.name ? _mgScanGarmentHit(lines) : null;
  if (longer && longer.brand.id !== found.id && longer.key.length > scanKey(found.name).length && longer.key.includes(scanKey(found.name))) {
    return { id: longer.brand.id, name: longer.brand.name };
  }
  const byChart = found && found.id && (data.charts || []).some((c) => c.brand_id === found.id) ? (data.brands || []).find((b) => b.id === found.id) : null;
  if (byChart) return { id: byChart.id, name: byChart.name };
  return scanGarmentBrand(lines) || (found ? { id: null, name: found.name } : null);
}

/** The scanner's mail to support (512.10): her own mail app, no photo, her measurements only where she ticks the box. */
function scanReportMail(answerJson, savedJson, includeText) {
  const a = _mgParse(answerJson) || {};
  const saved = _mgParse(savedJson);
  const W = SCAN_GARMENT_WORDS;
  const lines = [
    _mgFill(W.reportBrand, { Brand: a.brand || '' }),
    _mgFill(W.reportSize, { size: a.tagPrinted || '' }),
    _mgFill(W.reportSaid, { answer: a.big || '', badge: a.badge || '' }),
    W.reportWrong,
  ];
  // The 1.1.0 audit (F7.6, RULEBOOK 512.5): a swim or underwear answer's report adds her waist and hips where saved.
  if (includeText === '1' && saved && typeof measurementsForReport === 'function') lines.push(`My measurements: ${measurementsForReport(saved, true)}`);
  const body = lines.join('\n');
  return JSON.stringify({ mailto: `mailto:${MEASURED_SUPPORT_EMAIL}?subject=${encodeURIComponent(W.reportSubject)}&body=${encodeURIComponent(body)}`, subject: W.reportSubject, body });
}

/** The approved "Add your [hips] to size this" piece, in the sheet (512.10): its heading, each box's line, and the button. */
function _mgAsk(missing, base) {
  const keys = ['waist', 'hips'].filter((k) => (missing || []).includes(k));
  const heading = ADD_MEASUREMENT_HEADINGS[keys.join(',')] || ADD_HIPS_WORDS.heading;
  const fields = keys.map((k) => optionalMeasurement(k)).filter(Boolean)
    .map((e) => ({ key: e.key, label: e.label, hint: e.hint, exampleIn: String(e.example), exampleCm: String(Math.round(e.example * SIZING_CONSTANTS.CM_PER_INCH)) }));
  return { kind: 'ask', beta: true, eyebrow: null, title: heading, button: ADD_HIPS_WORDS.button, missing: keys, fields, ...base };
}

/** A finished Beta answer: the scanner's own finish, the entry Save keeps carrying its kind (Saved names it, 497.11). */
function _mgFinish(answer, now) {
  const out = scanFinish(answer, now);
  if (answer.relation === 'usual') out.accessibility = `${answer.brand} ${answer.tagPrinted}. ${answer.eyebrow}, ${answer.big}. ${scanBadgeLine(out)}.`;
  if (answer.relation === 'notOnChart') out.row = answer.badge;
  out.saved = { ...out.saved, kind: answer.garment };
  // Phase 541, mockup 2 (Dan's pick, 2026-12-05): "Read as: [kind] · Change"; a pick answers the tag again.
  out.readAs = mySizesKindWord(answer.garment);
  out.canChange = true;
  return out;
}

/** A tag's size as a listing would read it, for the brand's chart. */
function _mgTagRead(size, garment) {
  const read = readGarmentSizeLabel(size.printed, garment);
  // Phase 541: a compound label the chart reader doesn't know as one ("3X/18W") is read by the letter the scanner found in
  // it, its label kept as printed.
  if (read.kind === 'unknown' && Array.isArray(size.letters) && size.letters.length === 1 && size.letters[0] !== size.printed) {
    return { ...readGarmentSizeLabel(size.letters[0], garment), label: read.label };
  }
  return read;
}

/**
 * The Beta's answer for a swim or underwear tag: her size at the brand on its chart for the garment (else the usual
 * conversion), the tag held against it by the matching rule (512.6), and Good Match at most (509.8).
 *
 * @returns {object} a scanner answer (ios/scan/answers.js's shape), kind 'answer' or 'ask', with `beta: true`
 */
function scanGarmentAnswer({ garment, found, lines, size, saved, now }) {
  const W = SCAN_GARMENT_WORDS;
  const data = _mgData();
  const brand = _mgGarmentBrand(found, lines);
  const name = brand ? brand.name : (found && found.name) || '';
  const braSize = _mgBraSize(saved);
  const tagRead = _mgTagRead(size, garment === 'swim_set' ? 'swim_top' : garment);
  const base = { brand: name, brandId: brand && brand.id, tagPrinted: size.printed, tagSize: size.printed, beta: true, garment,
    // Phase 541: a brand on the bra list is one we carry, its swim or underwear chart on file or not (no "Ask us to add").
    listedBrandId: (found && found.id) || null };
  const system = listingLabelSystem([tagRead]) || 'letter';
  // The 1.1.0 audit (F2.7): a 1X to 4X tag is asked in a chart's letters where the chart prints them in its letter run
  // and not as a plus system, as the card asks (src/garmentCard.js _gcPiece()); with no chart, in letters where too
  // few charts on file print the plus system for her.
  const systemFor = (c) => (c && system === 'plus' && tagRead.letter && !(c.label_systems || []).includes('plus') && (c.label_systems || []).includes('letter') ? 'letter' : system);
  const pieceAnswer = (g) => {
    const answerFor = (c) => _gcEngine.sizeForBody({ garment: g, measurements: saved, braSize, chart: c, labelSystem: systemFor(c) });
    const chosen = brand && brand.id ? chooseGarmentChart(data.charts, brand.id, g, [tagRead], answerFor) : { chart: null };
    let chart = chosen.chart;
    let a = _gcEngine.sizeForBody({ garment: g, measurements: saved, braSize, chart, labelSystem: systemFor(chart), consensusCharts: data.charts });
    if (!a.ok && !chart && system === 'plus' && a.refusal === 'cannot_answer') {
      a = _gcEngine.sizeForBody({ garment: g, measurements: saved, braSize, chart: null, labelSystem: 'letter', consensusCharts: data.charts });
    }
    // A tag holds no listing, so as with no listing (RULEBOOK 515.3): where the chart its label chose has no size for her,
    // the brand's other general charts for the garment, in the record's order; never one product's chart.
    if (!a.ok && chart && a.refusal !== 'missing_measurement' && brand && brand.id) {
      for (const other of (data.charts || []).filter((c) => c !== chart && c.brand_id === brand.id && !c.applies_to && c.product_chart !== true && (c.garment === g || (c.garments || []).includes(g)))) {
        const b = _gcEngine.sizeForBody({ garment: g, measurements: saved, braSize, chart: other, labelSystem: 'letter' });
        if (b.ok) { a = b; chart = other; break; }
      }
    }
    // Phase 541 (Dan's Fruit of the Loom "Size: 12/4X"): a tag printing a number with its letter, where no chart answers
    // by the letter, is read by its number on the brand's chart that prints that number (Fit for Me's 12), as printed.
    const number = tagRead.kind === 'combined' && tagRead.number != null ? String(tagRead.number) : null;
    if (!a.ok && number && a.refusal !== 'missing_measurement' && brand && brand.id) {
      for (const other of (data.charts || []).filter((c) => c.brand_id === brand.id && !c.applies_to && c.product_chart !== true && (c.garment === g || (c.garments || []).includes(g))
        && (c.label_systems || []).includes('numeric') && (c.rows || []).some((r) => r.labels && String(r.labels.numeric) === number))) {
        const b = _gcEngine.sizeForBody({ garment: g, measurements: saved, braSize, chart: other, labelSystem: 'numeric' });
        if (b.ok) { a = b; chart = other; break; }
      }
    }
    // Phase 518 (F2.5): a brand whose charts for the garment are all its named products' (`product_chart`) is said as the tie is (W6).
    return { a, chart, tied: GARMENT_ITEM_CHART_WHYS.includes(chosen.why) };
  };
  const pieces = garment === 'swim_set' ? ['swim_top', 'swim_bottom'] : [garment];
  const results = pieces.map((g) => ({ g, ...pieceAnswer(g) }));
  const missing = [...new Set(results.flatMap((r) => (!r.a.ok && r.a.refusal === 'missing_measurement' ? r.a.missing : [])))];
  if (missing.length) return _mgAsk(missing, base);
  const bad = results.find((r) => !r.a.ok);
  if (bad) {
    return _mgFinish({ ...base, kind: 'answer', relation: 'notOnChart', eyebrow: null, big: null, badge: GARMENT_CARD_WORDS.badgeNotOnChart, tone: 'warn', rating: null, reason: null, line: null }, now);
  }
  const usual = results.every((r) => r.a.rule === 'usual_conversion');
  // Phase 543: the brands' own possessives ("SKIMS'"), as the card says them.
  _gcRegisterPossessives(_mgData().brands);
  const possessive = _gcPossessive(name);
  const rating = _gcLower(...results.map((r) => _mgRating(r.a.ratingCeiling, 'Good Match')));
  const labelOf = (r) => r.a.size;
  // Her size, in the brand's labels; a set, "Top [size] · Bottom [size]".
  const herSize = garment === 'swim_set' ? _mgFill(W.setSizes, { top: labelOf(results[0]), bottom: labelOf(results[1]) }) : labelOf(results[0]);
  // The tag is hers where the matching rule finds her size in it (the same size spelled another way, or a combined size holding it).
  const isHers = results.every((r) => {
    const m = matchToListing(r.a, [_mgTagRead(size, r.g)], r.g, { brandPossessive: possessive });
    return !!(m && m.size && !m.refusal);
  });
  const caps = results.map((r) => matchToListing(r.a, [_mgTagRead(size, r.g)], r.g, { brandPossessive: possessive })).map((m) => (m && m.cap) || null);
  const shown = _gcLower(rating, ...caps.filter(Boolean));
  const tone = MY_GARMENT_TONES[shown] || 'uncertain';
  const explain = garment === 'swim_set' ? { reason: GARMENT_CARD_WORDS.reasonSetPieces, why: [] }
    : _gcExplain(results[0].a, { brandName: name, brandPossessive: possessive, measurements: saved, unit: saved.unit === 'cm' ? 'cm' : 'in', braSize, label: herSize, adviceSmaller: _gcAdviceSmaller(results[0].chart) });
  if (usual) {
    // The brand's charts are each one product's and give her different sizes (Bali's, Gottex's): the tag can't say which
    // product it is, so no product's chart is applied (Dan's answer 3 at MERGE_488), and the card's own approved line
    // for it (W6, RULEBOOK 512.22) says so, where "No chart from [Brand] on file" would not be true.
    const tied = results.some((r) => r.tied);
    const line = tied ? _mgFill(GARMENT_CARD_PENDING_WORDS.whyUsualNoItemChart, { BrandName: name }) : _mgFill(W.usualLine, { tag: size.printed, Brand: name });
    return _mgFinish({ ...base, kind: 'answer', relation: 'usual', eyebrow: W.yourUsualSize, big: herSize, badge: shown, tone, rating: shown,
      reason: GARMENT_CARD_WORDS.reasonUsual, line }, now);
  }
  if (isHers) {
    return _mgFinish({ ...base, kind: 'answer', relation: 'her', eyebrow: W.yourSize, big: herSize, badge: shown, tone, rating: shown,
      reason: explain.reason, line: _mgFill(W.herLine, { Brand: name }), whyTitle: explain.why.length ? herSize : null, why: explain.why.length ? explain.why.join(' ') : null }, now);
  }
  return _mgFinish({ ...base, kind: 'answer', relation: 'another', eyebrow: W.lookFor, big: herSize, badge: shown, tone, rating: shown,
    reason: explain.reason, line: _mgFill(W.anotherLine, { tag: size.printed, Brand: name, size: herSize }), whyTitle: explain.why.length ? herSize : null, why: explain.why.length ? explain.why.join(' ') : null }, now);
}

/** The question when a tag names no garment (512.9): "What are you holding?", her choices, "Something else" last. */
function scanGarmentQuestion(size, name) {
  const W = SCAN_GARMENT_WORDS;
  return { kind: 'question', question: 'garment', eyebrow: SCAN_WORDS.oneQuestion, title: W.whatHolding,
    line: `The tag shows a size, ${size.printed}, but doesn't say what it's for.`,
    options: [{ label: W.aBra, value: 'bra' }, { label: W.aSwimTop, value: 'swim_top' }, { label: W.aSwimBottom, value: 'swim_bottom' },
      { label: W.aOnePiece, value: 'one_piece' }, { label: W.underwear, value: 'underwear' }, { label: SCAN_WORDS.somethingElse, value: 'other' }],
    chip: name ? `This tag: ${name} ${size.printed}` : null };
}

/** A kind it doesn't size (512.9): "Not sized here", the tag's words quoted as printed. */
function scanNotSized(words) {
  return { kind: 'notABra', eyebrow: SCAN_GARMENT_WORDS.notSized, line: _mgFill(SCAN_GARMENT_WORDS.notSizedLine, { words }) };
}

/** Her answer to "Add your hips to size this" in the scanner's sheet: the saved measurements with it, or the form's message. */
function scanAddMeasurements(savedJson, typedJson, keysJson) {
  const saved = _mgParse(savedJson);
  const typed = _mgParse(typedJson) || {};
  const keys = _mgParse(keysJson) || ['hips'];
  const out = addMeasurementsPieceSave(saved, typed, keys);
  return JSON.stringify(out);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MY_GARMENT_WORDS, SCAN_GARMENT_WORDS, mySizesGarments, mySizesHomeCard, mySizesKindWord, scanGarmentsOn, scanGarmentOf, scanGarmentAnswer,
    scanGarmentQuestion, scanNotSized, scanReportMail, scanAddMeasurements, scanGarmentBrand };
}
