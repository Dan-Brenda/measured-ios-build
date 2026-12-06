/**
 * Phase 410: the app's "My sizes" tab (ios/App/MySizesView.swift). Her size at
 * every brand Measured Size covers, from her saved measurements, on the phone,
 * with no connection.
 *
 * Nothing here sizes anyone. The app loads, in one JavaScriptCore context, the
 * calculator's two built files exactly as the Calculator tab ships them
 * (release/site/bra-size-calculator-data.js and bra-size-calculator.js: the
 * extension's own engine and the brands.json fields it reads, roster order),
 * then ios/scripts/stage.js's my-sizes.js: the fit API's own answers
 * (release/api/answers.js) and this file. So each brand's size, rating, badge
 * and "Why" are apiEngineAnswer()'s, as the fit API gives them for that brand
 * (ios/mySizes.test.js proves it for every brand at the benchmark's 11
 * bodies), and the words around them are the card's own:
 *
 *   - her size connected to the brand's label where they differ, Phase 408's
 *     storeLabelFor() and brandCupLetterSentence() (src/badgeCopy.js), in the
 *     form 408 gives a size named in the brand's letters rather than on a
 *     listing ("Your 32DDD is 32F in Glamorise's own cup letters."), first in
 *     the "Why", as 408 puts it there;
 *   - the fit check tip (fitCheckTipKey(), fitCheckTipText());
 *   - each sister size's reason, popup.js shortReasonForRelation()'s
 *     sentences (popup.js cannot be loaded here; ios/mySizes.test.js keeps
 *     MY_SIZES_SISTER_REASONS equal to it).
 *
 * Phase 459 (Dan's brief, app polish, from build 96): each thing is said once
 * (the line about brands in general on the top card only, "Letter sizes" once,
 * the fit check tip once at the end of a brand's page, one sentence where her
 * size stays the same); no fit claim without the brand's own evidence ("Standard
 * US sizes", not "Runs true to size"); a brand's letter styles give her letter, or
 * say plainly that it is read on each listing, never her band and cup size; the
 * brands that make her size first, the rest folded under "Not made in your size",
 * one short line each; and a sister size the brand doesn't make says "Not made".
 *
 * The functions Swift calls (MySizesEngine) take and return JSON text.
 * Internal names carry `my` because the bundle shares one global scope.
 */

// The one line at the top of the tab (Dan's brief, item 4). Phase 430 (Dan's
// decision 5): it says stock is checked on each listing, since nothing here can
// be (so no size here is Best Match). Phase 459 (Dan's brief, item 2): said once,
// on the top card; a brand's page no longer repeats it at its foot.
const MY_SIZES_GENERAL_LINE = "Each size is for the brand in general. A listing's own chart can differ; on a listing, Measured Size reads it and checks stock when you shop.";

/**
 * Phase 430 (Dan's decision 5): the short reason a row shows beside its badge,
 * the card's own words under its badge (src/badgeCopy.js ratingReasonKey(),
 * ratingReasonPhrase()), in place of the full "Why" the brand's detail keeps.
 * Her own size with nothing moving it was "Runs true to size", a fit claim.
 * Phase 459 (Dan's brief, item 3): that is said only where the brand's record
 * carries its own evidence (brands.json true_to_size_evidence, Phase 361's verdict
 * (a)), in whose words it is; elsewhere what is true of its labels: standard US
 * sizes, its own cup letters, or its own European sizes. Null where the card
 * would say nothing.
 */
const MY_SIZES_OWN_SIZE_REASONS = {
  evidence: 'Runs true to size, reviewers say',
  us: 'Standard US sizes',
  letters: 'Its own cup letters',
};
const MY_SIZES_LABEL_SYSTEMS = { FR: 'French', IT: 'Italian', EU: 'European' };
function myShortReason(decided, answer, brandName, labels) {
  if (answer.refused || !answer.size || typeof ratingReasonKey !== 'function') return null;
  const a = decided.adjusted;
  const key = ratingReasonKey({ confidence: a.confidence, factors: a.confidenceFactors || null, ratedBy: a.ratedBy || null });
  if (key === 'own-size') {
    if (labels && labels.evidence) return MY_SIZES_OWN_SIZE_REASONS.evidence;
    if (labels && labels.system) return `Its own ${MY_SIZES_LABEL_SYSTEMS[labels.system] || 'European'} sizes`;
    return labels && labels.ownLetters ? MY_SIZES_OWN_SIZE_REASONS.letters : MY_SIZES_OWN_SIZE_REASONS.us;
  }
  // Phase 482: a size its own chart doesn't pair, in its label system ("From the usual French size conversion").
  // Phase 509: the bust reader's letter names its measurement ("L*Space's chart, by your bust").
  const detail = (a.confidenceFactors && a.confidenceFactors.matchDetail) || {};
  return ratingReasonPhrase(key, { brandName, labelSystem: a.ratedBySystem || null, bustChart: detail.bustChart || null }) || null;
}

// popup.js shortReasonForRelation(), the two sister-size sentences.
const MY_SIZES_SISTER_REASONS = {
  'sister-size-down': "Worth trying if you'd like a snugger band, with the same overall cup volume.",
  'sister-size-up': "Worth trying if you'd like a little more room around the band, with the same overall cup volume.",
};

// The badge's look, as the card's (src/badgeCopy.js ratingLookClass(), Phase 418).
const MY_SIZES_TONES = {
  confidenceGreat: 'great',
  confidenceGood: 'good',
  confidenceSister: 'sister',
  confidenceLikely: 'likely',
  confidenceUncertain: 'uncertain',
  confidenceNeutral: 'neutral',
  confidenceWarn: 'warn',
};

/**
 * Her measurements as the extension saves them, repeated back as she typed
 * them (popup.js measurementsAsEntered(), 'saved' style: centimetres where she
 * typed centimetres). ios/mySizes.test.js keeps the two the same.
 */
function myMeasuredText(saved) {
  const cm = !!(saved && saved.unit === 'cm' && Number.isFinite(saved.underbustCm) && Number.isFinite(saved.bustCm));
  const ub = cm ? `${saved.underbustCm} cm` : `${saved.underbust}"`;
  const b = cm ? `${saved.bustCm} cm` : `${saved.bust}"`;
  return `${ub} underbust, ${b} bust`;
}

/** Saved measurements the form would accept, in inches as the engine reads them, or null. */
function myMeasurements(saved) {
  if (!saved || typeof saved !== 'object') return null;
  const check = validateMeasurements(saved.underbust, saved.bust, saved.unit === 'cm' ? 'cm' : 'in');
  if (!check.valid) return null;
  return { underbust: saved.underbust, bust: saved.bust };
}

function myTone(rating) {
  // Phase 418: a brand that doesn't make her size ("Not carried here") is a real
  // problem, so the warning look, as on the card; a brand's size is never her
  // sister size here, and nothing close leads, so no other context applies.
  const cls = typeof ratingLookClass === 'function' ? ratingLookClass(rating) : confidenceClass(rating);
  return MY_SIZES_TONES[cls] || 'uncertain';
}

/** One brand asked as the fit API asks it (apiBrandSize()), keeping the engine's decisions. */
function myAsk(entry, m, data) {
  return (styleKey) => decideAnswer(calcListingPayload(entry.id, styleKey), { underbust: m.underbust, bust: m.bust }, data.brandData, data.styleModifiers);
}

