/**
 * Measured: the bust reader (Phase 509)
 *
 * A letter-sized bra at a brand whose own chart sizes by bust (with waist and
 * hips beside it), not by band and cup: Reflex's Yogalicious and 90 Degree,
 * L*Space, Rhone, Terez, Threads 4 Thought, Oh La La Cheri, Seven 'til Midnight,
 * Mapale, L'AGENCE and Polo Ralph Lauren (brands.json `bust_chart`, derived cell
 * for cell from each record's own chart). Her bust picks the letter, through the
 * swim and underwear engine (src/bodySizing.js), rated by Dan's table of
 * 2026-11-18 (PHASE509_BUST_READER_FINDINGS.md, docs/archive/ANSWERS_509.md):
 *
 *   - inside one row: the chart's own rating (Good Match until its answer keys
 *     pass; a store's copy of the brand's chart Good Match at most);
 *   - between two printed values, the nearer, the chart's own rating (P4); in a
 *     gap between ranges, the nearer, Good Match at most;
 *   - on two rows (a shared edge, an overlap, exactly halfway), the larger, Good
 *     Match at most (P1);
 *   - within 1.5 inches past the chart, the end size at Fair Match (the near miss,
 *     RULEBOOK 6.3.6);
 *   - further: refused, the brand's chart doesn't reach her.
 *
 * Her bust decides: every one of these charts prints it, and a bra fits the bust,
 * not the waist or hips, so neither is asked for. The rows read are the run the
 * listing sells: its paired letters (S/M, L/XL) where it sells one, else the
 * single letters; a one-size row (OS, QU) is never read here.
 *
 * Pure: no DOM, no storage, no request.
 */

const _brBody = (typeof module !== 'undefined' && module.exports) ? require('./bodySizing') : null;

// A one-size row ("OS", "OS PLUS", "QU", "ONE SIZE"): not a size her bust picks among others.
const BUST_READER_ONE_SIZE = /^(OS|OS ?PLUS|QU|ONE ?SIZE)$/;

const _brCanon = (label) => String(label == null ? '' : label).trim().toUpperCase().replace(/\s+/g, '');

/** A row label's run: 'one_size', 'paired' (two letters joined, "S/M") or 'single'. */
function bustReaderRun(label) {
  const t = _brCanon(label);
  if (BUST_READER_ONE_SIZE.test(t)) return 'one_size';
  return t.includes('/') ? 'paired' : 'single';
}

/**
 * The rows the listing's letters call for: the paired run where it sells one of the chart's paired letters, else the
 * single run. Null where the chart has no rows in that run, or none at all.
 *
 * @param {{rows:{label:string,bust:number[]}[], unit:string}} bustChart - a brands.json `bust_chart`
 * @param {string[]|null} listingLetters - the letters the listing sells, where read
 * @returns {{run:string, rows:object[]}|null}
 */
function bustReaderRows(bustChart, listingLetters) {
  if (!bustChart || bustChart.unit !== 'in' || !Array.isArray(bustChart.rows) || !bustChart.rows.length) return null;
  const sold = (listingLetters || []).map(_brCanon);
  // A listing sold in one size only (OS) is not one her bust picks a letter for: as before.
  if (sold.length && sold.every((l) => BUST_READER_ONE_SIZE.test(l))) return null;
  const paired = bustChart.rows.filter((r) => bustReaderRun(r.label) === 'paired');
  const run = paired.some((r) => sold.includes(_brCanon(r.label))) ? 'paired' : 'single';
  // Phase 518 (the 1.1.0 audit, F2.4): where the listing sells paired letters, the rows read are the ones it sells,
  // single and paired alike, and the chart's rows past them (Seven 'til Midnight's "S, M, L, XL, 1X/2X, 3X/4X"; an
  // "S/M, L/XL, 1X/2X" with no M/L): one paired label sold had switched every row to the paired run, so a bust inside
  // a sold M was answered M/L, a size not sold there. A row it doesn't sell inside the span of those it does is left
  // out. In order of bust; where the rows don't rise, the run as before.
  if (run === 'paired') {
    const all = bustChart.rows.filter((r) => bustReaderRun(r.label) !== 'one_size');
    const isSold = (r) => sold.includes(_brCanon(r.label));
    const soldRows = all.filter(isSold);
    const lo = Math.min(...soldRows.map((r) => r.bust[0]));
    const hi = Math.max(...soldRows.map((r) => r.bust[1]));
    const kept = all.filter((r) => isSold(r) || (bustReaderRun(r.label) === 'paired' && (r.bust[0] >= hi || r.bust[1] <= lo)))
      .sort((x, y) => x.bust[0] - y.bust[0] || x.bust[1] - y.bust[1]);
    const rises = kept.every((r, i) => i === 0 || (r.bust[0] >= kept[i - 1].bust[1] && r.bust[1] > kept[i - 1].bust[1]));
    if (soldRows.length && rises && soldRows.some((r) => bustReaderRun(r.label) === 'single' || kept.length < all.filter((x) => bustReaderRun(x.label) === 'paired').length)) {
      return { run: soldRows.some((r) => bustReaderRun(r.label) === 'single') ? 'sold' : 'paired', rows: kept };
    }
  }
  const rows = bustChart.rows.filter((r) => bustReaderRun(r.label) === run);
  return rows.length ? { run, rows } : null;
}

