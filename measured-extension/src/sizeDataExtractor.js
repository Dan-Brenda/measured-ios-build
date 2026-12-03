/**
 * Measured — tiered, site-agnostic sizing-data extraction
 *
 * Turns raw scraped chart data (already-harvested by content.js — this
 * file does zero DOM reading) into one normalized result, with the
 * tier and confidence ALWAYS surfaced so callers never silently blend
 * "read live from this exact page" with "a generic fallback guess":
 *
 *   Tier 1 — structured data (JSON-LD), when the page happens to embed
 *            a chart there.
 *   Tier 2 — a per-site adapter's selectors (siteAdapters.js) found and
 *            scraped a real chart on the current page.
 *   Tier 3 — generic DOM heuristics (heading/table-header pattern
 *            matching) found something chart-shaped on ANY
 *            unconfigured domain — lower confidence, since nothing
 *            about this site was actually verified ahead of time.
 *
 * Real chart tables (verified live against Victoria's Secret,
 * 2026-09-07) render as several small tables, each with header
 * "US | Alpha Sizes" and one row per COMBINED band+cup string, e.g.
 * ["34DDD(F)", "Curvy S"] — not separate band/cup columns. Real
 * "not available" cells render as "--Not Available", "--Not
 * Applicable", bare "--", or (rarely) a text-concatenation artifact
 * like "----" — all reliably start with "--" or are empty once
 * trimmed. Real compound values also exist (e.g. "S-DD, Curvy XS" for
 * a DD(E) row) — these are stored verbatim, never split further.
 *
 * A page can have more than one such chart (Victoria's Secret's own
 * modal has separate VS-brand and PINK-brand tabs with genuinely
 * different values) — selectMatchingSubChart() is the generic
 * mechanism that picks the right one, or explicitly refuses to guess.
 *
 * Pure and Node-testable — no DOM, no chrome.* APIs.
 */

var _sdeFitEngine = (typeof module !== 'undefined' && module.exports) ? require('./fitEngine') : null;
var _sdeK = (typeof module !== 'undefined' && module.exports) ? require('./sizingConstants') : SIZING_CONSTANTS;
var _sdeValidBands = _sdeFitEngine ? _sdeFitEngine.VALID_BANDS : VALID_BANDS;
// Phase 360: bands below the ladder a body is sized in, read only where a cup
// is attached (parseSizeToken()), never as a bare number (fitEngine.js).
var _sdeSubLadderBands = _sdeFitEngine ? _sdeFitEngine.SUB_LADDER_BANDS : SUB_LADDER_BANDS;
var _sdeCupLetters = _sdeFitEngine ? _sdeFitEngine.CUP_LETTERS : CUP_LETTERS;
// Phase 362: every label below is read by src/sizeLabelReader.js, which the
// manifest loads before this file. What each parser then accepts is its own
// rule, unchanged; only the reading of the label's shape moved there.
var _sdeLabelReader = (typeof module !== 'undefined' && module.exports) ? require('./sizeLabelReader') : null;
var _sdeReadSizeLabel = _sdeLabelReader ? _sdeLabelReader.readSizeLabel : readSizeLabel;
var _sdeIsMeasurement = _sdeLabelReader ? _sdeLabelReader.sizeLabelIsMeasurement : sizeLabelIsMeasurement;
// Phase 383: an option's printed text tidied for display (the popup's only use of it).
var _sdeTidyPrinted = _sdeLabelReader ? _sdeLabelReader.tidyPrintedSizeLabel : tidyPrintedSizeLabel;
// Phase 362: whether all the reader took off a label was typography around the
// size (Amazon's "(32) 32B" and "(36) C", Target's "40GWomens"). A stock note
// is not: a label carrying one is left to readSelectOptionText(), which reads
// what the note says about stock.
var _sdeOnlySpelling = _sdeLabelReader ? _sdeLabelReader.sizeLabelOnlySpelling : sizeLabelOnlySpelling;

// Phase 362: a label that is the size and nothing else: no noise, and no
// second reading beside it ("1X (40C-D)" is a letter size with the sizes it
// covers, which no parser here reads as a plain 1X).
function _sdeNothingBeside(read) {
  // Phase 371, Part 2.4: a pack count ("M (3-Pack)", "36BSingle") says how many
  // come in the box, nothing about the size, so it is not something beside it.
  return read.noise.every((n) => n === 'pack count') && !read.also;
}

// Phase 362: one band and one cup with nothing else said: no second cup name,
// no half, no range, no system of its own, no second size, the band first.
function _sdeOneBandCup(read) {
  return read.system === 'band_cup' && !read.cupFirst && !read.cupHalf && !read.cupJoin && !read.cupRange
    && !read.labelSystem && !read.alsoSize && _sdeOnlySpelling(read);
}

/**
 * A chart row's leading band/cup token: "34B", "32 C", "34DDD(F)".
 *
 * THE LETTERS HAVE TO BE A CUP THIS PROJECT ACTUALLY HAS. Without that
 * check the pattern reads any digits-then-letters string as a size, and
 * real charts print strings that are not sizes in that first cell. Fruit
 * of the Loom's Shirred Front Racerback chart repeats its top four bands
 * as "44 Plus" to "50 Plus" rows, and those became band 44 cup PLUS,
 * band 46 cup PLUS and so on: four cells keyed by a cup letter that does
 * not exist, which no lookup can ever reach and which were, on that one
 * table, the entire chart. A letter-sized alpha row ("2XL") is the same
 * shape read the same wrong way -- band 2, cup XL -- and band 2 is not a
 * band, so it was reported to the shopper-facing disclosure as a band the
 * chart named and this reader discarded.
 *
 * Neither is a size, so neither is a discarded size: both fall out here,
 * as "not a band/cup token at all", the bucket parseBandCupRowsDetailed()
 * below already keeps for headers, units notes and spacers. The
 * vocabulary is fitEngine's CUP_LETTERS, the same list parseSizeToken()
 * and readSplitBandCupChart() check a combined token against a few
 * hundred lines down. A bare "34E" is rejected here for the same reason
 * it is rejected there -- this project spells that cup DD -- and that
 * known gap is unchanged by this: an "E" key could never be looked up
 * either.
 *
 * @param {string} bandCupString
 * @returns {{band:number, cup:string}|null}
 */
//
// Phase 362: read by src/sizeLabelReader.js. The first cup name is the row's
// cup, as before ("34DDD(F)" is 34DDD, "32DD/E" is 32DD), and a band outside
// the ladder still comes back so parseBandCupRowsDetailed() can disclose it.
// Four shapes the old prefix match read as their first size are not one size,
// so they fall out with the headers: a list ("34DDD/36DD"), a range of cups
// ("34A-B"), a half cup, and a size marked in a system other than US ("36G UK"
// is our 36I, and was read as 36G).
function _sdeSplitBandCup(bandCupString) {
  const read = _sdeReadSizeLabel(bandCupString);
  if (read.system !== 'band_cup' || !read.cup || read.cupFirst || read.cupHalf || read.cupRange || read.alsoSize) return null;
  if (read.labelSystem && read.labelSystem !== 'us' && read.labelSystem !== 'us+uk') return null;
  if (!_sdeCupLetters.includes(read.cup)) return null;
  return { band: read.band, cup: read.cup };
}

function _sdeIsNotAvailable(cellText) {
  const trimmed = (cellText || '').trim();
  return trimmed === '' || /^--/.test(trimmed);
}

/**
 * PHASE 282. A conversion cell that is a BODY MEASUREMENT rather than a size
 * label, which this reader has no place for and used to hand to the shopper as
 * her size.
 *
 * WHAT THIS IS ACTUALLY FOR. parseBandCupRowsDetailed() below stores `row[1]`
 * as the row's alpha size — the Victoria's Secret shape, `["34DDD(F)", "Curvy
 * S"]`. Shapellx's drawer table is `SIZE | UNDERBUST(IN) | OVERBUST(IN)`, so
 * cell 1 is a measurement range, and the generic Tier 3 heuristic reaches that
 * table on any unconfigured host: its header row says "SIZE" and its rendered
 * copy measures a non-zero box, which is the whole of what Tier 3 asks. The
 * result was not a refusal and not a `droppedBands` disclosure but a chart, and
 * `getAdjustedSize()` then preferred it over the retailer's own verified
 * `alpha_size_table` and looked `34C` up in it. Phase 281 reproduced the
 * consequence through the shipping code on 4 of Shapellx's 8 live band/cup
 * PDPs: label **`29"-30"`**, confidence **"Likely fits"**. A range of inches,
 * rendered in the slot where the shopper's size goes, at a non-warning tier.
 *
 * THE ROW IS NOT A CONVERSION ROW, so it falls out in the same bucket
 * parseBandCupRowsDetailed() already keeps for headers, units notes and
 * spacers, exactly as a non-band/cup first cell does. That is the whole of the
 * fix, and it is deliberately not a reordering of the fallback chain in
 * styleAdjustment.js: a chart with no conversion cell in it is not a chart, so
 * a table made entirely of measurement ranges now produces none, and the
 * verified table wins through the chain that is already there. Inverting that
 * chain instead would demote every genuine per-listing chart on every
 * adaptered retailer to serve one misparse, which is the opposite trade.
 *
 * IT IS A NARROWING, AND THE BOUNDARY IS DRAWN AT "IS THIS A NUMBER OR A
 * NAME", not at "does this look like a size". Two shapes are refused, both of
 * which are measurements in any vocabulary:
 *
 *   - two numbers with anything between them — `29"-30"`, `29 - 30`, `74-76cm`;
 *   - one number carrying an explicit length unit — `30"`, `76 cm`.
 *
 * Everything with a letter in it survives untouched, which is every real alpha
 * label this project has evidence for: `"Curvy S"`, `"M"`, `"2XL"`, the
 * compound `"S-DD, Curvy XS"` (still malformed downstream, by the comma, as
 * before) and `"--Not Available"` (already handled above). So does a BARE
 * number with no unit: Fruit of the Loom's Shirred Front chart really does
 * label its rows `"36"`, and a number that names itself in inches is a
 * different claim from a number that is a size.
 *
 * @param {string} cellText
 * @returns {boolean}
 */
//
// Phase 362: the test itself now lives in src/sizeLabelReader.js
// (sizeLabelIsMeasurement()), unchanged, so the reader and this parser cannot
// disagree about what a measurement is. A size label has a letter in it and a
// measurement does not; two numbers with anything between them is a range; one
// number is a LABEL unless it names its own unit (Fruit of the Loom's Shirred
// Front chart really does label its rows "36"). Counting the numbers, rather
// than listing inch marks or dash characters, is what keeps it indifferent to
// the six ways real pages print them.
function _sdeIsBareMeasurement(cellText) {
  return _sdeIsMeasurement(cellText);
}

/**
 * ITEM 5g. The same parse, with the rows it threw away reported instead of
 * dropped on the floor.
 *
 * THIS IS A DIFFERENT KIND OF SILENCE FROM THE CALCULATION PATH, and the
 * difference decides the fix. Phase 117's guard asks `brands.json` whether
 * any DECLARED band_range outruns the ladder, and that works because
 * `brands.json` is on disk at build time. This function reads a chart off a
 * live retailer page, so the thing that would trip the guard — a retailer
 * publishing a 56 tomorrow — does not exist anywhere a build-time check can
 * look. Extending that guard to cover this path would only ever re-check the
 * charts already captured in fixtures, which are by definition the charts
 * that are not the risk. A runtime path needs a runtime channel.
 *
 * WHAT COUNTS AS A DROP IS DELIBERATELY NARROW: a row that parsed as a real
 * band/cup token and was then rejected for its band alone. A row that does
 * not match the band/cup shape at all — a header, a units note, a spacer — is
 * not a discarded size, it is not a size, and counting it here would put a
 * "rows were dropped" disclosure on essentially every real chart and train
 * the reader to ignore it.
 *
 * @param {Array<[string,string]>} rows
 * @returns {{chart:({flat:object, bandRange:[number,number]}|null), droppedBands:number[]}}
 */