/**
 * Her size at this brand in our letters, where the card would name it in the
 * brand's (popup.js showProductMatch()'s herBandCup, Phase 408): the size
 * shown, or, where a letter style has no conversion and shows her base size,
 * that.
 */
function myHerBandCup(decided) {
  const a = decided.adjusted;
  if (a && a.band != null && a.cup) return a;
  const base = decided.baseSize;
  if (a && a.unresolvedAlphaSize && base && base.band != null && base.cup && a.label === base.label) return base;
  return null;
}

/**
 * Phase 408's connection, for a brand rather than a listing: her size as she
 * knows it, named with the brand's label, and why the label differs.
 */
function myLabelLink(decided, answer, brandName) {
  if (answer.refused || !answer.size) return null;
  const her = myHerBandCup(decided);
  const labelled = her ? storeLabelFor(her.label, answer.size, brandName) : null;
  if (!labelled) return null;
  const letters = brandCupLetterSentence(her, labelled.store, brandName);
  return {
    own: labelled.own,
    sentence: labelled.inBrandLetters,
    lead: storeLabelWhyLead({ ...labelled, sentence: labelled.inBrandLetters }, null, letters),
  };
}

/** One size the tab shows: the fit API's answer, with the card's connection and badge colour. */
function myCell(title, decided, answer, brandName, labels) {
  const link = myLabelLink(decided, answer, brandName);
  return {
    reason: myShortReason(decided, answer, brandName, { ...(labels || {}), ownLetters: !!link }),
    title,
    size: answer.refused ? null : answer.size,
    own: link ? link.own : null,
    connection: link ? link.sentence : null,
    badge: answer.badge,
    tone: myTone(answer.rating),
    rating: answer.rating,
    refused: answer.refused,
    why: link ? `${link.lead} ${answer.why}` : answer.why,
  };
}

/**
 * A brand's letter sizes, as the fit API sums them up (apiLetterSummary()): one
 * letter for every letter style, one for bralettes only, a refusal, or "varies
 * by style", each with the bralette answer's reason where it has one.
 */
function myLetterCell(overall, bralette, bDecided, brandName) {
  if (!overall) return null;
  if (overall.varies_by_style) {
    // Phase 430 (Dan's decision 5): said short, "Read on each listing", its reason one line.
    return { title: 'Letter sizes', size: null, own: null, connection: null, badge: null, tone: 'neutral', rating: null, refused: false, varies: true, headline: 'Read on each listing', reason: overall.why, why: overall.why };
  }
  if (overall.refused) {
    return { ...myCell('Letter sizes', bDecided, bralette, brandName), size: null, badge: overall.badge };
  }
  const cell = myCell(overall.styles === 'bralettes' ? 'Bralettes' : 'Letter sizes', bDecided, bralette, brandName);
  return { ...cell, size: overall.size, badge: overall.badge, rating: overall.rating, tone: myTone(overall.rating) };
}

/**
 * Phase 459 (Dan's brief, item 1): what a letter style's answer rests on. 'letter': the
 * brand's own sizing gives her a letter (its chart, a pick between two of its sizes,
 * 458.1, its chart on record, or the usual letter past a cup-group record its plain
 * letters don't use, Nike's); 'refused': its letters aren't made for her size; 'listing':
 * no letter from the brand, so it is read on each listing (the usual letter where it has
 * no chart, or nothing to go by), never shown as her band and cup size.
 */
function myLetterKind(decided, answer) {
  if (answer.refused) return 'refused';
  const detail = ((decided.adjusted.confidenceFactors || {}).matchDetail) || {};
  if (['staticTable', 'betweenSizes', 'recordedLetterChart'].includes(detail.type)) return 'letter';
  if (detail.type === 'letterConsensus' && detail.overBrandRecord) return 'letter';
  return 'listing';
}

/**
 * Phase 459 (Dan's brief, item 2): a style's "Why" said for every letter style at once,
 * where both give the same letter: the chart's own words, without "This bralette style is
 * sold in letter sizes, and" (the panel's heading is "Letter sizes").
 */
function myLettersWhy(why) {
  const text = String(why || '');
  const m = /^This (?:[a-z-]+ )?style is sold in letter sizes(?:, and |\. )(.*)$/.exec(text);
  return m ? `${m[1].charAt(0).toUpperCase()}${m[1].slice(1)}` : text;
}

/** Everything one brand's row and its detail show. */
function myBrand(entry, m, data) {
  const name = (data.names && data.names[entry.id]) || entry.display_name;
  const ask = myAsk(entry, m, data);
  const sold = (entry.sizing_systems && Array.isArray(entry.sizing_systems.sold)) ? entry.sizing_systems.sold : [];
  const out = { id: entry.id, name, bandCup: null, letters: null, decided: {}, answers: {} };
  // Phase 459 (Dan's brief, item 3): the brand's own true-to-size evidence, where its record carries it.
  const evidence = !!(entry.true_to_size_evidence && entry.true_to_size_evidence.verdict === 'a');
  if (sold.includes('band_cup')) {
    const decided = ask(CALC_BAND_CUP_STYLE);
    out.decided.bandCup = decided;
    // Phase 457: in the brand's own sizes where its own stores print European ones (the fit API's
    // apiBrandOwnLabel(): Maison Lejaby's and Livy's French), her US size her own, the reason the API's.
    // Phase 496: and a cup letter its own chart doesn't pair says where it comes from (apiBrandCupConversion()).
    const answer = apiBrandCupConversion(decided, apiEngineAnswer(decided));
    out.answers.bandCup = answer;
    const ownLabel = apiBrandOwnLabel(entry, decided, answer);
    out.bandCup = ownLabel
      ? { ...myCell(null, decided, { ...answer, ...ownLabel }, name, { evidence, system: ownLabel.label_system }), own: ownLabel.us_size, connection: null, why: ownLabel.why }
      : myCell(null, decided, answer, name, { evidence });
    if (out.bandCup.refused) out.bandCup.reason = myRefusalLine(decided, null);
  }
  if (sold.includes('alpha_range_bucket')) {
    const [bDecided, lDecided] = CALC_LETTER_STYLES.map(ask);
    const bralette = apiEngineAnswer(bDecided);
    const letterSized = apiEngineAnswer(lDecided);
    const overall = apiLetterSummary(calcBrandAnswer(entry, m, data), bralette);
    out.decided.bralette = bDecided;
    out.decided.letterSized = lDecided;
    out.answers.bralette = bralette;
    out.answers.letterSized = letterSized;
    out.letters = myLetterCell(overall, bralette, bDecided, name);
    if (out.letters && out.letters.refused) out.letters.reason = myRefusalLine(bDecided, 'letter');
    out.letterStyles = [
      { kind: myLetterKind(bDecided, bralette), ...myCell('Bralettes', bDecided, bralette, name) },
      // Phase 464 (Dan's brief, item 2): "letter styles", not "letter-sized", which broke at its hyphen at larger text.
      { kind: myLetterKind(lDecided, letterSized), ...myCell(MY_SIZES_OTHER_LETTER_STYLES, lDecided, letterSized, name) },
    ];
    out.letterStyles.forEach((cell, i) => { if (cell.refused) cell.reason = myRefusalLine(i === 0 ? bDecided : lDecided, 'letter'); });
  }
  return out;
}

