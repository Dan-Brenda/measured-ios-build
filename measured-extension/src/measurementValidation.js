/**
 * Measured — measurement input validation
 *
 * This phase's Fix 5: validation range and realistic range are two
 * different things. fitEngine.js's math has no opinion on what's
 * anatomically plausible — it'll happily turn a 15" or 90" measurement
 * into a size. This module draws the narrower, realistic line, on the
 * project's own established principle that a value outside it is far
 * more likely a data-entry mistake (a typo, a unit mix-up) than a
 * genuine edge case worth silently computing through. Bust smaller
 * than underbust is the same class of problem: fitEngine.js's
 * calculateCupSize() clamps that straight to the cup floor (AA)
 * without complaint, which reads as a real, if tiny, result instead of
 * the likely mistake it actually is.
 *
 * Pure and Node-testable, same guarded-module.exports pattern as the
 * rest of this project's src/*.js modules.
 */

// Realistic human torso bounds, in inches — deliberately narrower than
// what the underlying math would technically accept.
const REALISTIC_BOUNDS_INCHES = {
  underbust: [20, 60],
  bust: [20, 70],
};

/**
 * Phase 508 (SU-2; SWIM_UNDERWEAR_PLAN.md, Decisions log, 2026-11-11, Dan): the optional measurements, one declared
 * list. Each entry is the key she is saved under (inches, as underbust and bust), its centimeter twin (what she typed,
 * kept only where she typed centimeters), its realistic range in inches, and its words: the label, the one line on
 * where to measure (RULEBOOK 497.11, word for word) and the example in its box (Phase 497's approved form, round 3).
 * Torso, or a leaning bust, is one more entry here: the popup's form, the app's form, the shared record and the checks
 * all read this list. Shown only with the swimUnderwear flag on (src/featureFlags.js); never needed to size a bra.
 *
 * The ranges cover every swim and underwear chart on file (waist 21 to 69.5 inches, hips 29 to 77.5, on 2026-11-17) and
 * catch a mistyped number, as underbust's and bust's do. Their message is today's, with the label (Dan, 2026-11-17).
 */
const OPTIONAL_MEASUREMENTS = Object.freeze([
  Object.freeze({ key: 'waist', cmKey: 'waistCm', range: Object.freeze([20, 70]), label: 'Waist', hint: 'Around your natural waist, the narrowest point.', example: 29 }),
  Object.freeze({ key: 'hips', cmKey: 'hipsCm', range: Object.freeze([25, 80]), label: 'Hips', hint: 'Around the fullest part of your hips.', example: 40.5 }),
]);
// The group's heading (RULEBOOK 497.11).
const OPTIONAL_MEASUREMENTS_HEADING = 'For swim and underwear (optional)';

/** One entry of the declared list, by its key, or null. */
function optionalMeasurement(key) {
  return OPTIONAL_MEASUREMENTS.find((entry) => entry.key === key) || null;
}

/**
 * Strips a partially-typed value down to digits and at most one
 * decimal point, dropping everything else (letters, minus signs,
 * scientific-notation 'e', stray extra dots) — run on every keystroke
 * so a non-numeric character is rejected as it's typed or pasted,
 * rather than only caught later at submit time.
 *
 * @param {string} raw
 * @returns {string}
 */
function sanitizeNumericInput(raw) {
  if (!raw) return '';
  const digitsAndDots = raw.replace(/[^0-9.]/g, '');
  const firstDot = digitsAndDots.indexOf('.');
  if (firstDot === -1) return digitsAndDots;
  return digitsAndDots.slice(0, firstDot + 1) + digitsAndDots.slice(firstDot + 1).replace(/\./g, '');
}

/**
 * @param {number} value - already-parsed, in inches
 * @param {'underbust'|'bust'} field
 * @returns {boolean}
 */
function isRealisticMeasurement(value, field) {
  if (typeof value !== 'number' || Number.isNaN(value)) return false;
  // Phase 508: an optional measurement's range is its entry's in the declared list.
  const bounds = REALISTIC_BOUNDS_INCHES[field] || (optionalMeasurement(field) || {}).range;
  if (!bounds) return false;
  const [min, max] = bounds;
  return value >= min && value <= max;
}