function parseBandCupRowsDetailed(rows) {
  if (!rows || rows.length === 0) return { chart: null, droppedBands: [] };

  const flat = {};
  const bands = [];
  const dropped = [];
  const conflicting = [];
  for (const row of rows) {
    if (!row || row.length < 2) continue;
    const parsed = _sdeSplitBandCup(row[0]);
    if (!parsed) continue; // not a band/cup token at all — see the note above
    // PHASE 282: a first cell that IS a band/cup token beside a second cell
    // that is a body measurement is not a conversion row — see
    // _sdeIsBareMeasurement() above. Asked before the band check on purpose:
    // this is not a size that was discarded, so it is not a droppedBands
    // disclosure any more than a header row is.
    if (_sdeIsBareMeasurement(row[1])) continue;
    // Phase 380, Stage 2: nor beside a second cell that is itself a band/cup
    // size, in any lettering: a US/UK conversion table ("32DDD" beside "32E")
    // converts cups, it names no letter size. Read as one, a bralette's
    // headline was "32E" at Strong Match; src/listingSizeChart.js already
    // refuses the same table as a conversion (Phase 369).
    if (_sdeReadSizeLabel(row[1]).system === 'band_cup') continue;
    if (!_sdeValidBands.includes(parsed.band)) {
      if (!dropped.includes(parsed.band)) dropped.push(parsed.band);
      continue;
    }
    bands.push(parsed.band);
    const key = `${parsed.band}${parsed.cup}`;
    const value = _sdeIsNotAvailable(row[1]) ? null : row[1].trim();
    // Phase 382 (C15): tables merged as one chart (every unlabelled Tier 3
    // table shares one label) that disagree on a cell say two things about
    // it, and the cell answers nothing. The later table's cell used to win.
    if (Object.prototype.hasOwnProperty.call(flat, key) && flat[key] !== value) {
      if (!conflicting.includes(key)) conflicting.push(key);
      continue;
    }
    flat[key] = value;
  }
  conflicting.forEach((key) => { flat[key] = null; });

  const droppedBands = dropped.sort((a, b) => a - b);
  if (bands.length === 0) return { chart: null, droppedBands };

  const chart = { flat, bandRange: [Math.min(...bands), Math.max(...bands)] };
  // Opt-in key, on the same terms items 3b, 3c and 5g use one axis over: it
  // appears only when something really was discarded, so an ordinary chart
  // keeps its exact two-key shape and `if (chart.droppedBands)` is the whole
  // consumer contract.
  if (droppedBands.length) chart.droppedBands = droppedBands;
  if (conflicting.length) chart.conflictingCells = conflicting;
  return { chart, droppedBands };
}

/**
 * @param {Array<[string,string]>} rows - e.g. [["34DDD(F)", "Curvy S"], ...]
 * @returns {{flat:{[key:string]:string|null}, bandRange:[number,number], droppedBands?:number[]}|null}
 */
function parseBandCupRows(rows) {
  return parseBandCupRowsDetailed(rows).chart;
}

/**
 * Candidates sharing a line label are SLICES OF ONE CHART, not rivals,
 * so they are merged before anything competes.
 *
 * Live-proven on the real Victoria's Secret page this phase: opening
 * the size chart reveals ten visible tables, and they are not ten
 * competing charts. They are one table per band (28, 30, 32 ... 46),
 * each with the same "US | Alpha Sizes" header, together forming a
 * single chart. Treating them as ten rival candidates meant the
 * matcher below could never resolve to exactly one, so it correctly
 * refused to guess and reported "none could be confidently matched",
 * and a fully configured retailer fell back to borrowed reference
 * data while its own chart sat parsed and discarded.
 *
 * Splitting one chart across several tables is a presentation choice,
 * not a Victoria's Secret quirk, so this is keyed on the label the
 * caller supplied rather than on anything site-specific: same label
 * means same chart, different labels still compete.
 */
function _mergeCandidatesSharingALabel(candidates) {
  const byLabel = new Map();
  candidates.forEach((candidate) => {
    const key = candidate.label || '';
    if (!byLabel.has(key)) byLabel.set(key, { label: candidate.label, rows: [] });
    byLabel.get(key).rows.push(...(candidate.rows || []));
  });
  return [...byLabel.values()];
}

/**
 * Picks the one matching sub-chart out of several (e.g. brand-line
 * tabs), never guessing. Fully generic — has no idea what a "line" is;
 * the caller supplies both the current signal and what counts as a
 * match, so this same function serves any future adapter.
 *
 * @param {Array<{label:string, rows:Array<[string,string]>}>} candidates
 * @param {string|null} currentLineSignal
 * @param {{[lineSignal:string]:string[]}|null} lineAliases
 * @returns {{matched:boolean, candidate:{label,rows}|null, note:string}}
 */
function selectMatchingSubChart(candidates, currentLineSignal, lineAliases) {
  const list = _mergeCandidatesSharingALabel(candidates || []);
  if (list.length === 0) return { matched: false, candidate: null, note: '' };
  if (list.length === 1) return { matched: true, candidate: list[0], note: '' };

  const aliases = (currentLineSignal && lineAliases && lineAliases[currentLineSignal]) || null;
  if (!aliases) {
    return {
      matched: false,
      candidate: null,
      note: "This page has multiple size charts, but this product's line couldn't be determined, so reference data was used instead.",
    };
  }

  const matches = list.filter((c) =>
    aliases.some((alias) => (c.label || '').toLowerCase().includes(alias.toLowerCase()))
  );
  if (matches.length !== 1) {
    return {
      matched: false,
      candidate: null,
      note: "This page has multiple size charts, but none could be confidently matched to this product, so reference data was used instead.",
    };
  }

  return { matched: true, candidate: matches[0], note: '' };
}

/**
 * @param {{jsonLdChartNode:{rows:Array<[string,string]>}|null, tier2Candidates:Array|null, tier3Candidates:Array|null}} raw
 * @param {string|null} currentLineSignal
 * @param {{[k:string]:string[]}|null} lineAliases
 * @returns {{tier:1|2|3|null, source:string, confidence:string, chart:object|null, note:string}}
 */
function extractSizeChart(raw, currentLineSignal, lineAliases) {
  const { jsonLdChartNode, tier2Candidates, tier3Candidates } = raw || {};

  // ITEM 5g: every band this page published that the ladder cannot name,
  // accumulated across whichever tiers were actually examined, so a chart the
  // extractor could not use does not simply vanish. See
  // parseBandCupRowsDetailed().
  const droppedBands = [];
  const noteDrops = (dropped) => {
    dropped.forEach((b) => { if (!droppedBands.includes(b)) droppedBands.push(b); });
  };

  if (jsonLdChartNode && jsonLdChartNode.rows) {
    const detailed = parseBandCupRowsDetailed(jsonLdChartNode.rows);
    noteDrops(detailed.droppedBands);
    if (detailed.chart) {
      return { tier: 1, source: 'Structured size chart data on this page', confidence: 'Good match', chart: detailed.chart, note: '' };
    }
  }

  const tiers = [
    { tierNum: 2, candidates: tier2Candidates, confidence: 'Good match', sourceLabel: 'Live size chart on this page' },
    { tierNum: 3, candidates: tier3Candidates, confidence: 'Likely fits', sourceLabel: 'Size chart found on this page (unverified selector)' },
  ];

  for (const { tierNum, candidates, confidence, sourceLabel } of tiers) {
    if (!candidates || !candidates.length) continue;

    const picked = selectMatchingSubChart(candidates, currentLineSignal, lineAliases);
    if (picked.matched) {
      const detailed = parseBandCupRowsDetailed(picked.candidate.rows);
      noteDrops(detailed.droppedBands);
      const chart = detailed.chart;
      if (chart) {
        const labelSuffix = picked.candidate.label ? ` (${picked.candidate.label})` : '';
        return { tier: tierNum, source: `${sourceLabel}${labelSuffix}`, confidence, chart, note: '' };
      }
      continue; // matched a sub-chart but it didn't parse into anything usable — fall through to the next tier
    }
    if (picked.note) {
      // Found something, but couldn't confidently pick which sub-chart
      // is right — never guess; fall back to static data with an
      // honest note explaining why.
      return { tier: null, source: '', confidence: 'Uncertain, check size chart', chart: null, note: picked.note };
    }
  }

  // No chart candidate was found on this page at all. Live-testing
  // against a real, unconfigured retailer (Old Navy) surfaced a real
  // risk here: for an alpha-sized style (e.g. bralette), the caller
  // falls back to a static reference table sourced from a DIFFERENT,
  // verified retailer (Victoria's Secret) — silently presenting that
  // as this product's own answer would be exactly the "never silently
  // blend" failure this tiered system exists to prevent. This note is
  // deliberately non-empty so that fallback is always disclosed; it's
  // only ever rendered for alpha-sized results in the first place
  // (popup.js gates chartSourceNote on adjusted.band == null), so a
  // normal band/cup product page — where no chart search even matters
  // — never sees new noise from this.
  // ITEM 5g: "no size chart was found" would be FALSE here if the only reason
  // nothing is usable is that every row this page published sits outside the
  // ladder. That is the worst form of the discard this item exists to fix —
  // the chart is real, the retailer does carry these bands, and the old copy
  // sent the reader to a generic reference table while reporting the page had
  // nothing. It is also the case the returned-chart key cannot cover, because
  // there is no chart object left to hang it on.
  if (droppedBands.length) {
    return {
      tier: null,
      source: '',
      confidence: 'Uncertain, check size chart',
      chart: null,
      droppedBands,
      note: `A size chart was found on this page, but every row in it is for a band this extension cannot size (${droppedBands.join(', ')}). This estimate uses a general reference table instead.`,
    };
  }

  return {
    tier: null,
    source: '',
    confidence: 'Uncertain, check size chart',
    chart: null,
    note: "No size chart was found on this page. This estimate uses a general reference table, not one verified for this specific retailer.",
  };
}

/**
 * This phase's Part 2 (source-evidence auditability): a single, plain-
 * language label for WHICH of this pipeline's real extraction paths
 * actually produced a given chart-based result — one of four
 * categories, in priority order matching styleAdjustment.js's own real
 * preference (a named adapter's own chart parser outranks everything
 * else when it exists and matched; see getAdjustedSize()'s
 * usesOwnSizingTable branch):
 *
 *   'adapter chart'    - a named retailer adapter's own real parser
 *                        (e.g. retailerAdapters/oldNavy.js's prose
 *                        parser) OR a site-adapter-configured selector
 *                        (siteAdapters.js, Tier 2) — both are
 *                        verified-for-this-site extraction, just via
 *                        two different mechanisms.
 *   'structured data'   - Tier 1: the page's own JSON-LD embedded a
 *                        chart directly.
 *   'generic heuristic'  - Tier 3: a generic, no-site-config-needed
 *                        heading/table-header pattern match — works on
 *                        any unconfigured domain, lower confidence.
 *   'static fallback'    - no live chart of any kind was found; the
 *                        static styleModifiers.json reference table
 *                        (or a plain style-independent cupShift
 *                        default) is what actually produced the result.
 *
 * Pure — takes the same sizeChart/listingChart shapes this module and
 * content.js already pass around, no new extraction logic.
 *
 * @param {{tier:1|2|3|null}|null} sizeChart - extractSizeChart()'s own return value
 * @param {Array|null} listingChart - a named adapter's readListingSizeChart() result
 * @returns {'structured data'|'adapter chart'|'generic heuristic'|'static fallback'}
 */
function deriveExtractionTierLabel(sizeChart, listingChart) {
  if (listingChart && listingChart.length) return 'adapter chart';
  if (sizeChart) {
    if (sizeChart.tier === 1) return 'structured data';
    if (sizeChart.tier === 2) return 'adapter chart';
    if (sizeChart.tier === 3) return 'generic heuristic';
  }
  return 'static fallback';
}

/**
 * One combined band/cup option, "34B".
 *
 * Phase 362: read by src/sizeLabelReader.js, so a space before the cup is only
 * a spelling. Kohl's and JCPenney print every option of their size <select>
 * "36 B", and none of them was read, so 49 of the benchmark's 187 listings had
 * no stock grid. Amazon's "(32) 32B" and "(36) C" are the same sizes as "32B"
 * and "36C". What is accepted is otherwise unchanged: one band on the ladder
 * (or below it, Phase 360) and one of this project's cup letters.
 *
 * @param {string} label
 * @returns {{band:number, cup:string}|null}
 */
function parseSizeToken(label) {
  const read = _sdeReadSizeLabel(label);
  if (!_sdeOneBandCup(read)) return null;
  const band = read.band;
  const cup = read.cup;
  if (!(_sdeValidBands.includes(band) || _sdeSubLadderBands.includes(band)) || !_sdeCupLetters.includes(cup)) return null;
  return { band, cup };
}

/**
 * A band-only option label ("32", "44") from a SPLIT selector.
 * Deliberately strict: a bare two-digit number is a weak signal on its
 * own, so selectSplitBandCupSelectorGrid() below only ever trusts it
 * alongside a matching cup-only cluster on the same page.
 */
function parseBandOnlyToken(label) {
  return _sdeTwoDigitNumber(label, (band) => _sdeValidBands.includes(band));
}

// Phase 362: a label that is two digits and nothing else, read by
// src/sizeLabelReader.js, when accept() takes its number.
function _sdeTwoDigitNumber(label, accept) {
  const read = _sdeReadSizeLabel(label);
  if (read.system !== 'number' || read.noise.length || !/^\d{2}$/.test(read.text)) return null;
  return accept(read.number) ? read.number : null;
}

/**
 * A cup-only option label from a SPLIT selector.
 *
 * Real captured ThirdLove labels, live 2026-09-09: "AA", "A", "A½",
 * "B", "B½", "C", "C½", "D", "D½", "E (DD)", "E½ (DD½)", "F (DDD)",
 * "G (DDDD)". Two things follow from that shape, and both are decided
 * by the retailer's own markup rather than by preference:
 *
 *   - When a parenthetical is present it holds the US letter this
 *     project works in ("E (DD)" is a US DD), so the parenthetical
 *     wins over the leading letter. Reading "E (DD)" as an E would
 *     silently mean a different cup.
 *   - Half sizes have no representation in this project's cup
 *     vocabulary at all. They are skipped rather than rounded, because
 *     rounding one would claim the retailer offers a size it doesn't.
 */