/**
 * Phase 459 (Dan's brief, item 4): whether a brand makes her size: any size on its row
 * (band and cup, or a letter), or a letter read on each listing. The rest fold away.
 */
function myMakesHerSize(b) {
  // Phase 521 (Fix E, F1.8): her own band below 28 at a brand whose range doesn't hold it is named, and
  // not counted as made (decideAnswer.js brandLevelBelowFloor()): what the brand makes for her is her 28.
  const notMade = (cell) => cell === b.bandCup && !!(b.decided.bandCup && b.decided.bandCup.adjusted && b.decided.bandCup.adjusted.belowFloorNotMade);
  return [b.bandCup, b.letters].filter(Boolean).some((cell) => (!!cell.size && !notMade(cell)) || !!cell.varies);
}

/**
 * Phase 459 (Dan's brief, item 4: "Lilyette by Bali: four lines, cut off"): a brand that
 * doesn't make her size, in one short line: the end of its bands or cups she is past, or
 * that none of its own sizes matches hers (calcRefusal(), the calculator's own words,
 * calcMadeSentence()).
 */
function myNotMadeLine(b) {
  return myRefusalLine(b.decided.bandCup, null) || myRefusalLine(b.decided.bralette, 'letter') || 'Not made in your size.';
}

/**
 * Phase 459 (Dan's brief, item 4): a refusal's short line, where a row shows it (the
 * full "Why" stays on the brand's page): the end of its bands or cups she is past.
 */
function myRefusalLine(decided, kind) {
  if (!decided || typeof calcRefusal !== 'function') return null;
  const refusal = calcRefusal(decided.adjusted);
  if (refusal.edge) return refusal.edge.direction === 'above' ? `Their bands stop at ${refusal.edge.band}.` : `Their bands start at ${refusal.edge.band}.`;
  return typeof calcMadeSentence === 'function' ? calcMadeSentence(refusal.made, kind) : null;
}

/**
 * What VoiceOver reads for a row, in the order it is shown: the brand, then
 * each size with her own size where the label differs, its badge, and the
 * reason; or, folded away, the brand and its one line.
 */
function myRowLabel(row) {
  if (!row.made) return `${row.name}. Not made in your size: ${row.short.charAt(0).toLowerCase()}${row.short.slice(1)}`;
  const parts = [row.name];
  [row.bandCup, row.letters].filter(Boolean).forEach((cell) => {
    const title = cell.title ? `${cell.title}, ` : '';
    if (cell.varies) parts.push(`${cell.title} read on each listing`);
    else if (cell.size) parts.push(`${title}${cell.size}${cell.own ? `, your ${cell.own}` : ''}, ${cell.badge}`);
    else parts.push(`${title}${cell.badge}`);
    parts.push((cell.reason || cell.why).replace(/[.\s]+$/, ''));
  });
  return `${parts.join('. ')}.`;
}

/** A row without the engine's objects, for Swift. */
function myRowOut(b, entry) {
  const aliases = (entry && entry.aliases) || [];
  const search = [...new Set([b.name, ...aliases].map((n) => String(n).toLowerCase()))].join(' ');
  const made = myMakesHerSize(b);
  const row = { id: b.id, name: b.name, search, bandCup: b.bandCup, letters: b.letters, made, short: made ? null : myNotMadeLine(b) };
  row.accessibility = myRowLabel(row);
  return row;
}

// ---------------------------------------------------------------------------
// Phase 523, Stage 2 (UX-7, D; Dan's pick of 2026-11-27, ANSWERS_523_STAGE2 items 1 and 2): My sizes grouped by the size
// each brand gives her. Each size is one card, never two: its size large, "[n] brands" under it, and its brands as chips
// grouped under their badge, each badge once (Strong Match first, then Good, then Fair). A size only one or two brands
// give is that brand's own row under "Other sizes", its size large. Every refusal is one line at the bottom, "Brands
// without your size ([n])", that opens to each brand with its own badge and reason. Search still finds a single brand
// (MySizesView.swift draws the brand's own row). Worked out here, so node can check it; the app only draws it.

/** Dan's four lines (2026-11-27), word for word. */
const MY_GROUP_WORDS = Object.freeze({
  brands: '{n} brands',
  more: '+{n} more',
  others: 'Other sizes',
  refused: 'Brands without your size ({n})',
});
/** A size only this many brands give is drawn as their own rows. */
const MY_GROUP_ROW_MAX = 2;
/** The badges in a card, in this order; any other after them, as the list gives it. */
const MY_GROUP_BADGE_ORDER = ['Best Match', 'Strong Match', 'Good Match', 'Fair Match'];
const MY_SIZES_OWN_LABELS_HEADING = "In each brand's own labels";
const MY_SIZES_LETTER_SIZES_HEADING = 'Letter sizes';

function _myGroupFill(template, n) {
  return template.replace('{n}', String(n));
}

/** A brand's own row (Other sizes, the refusals): its name, the piece where it says one, the size or its headline, the badge. */
function myGroupRow(it) {
  return { id: it.id, name: it.name, piece: it.piece || null, size: it.size || null, own: it.own || null,
    headline: it.size ? null : (it.headline || it.ask || null), badge: it.badge || null, tone: it.tone || 'neutral', reason: it.reason || null };
}

/**
 * One section's items, grouped: each a brand's size in this section ({id, name, piece, size, own, badge, tone, varies,
 * headline, ask, reason}), in the list's order, refusals already taken out. One card per size (or per "Read on each
 * listing", or per measurement to add), the largest first; a size one or two brands give, their own rows.
 *
 * @returns {{cards: object[], others: object[]}}
 */
function myGroupSection(items) {
  const groups = new Map();
  items.forEach((it) => {
    const key = it.varies ? 'varies' : (it.size ? `size:${it.size}` : `ask:${it.ask}`);
    if (!groups.has(key)) groups.set(key, { key, size: it.size || null, headline: it.size ? null : (it.headline || it.ask || null), items: [] });
    groups.get(key).items.push(it);
  });
  // The largest group first; the list's order among equals (the biggest brands first in Bras, A to Z in Swim and Underwear).
  const all = [...groups.values()].sort((a, b) => (a.items.length > b.items.length ? -1 : (a.items.length < b.items.length ? 1 : 0)));
  const rank = (badge) => { const i = MY_GROUP_BADGE_ORDER.indexOf(badge); return i < 0 ? MY_GROUP_BADGE_ORDER.length : i; };
  const cards = all.filter((g) => g.items.length > MY_GROUP_ROW_MAX).map((g) => {
    const badges = [];
    g.items.forEach((it) => {
      let b = badges.find((x) => x.badge === (it.badge || null));
      if (!b) { b = { badge: it.badge || null, tone: it.tone || 'neutral', ids: [] }; badges.push(b); }
      b.ids.push(it.id);
    });
    badges.sort((x, y) => (rank(x.badge) < rank(y.badge) ? -1 : (rank(x.badge) > rank(y.badge) ? 1 : 0)));
    return { key: g.key, size: g.size, headline: g.headline, count: g.items.length,
      brandsLine: _myGroupFill(MY_GROUP_WORDS.brands, g.items.length), badges };
  });
  const others = all.filter((g) => g.items.length <= MY_GROUP_ROW_MAX).flatMap((g) => g.items.map((it) => myGroupRow(it)));
  return { cards, others };
}