/**
 * The authoritative, submit-time check, run once at the real input
 * boundary (in inches, after any unit conversion has already
 * happened). Checked in priority order: non-numeric first (a range
 * check on NaN is meaningless), then each field's own realistic
 * bounds, then the cross-field bust-vs-underbust sanity check last,
 * since it only makes sense once both individual values are already
 * known-plausible on their own.
 *
 * Phase 384: the bounds are said in the unit she typed in ('cm' gives them in
 * centimetres, to one decimal; anything else, inches as before). The check
 * itself is the same, in inches, either way.
 *
 * @param {number} underbust - parsed, in inches
 * @param {number} bust - parsed, in inches
 * @param {'in'|'cm'} [unit] - the unit she entered them in, for the message only
 * @param {object} [optional] - Phase 508: the optional measurements she gave, in inches, by key (the declared list);
 *   a key not there, or null, was left blank and is not checked. Checked after underbust and bust, each against its
 *   range, with today's message and its label. Without it, the answer is exactly as before.
 * @returns {{valid:true}|{valid:false, message:string}}
 */
const _mvCmPerInch = ((typeof module !== 'undefined' && module.exports) ? require('./sizingConstants') : SIZING_CONSTANTS).CM_PER_INCH;
function validateMeasurements(underbust, bust, unit, optional) {
  if (Number.isNaN(underbust) || Number.isNaN(bust)) {
    return { valid: false, message: 'Please enter both measurements as numbers.' };
  }
  const say = (inches) => (unit === 'cm' ? `${Math.round(inches * _mvCmPerInch * 10) / 10} cm` : `${inches}"`);
  if (!isRealisticMeasurement(underbust, 'underbust')) {
    const [min, max] = REALISTIC_BOUNDS_INCHES.underbust;
    return { valid: false, message: `Underbust should be between ${say(min)} and ${say(max)}. Double check your measurement and unit.` };
  }
  if (!isRealisticMeasurement(bust, 'bust')) {
    const [min, max] = REALISTIC_BOUNDS_INCHES.bust;
    return { valid: false, message: `Bust should be between ${say(min)} and ${say(max)}. Double check your measurement and unit.` };
  }
  if (bust <= underbust) {
    return { valid: false, message: 'Bust should be larger than underbust. Double check your measurements.' };
  }
  if (optional && typeof optional === 'object') {
    for (const entry of OPTIONAL_MEASUREMENTS) {
      const value = optional[entry.key];
      if (value === undefined || value === null) continue;
      if (!isRealisticMeasurement(value, entry.key)) {
        const [min, max] = entry.range;
        return { valid: false, message: `${entry.label} should be between ${say(min)} and ${say(max)}. Double check your measurement and unit.` };
      }
    }
  }
  return { valid: true };
}

/**
 * Phase 508: what she typed in the optional boxes, converted as the form converts underbust and bust (centimeters to
 * inches to the hundredth; inches as typed). A blank box is left out. A box with no number in it (".") gives NaN, which
 * validateMeasurements() refuses with that measurement's message.
 *
 * @param {object} texts - what each box holds, by key
 * @param {'in'|'cm'} unit
 * @returns {{inches: object, typed: object}} by key: the inches the checks and the record take, and the number typed
 */
function optionalMeasurementsFromEntry(texts, unit) {
  const inches = {};
  const typed = {};
  for (const entry of OPTIONAL_MEASUREMENTS) {
    const raw = texts && texts[entry.key];
    const text = sanitizeNumericInput(raw === undefined || raw === null ? '' : String(raw));
    if (text === '') continue;
    const number = parseFloat(text);
    typed[entry.key] = number;
    inches[entry.key] = unit === 'cm' ? Math.round((number / _mvCmPerInch) * 100) / 100 : number;
  }
  return { inches, typed };
}

/**
 * Phase 508: her saved measurements with the optional ones she gave added after underbust's and bust's own fields, in
 * the declared list's order: inches under each key and, where she typed centimeters, what she typed under its twin.
 * Given none, the record's fields are exactly the ones passed in, so a bra-only save is what it was.
 *
 * @param {object} saved - { underbust, bust, unit, ... } as the form builds it
 * @param {{inches: object, typed: object}} entered - optionalMeasurementsFromEntry()'s answer
 * @param {'in'|'cm'} unit
 */
