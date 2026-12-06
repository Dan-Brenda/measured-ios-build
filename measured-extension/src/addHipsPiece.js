/**
 * Phase 508 (SU-2; RULEBOOK 497.10, Dan's approved card of Phase 497, round 3; SWIM_UNDERWEAR_PLAN.md, "Measurements"):
 * the inline "Add your hips" piece. A swim bottom or underwear listing with no hips on file asks for them in place, on
 * the card, instead of sending her to the full form:
 *
 *   Add your hips to size this
 *   Around the fullest part of your hips.
 *   [ Hips  e.g. 40.5  in ]
 *   Show my size
 *
 * Phase 512 (SU-8; RULEBOOK 512.3, 512.5): no privacy line ("Saved on this device, like your other measurements."
 * dropped, Dan, 2026-11-17), and the same piece asks for her waist ("Add your waist to size this") or both ("Add your
 * waist and hips to size this"), each box with its form's own line, where a chart needs them (renderAddMeasurementsPiece()).
 *
 * Reusable and placed nowhere yet: SU-8 puts it on the card (the popup, Safari's extension, the Shop tab's card) and
 * SU-10 in the app, behind the swimUnderwear flag (src/featureFlags.js). Its words are 497.10's, word for word; the
 * box's name, line and example are the declared list's (src/measurementValidation.js OPTIONAL_MEASUREMENTS), and what
 * she types is checked and saved exactly as the form's hips box saves it (validateMeasurements(),
 * withOptionalMeasurements()): inches, with the centimetres she typed where her measurements are in centimetres. Her
 * bra size never reads it.
 *
 *   addHipsPieceWanted(saved, flagOn)       whether to ask: the flag on, her measurements saved, no hips among them
 *   addHipsPieceModel(saved)                what it shows, in her saved unit
 *   addHipsPieceSave(saved, typed)          { ok: true, saved } with the hips added, or { ok: false, message }
 *   renderAddHipsPiece(container, options)  draws and wires it; options.onSave(saved) keeps the new record
 *
 * Pure but for renderAddHipsPiece(), Node-testable with the guarded module.exports pattern (src/addHipsPiece.test.js);
 * the drawing is checked in popup.dom.test.html.
 */

const _ahp = (typeof module !== 'undefined' && module.exports)
  ? Object.assign({}, require('./measurementValidation'), { CM_PER_INCH: require('./sizingConstants').CM_PER_INCH })
  : null;
const _ahpList = () => (_ahp ? _ahp.OPTIONAL_MEASUREMENTS : OPTIONAL_MEASUREMENTS);
const _ahpFn = (name) => (_ahp ? _ahp[name] : (typeof globalThis !== 'undefined' ? globalThis[name] : undefined));
const _ahpCmPerInch = () => (_ahp ? _ahp.CM_PER_INCH : SIZING_CONSTANTS.CM_PER_INCH);

// RULEBOOK 497.10, "Card, asking for hips", word for word.
const ADD_HIPS_WORDS = Object.freeze({
  heading: 'Add your hips to size this',
  line: 'Around the fullest part of your hips.',
  button: 'Show my size',
});

// Phase 512 (RULEBOOK 512.3): the heading for each set of measurements the card asks for, word for word.
const ADD_MEASUREMENT_HEADINGS = Object.freeze({
  hips: 'Add your hips to size this',
  waist: 'Add your waist to size this',
  'waist,hips': 'Add your waist and hips to size this',
});

// The measurement it asks for, from the declared list.
const ADD_HIPS_KEY = 'hips';

function _ahpEntry() {
  return _ahpList().find((entry) => entry.key === ADD_HIPS_KEY) || null;
}

/** Her saved measurements, when the form would take them (underbust and bust as the form checks them), else null. */
function _ahpUsable(saved) {
  if (!saved || typeof saved !== 'object') return null;
  const check = _ahpFn('validateMeasurements')(saved.underbust, saved.bust, saved.unit === 'cm' ? 'cm' : 'in');
  return check.valid ? saved : null;
}

/**
 * Whether the piece asks for her hips: only with the swimUnderwear flag on, only with her measurements saved (with
 * none, the card asks for them all first, as today), and only when no hips the form would take are among them.
 */