var _sdeCupSynonyms = {
  // This project's ladder runs ... D, DD, DDD, G, so the US four-D cup
  // is spelled G here. ThirdLove spells the same cup "G (DDDD)".
  DDDD: 'G',
  // Phase 283: and the five-D cup, which this ladder spells H. ThirdLove prints
  // "H (DDDDD)" on five of the six split cup rows Phase 242 read, and on both
  // read live again 2026-09-20. Until this phase it was dropped twice over --
  // by this bracket, which allowed at most four letters, and by
  // readSizeSelectorCandidates()'s length cut, which "H (DDDDD)" is one
  // character over -- so a listing selling 34H, 36H and 38H (the Smooth Lace
  // Wireless Minimizer does) offered this project no H at all.
  DDDDD: 'H',
};

//
// Phase 362: read by src/sizeLabelReader.js. The rules above are unchanged: a
// half cup is skipped, and the bracket wins. What changed is that the label
// must be a cup at all. The old bracket rule read the bracket of ANY label, so
// Simone Perele's "3 (M)", a number with its letter size, read as cup M.
// ThirdLove's "H (DDDDD)" (Phase 283) is still the longest spelling read.
function parseCupOnlyToken(label) {
  const trimmed = (label || '').trim();
  if (!trimmed || /½|1\/2/.test(trimmed)) return null;
  const name = _sdeCupNameOf(_sdeReadSizeLabel(trimmed));
  if (!name) return null;
  const candidate = _sdeCupSynonyms[name] || name;
  return _sdeCupLetters.includes(candidate) ? candidate : null;
}

// Phase 362: the one cup a cup-only label names, the bracket winning, or null.
// "M" and "L" are letter sizes and cup names; a split cup row reads them as
// cups, as it always has.
function _sdeCupNameOf(read) {
  if (!_sdeNothingBeside(read) || read.cupHalf || read.cupAlsoHalf) return null;
  if (read.system === 'letter') return read.letterIsCupName ? read.letter : null;
  if (read.system !== 'cup' || read.cupRange || read.labelSystem) return null;
  if (read.cupJoin === 'bracket') return read.cupAlso;
  return read.cupJoin ? null : read.cup;
}

/**
 * Whether a label is SHAPED like a cup option, independent of whether
 * this project can map it to a cup letter.
 *
 * These are different questions, and conflating them broke the first
 * version of this: ThirdLove's real cup row is 13 options, five of them
 * half sizes this project has no representation for. Judging the
 * cluster by how many labels mapped dropped it below the purity
 * threshold and discarded the entire selector, half sizes taking the
 * eight real cups down with them. A cluster is identified by its shape;
 * only the sizes that genuinely map are then reported as available.
 */
//
// Phase 203: the letters run A to O, CUP_LETTERS' own range since Phase 108.
// Until then this stopped at K, so a split cup row printing our L to O (a UK
// vocabulary renamed before this file sees it, or Elomi's US row) scored those
// options as not cup-shaped, and a row heavy in them fell under the purity
// threshold and gave no stock reading at all.
// Phase 283: the bracket allows five letters, matching parseCupOnlyToken()'s,
// so ThirdLove's "H (DDDDD)" is cup-shaped as well as readable.
// Phase 362: read by src/sizeLabelReader.js. Cup-shaped now means a cup name,
// not any four letters from A to O ("ML" is not a cup), and a half cup printed
// "C 1/2" or "C.5" is as cup-shaped as "C½". Still nothing past O (Phase 203):
// the reader reads a P, Q or R as a cup name, and this row test does not.
function looksLikeCupLabel(label) {
  const read = _sdeReadSizeLabel(label);
  if (!_sdeNothingBeside(read)) return false;
  if (read.system === 'letter') return read.letterIsCupName;
  return read.system === 'cup' && !read.cupRange && read.cupJoin !== 'slash' && !read.labelSystem
    && /^[A-O]{1,4}$/.test(read.cup) && (!read.cupAlso || /^[A-O]{1,5}$/.test(read.cupAlso));
}

/**
 * PHASE 355: a letter size followed by a bracketed range of cup letters,
 * "2XL (A-B)", "XS (D-E)". Nike's alpha/cup sizes print this way, and the
 * 2XL ones are nine characters, one over content.js's length cut, so a
 * listing selling 2XL (C-E) offered this project no 2XL at all. Only the
 * shape, the same kind of narrow exemption as looksLikeCupLabel() above: an
 * ordinary letter size, a space, and one cup range in brackets.
 *
 * @param {string} label
 * @returns {boolean}
 */