function withOptionalMeasurements(saved, entered, unit) {
  const out = Object.assign({}, saved);
  if (!entered) return out;
  for (const entry of OPTIONAL_MEASUREMENTS) {
    const value = entered.inches && entered.inches[entry.key];
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    out[entry.key] = value;
    const typed = entered.typed && entered.typed[entry.key];
    if (unit === 'cm' && typeof typed === 'number' && Number.isFinite(typed)) out[entry.cmKey] = typed;
  }
  return out;
}

/**
 * Phase 508: the optional measurements saved with hers that the form would accept, as their boxes show them: in
 * centimeters where the form opens in centimeters (what she typed, or the inches converted to one decimal where she
 * typed none), else in inches. By key; a measurement not saved, or outside its range, is left out.
 *
 * @param {object|null} saved
 * @param {boolean} inCentimeters - whether the form opens in centimeters
 * @returns {object} text by key
 */
function optionalMeasurementsForForm(saved, inCentimeters) {
  const out = {};
  if (!saved || typeof saved !== 'object') return out;
  for (const entry of OPTIONAL_MEASUREMENTS) {
    const value = saved[entry.key];
    if (!isRealisticMeasurement(value, entry.key)) continue;
    if (inCentimeters) {
      const cm = saved[entry.cmKey];
      out[entry.key] = String(typeof cm === 'number' && Number.isFinite(cm) ? cm : Math.round(value * _mvCmPerInch * 10) / 10);
    } else {
      out[entry.key] = String(value);
    }
  }
  return out;
}

/** Phase 508: whether any optional measurement the form would accept is saved with hers (or the one named). */
function hasOptionalMeasurement(saved, key) {
  if (!saved || typeof saved !== 'object') return false;
  return OPTIONAL_MEASUREMENTS.some((entry) => (!key || entry.key === key) && isRealisticMeasurement(saved[entry.key], entry.key));
}

/**
 * Phase 508: the optional measurements of a record shared between the app and Safari's extension (Phase 419), kept as
 * that route keeps underbust and bust: each a number above 0 and below 200, its centimeter twin only in a centimeter
 * record. src/browserCompat.js measuredCleanMeasurements() and ios/Shared/SharedMeasurements.swift
 * SharedMessages.clean() keep these fields, in this order; ios/ios.test.js holds the Swift to this list's keys.
 *
 * @param {object} value - the record
 * @param {string} unit - its unit, already checked
 * @returns {object} the fields to keep
 */
function cleanOptionalMeasurements(value, unit) {
  const out = {};
  if (!value || typeof value !== 'object') return out;
  const number = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 200;
  for (const entry of OPTIONAL_MEASUREMENTS) {
    if (!number(value[entry.key])) continue;
    out[entry.key] = value[entry.key];
    if (unit === 'cm' && number(value[entry.cmKey])) out[entry.cmKey] = value[entry.cmKey];
  }
  return out;
}

/**
 * Phase 520 (the 1.1.0 audit, F7.7 and F6.12): a save made with no optional boxes on the form (the swimUnderwear flag
 * off: a bra-only hotfix after 1.1.0) keeps the optional measurements already saved, each the form would accept, with
 * its centimetre twin where both records are in centimetres. With none saved before, the record is exactly the one
 * passed in, so a bra-only save is still what it was (Phase 508).
 *
 * @param {object} saved - { underbust, bust, unit, ... } as the form builds it
 * @param {object|null} previous - what was saved before this save
 * @returns {object}
 */
function keptOptionalMeasurements(saved, previous) {
  const out = Object.assign({}, saved);
  if (!previous || typeof previous !== 'object') return out;
  for (const entry of OPTIONAL_MEASUREMENTS) {
    const value = previous[entry.key];
    if (out[entry.key] !== undefined || !isRealisticMeasurement(value, entry.key)) continue;
    out[entry.key] = value;
    const cm = previous[entry.cmKey];
    if (out.unit === 'cm' && previous.unit === 'cm' && typeof cm === 'number' && Number.isFinite(cm)) out[entry.cmKey] = cm;
  }
  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    sanitizeNumericInput, isRealisticMeasurement, validateMeasurements, REALISTIC_BOUNDS_INCHES,
    OPTIONAL_MEASUREMENTS, OPTIONAL_MEASUREMENTS_HEADING, optionalMeasurement, optionalMeasurementsFromEntry, withOptionalMeasurements,
    optionalMeasurementsForForm, hasOptionalMeasurement, cleanOptionalMeasurements, keptOptionalMeasurements,
  };
}
