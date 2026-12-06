/**
 * Phase 515 (SU-12): the swim and underwear charts and the brands they reach, for the site's calculator and the fit API
 * (MEASURED_GARMENT_DATA, which release/garments/answers.js reads).
 *
 * Read through ios/scripts/stage.js apparelData(), the app's own reader of the charts' data file (every record with a
 * chart, a bra record or an apparel-only one, never one awaiting the bust reader: src/brandMatcher.js
 * apparelBrandEntries()), so the site, the API and the app read the same charts the popup's card reads, and no new file
 * names the charts' data file (audits/apparel-charts.test.js).
 *
 * Each chart keeps every field the sizing code reads (the swim and underwear engine, src/garmentCard.js, src/brandMatcher.js), and
 * its sources only as their kind, which is all chartEvidence() reads; the research prose stays in the repository
 * (TRIMMED). release/garments/garments.test.js proves the trimmed charts give every demo body the same answer as the
 * whole ones, for every brand and garment.
 */
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

// Fields of a chart record no sizing code reads: its notes, what it kept of the page, how it was measured, its pending
// conflicts' detail (the chart's `state` says it is pending), its row edges and gate notes, its packs and its units.
const TRIMMED = ['_note', 'copy_kept', 'conflicts', 'measuring', 'row_edges', 'rating_gate', 'packs', 'units_printed', 'proposed_id', 'printed_note'];

// Phase 521 (Fix E, the 1.1.0 audit's F10.8, the coordinator's decision under Dan's go-ahead of 2026-11-24): what the code
// reads of the fields kept whole until now. An answer key's source, bodies, right and wrong (ratingGateFor()); the brand's
// between-sizes advice's pick, measurement and words (_bsAdvice(), the card); `applies_to` only as present
// (chooseGarmentChart()), so its product list (with its research notes) is kept as `true`. Every field named with "_"
// (a phase's note) goes too. The packages and the app's garments.js ship the charts trimmed this way.
const ANSWER_KEY_FIELDS = ['source', 'bodies', 'right', 'wrong'];
const ADVICE_FIELDS = ['pick', 'measurement', 'says'];
const pick = (o, fields) => Object.fromEntries(fields.filter((f) => o && Object.prototype.hasOwnProperty.call(o, f)).map((f) => [f, o[f]]));

/** One chart with the fields no sizing code reads left out, its sources as their kind only. */
function trimChart(chart) {
  const out = {};
  for (const [key, value] of Object.entries(chart)) {
    if (TRIMMED.includes(key) || key.startsWith('_')) continue;
    if (key === 'sources' && Array.isArray(value)) out[key] = value.map((s) => (s && typeof s === 'object' ? { kind: s.kind } : s));
    else if (key === 'answer_keys' && Array.isArray(value)) out[key] = value.map((k) => (k && typeof k === 'object' ? pick(k, ANSWER_KEY_FIELDS) : k));
    else if (key === 'between_sizes_advice' && value && typeof value === 'object') out[key] = pick(value, ADVICE_FIELDS);
    else if (key === 'applies_to' && value) out[key] = true;
    else out[key] = value;
  }
  return out;
}

/**
 * The charts and their brands: { charts, brands: [{ id, display_name, aliases }] }, the brands A to Z by name.
 *
 * @param {{trim?: boolean}} [opts] - trim false: the charts whole (the tests' reference)
 */
function garmentData(opts = {}) {
  const { apparelData } = require(path.join(ROOT, 'ios', 'scripts', 'stage.js'));
  const { charts, brands } = apparelData();
  return {
    charts: opts.trim === false ? charts : charts.map(trimChart),
    // Phase 543: and a brand's own possessive where its record gives one ("SKIMS'"), for the answers' lines.
    brands: brands.map((b) => ({ id: b.id, display_name: b.name, aliases: b.aliases || [], ...(b.possessive ? { possessive: b.possessive } : {}) }))
      .sort((x, y) => x.display_name.localeCompare(y.display_name, 'en', { sensitivity: 'base' })),
  };
}

module.exports = { garmentData, trimChart, TRIMMED, ANSWER_KEY_FIELDS, ADVICE_FIELDS };