/**
 * The tab grouped: each section's cards and other sizes, and every refusal in one list. A brand with no size anywhere in
 * the tab is one line, with its one short line; one refused in a section only is named with that section's piece.
 *
 * @param {Array<{key:string, heading:string, items:object[]}>} sections
 * @param {Set<string>} [unmade] - brands that make none of her sizes, whatever their cells show (Phase 521's band below 28)
 */
function myGroupTab(sections, unmade) {
  const refusedHere = (it) => (unmade && unmade.has(it.id)) || !(it.size || it.varies || it.ask);
  const sizedAnywhere = new Set();
  sections.forEach((s) => s.items.forEach((it) => { if (!refusedHere(it)) sizedAnywhere.add(it.id); }));
  const refused = [];
  const listed = new Set();
  const out = sections.map((s) => {
    const kept = [];
    s.items.forEach((it) => {
      if (!refusedHere(it)) { kept.push(it); return; }
      // Refused here only: named with this section's piece (refPiece), where the section says one.
      if (sizedAnywhere.has(it.id)) { refused.push(myGroupRow({ ...it, piece: it.refPiece === undefined ? it.piece : it.refPiece, size: null, headline: null })); return; }
      if (listed.has(it.id)) return;
      listed.add(it.id);
      refused.push(myGroupRow({ ...it, piece: null, size: null, headline: null, reason: it.brandLine || it.reason }));
    });
    return { key: s.key, heading: s.heading, ...myGroupSection(kept) };
  });
  const names = {};
  sections.forEach((s) => s.items.forEach((it) => { names[it.id] = it.name; }));
  const brands = new Set(refused.map((r) => r.id)).size;
  return { sections: out.filter((s) => s.cards.length || s.others.length), othersTitle: MY_GROUP_WORDS.others,
    refused, refusedTitle: refused.length ? _myGroupFill(MY_GROUP_WORDS.refused, brands) : null, names };
}

/** Bras: the band and cup sizes, then the letter sizes, each brand's cells as its row shows them. */
function myBraGroups(brands) {
  const item = (row, cell, piece, refPiece) => ({ id: row.id, name: row.name, piece, refPiece, size: cell.size || null, own: cell.own || null,
    badge: cell.badge || null, tone: cell.tone || 'neutral', varies: !!cell.varies, headline: cell.headline || null,
    reason: cell.reason || cell.why || null, brandLine: row.short || null });
  const unmade = new Set(brands.filter((b) => !b.made).map((b) => b.id));
  return myGroupTab([
    { key: 'bandCup', heading: MY_SIZES_OWN_LABELS_HEADING, items: brands.filter((b) => b.bandCup).map((b) => item(b, b.bandCup, null, null)) },
    { key: 'letters', heading: MY_SIZES_LETTER_SIZES_HEADING, items: brands.filter((b) => b.letters).map((b) => {
      // A row says its piece only where it isn't the heading's ("Bralettes"); a refusal says it always.
      const title = b.letters.title || MY_SIZES_LETTER_SIZES_HEADING;
      return item(b, b.letters, title === MY_SIZES_LETTER_SIZES_HEADING ? null : title, title);
    }) },
  ], unmade);
}

/**
 * The whole tab: her size, the line about brands in general, and every brand,
 * in the calculator's order (the roster's Section 0 first, then A to Z). Phase
 * 459: each row says whether the brand makes her size; the tab shows those first
 * and folds the rest (MySizesView.swift).
 *
 * @param {string} savedJson - the extension's saved measurements, as the Shop tab keeps them
 * @returns {string} JSON
 */
function mySizesList(savedJson) {
  const data = MEASURED_CALCULATOR_DATA;
  let saved = null;
  try { saved = JSON.parse(savedJson); } catch (err) { saved = null; }
  const m = myMeasurements(saved);
  if (!m) return JSON.stringify({ ok: false });
  const your = calcYourSize(m);
  // Phase 518 (the 1.1.0 audit, F1.5): past the ladders ("54+", "30O+", "≤28") no size is
  // looked up at any brand, so no brand is counted as making her size or folded as not making it:
  // every row is shown, each with its "Outside standard sizes", and no count line.
  const sized = typeof calcNamesASize === 'function' ? calcNamesASize(your) : true;
  const brands = data.brandData.brands.map((entry) => {
    const row = myRowOut(myBrand(entry, m, data), entry);
    return sized ? row : { ...row, made: true, short: null, accessibility: myRowLabel({ ...row, made: true }) };
  });
  const made = brands.filter((b) => b.made).length;
  return JSON.stringify({
    ok: true,
    your: { size: your.label, note: your.note },
    measured: myMeasuredText(saved),
    // Phase 518 (E24a, "1.1.0 audit fixes: words"): the line under the brands is removed.
    general: null,
    // Phase 460 (Dan, 2026-10-24, at Phase 459's merge): "The biggest brands come first" (it said
    // "the 9 with the widest reach first"); the order is the same, the calculator's.
    count: sized ? `${made} of ${brands.length} brands make your size. The biggest brands come first, then A to Z.` : null,
    notMadeTitle: `Not made in your size (${brands.filter((b) => !b.made).length})`,
    brands,
    // Phase 523, Stage 2 (D): the same brands grouped by the size each gives her.
    groups: myBraGroups(brands),
  });
}

/**
 * Her sister sizes at this brand, in its labels, each with the card's reason. Phase 459
 * (Dan's brief, item 5): one the brand doesn't make is dimmed with a short "Not made" note
 * (MySizesView.swift), never shown as a size she could buy.
 */
function mySisters(decided, entry, brandName) {
  const her = myHerBandCup(decided) || (decided.baseSize && decided.baseSize.band != null && decided.baseSize.cup ? decided.baseSize : null);
  if (!her) return [];
  let sisters;
  // Phase 521 (Fix E, F1.8): below band 28 (3.2.6) her sister size is the 28 she is sized at, one band
  // up from 26 (getSisterSizes() knows no band 26, so the list was empty); from band 24 the 28 is two
  // band sizes away, never a sister (453.1).
  const floor = her.belowBandFloor;
  if (floor && floor.sister) sisters = floor.steps === 1 ? { sizeUp: floor.sister } : {};
  else {
    try { sisters = getSisterSizes(her.band, her.cup); } catch (err) { return []; }
  }
  const range = Array.isArray(entry.band_range) ? entry.band_range : null;
  const shown = (size) => displaySizeLabel(size, decided.displayEntry || null);
  return [['sister-size-down', 'One band down', sisters.sizeDown], ['sister-size-up', 'One band up', sisters.sizeUp]]
    .filter(([, , size]) => !!size)
    .map(([relation, where, size]) => {
      const store = shown(size);
      const labelled = storeLabelFor(size.label, store, brandName);
      const below = range && size.band < range[0];
      const above = range && size.band > range[1];
      // Phase 458 (Phase 454's answer 4): a cup the brand doesn't make, or one its own
      // labels don't name, isn't carried either (decideAnswer.js brandMakesAtBrandLevel()).
      const madeHere = typeof brandMakesAtBrandLevel === 'function' ? brandMakesAtBrandLevel(entry, size) : null;
      const cupPast = !below && !above && madeHere === false;
      return {
        size: store,
        own: labelled ? labelled.own : null,
        where,
        reason: MY_SIZES_SISTER_REASONS[relation],
        carried: !below && !above && !cupPast,
        note: below ? `Not made. Their bands start at ${range[0]}.` : above ? `Not made. Their bands stop at ${range[1]}.` : (cupPast ? 'Not made.' : null),
      };
    });
}