function addHipsPieceWanted(saved, flagOn) {
  if (flagOn !== true || !_ahpUsable(saved)) return false;
  return !_ahpFn('hasOptionalMeasurement')(saved, ADD_HIPS_KEY);
}

/** What the piece shows: 497.10's words, and the box's name and example (the declared list's) in her saved unit. */
function addHipsPieceModel(saved) {
  const entry = _ahpEntry();
  const unit = saved && saved.unit === 'cm' ? 'cm' : 'in';
  return {
    heading: ADD_HIPS_WORDS.heading,
    line: ADD_HIPS_WORDS.line,
    label: entry.label,
    example: unit === 'cm' ? `e.g. ${(entry.example * _ahpCmPerInch()).toFixed(1)}` : `e.g. ${entry.example}`,
    unit,
    button: ADD_HIPS_WORDS.button,
  };
}

/** Phase 512: the keys asked for, in the declared list's order (waist before hips), only the ones it knows. */
function _ahpKeys(keys) {
  const wanted = Array.isArray(keys) && keys.length ? keys : [ADD_HIPS_KEY];
  return _ahpList().map((entry) => entry.key).filter((key) => wanted.includes(key));
}

/** Phase 512: what the piece shows for these keys: its heading, and each box's name, line and example in her unit. */
function addMeasurementsPieceModel(saved, keys) {
  const list = _ahpKeys(keys);
  const unit = saved && saved.unit === 'cm' ? 'cm' : 'in';
  return {
    heading: ADD_MEASUREMENT_HEADINGS[list.join(',')] || ADD_HIPS_WORDS.heading,
    fields: list.map((key) => {
      const entry = _ahpList().find((e) => e.key === key);
      return { key, label: entry.label, line: entry.hint,
        example: unit === 'cm' ? `e.g. ${(entry.example * _ahpCmPerInch()).toFixed(1)}` : `e.g. ${entry.example}` };
    }),
    unit,
    button: ADD_HIPS_WORDS.button,
  };
}

/** Phase 512: her measurements with what she typed in each box, checked and saved as the form saves them. */
function addMeasurementsPieceSave(saved, typedByKey, keys) {
  const usable = _ahpUsable(saved);
  if (!usable) return { ok: false, message: null };
  const list = _ahpKeys(keys);
  const unit = usable.unit === 'cm' ? 'cm' : 'in';
  const typed = {};
  list.forEach((key) => { typed[key] = (typedByKey || {})[key]; });
  const entered = _ahpFn('optionalMeasurementsFromEntry')(typed, unit);
  if (!list.every((key) => Object.prototype.hasOwnProperty.call(entered.inches, key))) return { ok: false, message: null };
  const check = _ahpFn('validateMeasurements')(usable.underbust, usable.bust, unit, entered.inches);
  if (!check.valid) return { ok: false, message: check.message };
  return { ok: true, saved: _ahpFn('withOptionalMeasurements')(usable, entered, unit) };
}

/**
 * Her measurements with the hips she typed, checked and saved as the form saves its hips box. Nothing typed: no
 * message (the button waits for a number). Out of range: the form's own message for hips.
 *
 * @param {object} saved - her saved measurements
 * @param {string} typed - what the box holds
 * @returns {{ok: true, saved: object}|{ok: false, message: (string|null)}}
 */
function addHipsPieceSave(saved, typed) {
  const usable = _ahpUsable(saved);
  if (!usable) return { ok: false, message: null };
  const unit = usable.unit === 'cm' ? 'cm' : 'in';
  const entered = _ahpFn('optionalMeasurementsFromEntry')({ [ADD_HIPS_KEY]: typed }, unit);
  if (!Object.prototype.hasOwnProperty.call(entered.inches, ADD_HIPS_KEY)) return { ok: false, message: null };
  const check = _ahpFn('validateMeasurements')(usable.underbust, usable.bust, unit, { [ADD_HIPS_KEY]: entered.inches[ADD_HIPS_KEY] });
  if (!check.valid) return { ok: false, message: check.message };
  return { ok: true, saved: _ahpFn('withOptionalMeasurements')(usable, entered, unit) };
}