/** The chart in src/bodySizing.js's format: the run's rows, her bust on them, a top's rule. */
function bustReaderChart(bustChart, brandId, listingLetters) {
  const picked = bustReaderRows(bustChart, listingLetters);
  if (!picked) return null;
  return {
    chart: {
      chart_id: `${brandId}-bust-${picked.run}`,
      brand_id: brandId,
      // Phase 528: a bra's chart, read through the swim and underwear engine; its rating stays a bra's (bodySizing.js
      // chartEvidence(): the swim and underwear Strong Match rule, 528.1, is not for it).
      bust_reader: true,
      garment: 'swim_top',
      label_systems: ['letter'],
      sources: [{ kind: bustChart.source_kind === 'retailer_brand_chart' ? 'retailer_brand_chart' : 'brand_site' }],
      answer_keys: Array.isArray(bustChart.answer_keys) ? bustChart.answer_keys : [],
      state: bustChart.state === 'conflict_pending' ? 'conflict_pending' : 'recorded',
      rows: picked.rows.map((r) => ({ labels: { letter: r.label }, bust_in: [r.bust[0], r.bust[1]], ...(r.bust[0] === r.bust[1] ? { point: true } : {}) })),
    },
    run: picked.run,
    sequence: [...new Set(picked.rows.map((r) => r.label))],
  };
}

/**
 * Her letter from the brand's bust chart.
 *
 * @param {object} bustChart - a brands.json `bust_chart`
 * @param {{brandId:string, measurements:{bust:number}, listingLetters?:string[]|null}} ctx
 * @returns {null|{ok:true, label:string, rating:string, keyed:boolean, bust:number, run:string, sequence:string[],
 *   row:{min:number,max:number}, between:object|null, nearMiss:object|null}|{ok:false, refusal:'outside_chart',
 *   bust:number, run:string, sequence:string[], closest:string, distance:number, side:string,
 *   first:{label:string,min:number,max:number}, last:{label:string,min:number,max:number}}}
 *   null where the chart has no run for the listing or can't answer (the usual letter stands, as before).
 */
function readBustChart(bustChart, ctx) {
  const c = ctx || {};
  const bust = c.measurements && Number(c.measurements.bust);
  if (!(bust > 0)) return null;
  const built = bustReaderChart(bustChart, c.brandId || 'brand', c.listingLetters || null);
  if (!built) return null;
  const sizeForBodyFn = _brBody ? _brBody.sizeForBody : sizeForBody;
  const a = sizeForBodyFn({ chart: built.chart, garment: 'swim_top', measurements: { bust, unit: 'in' }, labelSystem: 'letter' });
  const rows = built.chart.rows;
  const edge = (r) => ({ label: r.labels.letter, min: r.bust_in[0], max: r.bust_in[1] });
  const common = { bust: Math.round(bust * 100) / 100, run: built.run, sequence: built.sequence };
  if (!a.ok) {
    if (a.refusal !== 'outside_chart') return null;
    return { ok: false, refusal: 'outside_chart', ...common, closest: a.closest, distance: a.distance, side: a.side,
      first: edge(rows[0]), last: edge(rows[rows.length - 1]) };
  }
  const row = rows[a.row];
  return {
    ok: true,
    label: a.size,
    rating: a.ratingCeiling,
    keyed: a.evidence === 'brand_chart_keyed',
    ...common,
    row: { min: row.bust_in[0], max: row.bust_in[1] },
    between: a.between ? { sizes: a.between.sizes, why: a.between.why, pickedBy: a.between.pickedBy } : null,
    nearMiss: a.nearMiss ? { distance: a.nearMiss.distance, side: a.nearMiss.side } : null,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { readBustChart, bustReaderChart, bustReaderRows, bustReaderRun, BUST_READER_ONE_SIZE };
}