/** The card's fit check tip for an answer, where it gives one. */
function myTip(decided, letterSized) {
  const a = decided.adjusted;
  const factors = a.confidenceFactors || {};
  return fitCheckTipText(fitCheckTipKey({ relation: null, confidence: a.confidence, matchDetail: factors.matchDetail || null, letterSized })) || null;
}

// Phase 459 (Dan's brief, item 1): a brand's letter read on each listing, said once for its letter styles.
const MY_SIZES_READ_ON_LISTING = { title: null, size: null, own: null, connection: null, badge: null, tone: 'neutral', rating: null, refused: false, varies: true, headline: 'Read on each listing' };

// Phase 464 (Dan's brief, item 1): the two letter styles' names, and the one row that names both.
const MY_SIZES_OTHER_LETTER_STYLES = 'Other letter styles';
const MY_SIZES_BOTH_LETTER_STYLES = 'Bralettes and other letter styles';

/**
 * Phase 459 (Dan's brief, items 1 and 2): the letter panel. One letter for her where every
 * letter style gives the same (said once, under "Letter sizes", with its one "Why"); a
 * brand whose letter is read on each listing says so once; where the styles differ, each
 * style its own line, a style with no letter from the brand "Read on each listing".
 *
 * Phase 464 (Dan's brief, item 1, from build 100: "This letter-sized style is sold in letter
 * sizes, and ..."; Victoria's Secret's bralettes and other letter styles both Curvy XS, one
 * under the other): every style's "Why" is the chart's own words, without the "This ... style
 * is sold in letter sizes" its row's name already says, so two styles that give the same
 * letter, rating and reason are one row naming both ("Bralettes and other letter styles: M").
 * Two rows only where the letters (or their ratings or reasons) differ.
 */
function myLetterPanel(b) {
  const styles = b.letterStyles.map((s) => ({ ...s, why: myLettersWhy(s.why) }));
  const lettersWhy = b.letters && b.letters.varies ? b.letters.why : null;
  if (styles.every((s) => s.kind === 'listing')) {
    return { summary: { ...MY_SIZES_READ_ON_LISTING, why: lettersWhy || '' }, styles: [] };
  }
  const [first, second] = styles;
  if (first.kind === second.kind && first.size === second.size && first.badge === second.badge && first.why === second.why) {
    return { summary: { ...first, title: MY_SIZES_BOTH_LETTER_STYLES }, styles: [] };
  }
  return {
    summary: null,
    styles: styles.map((s) => (s.kind === 'listing' ? { ...MY_SIZES_READ_ON_LISTING, title: s.title, why: lettersWhy || '' } : s)),
  };
}

/**
 * One brand, tapped: each of its sizes with the full "Why", her sister sizes in its
 * labels, its letter sizes, and, once at the end, the fit check tip.
 *
 * @returns {string} JSON
 */
function mySizesBrand(savedJson, brandId) {
  const data = MEASURED_CALCULATOR_DATA;
  let saved = null;
  try { saved = JSON.parse(savedJson); } catch (err) { saved = null; }
  const m = myMeasurements(saved);
  const entry = data.brandData.brands.find((b) => b.id === brandId);
  if (!m || !entry) return JSON.stringify({ ok: false });
  const b = myBrand(entry, m, data);
  const sections = [];
  const tips = [];
  if (b.bandCup) {
    const d = b.decided.bandCup;
    sections.push({
      kind: 'bandCup',
      title: b.bandCup.refused ? 'Why no size?' : `Why ${b.bandCup.size}?`,
      cell: b.bandCup,
      sisters: mySisters(d, entry, b.name),
    });
    if (!b.bandCup.refused) tips.push(myTip(d, false));
  }
  if (b.letterStyles) {
    const panel = myLetterPanel(b);
    sections.push({ kind: 'letters', title: 'Letter sizes', summary: panel.summary, styles: panel.styles });
    b.letterStyles.forEach((cell, i) => {
      if (cell.kind === 'listing' || cell.refused || !cell.size) return;
      tips.push(myTip(i === 0 ? b.decided.bralette : b.decided.letterSized, !/\d/.test(cell.size)));
    });
  }
  // Phase 543: the fit check tip once (Phase 459, item 2), the first: where her band and cup size and her letter size give
  // different tips (No Boundaries' at Good Match since its record's ceiling; Bluebella's and Fleur du Mal's on `main`
  // already, at bodies 459's check didn't reach), the page joined two, each beginning "When it arrives".
  const tip = tips.filter(Boolean)[0] || null;
  return JSON.stringify({
    ok: true,
    id: b.id,
    name: b.name,
    your: calcYourSize(m).label,
    row: myRowOut(b, entry),
    sections,
    tip,
  });
}

// Phase 460 (Dan's brief, app features, item 2; the addendum of 2026-10-24, item 6): Share my
// sizes. The text's first and last lines, and a brand she picked that doesn't make her size.
const MY_SIZES_SHARE_OPENING = 'My bra sizes, from Measured Size';
const MY_SIZES_SHARE_CLOSING = 'Find your size at measuredsize.com';
const MY_SIZES_SHARE_NOT_MADE = 'not made in my size';

/**
 * Phase 460: one brand's line in the text she shares: its name, its size in its own labels
 * with its rating word, and its letter where My sizes shows one ("Victoria's Secret: 32DDD
 * (Strong Match); bralettes: M"); a brand sold only in letters, its letter with the rating
 * word; a brand that doesn't make her size, "not made in my size". Her own size in our
 * letters, the reasons and her measurements are left out. Null for a brand whose letter is
 * read on each listing and has no band and cup size (nothing to share).
 */
function myShareLine(row) {
  if (!row.made) return `${row.name}: ${MY_SIZES_SHARE_NOT_MADE}`;
  const bandCup = row.bandCup && row.bandCup.size ? `${row.bandCup.size} (${row.bandCup.badge})` : null;
  const letters = row.letters && row.letters.size ? row.letters : null;
  if (bandCup && letters) return `${row.name}: ${bandCup}; ${String(letters.title || 'Letter sizes').toLowerCase()}: ${letters.size}`;
  if (bandCup) return `${row.name}: ${bandCup}`;
  if (letters) return `${row.name}: ${letters.size} (${letters.badge})`;
  return null;
}

/**
 * Phase 460 (Dan's brief, item 2; the addendum, item 6): Share my sizes. A short, readable text
 * of her size at the brands she picked, in My sizes' order, ending "Find your size at
 * measuredsize.com". Sizes only: never her measurements, the size she wears now, or any date.
 * No limit on how many. Nothing is sent by Measured Size; the app shows her the text, then
 * hands it to the iPhone's share sheet, and she chooses where it goes.
 *
 * @param {string} savedJson - her saved measurements
 * @param {string} idsJson - the brands she picked, by id
 * @returns {string} JSON: {ok:true, text, count} or {ok:false}
 */