/**
 * Draws the piece into `container` and wires it. Typing is filtered as the form's boxes filter it
 * (sanitizeNumericInput()); "Show my size" checks what she typed and hands the new record to `options.onSave(saved)`,
 * which keeps it (chrome.storage.local, as the form's save does) and sizes the listing again. Nothing here stores
 * anything or sends anything.
 *
 * @param {Element} container
 * @param {{saved: object, onSave: function(object), idPrefix?: string}} options
 * @returns {{element: Element, input: Element, button: Element, error: Element}}
 */
function renderAddHipsPiece(container, options) {
  return renderAddMeasurementsPiece(container, { ...(options || {}), keys: [ADD_HIPS_KEY] });
}

/**
 * Phase 512: the piece for any of the optional measurements a chart needs (waist, hips or both): its heading, then
 * each box with its line, then "Show my size". Typing is cleaned as the form cleans it; "Show my size" checks what she
 * typed and hands the new record to `options.onSave(saved)`. The hips piece is this with ['hips'], ids as before.
 */
function renderAddMeasurementsPiece(container, options) {
  const opts = options || {};
  const doc = container.ownerDocument;
  const model = addMeasurementsPieceModel(opts.saved, opts.keys);
  const one = model.fields.length === 1;
  const id = (name) => `${opts.idPrefix || 'addHips'}${name}`;
  const make = (tag, className, text) => {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const piece = make('div', 'addHipsPiece');
  piece.id = id('Piece');
  piece.setAttribute('role', 'group');
  const heading = make('p', 'addHipsHeading', model.heading);
  heading.id = id('Heading');
  piece.setAttribute('aria-labelledby', heading.id);
  piece.append(heading);
  const inputs = {};
  model.fields.forEach((fieldModel) => {
    const suffix = one ? '' : fieldModel.key.charAt(0).toUpperCase() + fieldModel.key.slice(1);
    const line = make('p', 'addHipsLine', fieldModel.line);
    line.id = id(`Line${suffix}`);
    const field = make('label', 'addHipsField');
    field.htmlFor = id(`Input${suffix}`);
    field.appendChild(make('span', 'addHipsLabel', fieldModel.label));
    const input = make('input');
    input.id = id(`Input${suffix}`);
    input.type = 'text';
    input.setAttribute('inputmode', 'decimal');
    input.setAttribute('autocomplete', 'off');
    input.placeholder = fieldModel.example;
    input.setAttribute('aria-describedby', line.id);
    const unit = make('span', 'addHipsUnit', model.unit);
    unit.setAttribute('aria-hidden', 'true');
    field.append(input, unit);
    piece.append(line, field);
    inputs[fieldModel.key] = input;
  });
  const error = make('p', 'errorText addHipsError');
  error.id = id('Error');
  error.setAttribute('role', 'alert');
  error.hidden = true;
  const button = make('button', 'addHipsButton', model.button);
  button.type = 'button';
  button.id = id('Button');
  button.disabled = true;
  piece.append(error, button);

  const sanitize = _ahpFn('sanitizeNumericInput');
  const keys = Object.keys(inputs);
  keys.forEach((key) => {
    const input = inputs[key];
    input.addEventListener('input', () => {
      const clean = sanitize(input.value);
      if (clean !== input.value) input.value = clean;
      button.disabled = keys.some((k) => inputs[k].value === '');
      error.hidden = true;
    });
  });
  button.addEventListener('click', () => {
    const typed = {};
    keys.forEach((k) => { typed[k] = inputs[k].value; });
    const answer = addMeasurementsPieceSave(opts.saved, typed, keys);
    if (!answer.ok) {
      error.textContent = answer.message || '';
      error.hidden = !answer.message;
      return;
    }
    error.hidden = true;
    if (typeof opts.onSave === 'function') opts.onSave(answer.saved);
  });
  container.appendChild(piece);
  return { element: piece, input: inputs[keys[0]], inputs, button, error };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ADD_HIPS_WORDS, ADD_HIPS_KEY, ADD_MEASUREMENT_HEADINGS, addHipsPieceWanted, addHipsPieceModel, addHipsPieceSave,
    addMeasurementsPieceModel, addMeasurementsPieceSave, renderAddHipsPiece, renderAddMeasurementsPiece };
}
