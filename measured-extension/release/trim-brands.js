/**
 * Phase 384: the brands.json the package ships, trimmed to what the extension
 * can read. The repository keeps the full file: research notes, sources,
 * verification records and every record-only method stay there.
 *
 * The rule, at two levels only, so nothing inside a kept field is ever touched
 * (a kept field's subtree ships whole, data-keyed maps included):
 *
 *   - a top-level key, or a field of a brand entry, ships when the runtime code
 *     names it (release/code-names.js: the shipped scripts' words, comments
 *     out); a name no shipped line spells cannot be read by name;
 *   - and a brand field the code does not name still ships when it decides
 *     brandRecordsLetterSizing() (src/letterConsensus.js), the one reader that
 *     looks at a whole entry: any key saying "alpha" or "bralette", at any
 *     depth, and any text printing a letter beside a band/cup size. That test
 *     is an OR over the entry's fields, and its text match never crosses a
 *     field (it stops at a quote), so keeping every field it fires on keeps its
 *     answer for the entry, and for any copy of it with other fields replaced
 *     (cupDisplay.js swaps cup_display in place).
 *
 * trimBrands() checks that second claim itself, brand by brand, with the real
 * function, and refuses to trim if any answer moved.
 */
const { wordsOf } = require('./code-names');

/**
 * @param {object} data - the parsed brands.json
 * @param {string} runtimeCode - every shipped script, joined
 * @param {{brandRecordsLetterSizing:(entry:object)=>boolean}} letterConsensus
 * @returns {{data:object, report:object}}
 */
function trimBrands(data, runtimeCode, letterConsensus) {
  const words = wordsOf(runtimeCode);
  const named = (key) => words.has(key);
  const decidesLetterSizing = (key, value) => letterConsensus.brandRecordsLetterSizing({ [key]: value });

  const report = { topKept: [], topDropped: [], brandFieldsKept: new Map(), brandFieldsDropped: new Map(), keptForLetterSizing: [] };
  const out = {};
  for (const [key, value] of Object.entries(data)) {
    if (key === 'brands') continue;
    if (named(key)) { out[key] = value; report.topKept.push(key); } else report.topDropped.push(key);
  }
  const brands = [];
  for (const entry of data.brands) {
    const kept = {};
    for (const [key, value] of Object.entries(entry)) {
      const bump = (map) => map.set(key, (map.get(key) || 0) + 1);
      if (named(key)) { kept[key] = value; bump(report.brandFieldsKept); continue; }
      if (decidesLetterSizing(key, value)) {
        kept[key] = value;
        bump(report.brandFieldsKept);
        report.keptForLetterSizing.push(`${entry.id}.${key}`);
        continue;
      }
      bump(report.brandFieldsDropped);
    }
    brands.push(kept);
  }
  // Keep the file's own key order: brands where it was.
  const ordered = {};
  for (const key of Object.keys(data)) {
    if (key === 'brands') ordered.brands = brands;
    else if (key in out) ordered[key] = out[key];
  }

  // The proof, per brand: the whole-entry reader answers the same on the
  // trimmed entry as on the full one, as it stands and with cup_display
  // swapped the way cupDisplay.js swaps it.
  const moved = [];
  data.brands.forEach((full, i) => {
    const trimmed = brands[i];
    const variants = [(e) => e, (e) => ({ ...e, cup_display: { vocabulary: 'uk' } }), (e) => ({ ...e, cup_display: { vocabulary: 'eu' } })];
    variants.forEach((v, n) => {
      if (letterConsensus.brandRecordsLetterSizing(v(full)) !== letterConsensus.brandRecordsLetterSizing(v(trimmed))) moved.push(`${full.id} (variant ${n})`);
    });
  });
  if (moved.length) throw new Error(`the trim would change brandRecordsLetterSizing() for: ${moved.join(', ')}`);
  report.letterSizingChecked = data.brands.length;
  return { data: ordered, report };
}

/**
 * The trimmed file as written: one brand per line, so it stays readable and
 * diffable without the indentation's weight.
 */
function serialiseTrimmed(data) {
  const parts = [];
  for (const [key, value] of Object.entries(data)) {
    if (key === 'brands') {
      parts.push(`  "brands": [\n${value.map((b) => `    ${JSON.stringify(b)}`).join(',\n')}\n  ]`);
    } else {
      parts.push(`  ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
    }
  }
  return `{\n${parts.join(',\n')}\n}\n`;
}

module.exports = { trimBrands, serialiseTrimmed };