function mySizesShareText(savedJson, idsJson) {
  const data = MEASURED_CALCULATOR_DATA;
  let saved = null;
  let ids = [];
  try { saved = JSON.parse(savedJson); } catch (err) { saved = null; }
  try { ids = JSON.parse(idsJson); } catch (err) { ids = []; }
  const m = myMeasurements(saved);
  if (!m || !Array.isArray(ids)) return JSON.stringify({ ok: false });
  const wanted = new Set(ids.map(String));
  const rows = data.brandData.brands.filter((entry) => wanted.has(entry.id)).map((entry) => myRowOut(myBrand(entry, m, data), entry));
  // My sizes' order: the brands that make her size first, then the rest (MySizesView.swift).
  const lines = [...rows.filter((r) => r.made), ...rows.filter((r) => !r.made)].map(myShareLine).filter(Boolean);
  if (!lines.length) return JSON.stringify({ ok: true, text: '', count: 0 });
  return JSON.stringify({ ok: true, text: [MY_SIZES_SHARE_OPENING, ...lines, MY_SIZES_SHARE_CLOSING].join('\n'), count: lines.length });
}

/**
 * Phase 460 (Dan's brief, item 1): Home's one honest line, where she has said what she wears
 * now: src/measuredNotes.js wearNowLine(), the card's words, beside her size as Home shows it.
 *
 * @returns {string} JSON: {line} (null without both sizes)
 */
function mySizesWearNowLine(savedJson, wornJson) {
  let saved = null;
  try { saved = JSON.parse(savedJson); } catch (err) { saved = null; }
  const m = myMeasurements(saved);
  if (!m) return JSON.stringify({ line: null });
  return JSON.stringify({ line: wearNowLine(wornJson, calcYourSize(m).label) });
}

/**
 * Phase 460 (Dan's brief, item 3): Home's quiet row more than six months after she measured;
 * dismissed, away six months or until she updates (src/measuredNotes.js measuredAgeLineShown()).
 * The 1.0.5 release: `unknownText` "1" where the time is only this version's first launch,
 * standing in for a date no one kept, so the line names no month.
 *
 * @returns {string} JSON: {line} (null sooner, dismissed, or with no time)
 */
function mySizesAgeLine(measuredAtText, dismissedText, nowText, unknownText) {
  const number = (text) => (text === '' || text == null ? null : Number(text));
  return JSON.stringify({ line: measuredAgeLineShown(number(measuredAtText), number(dismissedText), number(nowText) || Date.now(), unknownText === '1') });
}

/**
 * The form: what she typed, checked and converted as the extension's form does
 * (calcMeasurementsFromEntry(): centimetres to inches to the hundredth, then
 * src/measurementValidation.js), and saved in the extension's shape
 * (calcSavedFromEntry()), or the extension's own message.
 *
 * Phase 508 (SU-2): `optionalJson`, with the swimUnderwear flag on, is what the form's optional boxes hold, by key
 * ({"waist":"29","hips":""}): checked after underbust and bust (validateMeasurements(), the extension's words) and
 * saved after them as the extension's form saves them (withOptionalMeasurements()); a blank box is left out. Without
 * it, everything is exactly as before.
 *
 * @returns {string} JSON: {ok:true, saved:object} or {ok:false, message:string}
 */
function mySizesEntry(underbustText, bustText, unit, optionalJson) {
  const u = unit === 'cm' ? 'cm' : 'in';
  const m = calcMeasurementsFromEntry(sanitizeNumericInput(String(underbustText || '')), sanitizeNumericInput(String(bustText || '')), u);
  if (!m.valid) return JSON.stringify({ ok: false, message: m.message });
  const saved = calcSavedFromEntry(m, sanitizeNumericInput(String(underbustText)), sanitizeNumericInput(String(bustText)));
  if (optionalJson === undefined || optionalJson === null || optionalJson === '') return JSON.stringify({ ok: true, saved });
  let typed = null;
  try { typed = JSON.parse(optionalJson); } catch (err) { typed = null; }
  const entered = optionalMeasurementsFromEntry(typed && typeof typed === 'object' ? typed : {}, u);
  const check = validateMeasurements(m.underbust, m.bust, u, entered.inches);
  if (!check.valid) return JSON.stringify({ ok: false, message: check.message });
  return JSON.stringify({ ok: true, saved: withOptionalMeasurements(saved, entered, u) });
}

/**
 * What goes back in the form for saved measurements (calcEntryFromSaved()), or null. Phase 508: with `optional`, by
 * key, the optional measurements saved with them as their boxes show them (optionalMeasurementsForForm()), only where
 * any is saved, so a record without them gives what it gave before.
 */
function mySizesEntryFromSaved(savedJson) {
  let saved = null;
  try { saved = JSON.parse(savedJson); } catch (err) { saved = null; }
  const fields = calcEntryFromSaved(saved, validateMeasurements);
  if (fields) {
    const optional = optionalMeasurementsForForm(saved, fields.unit === 'cm');
    if (Object.keys(optional).length) fields.optional = optional;
  }
  return JSON.stringify(fields);
}

/**
 * Phase 508 (SU-2, RULEBOOK 497.11 and 497.5): the form's optional group, from the declared list
 * (src/measurementValidation.js OPTIONAL_MEASUREMENTS): its heading and, for each measurement, its key, label, line on
 * where to measure and the example in each unit (as popup.js shows them); and, for her saved measurements, whether any
 * is saved, which takes Home's row away. The app shows these only with the swimUnderwear flag on.
 *
 * @param {string} [savedJson] - her saved measurements, or nothing
 * @returns {string} JSON: {heading, fields: [{key, label, hint, exampleIn, exampleCm}], anySaved}
 */
function mySizesOptionalFields(savedJson) {
  let saved = null;
  try { saved = savedJson ? JSON.parse(savedJson) : null; } catch (err) { saved = null; }
  return JSON.stringify({
    heading: OPTIONAL_MEASUREMENTS_HEADING,
    fields: OPTIONAL_MEASUREMENTS.map((entry) => ({
      key: entry.key,
      label: entry.label,
      hint: entry.hint,
      exampleIn: `e.g. ${entry.example}`,
      exampleCm: `e.g. ${(entry.example * SIZING_CONSTANTS.CM_PER_INCH).toFixed(1)}`,
    })),
    anySaved: hasOptionalMeasurement(saved),
  });
}

// ---------------------------------------------------------------------------
// Phase 533, Stage 2 (Dan's answers of 2026-11-29, docs/archive/ANSWERS_533_STAGE2.md; RULEBOOK 533.1 to 533.6): My sizes'
// List, beside the grouped cards (Cards, today's view and the default). One row per brand, filter chips and a sort, worked
// out here from the tab's own answers (mySizesList(), and with the swimUnderwear flag on mySizesGarments()), so node checks
// the code the app runs (ios/mySizesList533.test.js); MySizesView.swift only draws what this gives. Nothing here sizes
// anyone: every size, label and badge a row shows is its brand's row's own.