// Phase 362: read by src/sizeLabelReader.js, the same shape: a letter size and
// a bracketed range of cups.
function looksLikeCupGroupLabel(label) {
  const read = _sdeReadSizeLabel(label);
  return read.system === 'letter_cup' && !!read.cupRange && !!read.cupRange[1] && read.letterSpelling === 'abbreviation'
    && _sdeNothingBeside(read) && /\(/.test(read.text);
}

// Phase 203: L and M are also alpha sizes, so widening the letters made a row
// like "S M L" two-thirds cup-shaped. A real cup row has at least one option
// in A to K (every live row read so far starts at or below D), so a row with
// none is not taken for cups. Its score was 0 before the widening too.
function anchorsCupRow(cluster) {
  return cluster.some((item) => looksLikeCupLabel(item.label) && /^[A-K]/i.test((item.label || '').trim()));
}

/**
 * The split band x cup selector, as a Tier 3 generic capability.
 *
 * Live-verified this phase across four real retailers. Victoria's
 * Secret and Old Navy present ONE cluster of combined tokens ("36B",
 * "XS"), which selectSizeSelectorGrid()/selectAlphaSizeSelectorGrid()
 * above already read. ThirdLove and SKIMS instead present TWO clusters,
 * band and cup, and a combined-token reader returns null on both of
 * them. That, not any missing disabled-state detection, is why those
 * retailers reported no availability data: the sold-out marking was
 * being read correctly and then discarded along with the whole cluster.
 *
 * Deliberately reports NO availablePairs. A split selector states which
 * bands and which cups exist; it does not state which COMBINATIONS do.
 * sizeAvailability.js treats a missing pairs list as band-and-cup
 * independence, which is exactly the claim this markup supports and no
 * more. Inventing pairs here would assert combinations the page never
 * showed.
 *
 * The two clusters must both be present. A page with a lone row of bare
 * two-digit numbers is not evidence of a size selector, so the cup
 * cluster is what licenses reading the band cluster at all.
 *
 * @param {Array<Array<{label:string, disabled:boolean}>>} clusters
 * @returns {{availableBands:number[], availableCups:string[], splitSelector:true}|null}
 */
function selectSplitBandCupSelectorGrid(clusters, options) {
  const list = clusters || [];
  // Phase 297: on a host that has declared its split rows cannot state which
  // combinations exist (siteAdapters.js `stockPairsRequired`), a row where
  // EVERY option is marked is not a row saying the style is sold out in every
  // size — it is a two-axis control with nothing chosen yet.
  //
  // Read live 2026-09-20 on a throwaway profile, sampled to 11 seconds so a
  // half-finished page is ruled out: www.wearpepper.com's Signature Unlined
  // Demi Bra renders `30! 32! 34! 36! 38! 40! 42!` and `A! B! AA!`, every
  // option of both rows marked, with nothing checked and its button reading
  // "Add to cart". Its store list has 8 of those 18 sizes in stock. Pepper's
  // one-row alpha listing, on the same profile at the same moment, marks
  // exactly its three sold-out sizes: with one axis the same theme logic gives
  // the true answer, and with two it can only say "no combination is chosen".
  //
  // Taken at face value the marks empty the grid and it returns null, which is
  // how Pepper's band/cup listing still said nothing about stock even once its
  // labels were readable. So the marks are set aside and the rows are read for
  // the bands and cups they list, which is all this reader ever claims to
  // read: `availablePairs` stays null exactly as it does below, so the pairs
  // come from the host's own list or are refused.
  //
  // Gated on the declaration ON PURPOSE, and that gate is what makes it safe:
  // a `stockPairsRequired` host never claims a pair off these two rows, so the
  // only two outcomes are the list's real pairs or no stock claim at all.
  // Without the gate this would be a cross product presented as availability,
  // which is the Phase 258 defect this project has refused three times.
  const marksStateNothing = !!(options && options.marksStateNothing);
  // Phase 366, Part 6: on a host whose marks name a pair (siteAdapters.js
  // `splitMarksNameThePair`, Target), a marked chip is sold out only together
  // with the chip selected in the other row: "Cup Size, DDD  - Out of Stock"
  // with band 34 selected is 34DDD, and 32DDD is still read as the rows say.
  // A chip in the band row that prints a whole size ("40G") is that pair, not a
  // band, and is kept out of the band row's shape test. Each such pair marked
  // sold out is listed in `soldOutPairs`, which findAvailableSize() never
  // offers. With nothing selected in the other row a marked chip is dropped,
  // exactly as on every other host.
  const marksNameThePair = !!(options && options.marksNameThePair);
  const wholeSize = (label) => (marksNameThePair ? parseSizeToken(label) : null);
  // Purity is measured on SHAPE (does this look like a row of bands or
  // of cups), never on how many labels this project happens to be able
  // to map. See looksLikeCupLabel() for the real case that distinction
  // exists for.
  const purity = (cluster, looksRight) => {
    const counted = cluster.filter((item) => !wholeSize(item.label));
    const shaped = counted.filter((item) => looksRight(item.label)).length;
    return counted.length >= 2 && shaped >= 2 && shaped >= counted.length * 0.6 ? shaped : 0;
  };
  // Phase 362: two digits, read by src/sizeLabelReader.js.
  const looksLikeBandLabel = (label) => _sdeTwoDigitNumber(label, () => true) != null;

  let bandCluster = null;
  let cupCluster = null;
  let bestBand = 0;
  let bestCup = 0;
  list.forEach((cluster) => {
    if (!cluster || cluster.length < 2) return;
    const bandScore = purity(cluster, looksLikeBandLabel);
    const cupScore = anchorsCupRow(cluster) ? purity(cluster, looksLikeCupLabel) : 0;
    // A cluster is one or the other, never both: whichever reading
    // explains more of it wins, so a row of cup letters can't also be
    // counted as bands.
    if (bandScore > cupScore && bandScore > bestBand) { bestBand = bandScore; bandCluster = cluster; }
    else if (cupScore > bandScore && cupScore > bestCup) { bestCup = cupScore; cupCluster = cluster; }
  });

  // Phase 470: rows of one picked size type can draw a single band (Nordstrom's Lift Up with Plus
  // picked: band 40, cups A, AA, B). Only where the caller says a type is picked.
  if (!bandCluster && options && options.oneBandRow === true) {
    bandCluster = list.find((cluster) => cluster && cluster.length === 1 && looksLikeBandLabel(cluster[0].label)) || null;
  }

  if (!bandCluster || !cupCluster) return null;

  // Phase 297: only when the declaration is in place AND both rows are marked
  // right through, so a row with a real mix of marks is read exactly as before.
  // Phase 389: one bra, one card. Or either row marked right through: with a
  // band selected whose every cup is sold out, the cup row is marked through
  // for that selection only, and read as marked it emptied the grid, so the
  // store's own list of pairs was never applied and the card said nothing of
  // stock for that one selection. On such a host the rows only list the bands
  // and cups; the list decides stock, or nothing is claimed.
  const aRowMarkedThrough = bandCluster.every((item) => item.disabled) || cupCluster.every((item) => item.disabled);
  const marksSetAside = marksStateNothing && aRowMarkedThrough;

  // Phase 366, Part 6: the chip selected in each row, where exactly one is.
  const onlySelected = (cluster, parse) => {
    const picked = cluster.filter((item) => item.selected === true && !wholeSize(item.label)).map((item) => parse(item.label)).filter((v) => v != null);
    return picked.length === 1 ? picked[0] : null;
  };
  const selectedBand = marksNameThePair ? onlySelected(bandCluster, parseBandOnlyToken) : null;
  const selectedCup = marksNameThePair ? onlySelected(cupCluster, parseCupOnlyToken) : null;
  const soldOutPairs = [];
  const markPair = (band, cup) => { if (band != null && cup && !soldOutPairs.includes(`${band}${cup}`)) soldOutPairs.push(`${band}${cup}`); };
  // Phase 367, Part 4: each chip's own item and its mark, where the page links
  // one (content.js `itemId`, Target only), read before any mark is set aside.
  // Which pair an item is, is the page's variation tree's to say
  // (src/shopifyVariantFeed.js pairsFromVariationTree()).
  const chipItems = [];
  // Phase 381 (K33): a chip whose stock the page's own answer has not given yet
  // (content.js readSizeSelectorCandidates(), `stockUnread`) says so here too.
  const noteChip = (item, row) => { if (marksNameThePair && item && item.itemId) chipItems.push({ itemId: String(item.itemId), disabled: !!item.disabled, row, ...(item.stockUnread ? { stockUnread: true } : {}) }); };

  const availableBands = [];
  bandCluster.forEach((item) => {
    noteChip(item, 'band');
    const whole = wholeSize(item.label);
    if (whole) {
      if (item.disabled) markPair(whole.band, whole.cup);
      return;
    }
    if (item.disabled && !marksSetAside) {
      if (selectedCup) markPair(parseBandOnlyToken(item.label), selectedCup);
      else return; // sold out, exactly as the combined reader treats it
    }
    const band = parseBandOnlyToken(item.label);
    if (band != null && !availableBands.includes(band)) availableBands.push(band);
  });

  const availableCups = [];
  const cupPositions = [];
  cupCluster.forEach((item) => {
    noteChip(item, 'cup');
    const read = item.unreadCup ? null : parseCupOnlyToken(item.label);
    const printed = read ? null : _sdeUnreadSplitCup(item.label);
    if (read || printed) cupPositions.push({ cup: read, printed, inStock: marksSetAside || _sdePageSaysInStock(item) });
    if (item.disabled && !marksSetAside) {
      if (selectedBand != null && read) markPair(selectedBand, read);
      else return;
    }
    const cup = read;
    if (cup && !availableCups.includes(cup)) availableCups.push(cup);
  });

  if (!availableBands.length || !availableCups.length) return null;
  const grid = { availableBands, availableCups, splitSelector: true };
  // Phase 380, Stage 4 (Dan's Target bug, SE6990 at 32"/38"): every band the
  // band row prints, sold out or not, whole sizes' bands included. The row
  // lists the listing's bands whatever cup is selected (Target's Black SE6990
  // row shows 34 with DD selected, 34DD not made), so a band missing from it is
  // not made here, even where which pairs exist is unknown. And, where the page
  // shows which band is selected, the cup row as that band's own cups: Target's
  // cup row is rewritten to the selected band's cups (36: B to DD; 34: A to D).
  const offeredBands = [];
  bandCluster.forEach((item) => {
    const whole = wholeSize(item.label);
    const band = whole ? whole.band : parseBandOnlyToken(item.label);
    if (band != null && !offeredBands.includes(band)) offeredBands.push(band);
  });
  grid.offeredBands = offeredBands;
  // Phase 436 (Dan's brief, item 1): every cup the cup row prints, sold out or
  // not, in this project's letters. La Senza's row ends at DDD and a 32G body
  // was shown 32G; the engine (sizeAvailability.js rowsLeaveOut()) reads a cup
  // missing from it as not made, except on a host whose cup row is rewritten
  // to the selected band's cups (siteAdapters.js `cupRowFollowsBand`), where
  // only cupRowCups below speaks for her band.
  grid.offeredCups = cupCluster.map((item) => (item.unreadCup ? null : parseCupOnlyToken(item.label))).filter((cup, i, all) => cup && all.indexOf(cup) === i);
  // And whether the row prints a cup letter this project could not read, sold
  // out or not: such a letter may be hers (Phase 353), so the row is then not
  // read as leaving her out, except below its smallest letter read.
  if (cupPositions.some((position) => position.printed)) grid.offeredCupsUnread = true;
  if (selectedBand != null) {
    grid.cupRowBand = selectedBand;
    grid.cupRowCups = cupCluster.map((item) => (item.unreadCup ? null : parseCupOnlyToken(item.label))).filter((cup, i, all) => cup && all.indexOf(cup) === i);
  }
  // Phase 463: and the cup selected, whose pairs the band row's marks then name
  // (sizeAvailability.js sistersOnRows() names only a stated sister then).
  if (selectedCup) grid.bandRowCup = selectedCup;
  // Phase 353: the printed cup row, when an in-stock cup in it did not read.
  const cupRow = _sdeCupRow(cupPositions);
  if (cupRow) grid.cupRow = cupRow;
  // Recorded rather than inferred: a diagnostic reading this grid can tell a
  // row that marked nothing from one whose marks were set aside.
  if (marksSetAside) grid.marksSetAside = true;
  // Phase 366, Part 6: a plain array, for Chrome messaging (Phase 238).
  if (soldOutPairs.length) grid.soldOutPairs = soldOutPairs;
  // Phase 436 (Dan's brief, item 2): where a chip's mark names the pair with the
  // chip selected in the other row, an unmarked chip names one in stock: with
  // band 34 selected, an unmarked cup D is 34D in stock (Macy's tiles, Phase 380
  // Stage 4 item 3). Only these combinations' stock is stated by the rows; the
  // engine claims no other (decideAnswer.js, sizeAvailability.js splitRowsWithoutPairs()).
  // Phase 450 (Dan's brief, item 3): on a host whose cup row is rewritten to the
  // selected band's cups (`cupRowFollowsBand`, Target), only that band's chips
  // state a pair: a band chip's link may name another cup than the one selected
  // (Target's "34" with DD selected links to a 34 it makes, 34DD unmade on the
  // SE6990, and read as 34DD the card said "34DD, This size is in stock"). And
  // where an unmarked chip doesn't say "in stock" at all (a partner's listing
  // whose own stock answer hasn't arrived, Phase 381's K33: Target Plus sellers
  // leave a size they can't ship unmarked), no pair is stated.
  // Phase 463: not on a host that declares its rows state no combination
  // (`stockPairsRequired`, `marksStateNothing`: Huit, whose cup marks follow the
  // selected band but whose open chips were never checked against its stock):
  // there a mark only takes the selected pair out, and the stock comes from the
  // store's own list, or none is claimed.
  const rowsFollowBand = !!(options && options.cupRowFollowsBand);
  const unmarkedStatesNothing = !!(options && options.unmarkedStatesNothing);
  if (marksNameThePair && !marksStateNothing && !unmarkedStatesNothing) {
    const stated = [];
    if (selectedBand != null) availableCups.forEach((cup) => stated.push(`${selectedBand}${cup}`));
    if (selectedCup && !rowsFollowBand) availableBands.forEach((band) => { if (!stated.includes(`${band}${selectedCup}`)) stated.push(`${band}${selectedCup}`); });
    const inStock = stated.filter((pair) => !soldOutPairs.includes(pair));
    if (inStock.length) grid.statedInStockPairs = inStock;
  }
  if (chipItems.length) grid.chipItems = chipItems;
  // Phase 437 (the live sweep): a band row printing European band numbers
  // (content.js renames them to the US bands they are, keeping what each
  // printed), each size as the page prints it, its band and its cup as the two
  // rows print them: Naturana's "Size: 75 80 85 90" and "Cup: A B C D E" make
  // 34DD the page's 75E (read live 2026-10-17 on its Understatement Plunge and
  // Minimizer Soft bras, where the card showed "34E", a band the page prints
  // nowhere). Every combination of the two rows, sold out or not: these are
  // spellings, never stock, which the rows don't state.
  if (bandCluster.some((item) => item && item.europeanBand)) {
    const printedOf = (item) => _sdeTidyPrinted(String(typeof item.printed === 'string' ? item.printed : item.label).replace(_sdeStockNoteRe, '').replace(/\s+/g, ' ').trim());
    const bandsPrinted = new Map();
    bandCluster.forEach((item) => {
      const band = parseBandOnlyToken(item.label);
      if (band != null && item.europeanBand && !bandsPrinted.has(band)) bandsPrinted.set(band, printedOf(item));
    });
    const cupsPrinted = new Map();
    cupCluster.forEach((item) => {
      const cup = item.unreadCup ? null : parseCupOnlyToken(item.label);
      if (cup && !cupsPrinted.has(cup)) cupsPrinted.set(cup, printedOf(item));
    });
    const printedLabels = {};
    bandsPrinted.forEach((band, ours) => cupsPrinted.forEach((cup, oursCup) => {
      if (/^\d{2,3}$/.test(band) && /^[A-Z]{1,4}$/i.test(cup)) printedLabels[`${ours}${oursCup}`] = `${band}${cup.toUpperCase()}`;
    }));
    if (Object.keys(printedLabels).length) grid.printedLabels = printedLabels;
  }
  return grid;
}

/**
 * PHASE 353: the page's own cup row, in the order the page prints it, kept
 * only when an option the page offers IN STOCK could not be read.
 *
 * A letter this project cannot read used to vanish from the grid the same way
 * a sold-out size does, so a shopper whose size may be that letter was told
 * her size "isn't available here" and pointed at a readable one. Phase 350
 * found it live on Brooks: cups B C D DD E F printed, B C D DD read, and a
 * 32G shopper sent to 32DD with Brooks's F, possibly her size, in stock.
 *
 * Each position is one cup the row prints: `ours` for a cup that read, or
 * `printed` for one that did not (a letter off this ladder, a joined "DD/E"
 * no declaration reads, or a letter the brand's own vocabulary lists as
 * unread, Phase 187). `inStock` is the page's own mark, before any refusal
 * set it: the renaming layer in content.js marks a refused option disabled and
 * records what the page said in `printedDisabled`. Half cups are left out. They sit
 * between two letters this ladder already reads, so they never hide a size
 * the calculation could have produced.
 *
 * Nothing here decides what the unread letters mean, and the page's order is
 * kept only as the page printed it: it is not evidence of which cup a letter
 * names (Brooks prints DD after F). src/sizeAvailability.js decides whether one
 * may be the shopper's size.
 *
 * @param {Array<{cup:string|null, printed:string|null, inStock:boolean}>} positions - one per option, in page order
 * @returns {Array<{ours?:string, printed?:string, inStock:boolean}>|null}
 */
function _sdeCupRow(positions) {
  const row = [];
  const at = new Map();
  for (const p of positions) {
    const key = p.cup ? `ours:${p.cup}` : `printed:${p.printed}`;
    if (!at.has(key)) {
      at.set(key, row.length);
      row.push(p.cup ? { ours: p.cup, inStock: false } : { printed: p.printed, inStock: false });
    }
    if (p.inStock) row[at.get(key)].inStock = true;
  }
  return row.some((entry) => entry.printed && entry.inStock) ? row : null;
}

// PHASE 353: whether an option the reader did not read was offered in stock by
// the page. A refused option carries the page's own mark in printedDisabled.
function _sdePageSaysInStock(item) {
  return item.unreadCup ? item.printedDisabled === false : !item.disabled;
}

// PHASE 353: the cup part of an unread combined option ("34E" -> "E"), or null
// for a label that is not a band and a cup at all, or is a half cup.
// Phase 362: read by src/sizeLabelReader.js; the cup must be a cup name.
function _sdeUnreadCombinedCup(label) {
  const read = _sdeReadSizeLabel(label);
  if (read.system !== 'band_cup' || !read.cup || read.cupFirst || read.cupHalf || read.cupAlsoHalf || read.cupRange
    || read.alsoSize || read.labelSystem || read.cupJoin === 'bracket' || !_sdeOnlySpelling(read)) return null;
  if (!_sdeValidBands.includes(read.band) || read.cup.length > 4 || (read.cupAlso && read.cupAlso.length > 5)) return null;
  return read.cupJoin === 'slash' ? `${read.cup}/${read.cupAlso}` : read.cup;
}

// PHASE 353: the cup part of an unread split-row option, or null for a half
// cup or a label not shaped like a cup.
// Phase 362: read by src/sizeLabelReader.js; two letter sizes ("S/M") are not
// a cup.
function _sdeUnreadSplitCup(label) {
  const trimmed = (label || '').trim();
  if (/½|1\/2/.test(trimmed)) return null;
  const read = _sdeReadSizeLabel(trimmed);
  if (!_sdeNothingBeside(read) || read.cupHalf || read.cupAlsoHalf) return null;
  // Two cup names joined by a slash (up to four letters, then five), any
  // letters; otherwise only what looksLikeCupLabel() calls a cup.
  if (read.system === 'cup' && read.cupJoin === 'slash' && !read.labelSystem) {
    return read.cup.length <= 4 && read.cupAlso.length <= 5 ? `${read.cup}/${read.cupAlso}` : null;
  }
  if (!looksLikeCupLabel(trimmed)) return null;
  if (read.system === 'letter') return read.letter;
  if (read.cupJoin === 'bracket') return `${read.cup}(${read.cupAlso})`;
  return read.cup;
}

/**
 * Fix 1 (this phase's priority): the live, purchasable size-selector
 * UI on a product page — "which of these can I actually add to bag
 * right now" — is structurally different from a size CHART (an
 * educational reference table, Tier 1/2/3's target above). It's also
 * a far more universal signal: retailers need SOME consistent
 * machine-readable way to mark a size unselectable so their own
 * checkout can't process an out-of-stock order, which makes this a
 * better candidate for a no-adapter-needed generic extractor than a
 * chart ever was.
 *
 * content.js harvests every visible cluster of same-parent clickable
 * elements (buttons/list items/labels) as raw {label, disabled} pairs
 * — zero DOM-side judgment about which cluster is "the" size selector.
 * This function does that judgment, entirely from plain data: the
 * cluster where a real majority of items parse as recognizable
 * band+cup tokens (e.g. "32C") wins; a cluster of unrelated controls
 * (color swatches, quantity steppers, pagination) has zero or few such
 * tokens and is correctly ignored. Returns null when no cluster
 * qualifies, rather than guessing.
 *
 * @param {Array<Array<{label:string, disabled:boolean}>>} clusters
 * @returns {{availableBands:number[], availableCups:string[], availablePairs:string[]}|null}
 */
/**
 * Phase 366, Part 7: the text each option of the chosen row prints, keyed by
 * the size it reads as (this project's band/cup, or the letter the letter
 * reader gives), for popup.js to print the store's own label as the big
 * number: Nordstrom's "Small++" where ThirdLove's data spells it SM++,
 * Nordstrom's "34 B" for 34B. `printed` is the option's own text, set by
 * content.js before any letter renaming, trimmed of a stock note ("32A - Only
 * one left"). A size two options print differently has no one label, and is
 * left out, UNLESS exactly one of those labels is on an option in stock
 * (Phase 370): that is the one to click. Marie Jo's Amazon listings print one
 * size twice in two letter systems, "30DD" sold out beside "30E" in stock, both
 * read as this project's 30DD by the brand's own declared letters; the big
 * number was Measured's "30DD", the sold-out button. Null when nothing is left.
 *
 * @param {Array<{printed?:string, label:string, disabled?:boolean}>} items
 * @param {(item:object) => (string|null)} keyOf
 * @returns {Object<string,string>|null}
 */
function _sdePrintedLabels(items, keyOf) {
  const seen = new Map();
  (items || []).forEach((item) => {
    if (!item || typeof item.printed !== 'string') return;
    const key = keyOf(item);
    // Phase 383 (Dan's decision): tidied for display ("(36) 36D" as 36D, "34 DD"
    // as 34DD, "34e" as 34E; src/sizeLabelReader.js tidyPrintedSizeLabel()). The
    // stock step never reads this map: it reads the raw labels.
    const text = _sdeTidyPrinted(item.printed.replace(_sdeStockNoteRe, '').replace(/\s+/g, ' ').trim());
    if (!key || !text) return;
    if (!seen.has(key)) seen.set(key, { texts: new Set(), inStock: new Set() });
    seen.get(key).texts.add(text);
    if (item.disabled !== true) seen.get(key).inStock.add(text);
  });
  const out = {};
  seen.forEach(({ texts, inStock }, key) => {
    if (texts.size === 1) out[key] = [...texts][0];
    else if (inStock.size === 1) out[key] = [...inStock][0];
  });
  return Object.keys(out).length ? out : null;
}

function selectSizeSelectorGrid(clusters, options) {
  let best = null;
  let bestTokenCount = 0;

  for (const cluster of clusters || []) {
    if (!cluster || cluster.length < 2) continue;
    const tokenCount = cluster.filter((item) => parseSizeToken(item.label)).length;
    // A real size selector's items are OVERWHELMINGLY size tokens, not
    // just "contains a couple by coincidence" — require both an
    // absolute minimum and a real majority of the cluster, so a large,
    // mostly-unrelated cluster with one or two accidental matches
    // doesn't qualify.
    if (tokenCount < 2 || tokenCount < cluster.length * 0.6) continue;
    if (tokenCount > bestTokenCount) {
      bestTokenCount = tokenCount;
      best = cluster;
    }
  }

  if (!best) return null;

  const bands = new Set();
  const cups = new Set();
  const pairs = new Set();
  const offeredPairs = new Set();
  const cupPositions = [];
  for (const item of best) {
    // Phase 427: a label its brand declares its own mislabel (Livy's "34B"
    // among its French sizes, content.js europeanStray) is no cup and no pair.
    if (item.europeanStray) continue;
    const read = item.unreadCup ? null : parseSizeToken(item.label);
    const printed = read ? null : _sdeUnreadCombinedCup(item.label);
    if (read || printed) cupPositions.push({ cup: read ? read.cup : null, printed, inStock: _sdePageSaysInStock(item) });
    if (read) offeredPairs.add(`${read.band}${read.cup}`);
    if (item.disabled) continue; // sold out / unavailable — not a real option
    const parsed = read;
    if (!parsed) continue;
    bands.add(parsed.band);
    cups.add(parsed.cup);
    pairs.add(`${parsed.band}${parsed.cup}`);
  }

  // Phase 414: where the options are the retailer's own product data (content.js
  // allSoldOutIsAList), every readable size sold out is a list with nothing in
  // stock, not no list; but not where an option whose letters didn't read is in
  // stock (Honeylove's "38 F/G" at Nordstrom), which would make "every size sold
  // out" untrue.
  const unreadInStock = cupPositions.some((p) => p.printed && p.inStock);
  const allSoldOut = (bands.size === 0 || cups.size === 0) && offeredPairs.size > 0 && !unreadInStock && !!(options && options.allSoldOutIsAList);
  if ((bands.size === 0 || cups.size === 0) && !allSoldOut) return null;
  // Phase 238: an array, never the Set it is collected in. This grid is
  // sent to the popup through Chrome's extension messaging, which
  // serializes as JSON, and a Set arrives there as {}: every pair was lost,
  // sizeAvailability.js fell back to treating band and cup as independent,
  // and a sold-out 34B on Old Navy's Lace Balconette Bra read "This size is
  // in stock" because 34 and B were each in stock somewhere else.
  const grid = { availableBands: [...bands], availableCups: [...cups], availablePairs: [...pairs] };
  // Phase 353: the printed cup row, when an in-stock option in it did not read.
  const cupRow = _sdeCupRow(cupPositions);
  if (cupRow) grid.cupRow = cupRow;
  // Phase 366, Part 7: each option's own text, by the pair it reads as.
  const printedLabels = _sdePrintedLabels(best, (item) => {
    const read = item.unreadCup ? null : parseSizeToken(item.label);
    return read ? `${read.band}${read.cup}` : null;
  });
  if (printedLabels) grid.printedLabels = printedLabels;
  // Phase 380, Stage 4 (Dan's Target bug, the promise ownSizeOffered): every
  // pair the row prints, sold out or not, so a size it doesn't print is known
  // not to be made here (decideAnswer.js gridSaysNotMade()).
  // Phase 427: not where a label is the store's own mislabel, which may be any
  // size: those are handed over as printed, with their stock
  // (sizeAvailability.js findAvailableSize(), unreadAreSizes).
  const strays = best.filter((item) => item && item.europeanStray);
  if (strays.length) {
    grid.unreadSizeLabels = strays.map((item) => ({ printed: item.label, inStock: _sdePageSaysInStock(item) }));
    grid.readPairs = [...offeredPairs];
  } else grid.offeredPairs = [...offeredPairs];
  // Phase 414 (Phase 409's fix 7): the pairs read from an option made for two
  // cups ("36 B/C", each option content.js read as each of its cups carries cupRangeFrom), as
  // printed, which the popup's engine rates Strong Match at most.
  const combined = {};
  for (const item of best) {
    const read = (item && item.cupRangeFrom && !item.unreadCup) ? parseSizeToken(item.label) : null;
    if (read) combined[`${read.band}${read.cup}`] = item.cupRangeFrom;
  }
  if (Object.keys(combined).length) grid.combinedCupPairs = combined;
  return grid;
}

// Real, live-verified alpha size tokens (Old Navy's own live selector,
// 2026-09-08: XS/S/M/L/XL/XXL/2X on the same product this project's
// bralette chart data comes from). Recognizes the standard S/M/L
// family plus the plus-size "NX" extension (0X-9X) — this is a
// RECOGNITION set only (is this token a real size at all), not an
// ordering; src/alphaSizeAvailability.js owns the separate question of
// which of these are orderable relative to each other.
var _sdeAlphaSizeRe = /^(XXS|XS|S|M|L|XL|XXL|XXXL|[0-9]X)$/;

// Phase 362: a letter from that family, as src/sizeLabelReader.js reads it:
// abbreviated, with no modifier and nothing around it.
function _sdeFamilyLetter(label) {
  const read = _sdeReadSizeLabel(label);
  return read.system === 'letter' && read.letterSpelling === 'abbreviation' && !read.letterModifier
    && _sdeNothingBeside(read) && _sdeAlphaSizeRe.test(read.letter) ? read.letter : null;
}

// PHASE 248: the same letter sizes spelled out. Read live on 2026-09-19:
// eleven of fourteen Amazon bra listings print their selector this way
// (CINOON's Jelly Bra: "Small", "Medium", "Large", "X-Large", "XX-Large",
// "3X-Large"), and so do Felina and Pima on Target, in lower case. The
// abbreviation-only pattern above read none of them, so a listing sold only in
// letters had no alpha grid and was never routed as letter-sized.
//
// Each word is the plain English name of the letter it abbreviates, which is
// why this is a general table and not brand data. Phase 35 and 42 keep a
// retailer's own coinages (ThirdLove's "SM", Blush's "S+") behind verified
// brand data because nothing says what they mean; "Small" says what it means.
// The same line is drawn here: EBY's "Small Plus" and "2X-Large Plus" are its
// own sizes, and nothing below reads them.
//
// "3X-Large" is XXXL, the family's third X, not the "3X" plus-size line.
// Amazon's ladder runs X-Large, XX-Large, 3X-Large with no XXX-Large beside it
// on any of the eight listings that print it, and Hanes Just My Size sells
// "3X-Large" and "3X" as separate options on one selector (as it does 4X-Large
// and 4X, 5X-Large and 5X), so reading one as the other would merge two sizes.
// src/alphaSizeAvailability.js already keeps the NX line apart from S/M/L.
//
// "2X-Large" and "4X-Large" upward have no token in the family. They become
// "2XL", "4XL" and so on: a letter size (src/styleClassifier.js's letter-size
// test reads that form), recognized as a real option, and never mapped, the
// way Phase 35 treats ThirdLove's + sizes. 2X-Large was not seen alone on any
// listing, only as EBY's "2X-Large Plus" beside "XX-Large Plus", so it is not
// assumed to be XXL.
//
// Hyphen, space or nothing between the parts; any case. Nothing else is read:
// not "One Size", not "Plus", not a parenthesised range.
//
// Phase 362: the table itself moved to src/sizeLabelReader.js
// (_slrWordToLetter), unchanged, where every spelled-out label is read.

/**
 * PHASE 248: a spelled-out letter size in its short form.
 *
 * @param {string} label
 * @returns {string|null} "S", "XXXL", "4XL" and so on, or null for anything
 *   that is not one of the words above
 */
//
// Phase 362: the words are read by src/sizeLabelReader.js, from the same table.
// Only the words above are answered here: the reader also reads "2 X Small" as
// 2XS, which is not one of them.
function normalizeFullWordSizeLabel(label) {
  const read = _sdeReadSizeLabel(label);
  if (read.system !== 'letter' || read.letterSpelling !== 'word' || read.letterModifier || !_sdeNothingBeside(read)) return null;
  return /^(XXS|XS|S|M|L|XL|XXL|XXXL|[2-9]XL)$/.test(read.letter) ? read.letter : null;
}

/**
 * @param {string} label
 * @returns {string|null} the normalized (uppercased) alpha token, or null
 */
// PHASE 364, Part 3: a brand's own + and ++ sizes, spelled out by a retailer.
// Nordstrom prints ThirdLove's Precise Sizes "Small+", "Medium +" and
// "X-Large ++" (the benchmark's nordstrom-9161959) where ThirdLove prints
// "SM+", "MD+" and "XL++". The reader gives the letter and its modifier; the
// brand's own spelling is the letter as the brand writes it (its canonical
// table read backwards: S is its SM) with the modifier. Only a label in the
// given list, which is the brand's own data, is ever returned.
function _sdeBrandSpelling(trimmed, aliases, list) {
  if (!Array.isArray(list) || !list.length) return null;
  const read = _sdeReadSizeLabel(trimmed);
  if (read.system !== 'letter' || !read.letterModifier || !_sdeNothingBeside(read)) return null;
  const own = new Set(list.map((entry) => String(entry).trim().toUpperCase()));
  const backwards = {};
  Object.keys((aliases && aliases.canonical) || {}).forEach((spelled) => { backwards[aliases.canonical[spelled]] = spelled; });
  const bases = [read.letter, backwards[read.letter]].filter(Boolean);
  const hit = bases.map((base) => `${base}${read.letterModifier}`).find((spelled) => own.has(spelled));
  return hit || null;
}

// PHASE 364, Part 3: a letter option that lists the band/cup sizes it is made
// for, "L (32DD, 34D, 36C)", Honeylove's "XS (30A-E, 32A-C)" and True & Co's
// "(X-Small) 30-32DD/DDD" on Amazon. It is the listing's own chart, one option
// at a time, and it is its own size: True & Co sells "X-Small" AND "(X-Small)
// 30-32DD/DDD", two garments. So its token is the label itself (spacing
// tidied, upper case), never the bare letter, and selectAlphaSizeSelectorGrid()
// keeps the list beside it. Null for anything else.
function listedSizesOfLabel(label) {
  const read = _sdeReadSizeLabel(label);
  if (read.system !== 'letter' || read.noise.length || !read.also || read.also.system !== 'band_cup_list') return null;
  if (!Array.isArray(read.also.sizes) || !read.also.sizes.length) return null;
  return { token: read.text.replace(/\s+/g, ' ').trim(), letter: `${read.letter}${read.letterModifier || ''}`, sizes: read.also.sizes };
}

// PHASE 371, Part 2.3: two adjacent letter sizes sold as one option, however
// the page spells and joins them: Duufin's "Small-Medium" and "Large-X-Large"
// on Amazon, "S-M", "S/M". Its token is the pair in abbreviations, "S/M" and
// "L/XL", the shape src/alphaSizeAvailability.js pairedLabelHolding() already
// reads as holding both letters (Phase 332, Bluebella's "XS/S"), so a listing
// sold only in pairs is a letter listing, and a chart row "S/M" names that
// option (Phase 369). Two letters that are not neighbours ("S/L") and three
// ("S-M-L") are not one size here, and stay unread. Null for anything else.
var _sdePairOrder = _sdeK.ALPHA_SIZE_ORDER;
var _sdePairAliases = { '2XS': 'XXS', '2XL': 'XXL', '3XL': 'XXXL' };
function letterPairToken(label) {
  const read = _sdeReadSizeLabel(String(label || '').trim());
  if (read.system !== 'letter_pair' || !Array.isArray(read.letters) || read.letters.length !== 2 || !_sdeNothingBeside(read)) return null;
  const [low, high] = read.letters.map((l) => _sdePairAliases[l] || l);
  const at = _sdePairOrder.indexOf(low);
  return at !== -1 && _sdePairOrder.indexOf(high) === at + 1 ? `${low}/${high}` : null;
}

// PHASE 426: a letter size with the dress sizes it is cut for in brackets, Alo
// Yoga's "XS (2-4)", "XXS (00-0)", "L (12-14)" (read live 2026-10-12), "M (6
// US)", "L (12 UK)". The bracket says which dress size the letter is, never a
// band or a cup, so the option is the letter: Alo's own letter chart (wired in
// Phase 424) answers on its own pages. Only an abbreviated family letter with no
// modifier, beside a number or a range of numbers and nothing else.
function _sdeLetterBesideDressSize(label) {
  const read = _sdeReadSizeLabel(label);
  if (read.system !== 'letter' || read.letterSpelling !== 'abbreviation' || read.letterModifier || read.noise.length) return null;
  const also = read.also;
  if (!also || also.system !== 'number' || !Array.isArray(also.numbers) || !also.numbers.length) return null;
  if (also.numbers.length === 2 && also.numbers[1] < also.numbers[0]) return null;
  return _sdeAlphaSizeRe.test(read.letter) ? read.letter : null;
}

/**
 * PHASE 426: a letter option with the dress size it is cut for, read as its
 * letter (_sdeLetterBesideDressSize()), for the harvest's length cut too.
 *
 * @param {string} label
 * @returns {string|null}
 */
function letterBesideDressSize(label) {
  return _sdeLetterBesideDressSize(String(label || '').trim().toUpperCase());
}

function parseAlphaSizeToken(label, aliases) {
  const trimmed = (label || '').trim().toUpperCase();
  const family = _sdeFamilyLetter(trimmed);
  if (family) return family;
  const dressSized = _sdeLetterBesideDressSize(trimmed);
  if (dressSized) return dressSized;
  const pair = letterPairToken(trimmed);
  if (pair) return pair;
  const listed = listedSizesOfLabel(trimmed);
  if (listed) return listed.token;
  // Phase 35: a retailer's own vocabulary, resolved through verified
  // brand data rather than pattern-matched. ThirdLove's live selector
  // offers SM/MD/LG, which are its own labels for S/M/L. See
  // brands.json's size_label_aliases for how each mapping was
  // confirmed, and for the labels deliberately left unmapped.
  const canonical = aliases && aliases.canonical && aliases.canonical[trimmed];
  if (canonical) return canonical;

  // Phase 42: a size that IS its own canonical form.
  //
  // Blush sells S+ and M+ as real, separately stocked variants, and since
  // Phase 40 this project can resolve a shopper's size TO one of them from
  // Blush's own published chart. But every label here had to reduce to a
  // token in the standard S/M/L family, so S+ parsed as null and was dropped
  // from the available-sizes list. The consequence was not a missing size, it
  // was a false statement: a correctly resolved S+ came back "This retailer
  // doesn't carry your calculated size" on the very page selling it, with the
  // confidence badge hidden because nothing looked actionable.
  //
  // These differ from `recognized_unmapped` (Phase 35), which exists for
  // labels that are real sizes with NO verified band/cup meaning. These have
  // one, so they are answers this project can give and must therefore also be
  // able to read back.
  const recognized = (aliases && aliases.recognized_sizes) || [];
  for (let i = 0; i < recognized.length; i += 1) {
    if (String(recognized[i]).trim().toUpperCase() === trimmed) return trimmed;
  }
  const spelled = _sdeBrandSpelling(trimmed, aliases, recognized);
  if (spelled) return spelled;

  // PHASE 248: a spelled-out letter, after the brand's own data so a verified
  // alias always wins. "4X-Large" comes back "4XL", which is no token in the
  // family, so it is recognized below and not mapped.
  const word = normalizeFullWordSizeLabel(trimmed);
  if (word && _sdeAlphaSizeRe.test(word)) return word;
  return null;
}

/**
 * PHASE 365: "2XL" to "9XL" abbreviated, read as their spelled-out forms are
 * above: "3XL" is XXXL, as "3X-Large" is, and "2XL", "4XL" and up are letter
 * sizes with no token in the family, as "2X-Large" and "4X-Large" are.
 *
 * Read 2026-09-26 in the product data of the benchmark's Walmart and Macy's
 * listings, which print no other form: Oeak's S to 5XL, Fruit of the Loom's L,
 * XL, XXL, 3XL, 4XL, Vanity Fair's S to 3XL and Under Armour's XS to 2XL. The
 * ladders agree with Phase 248's reading of 3X-Large: where XXL is printed, 3XL
 * follows it. Only the bare abbreviation, nothing beside it and no modifier
 * (Fruit of the Loom's "3XL+" stays unread).
 *
 * Read ONLY for options from a page's own product data (Walmart, Macy's,
 * Nordstrom: selectAlphaSizeSelectorGrid() below), never by parseAlphaSizeToken()
 * or isRecognizedSizeLabel(). The store-catalogue replay (audits/
 * listing-own-sizes-replay.js) found one store printing these, Leonisa, whose
 * bra-and-panty sets list the panty's S to 3XL beside the bra's band/cup sizes:
 * read there, the set turns letter-sized and 92 answers lost a sold size.
 *
 * Merge of 364 and 365: also read on a listing that sells no band/cup size at
 * all (selectAlphaSizeSelectorGrid()'s noBandCupSizes, content.js). Phase 364
 * read these on every list; of the 431 catalogue listings printing them, the 5
 * that also sell band/cup sizes are exactly Leonisa's sets, and the other 426
 * (Harper Wilde, Evelyn & Bobbie, Popilush, Momcozy, Champion, Reebok and
 * others) are letter lists and nothing else.
 *
 * @param {string} label
 * @returns {string|null} "XXXL", "2XL", "4XL" and so on, or null
 */
function _sdeNumberedLargeAbbreviation(label) {
  const read = _sdeReadSizeLabel(label);
  if (read.system !== 'letter' || read.letterSpelling !== 'abbreviation' || read.letterModifier || !_sdeNothingBeside(read)) return null;
  if (!/^[2-9]XL$/.test(read.letter)) return null;
  return read.letter === '3XL' ? 'XXXL' : read.letter;
}

/**
 * PHASE 490 (Dan's batch 9): a letter size spelled short, "SM", "MD" or "LG",
 * nothing beside it and no modifier, as its letter, S, M or L. Read only on a
 * list from a page's own product data (selectAlphaSizeSelectorGrid()), as the
 * numbered sizes above are: Marshalls's Under Armour Continuum names its two
 * sizes "MD" and "LG" in its TJXdata (46 and 50 left, saved 2026-11-12), and
 * no letter reader took them, so the card read no size on a listing selling
 * her M. On a list harvested from a page's buttons they stay a brand's own
 * words, resolved through its record (Phase 35: ThirdLove's SM, MD and LG).
 * The same three spellings src/styleAdjustment.js reads as plain letters.
 *
 * @param {string} label
 * @returns {string|null} "S", "M" or "L", or null
 */
function _sdeShortLetter(label) {
  const read = _sdeReadSizeLabel(label);
  if (read.system !== 'letter' || read.letterSpelling !== 'short' || read.letterModifier || !_sdeNothingBeside(read)) return null;
  return ['SM', 'MD', 'LG'].includes(String(read.text || '').toUpperCase()) ? read.letter : null;
}

/**
 * PHASE 369: a letter size with a modifier, "Large Plus", "X-Small Plus", "M+",
 * read as a size of its own, as printed, on a listing selling no band/cup size
 * by a seller Measured does not recognise (content.js passes
 * options.modifiedLetters). Such an option is its own size and its own stock: OEAK sells an L and
 * an L Plus (a DDD cup) side by side, and PoseFree and Suekaphin the same.
 * Unread, a listing's own chart that puts her in "Large Plus" (this phase's
 * src/listingSizeChart.js) was answered "doesn't carry your size" on a page
 * selling it in stock. Nothing else answers these labels: the brand tables and
 * the usual letter conversion name plain letters only, and a brand that sells
 * its own "+" sizes declares them (brands.json size_label_aliases), which
 * parseAlphaSizeToken() reads first. A modifier beside a note or a list is not
 * read.
 *
 * @param {string} label
 * @returns {string|null} the label as printed, trimmed, or null
 */
function _sdeModifiedLetter(label) {
  const read = _sdeReadSizeLabel(label);
  if (read.system !== 'letter' || !read.letterModifier || !_sdeNothingBeside(read)) return null;
  return String(label || '').trim().replace(/\s+/g, ' ');
}

/**
 * Phase 365's reading of a "2XL" (or "2X-Large") to "9XL" on a list that reads
 * them (selectAlphaSizeSelectorGrid()): "3XL" is XXXL, and "2XL" is XXL where
 * the list prints no XXL beside it. Null for any other label. Exported for the
 * store-catalogue replay, which reads a listing's own options the same way.
 *
 * @param {string} label
 * @param {boolean} printsXxl - the list also prints XXL
 * @returns {string|null}
 */
function numberedLargeLetter(label, printsXxl) {
  const numbered = normalizeFullWordSizeLabel(label) || _sdeNumberedLargeAbbreviation(label);
  if (numbered === 'XXXL') return 'XXXL';
  // PHASE 369: "4XL" to "9XL" (or "4X-Large") are read as themselves. They were
  // listed among a listing's options and never among its sizes in stock, so any
  // answer of 4XL was told "isn't in stock" on a page selling it in stock: read
  // on OEAK's Amazon bra (amazon-B0DZ6DVL76), whose own size chart gives a 40"
  // underbust its 4X-Large. The usual letter conversion (src/letterConsensus.js)
  // and Calvin Klein's letter table already answer 4XL. It is its own size, not
  // the plus run's 4X, and has no neighbours to be ranked against, so a sold-out
  // 4XL is said to be sold out and no other size is offered for it.
  if (/^[4-9]XL$/.test(numbered || '')) return numbered;
  return numbered === '2XL' && !printsXxl ? 'XXL' : null;
}

/**
 * PHASE 426: does a brand's own record say its listings sell letters with a
 * modifier as sizes of their own? Knix sells "S+", "S++", "M+" beside S and M
 * (its feed and its Revolution Scoop Bra page, read 2026-10-12), and its chart
 * on record gives those letters to the cups it makes them for (brands.json
 * knix.letter_chart_on_record, `only_where_listing_sells: "+"`, Phase 424). A
 * brand on record otherwise has its "+" sizes set aside (Phase 369), so on that
 * listing 14 of 21 options read as nothing and no letter list was read at all.
 * Only a chart that declares the vocabulary counts; ThirdLove's and Blush's
 * "+" sizes keep their own readings (size_label_aliases, cup_group_sizes).
 *
 * @param {object|null} entry
 * @returns {boolean}
 */
function brandReadsModifiedLetters(entry) {
  const record = entry && entry.letter_chart_on_record;
  const charts = record && Array.isArray(record.charts) ? record.charts : [];
  return charts.some((chart) => chart && typeof chart.only_where_listing_sells === 'string' && /^\+{1,2}$/.test(chart.only_where_listing_sells));
}

/**
 * "Is this a size label this retailer really uses", which is a
 * different question from "can this be mapped to a canonical size".
 *
 * ThirdLove's + and ++ labels are real, distinct size points with their
 * own SKUs and their own inventory, but this project has no verified
 * band/cup meaning for them, so they cannot be mapped. Recognizing them
 * anyway is what lets a selector full of them be identified as a size
 * selector at all, instead of looking identical to a page with no
 * selector on it.
 */
function isRecognizedSizeLabel(label, aliases) {
  const trimmed = (label || '').trim().toUpperCase();
  if (parseAlphaSizeToken(trimmed, aliases)) return true;
  // PHASE 248: "2X-Large", "4X-Large" and up are real options with no token.
  if (normalizeFullWordSizeLabel(trimmed)) return true;
  const unmapped = (aliases && aliases.recognized_unmapped) || [];
  if (_sdeBrandSpelling(trimmed, aliases, unmapped)) return true;
  return unmapped.some((entry) => String(entry).toUpperCase() === trimmed);
}

/**
 * PHASE 355: a brand's letter sizes that each cover a band and a cup range
 * (brands.json `cup_group_sizes`: ThirdLove's "MD+", covering 34D to 34DD
 * and 32DD½) are real, selectable sizes with their own stock, so the reader
 * reads them as sizes: added to `recognized_sizes`, where Phase 42 put
 * Blush's S+ and M+, and taken out of `recognized_unmapped`, which exists for
 * labels with no verified meaning and so is no longer true of them. A label
 * that already reads as a size ("SM", through the brand's own `canonical`)
 * is left to that reading.
 *
 * Every brand the same way; nothing here names one. What a label means is
 * the sizing path's question (styleAdjustment.js lookupCupGroupSize()), and
 * reading a label says nothing about whether it is recommended.
 *
 * @param {object|null} aliases - the entry's size_label_aliases
 * @param {{sizes?:object}|null} cupGroupSizes - the entry's cup_group_sizes
 * @returns {object|null} aliases, unchanged where there are no cup-group sizes
 */
/**
 * Phase 414 (Phase 409's fix 7, Dan's decision at its merge): a listing whose
 * every option is a letter size with the range of cups it is made for
 * ("Small A/B", "Medium B/C", "Large C/D", "X-Large D/DD": Nordstrom's Ingrid &
 * Isabel nursing bras), each letter once, and no record of the brand's own cup
 * groups. Each option reads as its letter (`canonical`), and its cups are kept
 * (`ranges`, by letter) so the popup's engine can check her cup against them.
 * Anything else, null: a list mixing shapes, a letter printed twice, or one
 * cup alone.
 *
 * @param {string[]} labels - every option's label
 * @param {object|null} aliases - the brand's own size_label_aliases
 * @returns {{aliases:object, ranges:Object<string, string[]>}|null}
 */
function letterCupRangeAliases(labels, aliases) {
  const list = [...new Set((labels || []).map((label) => String(label == null ? '' : label).trim()).filter(Boolean))];
  if (list.length < 2) return null;
  const canonical = {};
  const ranges = {};
  for (const label of list) {
    const read = _sdeReadSizeLabel(label);
    if (read.system !== 'letter_cup' || !Array.isArray(read.cupRange) || read.cupRange.length !== 2 || read.cupRangeOpen) return null;
    if (Object.prototype.hasOwnProperty.call(ranges, read.letter)) return null;
    canonical[label.toUpperCase()] = read.letter;
    ranges[read.letter] = read.cupRange.map((cup) => String(cup).toUpperCase());
  }
  const base = aliases || {};
  return { aliases: { ...base, canonical: { ...(base.canonical || {}), ...canonical } }, ranges };
}

/**
 * PHASE 426: a listing whose letter options all carry one fit word, Hotmilk's
 * "XS Busty" to "3XL Busty" or "S Regular" to "XXL Regular" (read live
 * 2026-10-12; its My Everyday Busty prints its last button "3XL" alone). The
 * fit is the listing's, the same on every option, so each option reads as its
 * letter (`canonical`, as letterCupRangeAliases() maps "Medium B/C"), and the
 * fit is kept: which cups it holds is the listing's own words, read apart
 * (fitOptionOf()). Two fit words on one list are two sizes per letter, which no
 * letter alone can name, so the list is left as it was read before: null. So
 * is a list with fewer than two fitted options.
 *
 * @param {string[]} labels - every option's label
 * @param {object|null} aliases - the brand's own size_label_aliases
 * @returns {{aliases:object, fit:string}|null}
 */
function letterFitAliases(labels, aliases) {
  const list = [...new Set((labels || []).map((label) => String(label == null ? '' : label).trim()).filter(Boolean))];
  const fits = new Set();
  const canonical = {};
  list.forEach((label) => {
    const read = _sdeReadSizeLabel(label);
    if (read.system !== 'letter_fit' || read.noise.length) return;
    fits.add(read.letterFit);
    canonical[label.toUpperCase()] = read.letter;
  });
  if (fits.size !== 1 || Object.keys(canonical).length < 2) return null;
  const base = aliases || {};
  return { aliases: { ...base, canonical: { ...(base.canonical || {}), ...canonical } }, fit: [...fits][0] };
}

/**
 * PHASE 426: a fit option with the cups it is made for, "Busty (E-H)",
 * "Regular (A–DD Cup)" (Kindred Bravely's fit row, Hotmilk's fit button): its
 * fit word and its cups as printed, in the listing's own letters. Null for
 * anything else, a fit word with no cups among them.
 *
 * @param {string} label
 * @returns {{fit:string, cupRange:string[]}|null}
 */
function fitOptionOf(label) {
  const read = _sdeReadSizeLabel(String(label == null ? '' : label));
  if (read.system !== 'fit' || read.noise.length || !Array.isArray(read.cupRange)) return null;
  return { fit: read.letterFit || read.fit, cupRange: read.cupRange.map((cup) => String(cup).toUpperCase()) };
}

function aliasesWithCupGroupSizes(aliases, cupGroupSizes) {
  const sizes = cupGroupSizes && cupGroupSizes.sizes;
  const labels = sizes ? Object.keys(sizes).filter((label) => !label.startsWith('_')) : [];
  if (!labels.length) return aliases || null;
  const base = aliases || {};
  const own = new Set(labels.map((label) => label.trim().toUpperCase()));
  return {
    ...base,
    recognized_sizes: [...(base.recognized_sizes || []), ...labels.filter((label) => !parseAlphaSizeToken(label, base))],
    recognized_unmapped: (base.recognized_unmapped || []).filter((label) => !own.has(String(label).trim().toUpperCase())),
  };
}

/**
 * Phase 35 capability addition: tell "this page has no size selector"
 * apart from "this page has a size selector whose labels we do not
 * understand".
 *
 * Those are different facts with different fixes, and they used to look
 * identical: both produced alphaGridFound:false with nothing to
 * distinguish them. The first is normal and uninteresting. The second
 * is a specific, findable gap in this project's vocabulary coverage,
 * and there are dozens of retailers left to add, each free to invent
 * its own naming. This is a diagnostic signal, not a sizing fix: it
 * exists so the next new vocabulary shows up as a visible gap rather
 * than an invisible one.
 *
 * @returns {{found:boolean, labels:string[], recognizedCount:number}|null}
 */
function detectUnrecognizedSizeVocabulary(clusters, aliases) {
  const list = clusters || [];
  let best = null;
  list.forEach((cluster) => {
    if (!cluster || cluster.length < 3) return;
    const labels = cluster.map((item) => (item.label || '').trim()).filter(Boolean);
    if (labels.length < 3) return;
    // Selector-SHAPED means short, size-like tokens: a row of brief
    // alphanumeric labels. Long or sentence-like text is some other
    // control and is not evidence of anything.
    const shortTokens = labels.filter((label) => label.length <= 5 && /^[A-Za-z0-9+½]+$/.test(label));
    if (shortTokens.length < labels.length * 0.8) return;
    const recognized = labels.filter((label) => isRecognizedSizeLabel(label, aliases)).length;
    if (recognized >= labels.length * 0.6) return; // this one IS readable; not a gap
    if (!best || labels.length > best.labels.length) {
      best = { found: true, labels, recognizedCount: recognized };
    }
  });
  return best;
}

/**
 * Fix 2: the alpha-sized equivalent of selectSizeSelectorGrid() above —
 * a live product page selector isn't always band/cup-shaped (e.g. Old
 * Navy's own bralette listings expose a plain S/M/L/XL/XXL cluster,
 * live-confirmed 2026-09-08). Without this, an alpha-sized style's real,
 * readable live selector was invisible to this pipeline even though the
 * raw DOM harvesting (content.js's readSizeSelectorCandidates()) always
 * captured it fine — the gap was entirely in this judgment layer never
 * recognizing plain size-letter clusters as a real selector.
 *
 * Works on the exact same raw {label, disabled} clusters
 * selectSizeSelectorGrid() does — a product only has one selector
 * shape or the other in practice, so running both against the same
 * clusters is safe and requires no new DOM-side capability.
 *
 * @param {Array<Array<{label:string, disabled:boolean}>>} clusters
 * @param {object|null} [aliases]
 * @param {{noBandCupSizes?:boolean}} [options] - merge of 364 and 365: the
 *   listing sells no band/cup size (content.js), so "2XL" to "9XL" are read on
 *   its letter list as on a product-data list
 * @returns {{availableLabels:string[]}|null}
 */
function selectAlphaSizeSelectorGrid(clusters, aliases, options) {
  let best = null;
  let bestTokenCount = 0;
  const numberedOnAnyList = !!(options && options.noBandCupSizes === true);
  // Phase 369: letters with a modifier, for a seller Measured does not recognise (content.js).
  const modifiedOnList = !!(options && options.modifiedLetters === true);
  // Phase 490: a store whose data lists only the sizes it still has (siteAdapters.js `listsOnlySizesLeft`).
  const onlySizesLeft = !!(options && options.listsOnlySizesLeft === true);
  // Where they are not read, the long ones the harvest now keeps ("Large
  // Plus") are set aside, so the list reads exactly as it did before they
  // reached it (content.js readSizeSelectorCandidates()).
  if (!modifiedOnList) {
    clusters = (clusters || []).map((cluster) => (cluster || []).filter((item) => !(item && item.modifiedLetter)));
  }

  for (const cluster of clusters || []) {
    // PHASE 490 (Dan's batch 9): one size, where the list is the page's own
    // product data at a store that lists only the sizes it still has (TJ Maxx,
    // Marshalls, Sierra). TJ Maxx's New Balance Support Sport Bra Top has one
    // size left, "S" (21, saved 2026-11-12); a size row needed two options, so
    // it read as none. Elsewhere one size in a store's data is not one size
    // left (Macy's after a colour change), and a harvested single button
    // still proves nothing.
    const fromDataOnly = onlySizesLeft && !!cluster && cluster.length > 0 && cluster.every((item) => item && item.fromProductData);
    if (!cluster || cluster.length < (fromDataOnly ? 1 : 2)) continue;
    // Purity is judged on RECOGNIZED labels, availability on MAPPED
    // ones, the same split selectSplitBandCupSelectorGrid already
    // uses for half-cup labels. ThirdLove's real selector is 18
    // options of which 10 are its + / ++ sizes: genuinely its own
    // size labels, but with no verified canonical equivalent. Judging
    // purity by what MAPPED scored 8 of 18, below the 60% threshold,
    // so the entire selector was discarded and the eight sizes this
    // project can answer for went with it.
    // Phase 365: an abbreviated "2XL" to "9XL" is recognized on a list from a
    // page's own product data alone (and, merging 364, on a listing that sells
    // no band/cup size).
    // Phase 369: and a letter with a modifier ("Large Plus", "M+"), on the same
    // lists (_sdeModifiedLetter()).
    // Phase 490: and a short spelling, "SM", "MD", "LG", on a list from product data alone (_sdeShortLetter()).
    const tokenCount = cluster.filter((item) => isRecognizedSizeLabel(item.label, aliases)
      || (item && (item.fromProductData || numberedOnAnyList) && !!_sdeNumberedLargeAbbreviation(item.label))
      || (item && item.fromProductData && !!_sdeShortLetter(item.label))
      || (modifiedOnList && !!_sdeModifiedLetter(item.label))).length;
    if (tokenCount < (fromDataOnly ? 1 : 2) || tokenCount < cluster.length * 0.6) continue;
    if (tokenCount > bestTokenCount) {
      bestTokenCount = tokenCount;
      best = cluster;
    }
  }

  if (!best) return null;

  // PHASE 365: on a list from a page's own product data (Walmart, Macy's,
  // Nordstrom), a "2XL" (or "2X-Large") is the listing's XXL where it prints no
  // XXL beside it. Their letter listings run XL, 2XL, 3XL (Oeak, Warners, Vanity
  // Fair, Under Armour, read 2026-09-26), where 2XL can be no other size, and
  // src/letterConsensus.js already reads 2XL as XXL when it gives such a listing
  // a letter; left unread, a shopper whose letter is XXL was offered XL or XXXL
  // on a listing selling her size. Phase 248's reason for not reading 2X-Large as
  // XXL, EBY's "2X-Large Plus" beside "XX-Large Plus", is a listing printing
  // both, which keeps them two sizes here too. Every other list reads exactly as
  // before (see _sdeNumberedLargeAbbreviation()). Merging 364: the same on a
  // listing that sells no band/cup size (options.noBandCupSizes).
  const fromData = numberedOnAnyList || best.every((item) => item && item.fromProductData);
  const printsXxl = best.some((item) => parseAlphaSizeToken(item.label, aliases) === 'XXL');
  // Phase 490: a short spelling is read on a list from the page's own product data only, never on one the
  // listing's selling no band/cup size let the numbered sizes onto.
  const shortFromData = best.every((item) => item && item.fromProductData);
  const listingLetter = (label) => {
    const parsed = parseAlphaSizeToken(label, aliases);
    if (parsed || !fromData) return parsed;
    return numberedLargeLetter(label, printsXxl) || (shortFromData ? _sdeShortLetter(label) : null) || (modifiedOnList ? _sdeModifiedLetter(label) : null);
  };

  const labels = new Set();
  for (const item of best) {
    if (item.disabled) continue;
    const parsed = listingLetter(item.label);
    if (parsed) labels.add(parsed);
  }

  if (labels.size === 0) return null;
  // PHASE 248: every option on the chosen selector, sold out or not, in its
  // short form where it has one and as printed where it does not. A sold-out
  // size is still a size the listing sells, and an option this reader cannot
  // name stays in the list, so content.js's letter-size routing, which needs
  // every size to be a letter size, is refused rather than guessed.
  const offered = new Set();
  for (const item of best) {
    const printed = (item.label || '').trim();
    if (!printed) continue;
    offered.add(listingLetter(printed) || normalizeFullWordSizeLabel(printed) || printed);
  }
  // PHASE 364: the band/cup sizes each listed option names, as printed (cup
  // letters in the listing's own lettering, ranges unexpanded): popup.js reads
  // them through the brand's or the listing's lettering (listedLetterFor()).
  const listedSizes = {};
  for (const item of best) {
    const listed = listedSizesOfLabel(item.label);
    if (listed) listedSizes[listed.token] = listed.sizes;
  }
  const grid = Object.keys(listedSizes).length
    ? { availableLabels: [...labels], offeredLabels: [...offered], listedSizes }
    : { availableLabels: [...labels], offeredLabels: [...offered] };
  // Phase 366, Part 7: each option's own text, by the letter it reads as.
  const printedLabels = _sdePrintedLabels(best, (item) => listingLetter(item.label));
  if (printedLabels) grid.printedLabels = printedLabels;
  return grid;
}

// PHASE 199: a trailing stock note on a native <select> option. Agent
// Provocateur's size list, read live on 2026-09-13, prints "32A - Only one left"
// beside a plain "32B": the note describes stock, not size. Only notes of that
// shape are taken off, and only the sold-out kind marks the option unavailable.
var _sdeStockNoteRe = /\s*[-\u2013\u2014:|]\s*(only\s+(?:one|\d+)\s+left|low\s+(?:in\s+)?stock|sold\s*out|out\s+of\s+stock|unavailable|no\s+longer\s+available)\s*\.?$/i;
var _sdeSoldOutNoteRe = /sold\s*out|out\s+of\s+stock|unavailable|no\s+longer\s+available/i;

/**
 * PHASE 199: one <select> option's text, as a size label and a sold-out mark.
 *
 * @param {string} text - the option's text as the page prints it
 * @returns {{label:string, soldOut:boolean}|null} null for an empty option
 */
function readSelectOptionText(text) {
  const flat = (text || '').replace(/\s+/g, ' ').trim();
  if (!flat) return null;
  const note = _sdeStockNoteRe.exec(flat);
  if (!note || note.index === 0) return { label: flat, soldOut: false };
  return { label: flat.slice(0, note.index).trim(), soldOut: _sdeSoldOutNoteRe.test(note[1]) };
}

/**
 * Phase 260: a listing's own "Brand Size" chart, the shape Fruit of the
 * Loom prints on every numbered Amazon listing: one row per brand size, the
 * brand size in the first cell, and the US band/cup sizes it covers listed
 * together in a later cell.
 *
 * parseBandCupRows() above reads the opposite orientation, one band/cup
 * token per row in the first cell ("34DDD(F)" | "Curvy S"). A "Brand Size"
 * row starts with a bare number ("36"), which that parser skips as "not a
 * band/cup token at all", so before this phase these tables produced no
 * chart. That is the gap, and it is why this is a separate reader rather
 * than a change to the shared one: every other chart keeps its exact parse.
 *
 * Read live 2026-09-19 on eight numbered Fruit of the Loom listings, which
 * print five header shapes and four ways of separating sizes, all handled:
 *   "Brand Size | US Size"                       "34A, 34B, 34C, 34D"
 *   "Brand Size | Cup"                           "34A 34B 34C 34D 32DD 32DDD"
 *                                                ("34 DD", with a space, once)
 *                                                "34A,34B,34C,34D,32D,32DD"
 *   "Brand Size | Band | Under Bust (in) | Over Bust (in)"
 *   "Brand Size | US Size | Band | Cup"          letters (S, M ...) one size per row
 *
 * Nothing is decided here. A band/cup size the chart names under two brand
 * sizes keeps both (the cami's 38DD sits under 38 and 40; the racerback's
 * 44A under 44 and "44 Plus"), and styleAdjustment.js's
 * resolveListingBrandSize() decides what that means against the sizes the
 * listing actually sells. A table whose first header cell is not "Brand
 * Size" returns null, so nothing else on a page can be read as one.
 *
 * @param {Array<string[]>} rows - a table's cell text, header row first
 * @returns {{brandSizes:string[], byBandCup:{[bandCup:string]:string[]}}|null}
 */
var _sdeBrandSizeHeaderRe = /^brand\s*size$/i;
var _sdeBandCupInCellRe = /(^|[^0-9A-Za-z])([2-5][0-9])\s?([A-Za-z]{1,4})(?![A-Za-z])/g;

function parseBrandSizeChartRows(rows) {
  if (!rows || rows.length < 2 || !rows[0] || !_sdeBrandSizeHeaderRe.test(String(rows[0][0] || '').trim())) return null;
  const brandSizes = [];
  const byBandCup = {};
  rows.slice(1).forEach((row) => {
    if (!row || row.length < 2) return;
    const brandSize = String(row[0] || '').trim().replace(/\s+/g, ' ');
    if (!brandSize) return;
    let named = false;
    row.slice(1).forEach((cell) => {
      const text = String(cell || '');
      _sdeBandCupInCellRe.lastIndex = 0;
      let match;
      while ((match = _sdeBandCupInCellRe.exec(text)) !== null) {
        const band = parseInt(match[2], 10);
        const cup = match[3].toUpperCase();
        if (!_sdeValidBands.includes(band) || !_sdeCupLetters.includes(cup)) continue;
        const key = `${band}${cup}`;
        if (!byBandCup[key]) byBandCup[key] = [];
        if (!byBandCup[key].includes(brandSize)) byBandCup[key].push(brandSize);
        named = true;
      }
    });
    if (named && !brandSizes.includes(brandSize)) brandSizes.push(brandSize);
  });
  return brandSizes.length ? { brandSizes, byBandCup } : null;
}

/**
 * Phase 260: every "Brand Size" table on a page, parsed and pooled. Amazon
 * prints one per listing; if a page ever carries more, their rows are pooled
 * the way _mergeCandidatesSharingALabel() pools one chart's slices, and any
 * band/cup size two of them place differently simply carries both brand
 * sizes, which resolveListingBrandSize() refuses to choose between.
 *
 * @param {Array<Array<string[]>>} tables - each table's rows
 * @returns {{brandSizes:string[], byBandCup:object, tablesRead:number}|null}
 */
function readBrandSizeChart(tables) {
  const parsed = (tables || []).map(parseBrandSizeChartRows).filter(Boolean);
  if (!parsed.length) return null;
  const brandSizes = [];
  const byBandCup = {};
  parsed.forEach((chart) => {
    chart.brandSizes.forEach((size) => { if (!brandSizes.includes(size)) brandSizes.push(size); });
    Object.keys(chart.byBandCup).forEach((key) => {
      if (!byBandCup[key]) byBandCup[key] = [];
      chart.byBandCup[key].forEach((size) => { if (!byBandCup[key].includes(size)) byBandCup[key].push(size); });
    });
  });
  return { brandSizes, byBandCup, tablesRead: parsed.length };
}

/**
 * Phase 260: the listing's own numbered sizes, from the page's selector
 * clusters: the longest cluster of two or more options whose every label is
 * a two-digit number from 26 to 59, the shape _scIsBareBand() in
 * styleClassifier.js calls band-shaped. Sold-out options count: the question
 * is which sizes the listing is sold in, not which are in stock.
 *
 * @param {Array<Array<{label:string}>>} clusters
 * @returns {string[]|null}
 */
// Phase 362: two digits, 26 to 59, read by src/sizeLabelReader.js.
var _sdeIsNumberedSizeLabel = (label) => _sdeTwoDigitNumber(label, (n) => n >= 26 && n <= 59) != null;

function readNumberedSizeLabels(clusters) {
  let best = null;
  (clusters || []).forEach((cluster) => {
    const labels = (cluster || []).map((item) => String((item && item.label) || '').trim());
    if (labels.length < 2 || !labels.every(_sdeIsNumberedSizeLabel)) return;
    const unique = [...new Set(labels)];
    if (!best || unique.length > best.length) best = unique;
  });
  return best;
}

/**
 * Phase 383 (Dan's decision at the merge of Phases 381 and 382, item 1): a
 * listing sold by band alone, "34, 36, 38 ..." (JCPenney's Bestform tank bra,
 * Fruit of the Loom's at Walmart and Amazon). A row every option of which is a
 * band this project sizes (parseBandOnlyToken()), and no cup row beside it,
 * which would make it a split selector's band row
 * (selectSplitBandCupSelectorGrid()). Of several such rows, the longest. Each
 * option's stock is its own mark, as on every row read (a disabled option is
 * sold out). Null for anything else.
 *
 * @param {Array<Array<{label:string, disabled?:boolean, printed?:string}>>} clusters
 * @returns {{offeredBands:number[], availableBands:number[], printedLabels?:Object<string,string>}|null}
 */
function selectBandOnlySelectorGrid(clusters) {
  let best = null;
  (clusters || []).forEach((cluster) => {
    const items = (cluster || []).filter(Boolean);
    if (items.length < 2 || !items.every((item) => parseBandOnlyToken(item.label) != null)) return;
    if (!best || items.length > best.length) best = items;
  });
  if (!best) return null;
  const cupRow = (clusters || []).some((cluster) => (cluster || []).filter((item) => item && parseCupOnlyToken(item.label)).length >= 2);
  if (cupRow) return null;
  const bandOf = (item) => parseBandOnlyToken(item.label);
  const grid = {
    offeredBands: [...new Set(best.map(bandOf))],
    availableBands: [...new Set(best.filter((item) => item.disabled !== true).map(bandOf))],
  };
  const printedLabels = _sdePrintedLabels(best, (item) => String(bandOf(item)));
  if (printedLabels) grid.printedLabels = printedLabels;
  return grid;
}

/**
 * Phase 383 (item 2): a listing sold in one size only, "One Size" (Walmart's
 * ToBeInStyle bralettes, walmart-1157966330): a row whose every option reads as
 * one size (src/sizeLabelReader.js: "One Size", "OS", "One Size Fits All").
 * The popup says it can't check it against her size. Null for anything else.
 *
 * @param {Array<Array<{label:string, disabled?:boolean, printed?:string}>>} clusters
 * @returns {{label:string, inStock:boolean}|null}
 */
function selectOneSizeOnlyOption(clusters) {
  const rows = (clusters || []).map((cluster) => (cluster || []).filter(Boolean))
    .filter((items) => items.length && items.every((item) => _sdeReadSizeLabel(String(item.label || '')).system === 'one_size'));
  if (!rows.length) return null;
  const items = rows.flat();
  return { label: String(items[0].printed || items[0].label).trim(), inStock: items.some((item) => item.disabled !== true) };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    letterCupRangeAliases,
    letterFitAliases,
    fitOptionOf,
    brandReadsModifiedLetters,
    letterBesideDressSize,
    selectBandOnlySelectorGrid,
    selectOneSizeOnlyOption,
    listedSizesOfLabel,
    numberedLargeLetter,
    modifiedLetterLabel: _sdeModifiedLetter,
    parseBrandSizeChartRows,
    readBrandSizeChart,
    readNumberedSizeLabels,
    readSelectOptionText,
    parseBandCupRows,
    parseBandCupRowsDetailed,
    selectMatchingSubChart,
    extractSizeChart,
    deriveExtractionTierLabel,
    parseSizeToken,
    selectSizeSelectorGrid,
    parseAlphaSizeToken,
    letterPairToken,
    normalizeFullWordSizeLabel,
    selectAlphaSizeSelectorGrid,
    selectSplitBandCupSelectorGrid,
    detectUnrecognizedSizeVocabulary,
    isRecognizedSizeLabel,
    aliasesWithCupGroupSizes,
    parseBandOnlyToken,
    parseCupOnlyToken,
    looksLikeCupLabel,
    looksLikeCupGroupLabel,
  };
}