/** Dan's words (2026-11-29), word for word; "Popular" replaces the sort's drafted name. "1 brand" is "[n] brands" for one. */
const MY_LIST_WORDS = Object.freeze({
  cards: 'Cards',
  list: 'List',
  sort: 'Sort: {sort}',
  sorts: Object.freeze({ popular: 'Popular', size: 'Size', az: 'A to Z', rating: 'Rating' }),
  strong: 'Strong',
  good: 'Good',
  fair: 'Fair',
  has: 'Has your size',
  without: 'Without your size',
  tops: 'Tops',
  bottoms: 'Bottoms',
  onePieces: 'One-pieces',
  clear: 'Clear filters',
  none: 'No brands match',
  noneLine: 'Try fewer filters.',
  brand: '1 brand',
});
const MY_LIST_SORTS = ['popular', 'size', 'az', 'rating'];
const MY_LIST_RATINGS = [['strong', 'Strong Match'], ['good', 'Good Match'], ['fair', 'Fair Match']];
const MY_LIST_PIECES = [['swim_top', 'tops'], ['swim_bottom', 'bottoms'], ['one_piece', 'onePieces']];
/** The letter sizes in their own order, for the size chips and the Size sort; any other label after them. */
const MY_LIST_LETTER_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '1X', '2X', '3X', '4X'];

/** The tab's answers for these measurements, worked out once and kept while she filters (the same measurements). */
let _myListKept = { saved: null, tabs: {} };

/**
 * One tab's brands as the List reads them: each brand, whether it makes her size, and each of its sizes
 * ({kind, piece, size, own, key, headline, badge, tone}); `key` is her size where a brand's label for it differs (Dan's
 * answer 4: Maison Lejaby's 85F is her 32DDD's chip), the label otherwise.
 */
function _myListRows(savedJson, tab) {
  if (_myListKept.saved !== savedJson) _myListKept = { saved: savedJson, tabs: {} };
  if (_myListKept.tabs[tab]) return _myListKept.tabs[tab];
  let rows = null;
  if (tab === 'bras') {
    const list = JSON.parse(mySizesList(savedJson));
    if (!list.ok) return null;
    const cell = (kind, c) => ({ kind, piece: null, title: c.title || null, size: c.size || null, own: c.size ? (c.own || null) : null,
      key: c.size ? (c.own || c.size) : null, headline: c.size ? null : (c.varies ? c.headline : null), badge: c.badge || null, tone: c.tone || 'neutral' });
    // Phase 534 (the review of PRE_FINAL_BUILD.md, Part 5): a brand that doesn't make her size (myMakesHerSize(), as below
    // the smallest band it makes) shows no size and no Match badge, only its one short line, as on Cards (myBraGroups()'s
    // unmade) and the brand rows; a refusal keeps its own badge.
    const unmade = (c) => (c.size ? { ...c, size: null, own: null, varies: false, badge: null, tone: 'neutral' } : c);
    rows = list.brands.map((b, order) => ({ id: b.id, name: b.name, order, search: b.search, made: b.made !== false, short: b.short || null, opens: true,
      sizes: [['bandCup', b.bandCup], ['letters', b.letters]].filter(([, c]) => c).map(([kind, c]) => cell(kind, b.made === false ? unmade(c) : c)) }));
  } else if (tab === 'swim' || tab === 'underwear') {
    if (typeof mySizesGarments !== 'function') return null;
    const g = JSON.parse(mySizesGarments(savedJson));
    if (!g.ok) return null;
    rows = (g[tab] || []).map((r, order) => ({ id: r.id, name: r.name, order, search: r.search, made: r.cells.some((c) => !!c.size), short: null, opens: false,
      sizes: r.cells.map((c) => ({ kind: c.garment, piece: c.piece || null, title: c.piece || null, size: c.size || null, own: null, key: c.size || null,
        headline: c.size ? null : (c.ask || null), badge: c.badge || null, tone: c.tone || 'neutral' })) }));
  }
  if (rows) _myListKept.tabs[tab] = rows;
  return rows;
}

/** What she picked, read safely: anything unknown is nothing picked; a piece only on Swim. */
function _myListPicked(pickedJson, tab) {
  let p = null;
  try { p = JSON.parse(pickedJson); } catch (err) { p = null; }
  if (!p || typeof p !== 'object') p = {};
  const ratings = MY_LIST_RATINGS.map(([k]) => k).filter((k) => Array.isArray(p.ratings) && p.ratings.includes(k));
  return {
    ratings,
    has: p.has === 'has' || p.has === 'without' ? p.has : null,
    piece: tab === 'swim' && MY_LIST_PIECES.some(([k]) => k === p.piece) ? p.piece : null,
    sizes: Array.isArray(p.sizes) ? p.sizes.filter((s) => typeof s === 'string') : [],
    sort: MY_LIST_SORTS.includes(p.sort) ? p.sort : 'popular',
    query: typeof p.query === 'string' ? p.query.trim().toLowerCase() : '',
  };
}

/** A size passes every chip picked (the piece, the rating, her size, and whether the brand has her size). */
function _myListSizePasses(row, s, p) {
  if (p.piece && s.kind !== p.piece) return false;
  if (p.ratings.length && !p.ratings.some((k) => s.badge === MY_LIST_RATINGS.find(([key]) => key === k)[1])) return false;
  if (p.sizes.length && !(s.size && p.sizes.includes(s.key))) return false;
  // With a piece picked, whether that piece has her size; otherwise whether the brand makes her size (answers.js myMakesHerSize()).
  if (p.has && (p.piece ? !!s.size : row.made) !== (p.has === 'has')) return false;
  return true;
}

/** A brand passes when one of its sizes passes every chip picked, and it matches what she searched for. */
function _myListPasses(row, p) {
  if (p.query && !row.search.includes(p.query)) return false;
  return row.sizes.some((s) => _myListSizePasses(row, s, p));
}

/** The size a row shows large: the first that passes the chips, a size before what stands in for one. */
function _myListShown(row, p) {
  const pool = row.sizes.filter((s) => _myListSizePasses(row, s, p));
  const from = pool.length ? pool : row.sizes;
  return from.find((s) => s.size) || from.find((s) => s.headline) || from[0];
}

/** Two values in order (-1, 0 or 1); the tab's words file writes no " - " (ios/mySizes.test.js, "no dashes"). */
function _myListCmp(x, y) {
  return x < y ? -1 : (x > y ? 1 : 0);
}

function _myListLetterRank(key) {
  const i = MY_LIST_LETTER_ORDER.indexOf(key);
  return i < 0 ? MY_LIST_LETTER_ORDER.length : i;
}

/** Her size chips: every size the brands give her here (the piece's, with one picked), band and cup first, the most brands first. */
function _myListSizeChips(rows, p) {
  const n = new Map();
  rows.forEach((r) => {
    const keys = new Set(r.sizes.filter((s) => s.size && (!p.piece || s.kind === p.piece)).map((s) => s.key));
    keys.forEach((k) => n.set(k, (n.get(k) || 0) + 1));
  });
  const bandCup = (k) => (/^\d+[A-Z]/.test(k) ? 0 : 1);
  return [...n.entries()]
    .sort((a, b) => _myListCmp(bandCup(a[0]), bandCup(b[0])) || _myListCmp(b[1], a[1]) || _myListCmp(_myListLetterRank(a[0]), _myListLetterRank(b[0])) || _myListCmp(a[0], b[0]))
    .map(([key]) => key);
}

/** The sizes a row draws: Bras, the one shown large; Swim and Underwear, the piece picked, or each piece. */
function _myListDrawn(row, p, garment) {
  if (!garment) return [_myListShown(row, p)];
  return p.piece ? row.sizes.filter((s) => s.kind === p.piece) : row.sizes;
}

/** The sort: Popular, the tab's own order (the brands that make her size first); Size; A to Z; Rating. */
function _myListSort(rows, p, garment) {
  const made = (a, b) => _myListCmp(b.made ? 1 : 0, a.made ? 1 : 0);
  const out = [...rows];
  if (p.sort === 'az') return out.sort((a, b) => a.name.localeCompare(b.name, 'en') || _myListCmp(a.order, b.order));
  if (p.sort === 'rating') {
    // The best badge among the sizes the row draws.
    const rank = (r) => {
      const badges = _myListDrawn(r, p, garment).map((s) => s.badge);
      const i = MY_LIST_RATINGS.findIndex(([, badge]) => badges.includes(badge));
      return i < 0 ? MY_LIST_RATINGS.length : i;
    };
    return out.sort((a, b) => made(a, b) || _myListCmp(rank(a), rank(b)) || _myListCmp(a.order, b.order));
  }
  if (p.sort === 'size') {
    // The same size together, the size most of these brands give her first; a brand with no size here last.
    const counts = new Map();
    rows.forEach((r) => { const s = _myListShown(r, p); if (s && s.size) counts.set(s.key, (counts.get(s.key) || 0) + 1); });
    // More brands first: the count, compared the other way round; a brand with no size here after every size.
    const many = (r) => { const s = _myListShown(r, p); return s && s.size ? counts.get(s.key) : 0; };
    const key = (r) => { const s = _myListShown(r, p); return s && s.size ? s.key : ''; };
    return out.sort((a, b) => made(a, b) || _myListCmp(many(b), many(a)) || _myListCmp(_myListLetterRank(key(a)), _myListLetterRank(key(b)))
      || _myListCmp(key(a), key(b)) || _myListCmp(a.order, b.order));
  }
  return out.sort((a, b) => made(a, b) || _myListCmp(a.order, b.order));
}

/** One row as the List draws it, and what VoiceOver reads, in the order it is shown. */
function _myListRowOut(row, p, garment) {
  const line = (s, piece) => ({ piece: piece ? s.piece : null, size: s.size, own: s.own, headline: s.headline, badge: s.badge, tone: s.tone });
  const shown = _myListShown(row, p);
  let lines;
  let sub = null;
  if (garment) {
    // Swim and Underwear: a piece picked, that piece alone, named; otherwise each piece a line, named where there are two or more.
    const sizes = _myListDrawn(row, p, true);
    lines = sizes.map((s) => line(s, sizes.length > 1 || !!p.piece));
  } else {
    // Bras: the size that passed large; the brand's other size small under its name ("Letter sizes: M"); a brand without
    // her size, its badge and its one short line.
    lines = [line(shown, false)];
    const other = row.sizes.find((s) => s !== shown && s.size);
    sub = other ? (other.title ? `${other.title}: ${other.size}` : other.size) : (row.made ? null : row.short);
  }
  // The brand's name as it is ("sewn."); each part after it without its full stop, the whole read as one sentence.
  const words = [...lines.flatMap((l) => [l.piece, l.size || l.headline, l.own ? `your ${l.own}` : null, l.badge]), sub]
    .filter(Boolean).map((w) => String(w).replace(/[.\s]+$/, ''));
  const spoken = [row.name, ...words].join(', ');
  return { id: row.id, name: row.name, opens: row.opens, lines, sub, sizeKey: shown && shown.size ? shown.key : null, accessibility: /\.$/.test(spoken) ? spoken : `${spoken}.` };
}

/**
 * My sizes' List for one tab: the chips (each with whether it is picked and how many brands it alone keeps), the sort,
 * the brands that pass, sorted, each as its row, and the count line or, with none, "No brands match".
 *
 * @param {string} savedJson - her saved measurements
 * @param {string} tab - "bras", "swim" or "underwear"
 * @param {string} pickedJson - {ratings: [strong|good|fair], has: has|without|null, piece (Swim), sizes: [her sizes], sort, query}
 * @returns {string} JSON: {ok, tab, picked, chips: {pieces, ratings, has, sizes}, sort, sortButton, sorts, filtered, count, clear, rows, empty}
 */
function mySizesListView(savedJson, tab, pickedJson) {
  const rows = _myListRows(savedJson, tab);
  if (!rows) return JSON.stringify({ ok: false });
  const garment = tab !== 'bras';
  const p = _myListPicked(pickedJson, tab);
  const sizeKeys = _myListSizeChips(rows, p);
  // A size chip the piece picked doesn't have goes with it.
  p.sizes = p.sizes.filter((s) => sizeKeys.includes(s));
  const alone = (q) => rows.filter((r) => _myListPasses(r, { ratings: [], has: null, piece: null, sizes: [], query: '', ...q })).length;
  const W = MY_LIST_WORDS;
  const chips = {
    pieces: garment && tab === 'swim' ? MY_LIST_PIECES.map(([key, word]) => ({ group: 'piece', key, label: W[word], on: p.piece === key, count: alone({ piece: key }) })) : [],
    ratings: MY_LIST_RATINGS.map(([key]) => ({ group: 'rating', key, label: W[key], on: p.ratings.includes(key), count: alone({ ratings: [key] }) })),
    has: [['has', W.has], ['without', W.without]].map(([key, label]) => ({ group: 'has', key, label, on: p.has === key, count: alone({ has: key }) })),
    sizes: sizeKeys.map((key) => ({ group: 'size', key, label: key, on: p.sizes.includes(key), count: alone({ sizes: [key], piece: p.piece }) })),
  };
  const shown = _myListSort(rows.filter((r) => _myListPasses(r, p)), p, garment).map((r) => _myListRowOut(r, p, garment));
  const n = shown.length;
  const filtered = !!(p.ratings.length || p.has || p.piece || p.sizes.length);
  return JSON.stringify({
    ok: true,
    tab,
    picked: { ratings: p.ratings, has: p.has, piece: p.piece, sizes: p.sizes, sort: p.sort, query: p.query },
    chips,
    sort: p.sort,
    sortButton: W.sort.replace('{sort}', W.sorts[p.sort]),
    sorts: MY_LIST_SORTS.map((key) => ({ key, label: W.sorts[key], on: key === p.sort })),
    filtered,
    count: n ? (n === 1 ? W.brand : _myGroupFill(MY_GROUP_WORDS.brands, n)) : null,
    clear: W.clear,
    rows: shown,
    // With a chip picked, what to do; a search alone that finds nothing says only that.
    empty: n ? null : { title: W.none, line: filtered ? W.noneLine : null, button: filtered ? W.clear : null },
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { mySizesList, mySizesBrand, mySizesEntry, mySizesEntryFromSaved, mySizesOptionalFields, mySizesShareText, mySizesWearNowLine, mySizesAgeLine,
    MY_SIZES_SISTER_REASONS, MY_SIZES_GENERAL_LINE, MY_SIZES_OWN_SIZE_REASONS, MY_SIZES_SHARE_OPENING, MY_SIZES_SHARE_CLOSING, MY_SIZES_SHARE_NOT_MADE, myMeasuredText,
    MY_SIZES_OTHER_LETTER_STYLES, MY_SIZES_BOTH_LETTER_STYLES, MY_GROUP_WORDS, MY_GROUP_ROW_MAX, myGroupSection, myGroupTab, myBraGroups,
    MY_LIST_WORDS, mySizesListView };
}
