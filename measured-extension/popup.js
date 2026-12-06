/**
 * Measured — popup logic (v0.3)
 *
 * Reads/writes the user's saved measurements via chrome.storage.local
 * and calls calculateSize() from src/fitEngine.js to get the base
 * band/cup size shown on the main screen — unchanged from earlier
 * versions, and deliberately kept that way (see brandFormula.js's
 * docstring): the main popup always shows the plain zero-offset
 * "true" size, never a brand-specific one.
 *
 * For a recognized product page, this now runs a three-layer pipeline
 * before rendering a recommendation:
 *   1. brand-specific band formula (src/brandFormula.js) — e.g.
 *      Victoria's Secret's real "underbust + 5", not a generic guess
 *   2. style adjustment (src/styleAdjustment.js) — push-up/plunge/etc.
 *      cup-shift, applied to the brand-specific size, so style
 *      actually changes which sister size gets picked, not just a
 *      footnote applied after
 *   3. grid-availability projection (src/sizeAvailability.js) —
 *      checks the style-adjusted size against what the page's own
 *      size selector actually offers, substituting via sister-sizing
 *      or honestly reporting "outside this retailer's range" rather
 *      than ever recommending a size the store doesn't sell
 *
 * chrome.storage.local (not chrome.storage.sync) is used on purpose:
 * it keeps measurements on this one computer only, never synced
 * through the user's Google account to other devices — a reasonable
 * default for sensitive personal data like this.
 */

const STORAGE_KEY = 'measurements';
const BADGE_HINT_SEEN_KEY = 'measuredBadgeHintSeen';
const STYLE_MODIFIERS_URL = 'src/styleModifiers.json';
const BRAND_DATA_URL = 'brands.json';
const GARMENT_TYPES_URL = 'garment-types.json';

// Host permissions are now <all_urls> (manifest.json) — content.js is
// injected on every real page, and src/pageGate.js's cheap pre-check
// (inside content.js, not here) decides whether a given page is worth
// doing real work on. This file no longer keeps its own separate named
// host list to pre-filter against — that list required a manual edit
// per new retailer and had already drifted out of sync with
// manifest.json once (Target was added there but never here, silently
// breaking every Target product page until caught). A plain scheme
// check is enough to skip obviously non-page tabs (chrome://,
// chrome-extension://, etc.) before attempting to message them at all.
function isMessageableTabUrl(url) {
  return /^https?:\/\//.test(url || '');
}

// --- Element references, grabbed once ---
const resultView = document.getElementById('resultView');
const formView = document.getElementById('formView');
// Phase 406: the first-open form's way to the step-by-step guide.
const firstOpenHelp = document.getElementById('firstOpenHelp');
const sizeLabel = document.getElementById('sizeLabel');
const sizeSub = document.getElementById('sizeSub');
const baseSizeCaption = document.getElementById('baseSizeCaption');
const editButton = document.getElementById('editButton');
const measurementForm = document.getElementById('measurementForm');
const underbustInput = document.getElementById('underbustInput');
const bustInput = document.getElementById('bustInput');
const errorText = document.getElementById('errorText');
const cancelButton = document.getElementById('cancelButton');
const productMatch = document.getElementById('productMatch');
const productName = document.getElementById('productName');
const productSizeLabel = document.getElementById('productSizeLabel');
const sizeSubLabel = document.getElementById('sizeSubLabel');
const productNote = document.getElementById('productNote');
// Phase 22 Fix 2: the loading line shown while the content script is
// still checking this listing. resolvePanelState() (src/popupPanelState.js)
// decides when this is the right thing to show; PANEL_TIMEOUT_MS is how
// long we are willing to wait before saying so honestly instead.
const productLoading = document.getElementById('productLoading');
const PANEL_TIMEOUT_MS = DEFAULT_TIMEOUT_MS;
/**
 * Phase 38: how long a re-check may run before the panel gives up its
 * previous answer and shows a loading state instead.
 *
 * A Chrome popup has no fixed height; the window resizes to fit its
 * content. So emptying the product section is not a quiet internal
 * reset, it physically shrinks the popup window (measured: 338px to
 * 156px) and re-enlarges the base size label from 18px to 40px, because
 * `has-product-match` comes off the body at the same time.
 *
 * That was survivable while every retailer was slow. Old Navy's read
 * takes ~450ms, so the shrunken panel sits there long enough to read as
 * a loading state. Blush answers in 13ms, and the same shrink-and-restore
 * lands inside a frame or two: the popup window halves in height and
 * snaps back, which is what "the popup closes and reopens" actually was.
 *
 * Below this threshold nothing visual happens at all. The previous
 * answer stays put and is replaced in a single paint. Past it, the
 * teardown and the loading state happen together, exactly as before.
 */
const FAST_RESULT_GRACE_MS = 150;
const garmentBreakdownDetails = document.getElementById('garmentBreakdownDetails');
const garmentBreakdownList = document.getElementById('garmentBreakdownList');
const unitInches = document.getElementById('unitInches');
const unitCm = document.getElementById('unitCm');
const saveConfirmation = document.getElementById('saveConfirmation');
const saveConfirmationDetail = document.getElementById('saveConfirmationDetail');
const continueButton = document.getElementById('continueButton');
const fitExplanationEl = document.getElementById('fitExplanation');
const fitCheckTipEl = document.getElementById('fitCheckTip');
const crossRetailerNoteEl = document.getElementById('crossRetailerNote');
// Phase 379: the note's parts, now that it is one collapsed line.
const crossRetailerSummaryEl = document.getElementById('crossRetailerSummary');
const crossRetailerLeadEl = document.getElementById('crossRetailerLead');
const crossRetailerListEl = document.getElementById('crossRetailerList');
const crossRetailerCaveatEl = document.getElementById('crossRetailerCaveat');
const whyThisSizeDetails = document.getElementById('whyThisSizeDetails');
const whyThisSizeLabelEl = document.getElementById('whyThisSizeLabel');
const howCalculatedDetails = document.getElementById('howCalculatedDetails');
const calculationDetailList = document.getElementById('calculationDetailList');
const copyDiagnosticButton = document.getElementById('copyDiagnosticButton');
const copyBrandQueueButton = document.getElementById('copyBrandQueueButton');
const forceFreshButton = document.getElementById('forceFreshButton');
// Phase 245 (scope item 3e): the group holding the three buttons above.
// See applyDevToolsVisibility().
const devTools = document.getElementById('devTools');
// Phase 384: the measuring guide (opened by itself the first time) and
// "Report a wrong size".
const howToMeasureDetails = document.getElementById('howToMeasureDetails');
const reportWrongSizeDetails = document.getElementById('reportWrongSizeDetails');
const reportIncludeMeasurements = document.getElementById('reportIncludeMeasurements');
const reportWrongSizeLink = document.getElementById('reportWrongSizeLink');
// Phase 404: "Report a problem", in place of "Report a wrong size" on a card
// that gives no size.
const reportProblemDetails = document.getElementById('reportProblemDetails');
const reportProblemIncludeMeasurements = document.getElementById('reportProblemIncludeMeasurements');
const reportProblemLink = document.getElementById('reportProblemLink');
const deleteDataButton = document.getElementById('deleteDataButton');
// Phase 460 (Dan's brief, app features, item 4): the size she wears now, on the form, and the
// two quiet lines under her size (src/measuredNotes.js).
const wearNowField = document.getElementById('wearNowField');
const wearNowBand = document.getElementById('wearNowBand');
const wearNowCup = document.getElementById('wearNowCup');
const wearNowLineEl = document.getElementById('wearNowLine');
const measuredAgeLineEl = document.getElementById('measuredAgeLine');
const measuredAgeText = document.getElementById('measuredAgeText');
const measuredAgeDismiss = document.getElementById('measuredAgeDismiss');
// Phase 503 (UX-5): "Where it works" (whereItWorksFor() below). Declared up here: the card's first
// note can be drawn before the end of this file has run.
const STORE_DIRECTORY_URL = 'ios/shop/stores.json';
const whereView = { loading: null, data: null, asked: 0, drawn: false };
// Declared up here, not beside its handler: showFormView() runs at startup.
const DELETE_CONFIRM_MS = 5000;
let deleteDataArmedTimer = null;

// ===========================================================================
// Phase 404: nothing about a private window's browsing is saved (Mozilla's
// add-on policy 6.3, "Data from private browsing sessions must not be stored",
// applied in every browser; Dan's decision, 2026-10-09). In a private or
// Incognito window the popup keeps no listing, no record of a read, no size
// she chose and no setting: the listing cache, the diagnostic record and the
// brand list are the page reader's to skip (content.js, told by each request),
// and the rating tip, a chosen size and the developer re-check note are this
// popup's. Her saved measurements are read as in any window, so the card
// works. Saving or changing them there is her own choice, made with the Save
// button, holds nothing about what she browsed, and is kept as from any window;
// "Delete my saved data" deletes everything from any window too.
//
// Known before anything could be written: from the extension page itself at
// once, then from the active tab (src/browserCompat.js measuredIsPrivateWindow())
// in checkForProductMatch(), whose answer comes before any card is drawn, and
// every write it guards follows a card. Never turned back off: a popup belongs
// to one window.
// ===========================================================================
let popupInPrivateWindow = (typeof measuredIsPrivateWindow === 'function' && typeof chrome !== 'undefined')
  ? measuredIsPrivateWindow(null, chrome.extension) : false;

function notePrivateWindow(tab) {
  if (typeof measuredIsPrivateWindow !== 'function') return popupInPrivateWindow;
  if (measuredIsPrivateWindow(tab, typeof chrome !== 'undefined' ? chrome.extension : null)) popupInPrivateWindow = true;
  return popupInPrivateWindow;
}
const considerAnotherSize = document.getElementById('considerAnotherSize');
const alternateSizeList = document.getElementById('alternateSizeList');
// This phase's Fix 7: an optional, click-only path to real nearby-size
// alternatives — see showProductMatch()'s own comment for why this
// replaces Phase 17's boundary-gated automatic inline version.
const seeNearbySizesLink = document.getElementById('seeNearbySizesLink');
const seeNearbySizesLabelEl = document.getElementById('seeNearbySizesLabel');
// Phase 237 (scope item 3c): the size override's controls. See
// renderSizeOverrideLayer() for what they do and why it is a layer.
const calculatedSizeLine = document.getElementById('calculatedSizeLine');
const calculatedSizeTextEl = document.getElementById('calculatedSizeText');
const clearSizeOverrideButton = document.getElementById('clearSizeOverrideButton');
const chooseSizeLink = document.getElementById('chooseSizeLink');
const chooseSizeLabelEl = document.getElementById('chooseSizeLabel');
// Phase 318: why a shopper would use the link above, badgeCopy.js's CHOOSE_SIZE_HINT_TEXT.
const chooseSizeHintEl = document.getElementById('chooseSizeHint');
const sizeOverridePicker = document.getElementById('sizeOverridePicker');
const overrideBandField = document.getElementById('overrideBandField');
const overrideCupField = document.getElementById('overrideCupField');
const overrideAlphaField = document.getElementById('overrideAlphaField');
const overrideBandSelect = document.getElementById('overrideBandSelect');
const overrideCupSelect = document.getElementById('overrideCupSelect');
const overrideAlphaSelect = document.getElementById('overrideAlphaSelect');
const applySizeOverrideButton = document.getElementById('applySizeOverrideButton');
const CHOOSE_SIZE_LABEL = 'Choose a different size';
// Phase 308: the words over a headline naming two sizes from the brand's chart.
const BETWEEN_CHART_ROWS_LABEL = 'Between two sizes on their chart';
const SAME_ON_BOTH_CHART_ROWS_LABEL = 'Their chart, both nearest rows';
// Phase 380, Stage 4 (Dan's decision, item 9): the label over a greyed size, on
// a card with nothing to buy ("Not available here", "Product unavailable"): the
// size is hers, not one recommended here. "Recommended size" stays on every
// card that shows a buyable size. (Shown in capitals by popup.css.)
const YOUR_SIZE_LABEL = 'Your size';
const RECOMMENDED_SIZE_LABEL = 'Recommended size';
// Phase 418 (Dan's decision 6, 2026-10-10): over a size close to hers that leads
// the card where hers isn't on the listing or its chart; never "Your size".
// Phase 451 (Dan, release 1.0.4 rebuilt, item 1b): it is always her sister size
// (src/badgeCopy.js cardSuggestion()), and the heading says so; was "Closest suggestion".
const SUGGESTION_LABEL = 'Your sister size';
const HIDE_CHOOSE_SIZE_LABEL = 'Hide size choice';

// --- Two signal badges (Confidence / Availability), each a
//     {wrap, button, popover} triple. See badgeCopy.js's module doc for
//     what each signal means. There is no separate "brand-data tier"
//     badge — see this file's showProductMatch() for why that
//     information is already implicit in the confidence badge instead
//     of a third visual signal. The old orphaned (i) icon
//     ("secondary technical notes") is gone entirely — replaced by the
//     real "Why this size? ›" / "How Measured calculated this ›"
//     click-through disclosure below (see #whyThisSizeDetails). ---
const styleFitSignalWrap = document.getElementById('styleFitSignalWrap');
const styleFitBadge = document.getElementById('styleFitBadge');
const styleFitIcon = document.getElementById('styleFitIcon');
const styleFitBadgeTextEl = document.getElementById('styleFitBadgeText');
const styleFitPopover = document.getElementById('styleFitPopover');
const considerAnotherSizeLabelEl = document.getElementById('considerAnotherSizeLabel');
const stockStatusNoteEl = document.getElementById('stockStatusNote');
// Phase 414 (rule C): the store's own fit field, as one line.
const storeFitNoteEl = document.getElementById('storeFitNote');

// Phase 411 (Dan's decisions, 2026-10-09): the rating's reason in a few words
// under the badge, her base size as one small line under the size where it
// differs, and the one "More" row at the foot of the card.
const ratingReasonEl = document.getElementById('ratingReason');
const baseSizeLineEl = document.getElementById('baseSizeLine');
// Phase 418 (Dan's decision 5, 2026-10-10): her sister size, one line under the size.
const sisterSizeLineEl = document.getElementById('sisterSizeLine');
const moreDetails = document.getElementById('moreDetails');

const availabilitySignalWrap = document.getElementById('availabilitySignalWrap');
// Phase 416: "Show me on the page".
const showOnPageButton = document.getElementById('showOnPageButton');
// Phase 416: the size pill's setting, under More (src/sizePill.js).
const sizePillSetting = document.getElementById('sizePillSetting');
const sizePillToggle = document.getElementById('sizePillToggle');
const SIZE_PILL_OFF_KEY = 'measuredSizePillOff';
const availabilityBadge = document.getElementById('availabilityBadge');
const availabilityIcon = document.getElementById('availabilityIcon');
const availabilityBadgeTextEl = document.getElementById('availabilityBadgeText');
const availabilityPopover = document.getElementById('availabilityPopover');

// ===========================================================================
// Part 1 (a later phase): in/cm unit toggle. Everything measurement-
// related downstream of the input boundary — storage, fitEngine.js,
// styleAdjustment.js, this popup's own display — only ever works in
// inches, exactly as before this phase. The conversion happens in
// exactly two places: here (switching units mid-entry converts
// whatever's already typed, so the number stays physically correct)
// and once more in the form's submit handler below (the real
// input-boundary conversion, right before anything downstream ever
// sees the value). fitEngine.js itself is never touched and never
// needs to know a non-inches unit exists.
// ===========================================================================

const CM_PER_INCH = SIZING_CONSTANTS.CM_PER_INCH;

// Two-decimal-inch example values (deliberately not round numbers —
// the extra precision is a real, intentional signal that exact,
// non-rounded measurements are fine to enter), and their cm
// equivalents, precomputed once since these are static UI examples,
// not live data.
const PLACEHOLDER_EXAMPLES = {
  in: { underbust: 'e.g. 34.25', bust: 'e.g. 38.50' },
  cm: { underbust: `e.g. ${(34.25 * CM_PER_INCH).toFixed(1)}`, bust: `e.g. ${(38.5 * CM_PER_INCH).toFixed(1)}` },
};

// min/max bounds, converted per unit so native browser validation
// stays sane regardless of which unit is active. Fix 5: this is the
// SAME realistic-range constant validateMeasurements() enforces at
// submit time (src/measurementValidation.js) — one source of truth,
// so the native min/max attributes and the authoritative check can
// never silently drift apart.
const INPUT_BOUNDS_INCHES = REALISTIC_BOUNDS_INCHES;

let currentUnit = 'in';

function applyUnitToInputs(unit) {
  const examples = PLACEHOLDER_EXAMPLES[unit];
  underbustInput.placeholder = examples.underbust;
  bustInput.placeholder = examples.bust;

  const toDisplay = (inches) => (unit === 'in' ? inches : Math.round(inches * CM_PER_INCH * 10) / 10);
  const [underbustMin, underbustMax] = INPUT_BOUNDS_INCHES.underbust.map(toDisplay);
  const [bustMin, bustMax] = INPUT_BOUNDS_INCHES.bust.map(toDisplay);
  underbustInput.min = underbustMin;
  underbustInput.max = underbustMax;
  bustInput.min = bustMin;
  bustInput.max = bustMax;
  // Phase 508: and waist and hips, where the flag drew them.
  applyUnitToOptionalInputs(unit);
}

/**
 * Converts whatever's already typed into the NEW unit, so switching
 * units mid-entry doesn't silently turn a real measurement into a
 * physically wrong number in the new unit.
 */
function convertInputValue(input, fromUnit, toUnit) {
  const raw = parseFloat(input.value);
  if (Number.isNaN(raw)) return;
  const inches = fromUnit === 'in' ? raw : raw / CM_PER_INCH;
  const displayValue = toUnit === 'in' ? Math.round(inches * 100) / 100 : Math.round(inches * CM_PER_INCH * 10) / 10;
  input.value = displayValue;
}

function switchUnit(newUnit) {
  if (newUnit === currentUnit) return;
  convertInputValue(underbustInput, currentUnit, newUnit);
  convertInputValue(bustInput, currentUnit, newUnit);
  // Phase 508: and waist and hips, where the flag drew them.
  optionalInputs().forEach((input) => convertInputValue(input, currentUnit, newUnit));
  currentUnit = newUnit;
  applyUnitToInputs(newUnit);
}

unitInches.addEventListener('change', () => { if (unitInches.checked) switchUnit('in'); });

/**
 * Phase 384: whether she saved her measurements in centimetres, with the
 * values she typed kept beside the inches the sizing reads (the submit
 * handler). A record from before Phase 384 has inches alone.
 */
function savedInCentimetres(m) {
  return !!(m && m.unit === 'cm' && Number.isFinite(m.underbustCm) && Number.isFinite(m.bustCm));
}

/**
 * Phase 384: her measurements as she entered them, for the lines that
 * repeat them back: centimetres where she typed centimetres.
 * @param {object} m - the saved measurements
 * @param {string} [style] - 'sentence' ("Underbust 34", bust 38"") or 'list'
 */
function measurementsAsEntered(m, style) {
  const ub = savedInCentimetres(m) ? `${m.underbustCm} cm` : `${m.underbust}"`;
  const b = savedInCentimetres(m) ? `${m.bustCm} cm` : `${m.bust}"`;
  if (style === 'list') return `${ub} underbust · ${b} bust`;
  if (style === 'saved') return `${ub} underbust, ${b} bust`;
  return `Underbust ${ub}, bust ${b}`;
}
unitCm.addEventListener('change', () => { if (unitCm.checked) switchUnit('cm'); });

// This phase's Fix 5: reject a non-numeric character as it's typed or
// pasted, not just at submit time. sanitizeNumericInput() comes from
// src/measurementValidation.js — a pure function so the actual
// stripping logic is Node-testable even though wiring it to a live
// 'input' event isn't. Re-assigning .value only when it actually
// changes avoids fighting the browser's own cursor-position handling
// on every keystroke.
function rejectNonNumericAtEntry(input) {
  input.addEventListener('input', () => {
    const sanitized = sanitizeNumericInput(input.value);
    if (sanitized !== input.value) input.value = sanitized;
  });
}
rejectNonNumericAtEntry(underbustInput);
rejectNonNumericAtEntry(bustInput);

// ===========================================================================
// Phase 508 (SU-2; RULEBOOK 497.11, Dan's approved form of Phase 497, round 3): waist and hips, optional, in their
// own group under her two measurements, "For swim and underwear (optional)", with one line each on where to measure,
// only with the swimUnderwear flag on (src/featureFlags.js; Safari's extension is this popup). The group is drawn
// here from the declared list (src/measurementValidation.js OPTIONAL_MEASUREMENTS), so with the flag off the form
// has no new element at all. They are saved beside underbust and bust, in inches with the centimetres she typed
// (withOptionalMeasurements()), and nothing that sizes a bra reads them.
// ===========================================================================
let popupSwimUnderwear = false;
// What the form was last opened with, so a flag that answers after it opened can still fill the group.
let formOpenedWith = null;

/** The optional boxes the flag drew, in the declared list's order; none with the flag off. */
function optionalInputs() {
  if (typeof OPTIONAL_MEASUREMENTS === 'undefined') return [];
  return OPTIONAL_MEASUREMENTS.map((entry) => document.getElementById(`${entry.key}Input`)).filter(Boolean);
}

/** Each box's example, the approved form's ("e.g. 29", "e.g. 40.5"), in centimetres as underbust's and bust's are. */
function optionalExample(entry, unit) {
  return unit === 'cm' ? `e.g. ${(entry.example * CM_PER_INCH).toFixed(1)}` : `e.g. ${entry.example}`;
}

function applyUnitToOptionalInputs(unit) {
  if (typeof OPTIONAL_MEASUREMENTS === 'undefined') return;
  const toDisplay = (inches) => (unit === 'in' ? inches : Math.round(inches * CM_PER_INCH * 10) / 10);
  OPTIONAL_MEASUREMENTS.forEach((entry) => {
    const input = document.getElementById(`${entry.key}Input`);
    if (!input) return;
    input.placeholder = optionalExample(entry, unit);
    const [min, max] = entry.range.map(toDisplay);
    input.min = min;
    input.max = max;
  });
}

/** The group, once, above "The size you wear now": its heading, then each measurement's label, line and box. */
function drawOptionalMeasurements() {
  if (document.getElementById('optionalMeasurements') || typeof OPTIONAL_MEASUREMENTS === 'undefined') return;
  const before = document.getElementById('wearNowField') || errorText;
  const group = document.createElement('fieldset');
  group.className = 'optionalMeasurements';
  group.id = 'optionalMeasurements';
  const legend = document.createElement('legend');
  legend.textContent = OPTIONAL_MEASUREMENTS_HEADING;
  group.appendChild(legend);
  OPTIONAL_MEASUREMENTS.forEach((entry) => {
    const label = document.createElement('label');
    label.htmlFor = `${entry.key}Input`;
    label.appendChild(document.createTextNode(entry.label));
    const hint = document.createElement('span');
    hint.className = 'hint';
    hint.textContent = entry.hint;
    label.appendChild(hint);
    const input = document.createElement('input');
    input.type = 'number';
    input.id = `${entry.key}Input`;
    input.name = entry.key;
    input.step = '0.01';
    group.append(label, input);
    rejectNonNumericAtEntry(input);
  });
  before.parentNode.insertBefore(group, before);
  applyUnitToOptionalInputs(currentUnit);
}

/** The boxes filled with what is saved (as she typed it), or emptied for a first entry. */
function fillOptionalMeasurements(existing, inCentimetres) {
  const shown = existing ? optionalMeasurementsForForm(existing, inCentimetres) : {};
  OPTIONAL_MEASUREMENTS.forEach((entry) => {
    const input = document.getElementById(`${entry.key}Input`);
    if (input) input.value = shown[entry.key] || '';
  });
}

/** What the optional boxes hold, by key, for optionalMeasurementsFromEntry(). */
function typedOptionalMeasurements() {
  const typed = {};
  optionalInputs().forEach((input) => { typed[input.name] = input.value; });
  return typed;
}

// Phase 513 (SU-10; Dan, 2026-11-17): where the tape goes for waist and hips on the 80-point drawing, as the app's
// MeasureFigure.tapeLine(): the natural waist, the torso's narrowest point, and the fullest part of the hips, each as
// far outside the body as the underbust's tape.
const OPTIONAL_MEASURE_TAPES = Object.freeze({ waist: [56, 19.5], hips: [75, 25] });

/**
 * Phase 513: with the flag on, "How do I measure?" gains waist and hips after bust: the same drawing, its tape moved, and
 * the form's own line for each (RULEBOOK 497.11), no new words. The drawing is hidden from screen readers, as underbust's
 * and bust's are. With the flag off nothing is added.
 */
function drawOptionalMeasureSteps() {
  const details = document.getElementById('howToMeasureDetails');
  if (!details || details.querySelector('.measureStepOptional') || typeof OPTIONAL_MEASUREMENTS === 'undefined') return;
  const model = details.querySelectorAll('.measureStep')[1];
  if (!model) return;
  OPTIONAL_MEASUREMENTS.forEach((entry) => {
    const tape = OPTIONAL_MEASURE_TAPES[entry.key];
    if (!tape) return;
    const [y, half] = tape;
    const step = model.cloneNode(true);
    step.classList.add('measureStepOptional');
    step.dataset.measurement = entry.key;
    const arc = (sweep) => `M${40 - half} ${y} A ${half} 3.2 0 0 ${sweep} ${40 + half} ${y}`;
    step.querySelector('.measureFigureTapeBack').setAttribute('d', arc(1));
    step.querySelector('.measureFigureTape').setAttribute('d', arc(0));
    const line = step.querySelector('p');
    line.textContent = '';
    const name = document.createElement('strong');
    name.textContent = `${entry.label}:`;
    line.append(name, ` ${entry.hint}`);
    details.appendChild(step);
  });
}

// The flag, read as the popup opens; on, the group is drawn into the form (and filled, where it is open).
function applySwimUnderwearFlag() {
  if (typeof measuredFlagOn !== 'function') return;
  measuredFlagOn('swimUnderwear', chrome.storage.local, (on) => {
    popupSwimUnderwear = on;
    if (!on) return;
    // Phase 513 (RULEBOOK 512.12): the app's Shop card, with the flag on, drops its heading and puts Save and "Saved" on
    // one line (popup.css, html[data-app][data-swim-underwear]); nothing else reads the mark.
    document.documentElement.setAttribute('data-swim-underwear', '');
    drawOptionalMeasurements();
    drawOptionalMeasureSteps();
    swimUnderwearSavedWords();
    if (formView && !formView.hidden) fillOptionalMeasurements(formOpenedWith, currentUnit === 'cm');
  });
}

/**
 * Phase 512 (RULEBOOK 512.3, row 2.27): with the flag on, the popup's Saved names items, not bras, word for word. With
 * it off, popup.html's own words (Phase 469) stay.
 */
function swimUnderwearSavedWords() {
  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  set('savedHeadingText', 'Saved');
  set('savedEmpty', 'Nothing saved yet. Open a bra, swimsuit or underwear, then tap Save on its card, and it will wait here.');
  set('savedCouldNotOpen', "Your saved items couldn't be opened right now. Close this and try again.");
  set('saveBraError', "This couldn't be saved. Try again.");
  set('savedPrivateLine', 'This is a private window, so nothing can be saved here. Items you saved in a regular window are below.');
  // The 1.1.0 audit's words (N2, F5.4, Dan 2026-11-23): the spoken Save and Saved labels, the 100-item line and Bought it's lead.
  if (typeof savedUseItemWords === 'function') savedUseItemWords(true);
  const limit = document.querySelector('#saveBraLimit p');
  if (limit && typeof savedLine === 'function') limit.textContent = savedLine('atLimit');
}

applySwimUnderwearFlag();

// ===========================================================================
// Phase 460 (Dan's brief, app features, item 4, his question of 2026-10-22: the app's
// features in the extensions where they fit, with no new permission).
//
// "What I wear now": on the form, optional, one row, the bra size she buys today (band and
// US cup from the engine's ladders, DD/E and DDD/F where it pairs them, or "I'm not sure"),
// saved with her measurements in this browser's own storage, and shown under her size in
// the app's words (wearNowLine()), replacing nothing. It is never read by the sizing.
//
// The quiet line, more than six months after she measured ("Measured in April. Sizes can
// change over time; update anytime."), until she saves again; dismissed, it stays away six
// months. Each save keeps its time (MEASURED_AT_KEY); measurements saved before this version
// get the time this version first opened with them (the addendum, item 8), so nobody sees it
// the day they update. No reminder notification: that would need the `notifications`
// permission, which changes the install warning.
//
// None of it in Safari on iPhone and iPad, or the app's Shop tab: that card doesn't change
// (the addendum, item 15), and the Measured Size app has all three there.
//
// "Copy my sizes" (the app's Share my sizes) is not built: the card shows her size for one
// listing and her base size, and has no list of her size at each brand.
// ===========================================================================
const measuredNotesShown = !(typeof measuredBrowser === 'function' && typeof chrome !== 'undefined' && measuredBrowser(chrome.runtime) === 'safari');
const wearNowOffered = measuredNotesShown;
if (wearNowField) {
  wearNowField.hidden = !wearNowOffered;
  const choices = wearNowChoices();
  const fill = (select, values) => values.forEach(({ value, label }) => {
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent = String(label);
    select.appendChild(option);
  });
  fill(wearNowBand, choices.bands.map((band) => ({ value: band, label: band })));
  fill(wearNowCup, choices.cups);
}

/** The form's band and cup: what is saved, or "I don't know". */
function fillWearNow(saved) {
  if (!wearNowField) return;
  const worn = wearNowFrom(saved);
  wearNowBand.value = worn ? String(worn.band) : '';
  wearNowCup.value = worn ? worn.cup : '';
}

/** What she chose: { band, cup }, null for "I'm not sure", or false for half a size. */
function chosenWearNow() {
  if (!wearNowField || !wearNowOffered) return null;
  if (!wearNowBand.value && !wearNowCup.value) return null;
  const worn = wearNowFrom({ band: wearNowBand.value, cup: wearNowCup.value });
  return worn ? { band: worn.band, cup: worn.cup } : false;
}

/** The two lines under her size, from what is saved, where they apply. */
function showMeasuredNotes(measurements) {
  if (!wearNowLineEl || !measuredAgeLineEl || !measuredNotesShown) return;
  chrome.storage.local.get([WEAR_NOW_KEY, MEASURED_AT_KEY, MEASURED_AGE_DISMISSED_KEY, STORAGE_KEY, 'measuredSharedAt'], (stored) => {
    let yours = '';
    try { yours = baseSizeShown(measurements).label; } catch (err) { yours = ''; }
    const line = wearNowLine(stored[WEAR_NOW_KEY], yours);
    wearNowLineEl.textContent = line || '';
    wearNowLineEl.hidden = !line;
    let measuredAt = measuredAtFrom(stored);
    // Measurements saved before this version: counted from the first time it opens with them (not
    // from a private window, which keeps nothing; Phase 404).
    // Kept as { firstOpened }, a stand-in, so six months on the line names no month (the 1.0.5 release).
    let unknown = measuredAtUnknown(stored);
    if (!measuredAt && stored[STORAGE_KEY] && !popupInPrivateWindow) {
      measuredAt = Date.now();
      unknown = true;
      chrome.storage.local.set({ [MEASURED_AT_KEY]: { firstOpened: measuredAt } });
    }
    const age = measuredAgeLineShown(measuredAt, stored[MEASURED_AGE_DISMISSED_KEY], undefined, unknown);
    measuredAgeText.textContent = age || '';
    measuredAgeLineEl.hidden = !age;
  });
}

if (measuredAgeDismiss) {
  measuredAgeDismiss.addEventListener('click', () => {
    measuredAgeLineEl.hidden = true;
    // Away six months, or until she saves again. A setting, so not kept from a private window
    // (Phase 404): it shows again next time there.
    if (!popupInPrivateWindow) chrome.storage.local.set({ [MEASURED_AGE_DISMISSED_KEY]: Date.now() });
  });
}

/**
 * Show the form view (entry or edit) and hide the result view.
 * @param {{underbust: number, bust: number}|null} existing - if the
 *   user is editing already-saved measurements, pre-fill the inputs
 *   with those values so they're not starting from a blank form.
 */
function showFormView(existing) {
  // Phase 384: an edit opens in the unit she saved in, showing the values she
  // typed (savedInCentimetres()); anything else opens in inches, as before.
  // The stored inches are what the sizing reads either way.
  const inCm = savedInCentimetres(existing);
  unitInches.checked = !inCm;
  unitCm.checked = inCm;
  currentUnit = inCm ? 'cm' : 'in';
  applyUnitToInputs(currentUnit);

  if (existing) {
    underbustInput.value = inCm ? existing.underbustCm : existing.underbust;
    bustInput.value = inCm ? existing.bustCm : existing.bust;
  } else {
    measurementForm.reset();
    unitInches.checked = true;
  }
  // Phase 508: waist and hips, with the flag on: what is saved, as she typed it.
  formOpenedWith = existing || null;
  if (popupSwimUnderwear) fillOptionalMeasurements(formOpenedWith, inCm);
  // Phase 384 opened the measuring guide by itself the first time. Phase 411
  // (Dan's decision, 2026-10-09): "How do I measure?" is a link that opens in
  // place, on the first-open form and on an edit alike, so it starts closed.
  if (howToMeasureDetails) howToMeasureDetails.open = false;
  // Phase 406: and the way to the step-by-step guide shows at the top.
  if (firstOpenHelp) firstOpenHelp.hidden = !!existing;
  // Phase 411: on the form, "More" holds Bra terms and How to use only.
  syncMoreRow('form');
  // No Cancel button on the very first entry — there's nothing saved
  // yet to cancel back to.
  cancelButton.hidden = !existing;
  // Phase 470: "How should it fit?", never in the first-run flow.
  // And the Breast shape guide.
  ['fitGuideFormLink', 'shapeGuideFormLink'].forEach((id) => {
    const link = document.getElementById(id);
    if (link) link.hidden = !existing;
  });
  // Phase 384: nor anything to delete.
  if (deleteDataButton) {
    deleteDataButton.hidden = !existing;
    resetDeleteDataButton();
  }
  // Phase 460: the size she wears now, as saved (none on a first entry).
  fillWearNow(null);
  if (existing && wearNowField) chrome.storage.local.get(WEAR_NOW_KEY, (stored) => fillWearNow(stored[WEAR_NOW_KEY]));
  errorText.hidden = true;
  formView.hidden = false;
  resultView.hidden = true;
  saveConfirmation.hidden = true;
}

function resetProductSection() {
  // Phase 512: what a swim and underwear card changed, put back (nothing, with the flag off).
  restoreAfterGarmentCard();
  productMatch.hidden = true;
  // Phase 469: the Save control comes down with the card (src/savedBrasView.js).
  if (typeof savedBrasCardCleared === 'function') savedBrasCardCleared();
  productNote.hidden = true;
  syncReportControl();
  // Phase 503: "Works at ..." comes down with the note it sits under.
  whereItWorksFor(null);
  productLoading.hidden = true;
  baseSizeCaption.hidden = true;
  stockStatusNoteEl.hidden = true;
  if (storeFitNoteEl) storeFitNoteEl.hidden = true;
  considerAnotherSize.hidden = true;
  // This phase's Fix 7: reset to the collapsed, un-clicked state for
  // every new product check — a previous product's "revealed" state
  // must never carry over onto the next one.
  seeNearbySizesLink.hidden = true;
  seeNearbySizesLabelEl.textContent = 'See nearby sizes';
  pendingNearbyAlternates = [];
  pendingNearbyHeadline = null;
  pendingNearbyBase = null;
  pendingNearbyHeadlineOwn = null;
  pendingNearbyBaseOwn = null;
  pendingNearbyMatchDetail = null;
  // Phase 237: the override's controls start collapsed and empty for every
  // new product check, the same rule as nearby sizes above. The stored choice
  // itself is not cleared here; renderProductResponse() reads it per page.
  chooseSizeLink.hidden = true;
  chooseSizeHintEl.hidden = true;
  sizeOverridePicker.hidden = true;
  chooseSizeLabelEl.textContent = CHOOSE_SIZE_LABEL;
  calculatedSizeLine.hidden = true;
  calculatedSizeTextEl.textContent = '';
  sizeSubLabel.textContent = RECOMMENDED_SIZE_LABEL;
  sizeSubLabel.hidden = false;
  productSizeLabel.hidden = false;
  sizeOverrideChoicesShown = null;
  whyThisSizeDetails.hidden = true;
  whyThisSizeDetails.open = false;
  showFitCheckTip(null);
  showCrossRetailerNote(null, null);
  howCalculatedDetails.open = false;
  styleFitSignalWrap.hidden = false;
  showRatingReason(null);
  if (baseSizeLineEl) { baseSizeLineEl.hidden = true; baseSizeLineEl.textContent = ''; }
  if (sisterSizeLineEl) { sisterSizeLineEl.hidden = true; sisterSizeLineEl.textContent = ''; sisterSizeLineEl._sisterVariants = []; }
  if (styleFitIcon) styleFitIcon.textContent = '';
  productSizeLabel.classList.remove('sizeUnavailable');
  offerShowOnPage(false);
  closeAllSignalPopovers();
  document.body.classList.remove('has-product-match');
  // Part 3 (a later phase): assume no product match until
  // checkForProductMatch() proves otherwise — showProductMatch() is
  // the only place this gets hidden again, so it's never visible
  // alongside a real, chart-verified per-product recommendation.
  garmentBreakdownDetails.hidden = false;
}

// ===========================================================================
// Signal badge interactivity — wired ONCE at module load (not per
// render, which would stack duplicate listeners on every product-match
// re-check). Each badge is a real focusable <button>, so Tab reaches
// it and Enter/Space opens the same popover a hover/tap does — this
// wasn't in the original three-signal design note and was added
// specifically for real keyboard accessibility.
// ===========================================================================

const SIGNAL_BADGES = [
  { button: styleFitBadge, popover: styleFitPopover },
  { button: availabilityBadge, popover: availabilityPopover },
];

function closeAllSignalPopovers() {
  SIGNAL_BADGES.forEach(({ button, popover }) => {
    popover.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  });
}

function wireSignalBadge(button, popover) {
  let hoverTimer = null;

  function open() {
    closeAllSignalPopovers(); // only one popover open at a time
    // The 1.1.0 audit (F7.2): nothing to show (a swim or underwear card's badge and stock line), no box.
    if (!popover.textContent.trim()) return;
    popover.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  }
  function isOpen() {
    return !popover.hidden;
  }
  function toggle() {
    if (isOpen()) {
      closeAllSignalPopovers();
    } else {
      open();
    }
  }

  // Desktop: hover shows the popover after a short delay, no click
  // required; moving away closes it immediately.
  button.addEventListener('mouseenter', () => {
    hoverTimer = setTimeout(open, 300);
  });
  button.addEventListener('mouseleave', () => {
    clearTimeout(hoverTimer);
    closeAllSignalPopovers();
  });

  // Mobile/click: tap toggles it open; tapping elsewhere (the
  // document-level listener below) closes it.
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    toggle();
  });

  // Keyboard: Enter/Space toggles the same popover a mouse would;
  // Escape closes it without losing focus.
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      toggle();
    } else if (event.key === 'Escape') {
      closeAllSignalPopovers();
    }
  });
}

SIGNAL_BADGES.forEach(({ button, popover }) => wireSignalBadge(button, popover));

// Phase 411: the words under the badge open the same legend the badge does. They
// sit inside the badge's wrap, so a tap on them is not a tap "elsewhere".
if (ratingReasonEl) {
  ratingReasonEl.addEventListener('click', (event) => {
    event.stopPropagation();
    styleFitBadge.click();
  });
}

/**
 * Phase 411 (Dan's decision, 2026-10-09): the rating's main reason, in at most
 * six words under the badge (src/badgeCopy.js ratingReasonKey() and
 * ratingReasonPhrase()), or nothing where there is no badge or no phrase.
 *
 * @param {string|null} key
 * @param {{styleKey?:string|null}} [ctx]
 * @returns {string|null} the words shown
 */
function showRatingReason(key, ctx) {
  if (!ratingReasonEl) return null;
  const text = (key && typeof ratingReasonPhrase === 'function') ? ratingReasonPhrase(key, ctx || {}) : null;
  ratingReasonEl.textContent = text || '';
  ratingReasonEl.hidden = !text;
  if (key) ratingReasonEl.dataset.reason = key;
  else delete ratingReasonEl.dataset.reason;
  return text;
}

/**
 * Phase 429 (Dan's Kindred Bravely card, 2026-10-12: "XL, Busty (E-H)" broke
 * over two lines at the hyphen, "XL, Busty (E-" and "H)"): a long size never
 * breaks inside a word or a cup range. A fit shown with her letter (Phase 426,
 * data-fit-option) sits on its own smaller line under it, "XL" then "Busty
 * (E-H)", and any part with a hyphen in it ("32D-DD") is kept on one line.
 * Only the headline's markup changes: its text, which the size bar, the "Why"
 * label and the benchmark read, is exactly what it was.
 *
 * @param {HTMLElement} el - the headline (#productSizeLabel)
 */
function keepHeadlineWhole(el) {
  if (!el) return;
  const text = el.textContent;
  if (!/[-,]/.test(text)) return;
  const fit = el.dataset.fitOption;
  const sep = fit ? `, ${fit}` : null;
  const lead = sep && text.endsWith(sep) ? text.slice(0, -sep.length) : text;
  const whole = (parent, part) => {
    part.split(/(\S*-\S*)/).forEach((piece, i) => {
      if (!piece) return;
      if (i % 2 === 0) { parent.appendChild(document.createTextNode(piece)); return; }
      const span = document.createElement('span');
      span.className = 'sizeWhole';
      span.textContent = piece;
      parent.appendChild(span);
    });
  };
  el.textContent = '';
  whole(el, lead);
  if (lead !== text) {
    const comma = document.createElement('span');
    comma.className = 'sizeFitSep';
    comma.textContent = ', ';
    const line = document.createElement('span');
    line.className = 'sizeFitLine';
    whole(line, fit);
    el.append(comma, line);
  }
}

/**
 * Phase 411 (Dan's decision, 2026-10-09): her base size once. Where the size
 * the card shows is her base size, or the line under the badge already names
 * it ("32F here (your 32DDD)."), nothing more; otherwise one small line under
 * the size. The base result block itself steps aside on a product card
 * (popup.css), its text kept for the report email.
 */
function showBaseSizeLine(measurements) {
  if (!baseSizeLineEl) return;
  let base = '';
  try { base = measurements ? baseSizeShown(measurements).label : String(sizeLabel.textContent || '').trim(); } catch (err) { base = ''; }
  const plain = (t) => String(t || '').replace(/\s+/g, '').toUpperCase();
  const headlineShown = !productSizeLabel.hidden;
  const headlineIsBase = headlineShown && [productSizeLabel.textContent, productSizeLabel.dataset.size].some((t) => t && plain(t) === plain(base));
  const named = (el) => !!el && !el.hidden && new RegExp(`(^|[^0-9A-Z])${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Z0-9+]|$)`).test(el.textContent || '');
  const alreadyNamed = named(stockStatusNoteEl) || named(calculatedSizeLine);
  // No size on the card at all ("Not a bra size", a chart with no size for her: Phases 257,
  // 308 and 329) names none here either.
  const show = !!base && base !== '--' && headlineShown && !headlineIsBase && !alreadyNamed;
  baseSizeLineEl.textContent = show ? `Your Measured Size: ${base}` : '';
  baseSizeLineEl.hidden = !show;
}

/**
 * Phase 411 (Dan's decision, 2026-10-09): what "More" holds. See nearby sizes
 * and Report a wrong size keep their own rules (they show only where the card
 * has a size); Edit measurements shows on the result view, not on the form it
 * opens; Bra terms and How to use always. The row starts closed on every view.
 *
 * @param {'result'|'form'} view
 */
function syncMoreRow(view) {
  if (!moreDetails) return;
  moreDetails.open = false;
  editButton.hidden = view !== 'result';
}

// Phase 416 (Dan's decision, 2026-10-09): "Size pill on bra listings", where
// the pill can show (Safari on iPhone and iPad, Firefox for Android; never the
// app's Shop tab, which has its size bar). On unless she turns it off, and
// only "off" is saved; "Delete my saved data" clears it with everything else.
if (sizePillSetting && sizePillToggle) {
  const browser = typeof measuredBrowser === 'function' ? measuredBrowser(chrome.runtime) : 'chrome';
  const ua = navigator.userAgent;
  const pillHere = !(typeof measuredIsShopTab === 'function' && measuredIsShopTab(chrome.runtime))
    && ((browser === 'safari' && (measuredPopupIsPhoneSheet(browser, ua) || measuredPopupIsIPad(browser, ua, navigator.maxTouchPoints)))
      || (browser === 'firefox' && measuredPopupIsFirefoxAndroid(browser, ua)));
  if (pillHere) {
    sizePillSetting.hidden = false;
    chrome.storage.local.get(SIZE_PILL_OFF_KEY, (got) => { sizePillToggle.checked = !(got && got[SIZE_PILL_OFF_KEY] === true); });
    sizePillToggle.addEventListener('change', () => {
      if (sizePillToggle.checked) chrome.storage.local.remove(SIZE_PILL_OFF_KEY);
      else chrome.storage.local.set({ [SIZE_PILL_OFF_KEY]: true });
    });
  }
}

// Tap/click anywhere outside a badge closes whatever popover is open.
document.addEventListener('click', (event) => {
  if (!event.target.closest('.signalWrap')) {
    closeAllSignalPopovers();
  }
});

/**
 * First-time-use affordance (Fix 3): a brief pulse on all three badges
 * the first time this extension is ever used, so a user discovers
 * they're interactive before they settle to their static icons — then
 * never shown again once dismissed (any interaction with any badge, or
 * a short timeout, whichever comes first), tracked via
 * chrome.storage.local so it persists across popup opens.
 */
function applyFirstUseHintIfNeeded() {
  chrome.storage.local.get(BADGE_HINT_SEEN_KEY, (result) => {
    if (result[BADGE_HINT_SEEN_KEY]) return;

    const buttons = SIGNAL_BADGES.map((s) => s.button);
    let dismissed = false;
    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      buttons.forEach((b) => b.classList.remove('signalBadge--hint'));
      // Phase 404: not from a private window; the tip shows again elsewhere.
      if (!popupInPrivateWindow) chrome.storage.local.set({ [BADGE_HINT_SEEN_KEY]: true });
    }

    buttons.forEach((b) => {
      b.classList.add('signalBadge--hint');
      b.addEventListener('click', dismiss, { once: true });
      b.addEventListener('focus', dismiss, { once: true });
    });
    setTimeout(dismiss, 4500); // let the pulse settle on its own if never touched
  });
}

/**
 * Her base size as the card shows it, and the line of her measurements under
 * it: moved out of showResultView() unchanged in Phase 411, so the card's one
 * small base-size line names the same size.
 *
 * @param {{underbust:number, bust:number}} measurements
 * @param {object} [size] - calculateSize()'s answer, when already worked out
 * @returns {{label:string, sub:string}}
 */
function baseSizeShown(measurements, size) {
  if (!size) size = calculateSize(measurements.underbust, measurements.bust);
  let label;
  let sub;
  const measured = measurementsAsEntered(measurements);
  if (size.beyondBandLadder && size.trueBand < size.band) {
    label = `≤${size.band}`;
    // Phase 433 (the final audit's S8): in her words, not the method's.
    sub = `${measured}. Below the bands most stores make.`;
  } else if (size.beyondBandLadder) {
    label = `${size.band}+`;
    sub = `${measured}. Past the bands most stores make.`;
  } else if (size.belowBandFloor) {
    // Phase 360: her own size, at her own band below the ladder, with the 28
    // that holds the same cup volume, the size most stores sell her in.
    label = size.belowBandFloor.label;
    sub = `${measured}. Most stores start at band 28, where your sister size is ${size.label}.`;
  } else {
    label = size.beyondLadder ? `${size.label}+` : size.label;
    sub = size.beyondLadder
      ? `${measured}. Past the cups most stores make.`
      : measured;
  }
  return { label, sub };
}

/**
 * Show the result view with a calculated size, and hide the form.
 * @param {{underbust: number, bust: number}} measurements
 */
function showResultView(measurements) {
  // calculateSize() comes from src/fitEngine.js, loaded before this
  // file in popup.html. This is the only place the main popup's size
  // is computed — the brand-aware pipeline below never touches it.
  const size = calculateSize(measurements.underbust, measurements.bust);
  // Phase 86 (item 3b): a size past the end of the cup ladder is not a
  // size, and printing the clamped letter here was the plainest version
  // of the bug: a specific, wrong, confident-looking headline. The band
  // is genuinely correct, so it is kept; the "+" marks the cup as a
  // lower bound rather than an answer.
  //
  // ITEM 5g: the BAND ladder is checked first, for the reason
  // styleAdjustment.js's matching branch spells out — past the top of the
  // band ladder the cup is not a lower bound needing a "+", it is an
  // over-estimate produced by a band that was pulled away from the body, so
  // printing it at all would be the confident wrong headline this whole
  // mechanism exists to prevent. The band alone is true as a floor.
  //
  // Phase 131: the flag fires below the ladder's floor too, where the band was
  // pulled UP and is a ceiling. "28+" would claim the opposite, so the headline
  // mirrors styleAdjustment.js's branch.
  const shown = baseSizeShown(measurements, size);
  sizeLabel.textContent = shown.label;
  sizeSub.textContent = shown.sub;
  resultView.hidden = false;
  formView.hidden = true;
  syncMoreRow('result');

  resetProductSection();
  checkForProductMatch(measurements);
  renderGarmentBreakdown(measurements);
  showMeasuredNotes(measurements);
}

/**
 * Populates the "See your size for every bra type" section — always
 * shown once measurements are saved, independent of whether the user
 * is on a recognized product page (it's part of the base result, not
 * the per-product recommendation). calculateAllGarmentTypeSizes()
 * comes from src/garmentTypeSizing.js.
 */
function renderGarmentBreakdown(measurements) {
  Promise.all([
    fetch(GARMENT_TYPES_URL).then((res) => res.json()),
    fetch(STYLE_MODIFIERS_URL).then((res) => res.json()),
  ]).then(([garmentTypesDoc, styleModifiers]) => {
    const rows = calculateAllGarmentTypeSizes(measurements.underbust, measurements.bust, garmentTypesDoc, styleModifiers);
    garmentBreakdownList.innerHTML = '';
    rows.forEach((row) => {
      const li = document.createElement('li');

      const name = document.createElement('strong');
      name.textContent = `${row.displayName}: `;
      li.appendChild(name);

      li.appendChild(document.createTextNode(row.label || row.noSizeLabel || 'No letter size'));

      if (row.note) {
        const note = document.createElement('span');
        note.className = 'garmentRowNote';
        note.textContent = `: ${row.note}`;
        li.appendChild(note);
      }

      garmentBreakdownList.appendChild(li);
    });
  });
}

// confidenceClass(), styleFitBadgeText(), styleFitExplanation(),
// availabilityInfo() come from src/badgeCopy.js; confidenceTierLegend()
// comes from src/chartMatcher.js — both loaded before this file in
// popup.html, kept in their own pure modules rather than inline here
// since popup.js itself has top-level DOM/chrome API calls and can't
// be safely require()'d in Node for testing.

/**
 * Fix 4: renders the confidence badge's popover as a small, FIXED
 * legend (all four tiers, one phrase each) instead of a per-product
 * sentence — the current match's own tier is visually highlighted so
 * a viewer can see at a glance where their result landed relative to
 * every other possible tier.
 *
 * @param {string} currentConfidence - adjusted.confidence
 */
function renderConfidenceLegend(currentConfidence, badgeWords) {
  styleFitPopover.innerHTML = '';
  // Phase 380, Stage 4 (item 9): a badge that is not a fit rating gets its own
  // row first (src/chartMatcher.js NON_RATING_LEGEND), which the four tiers below
  // never explained.
  // The 1.1.0 audit's words (N23): a swim or underwear card gives its badge as words ("Good Match").
  const shownBadge = badgeWords || styleFitBadgeText(currentConfidence);
  const nonRating = (typeof NON_RATING_LEGEND !== 'undefined' && Object.prototype.hasOwnProperty.call(NON_RATING_LEGEND, shownBadge))
    ? [{ tier: shownBadge, phrase: NON_RATING_LEGEND[shownBadge] }] : [];
  nonRating.concat(confidenceTierLegend()).forEach(({ tier, phrase }) => {
    const row = document.createElement('div');
    row.className = 'confidenceLegendRow';
    if (shownBadge === tier) row.classList.add('confidenceLegendRow--current');

    const tierEl = document.createElement('span');
    tierEl.className = 'confidenceLegendTier';
    tierEl.textContent = tier;

    const phraseEl = document.createElement('span');
    phraseEl.className = 'confidenceLegendPhrase';
    phraseEl.textContent = phrase;

    row.appendChild(tierEl);
    row.appendChild(phraseEl);
    styleFitPopover.appendChild(row);
  });
}

/**
 * Fix 5's short, accurate per-relation reason — deliberately different
 * (and shorter) than sizeAvailability.js's own noteForRelation(),
 * which is verbose detail meant for the "why is this substituted"
 * explanation. This compact list needs a 3-5 word reason, correctly
 * distinguishing which direction each real relation actually is
 * (e.g. a sister size UP means a bigger band/more room there; a
 * same-band swap to a SMALLER cup means a snugger fit, not roomier).
 *
 * Phase 326: each row is now a reason to try the size, in how it would feel,
 * not only what it is. The owner's own sentences, kept as written apart from
 * two changes. "Same band as now" became "on the same band", because in a
 * substituted result the row is stepped from the calculated size, not the
 * headline, and "now" read as the headline (the heading names the right size,
 * see pendingNearbyHeadline). The letter size up lost its semicolon. Each
 * claim is relative to the size the row was stepped from, which is what
 * `relation` describes: a sister size moves band and cup letter in opposite
 * directions and keeps the volume, a same-band row keeps the band number, and
 * a band-only row keeps the cup letter while the band, and so the volume,
 * changes. "If you'd like" keeps it a preference, never a claim about her fit.
 * selectAlternateCandidates() never picks a band-only row today, and the two
 * cases are here so that a row can never render with no reason at all.
 */
function shortReasonForRelation(relation) {
  switch (relation) {
    case 'sister-size-up': return "Worth trying if you'd like a little more room around the band, with the same overall cup volume.";
    case 'sister-size-down': return "Worth trying if you'd like a snugger band, with the same overall cup volume.";
    case 'same-band-larger-cup': return "Worth trying if you'd like a little extra room through the cup, on the same band.";
    case 'same-band-smaller-cup': return "Worth trying if you'd like a closer, less full fit through the cup, on the same band.";
    case 'band-up-same-cup': return "Worth trying if you'd like more room all around, band and cup both.";
    case 'band-down-same-cup': return "Worth trying if you'd like things a bit closer all around, band and cup both.";
    // Phase 23 Fix 2: the alpha-sized equivalents.
    case 'size-up': return "Worth trying if you'd like a little more room to move, in the next size up.";
    case 'size-down': return "Worth trying if you'd like a closer, more fitted feel.";
    default: return '';
  }
}

/**
 * This phase's Fix 1 (real bug): "Considering another size?" used to
 * always show a fixed pair, unconditionally, on every style-adjusted
 * product — but since styleAdjustment.js only ever shifts the CUP,
 * never the band, the "same-band cup swap" alternate it computed was
 * ALWAYS exactly the user's pre-adjustment base size (a guaranteed
 * mathematical consequence, identical for a given user across every
 * push-up/plunge/balconette product they look at — see
 * sizeAvailability.js's selectAlternateCandidates() for the full
 * root-cause writeup and its own test proving this against a real
 * grid). Renders whatever the caller already decided is genuinely
 * worth showing (selectAlternateCandidates()'s own output) — this
 * function is presentation-only now, no filtering logic left here.
 */
/**
 * Phase 57: what these sizes are being compared WITH, said out loud.
 *
 * Each row reads as a comparison ("A snugger cup", "More room around the
 * band, same cup volume") and every one of them is relative to the
 * recommendation above, never to the shopper's own calculated size. That
 * relationship was left to be inferred, and the calculated size sits in its
 * own block several lines further down, so there was nothing on screen
 * connecting the two.
 *
 * Two real cases, and they need different sentences. Where the
 * recommendation IS the calculated size, which after the cup-shift audit is
 * the common case for a band/cup style, saying so is the whole answer.
 * Where they differ, because the size is alpha-sized or a chart matched or
 * stock forced a substitution, the calculated size has to be named
 * separately or it goes unmentioned entirely.
 *
 * Phase 326: "relative to the recommendation above" held only where the
 * calculated size is sold. Where a substitute leads, every row is stepped
 * from the calculated size instead, so the caller now passes that size as
 * `headlineLabel` there (the size-override path passes the chosen size, which
 * its rows are stepped from).
 *
 * Phase 330: the second size is named for what it is. The calculated render
 * passes her base size (before any style adjustment), which the calculation
 * panel's "Your base size" step and Phase 321's routing line both call her
 * base size, so the heading does too; it used to say "calculated size" for
 * it, the same 38B under two names on one card. The size-override path
 * passes the calculated size (after the adjustment), which its own
 * "Measured calculated 34B for you." line calls calculated, and keeps that.
 *
 * Phase 408 (Dan's decision, 2026-10-09): where either size is hers in the
 * store's own label, the heading names the size she knows it by too
 * (src/badgeCopy.js storeLabelFor()): "Nearby sizes, compared with 32F here
 * (your 32DDD)".
 *
 * @param {string} headlineLabel - the size the rows are compared with
 * @param {string|null} baseLabel - the shopper's own size
 * @param {'base'|'calculated'} [baseKind] - which of her sizes baseLabel is
 * @param {string|null} [headlineOwn] - Phase 408: headlineLabel in Measured Size's letters, where it is her size
 * @param {string|null} [baseOwn] - Phase 408: baseLabel in Measured Size's letters
 */
function composeNearbySizesLabel(headlineLabel, baseLabel, baseKind = 'calculated', headlineOwn = null, baseOwn = null) {
  if (!headlineLabel) return 'Nearby sizes';
  const labelled = (own, store) => (typeof storeLabelFor === 'function' ? storeLabelFor(own, store) : null);
  const headlineHere = labelled(headlineOwn, headlineLabel);
  if (baseLabel && baseLabel !== headlineLabel) {
    const baseHere = labelled(baseOwn, baseLabel);
    return `Nearby sizes, compared with ${headlineHere ? headlineHere.named : headlineLabel}. Your ${baseKind === 'base' ? 'base' : 'calculated'} size is ${baseHere ? `${baseHere.own}, labelled ${baseHere.store} here` : baseLabel}.`;
  }
  return headlineHere ? `Nearby sizes, compared with ${headlineHere.named}` : `Nearby sizes, compared with your ${headlineLabel}`;
}

/**
 * Phase 442: her sister sizes one band from her own size on this result, the
 * looser band first: gridResult.sisterSizes, else the one sister the stock step
 * put among the candidates.
 *
 * @param {object|null} gridResult
 * @returns {object[]}
 */
function sisterSizesOf(gridResult) {
  if (!gridResult) return [];
  const isSister = (c) => c && /^sister-size-(up|down)$/.test(c.relation || '') && typeof c.band === 'number';
  if (Array.isArray(gridResult.sisterSizes) && gridResult.sisterSizes.length) return gridResult.sisterSizes.filter(isSister).slice(0, 2);
  const one = Array.isArray(gridResult.candidates) ? gridResult.candidates.find(isSister) : null;
  return one ? [one] : [];
}

/**
 * Phase 442 (Dan's decision, 2026-10-18): the sister line in at most two lines
 * on the phone, three in a computer's popup (sisterLineLimit()). The longest of
 * sisterSizeLineVariants() that fits is shown: with each size's stock words,
 * without them, then the short form. Measured from the line boxes
 * of its own text, so at whatever text size the card is drawn; again whenever
 * the line's box changes size (the card shown, the text made larger), since a
 * hidden card has no lines to count.
 *
 * @param {HTMLElement} el
 * @param {string[]} variants
 */
function fitSisterSizeLine(el, variants) {
  el._sisterVariants = variants;
  if (!variants.length) {
    el.textContent = '';
    el.hidden = true;
    return;
  }
  el.hidden = false;
  pickSisterSizeLine(el);
  if (!el._sisterObserved && typeof ResizeObserver === 'function') {
    el._sisterObserved = true;
    let width = 0;
    new ResizeObserver((entries) => {
      const now = Math.round(entries[0].contentRect.width);
      if (now === width) return;
      width = now;
      pickSisterSizeLine(el);
    }).observe(el);
  }
}

function sisterLineCount(el) {
  if (!el.firstChild || typeof document.createRange !== 'function') return 0;
  const range = document.createRange();
  range.selectNodeContents(el);
  return new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
}

/**
 * Phase 442's follow-up (Dan's decision, 2026-10-18): Chrome's and Firefox's
 * popup give the line a 218 px column, where even one sister in his words needs
 * three lines, so there it may take three and keep its words and stock; the phone
 * card (src/browserCompat.js marks its sheet `data-sheet="phone"`: Safari on the
 * iPhone, Firefox for Android) keeps two.
 *
 * @returns {number}
 */
function sisterLineLimit() {
  return document.documentElement.getAttribute('data-sheet') === 'phone' ? 2 : 3;
}

function pickSisterSizeLine(el) {
  const variants = el._sisterVariants || [];
  const limit = sisterLineLimit();
  for (const text of variants) {
    el.textContent = text;
    if (sisterLineCount(el) <= limit) return;
  }
}

// Phase 448: a band/cup row's way, by its relation to the size it was stepped from.
const BAND_CUP_ROW_WAY = Object.freeze({ 'sister-size-up': 'looser', 'sister-size-down': 'firmer', 'same-band-larger-cup': 'cupUp', 'same-band-smaller-cup': 'cupDown' });

/**
 * Phase 448 (Dan's brief, item 2c): the band/cup sizes "See nearby sizes" picks
 * its one up and one down from (src/badgeCopy.js nearbyBandCupRows(), once the
 * card's line is known): her sister sizes one band away the listing makes (both,
 * where her own size is on the card, gridResult.sisterSizes), then the stock
 * step's other sister and same-band sizes, each with its own stock where the page
 * states it (never her size's).
 *
 * @param {object|null} gridResult
 * @param {object[]} sisters - sisterSizesOf(), where her own size is on the card
 * @param {object|null} [grid] - the page's grid: where it shows stock size by size (Target's chips,
 *   `stockShownPairs`), each size's own `stockUnread` says, whatever her size's stock (442.2)
 * @returns {object[]}
 */
function nearbyBandCupSizes(gridResult, sisters, grid) {
  if (!gridResult || !Array.isArray(gridResult.candidates)) return [];
  const stockShown = !gridResult.stockUnconfirmed || !!(grid && Array.isArray(grid.stockShownPairs));
  // Phase 453 (Dan, 2026-10-20): "Worth trying" only within one step of her size
  // (SIZING_CONSTANTS.sizeSteps(): her sister size one band away, or one cup on her
  // band). The stock step keeps alternates on her band up to 4" (Phase 380, K18), and a
  // row's words say "one cup letter", so a size two cups away is never a row.
  const her = gridResult.trueSize && typeof gridResult.trueSize.band === 'number' ? gridResult.trueSize : null;
  const ladder = SIZING_CONSTANTS.CUP_LETTERS;
  const oneStep = (c) => {
    if (!her || ladder.indexOf(c.cup) === -1 || ladder.indexOf(her.cup) === -1) return true;
    const bandDiff = (c.band - her.band) / 2;
    const volumeDiff = bandDiff + (ladder.indexOf(c.cup) - ladder.indexOf(her.cup));
    return SIZING_CONSTANTS.sizeSteps(bandDiff, volumeDiff) <= SIZING_CONSTANTS.MAX_LEAD_STEPS;
  };
  const pool = [...(sisters || []), ...gridResult.candidates]
    .filter((c) => c && typeof c.band === 'number' && c.cup && BAND_CUP_ROW_WAY[c.relation] && oneStep(c));
  const seen = new Set();
  return pool.filter((c) => (seen.has(c.label) ? false : (seen.add(c.label), true)))
    .map((c) => ({ ...c, nearbyBandCup: true, inStock: (stockShown && !c.stockUnread) ? true : null }));
}

function renderAlternateSizes(alternates, headlineLabel, baseLabel, baseKind) {
  if (considerAnotherSizeLabelEl) {
    considerAnotherSizeLabelEl.textContent = composeNearbySizesLabel(headlineLabel, baseLabel, baseKind, pendingNearbyHeadlineOwn, pendingNearbyBaseOwn);
  }
  alternateSizeList.innerHTML = '';
  // Phase 328: read at the click, from the "why" line as it stands then.
  // Phase 449: or from the card's edge line, where the "why" no longer says it.
  const argued = whyLineArguedAlternate(fitExplanationEl.textContent, pendingNearbyMatchDetail)
    || (typeof cardLineArguedAlternate === 'function' ? cardLineArguedAlternate(stockStatusNoteEl.textContent, pendingNearbyMatchDetail) : null);
  alternates.forEach((c) => {
    const li = document.createElement('li');
    const sizeEl = document.createElement('span');
    sizeEl.className = 'altSizeLabel';
    sizeEl.textContent = c.label;
    const reasonEl = document.createElement('span');
    reasonEl.className = 'altSizeReason';
    // Phase 442 (Dan's decision): each sister size its own sentence, with its own stock.
    // Phase 448 (Dan's brief, item 2d): a band/cup row says what changes in plain
    // letters, then one reason to try it, then its stock where the page states it.
    const bandCupWay = c.way || BAND_CUP_ROW_WAY[c.relation] || null;
    reasonEl.textContent = (bandCupWay && typeof nearbyBandCupReason === 'function')
      ? nearbyBandCupReason({ way: bandCupWay, inStock: c.way ? c.inStock : null })
      : nearbyRowReason(c, shortReasonForRelation(c.relation), argued);
    li.appendChild(sizeEl);
    li.appendChild(reasonEl);
    alternateSizeList.appendChild(li);
  });
}

// ===========================================================================
// This phase's Fix 7: the click-only "See nearby sizes ›" reveal.
// showProductMatch() computes the real alternates for whatever product
// is currently showing and stashes them here; the actual DOM reveal is
// wired ONCE at module load (same pattern as the signal badges above)
// rather than re-attaching a listener on every render.
// ===========================================================================
let pendingNearbyAlternates = [];
// Phase 57: the sizes the list is comparing against, stashed with it for
// the same reason the alternates are: the reveal happens on a click, long
// after the render that computed them.
let pendingNearbyHeadline = null;
let pendingNearbyBase = null;
// Phase 328: the match detail behind the "why" line, so a row that line has
// already argued for is not argued for twice (src/badgeCopy.js's
// whyLineArguedAlternate()).
let pendingNearbyMatchDetail = null;

// Phase 330: which of her sizes pendingNearbyBase is ('base' or 'calculated').
let pendingNearbyBaseKind = 'calculated';
// Phase 408: the same two sizes in Measured Size's letters, where they are hers.
let pendingNearbyHeadlineOwn = null;
let pendingNearbyBaseOwn = null;

seeNearbySizesLink.addEventListener('click', () => {
  if (considerAnotherSize.hidden) {
    renderAlternateSizes(pendingNearbyAlternates, pendingNearbyHeadline, pendingNearbyBase, pendingNearbyBaseKind);
    considerAnotherSize.hidden = false;
    seeNearbySizesLabelEl.textContent = 'Hide nearby sizes';
  } else {
    considerAnotherSize.hidden = true;
    seeNearbySizesLabelEl.textContent = 'See nearby sizes';
  }
});

/**
 * This phase's Fix 2: the calculation panel restructured as a clear
 * linear narrative (measurements -> base size -> this product's
 * adjustment -> recommended), replacing the old flat bullet dump. The
 * old "Confidence: X" line is gone entirely — the confidence badge at
 * the top of the card already covers it; restating it here a second
 * time, with different framing, was redundant. A <dl> (not <ul>) is
 * the correct semantic shape for a sequence of label/value steps.
 *
 * "Recommended" shows adjusted.label — the STYLE CALCULATION's own
 * output — deliberately not whatever the grid-availability check
 * later substitutes it with (the headline/trueSizeLine already own
 * that separate concern: "what's actually in stock"). This panel only
 * ever documents how the SIZE was calculated, not what's purchasable.
 *
 * fitInstructionNote (a real, previously-shipped feature — conditional
 * "if you're between sizes" / vague "runs small" signals from
 * fitInstructionParser.js) is preserved as its own trailing "Also
 * note" step when present, now exposed as its own field on `adjusted`
 * rather than needing to be parsed back out of the old concatenated
 * `explanation` string.
 *
 * A later phase's Part 2 (source-evidence auditability): the specific
 * source text this extraction actually saw, which of the pipeline's
 * real extraction paths produced it, and when — plain, factual steps
 * appended to this SAME existing deep panel (never a new default-
 * visible element). Degrades gracefully: `provenance` (or its source
 * snippet) missing simply omits these two steps entirely, rather than
 * rendering an empty/broken line — every other step above still
 * renders normally either way.
 *
 * This phase's Fix 2 (real bug, live-confirmed on the Bombshell
 * substitution case): the panel used to always end on `adjusted.label`
 * — the pre-substitution CALCULATED size — even when the headline
 * above was actually recommending a different, in-stock substitute
 * (e.g. headline 36DDD, panel ending "Recommended: 34G"). That's not
 * just unclear, it's a factually wrong final step. Now takes the real
 * headline label as its own parameter: when it differs from
 * `adjusted.label`, the panel relabels the calculated size as
 * "Calculated need" and adds a genuine final "Recommended (in stock)"
 * step naming the ACTUAL recommendation — so the panel's last
 * displayed value always matches the headline, in both the direct and
 * substituted cases.
 *
 * This phase's Fix 1/3/4 (three real bugs, all traced to the same root
 * cause): Source/Detected-via used to be gated only on
 * `provenance.sourceSnippet` being non-empty — true for nearly every
 * real product regardless of whether anything product-specific was
 * actually used (Fix 4), and used content.js's raw chart-only
 * extractionTier verbatim even when a genuinely different extraction
 * path (the magnitude parser) actually produced the result (Fix 3), and
 * could render the literal string "undefined" for a stale cache entry
 * missing the field entirely (Fix 1). provenanceDetectionLabel()
 * (src/badgeCopy.js) is now the single place that decides whether these
 * two steps say anything at all, and what — gated additionally on
 * `adjusted.confidenceFactors` being real (nothing product-specific was
 * found at all when it's null) and never falling back to a raw
 * undefined/empty value.
 *
 * @param {{underbust:number, bust:number}} measurements
 * @param {object} adjusted - styleAdjustment.js's getAdjustedSize() result
 * @param {{label:string}} baseSize - the PRE-adjustment base size (brandFormula's/fitEngine's raw calculation)
 * @param {{sourceSnippet:string, extractionTier:string, timestamp:number}|null} [provenance] - content.js's response.provenance
 * Phase 134: sizes are written through `showLabel`, which is src/cupDisplay.js's
 * brand-letter conversion for a brand that declares one (Knix) and the plain
 * label for every other. `headlineLabel` stays in THIS project's letters, so
 * the "did a substitution happen" comparison below is between two internal
 * labels, never between an internal label and a converted one.
 *
 * @param {string} headlineLabel - the headline size's INTERNAL label — may differ from adjusted.label when a substitution occurred
 * @param {function({label:string}):string} [showLabel] - Phase 134: the label to put on screen for a size
 * @param {string} [headlineText] - Phase 134: the headline as displayed (productSizeLabel.textContent)
 * @param {string|null} [feedFactText] - Phase 239: src/shopifyVariantFeed.js's sentence for the calculated size, or null
 * @param {string|null} [projectedLetterText] - Phase 303: the retailer's own letter the calculated size projected onto, only when a different letter was recommended in its place
 * @param {string|null} [brandDisplayName] - Phase 302: the brand whose own size calculator gave baseSize, when one did
 */
function renderCalculationDetail(measurements, adjusted, baseSize, provenance, headlineLabel, showLabel, headlineText, feedFactText, projectedLetterText, brandDisplayName, stockUnconfirmed) {
  const show = typeof showLabel === 'function' ? showLabel : (size) => size.label;
  calculationDetailList.innerHTML = '';

  const addStep = appendCalculationStep;

  addStep('Your measurements', measurementsAsEntered(measurements, 'list'));
  // Phase 350: in the brand's letters, joined to the caption's (src/badgeCopy.js).
  addStep('From your measurements', baseSizeStepText(baseSize, show(baseSize), brandDisplayName));
  // Phase 308: where the chart used has no single size for her.
  const brandChartGapDetail = brandChartGapDetailText(adjusted.confidenceFactors);
  if (brandChartGapDetail) {
    addStep('Size chart used', brandChartGapDetail);
  }
  // composeAdjustmentSummary() comes from src/badgeCopy.js — Fix 3's
  // own generic-convention-vs-specific-product-claim distinction lives
  // there, shared with the always-visible Level 1 sentence above.
  addStep("This product's adjustment", composeAdjustmentSummary(adjusted.confidenceFactors));

  // The non-competing attributes the classifier resolved alongside the
  // primary style (a bra can be a balconette AND unlined AND underwire
  // at once). Deliberately HERE rather than in the always-visible "why"
  // line, which stays one clean sentence; this panel is the one that
  // exists for people who want the fuller picture. Until now this text
  // was spliced into adjusted.explanation, which nothing in this popup
  // renders, so the work was invisible in the product.
  if (adjusted.styleAttributeNote) {
    addStep('Also described as', adjusted.styleAttributeNote);
  }

  // How much this listing gave us to work with. A real signal, correctly
  // computed, that was briefly rendered as an always-visible line under
  // the badge and did not belong there: "Basic chart" on the surface of
  // an otherwise confident result reads as unexplained doubt, and there
  // is nothing a shopper can do with it. It belongs here for exactly the
  // reason the attribute clause above does, so it uses the same step.
  //
  // Exactly one of the two can be present: chartQuality when a real
  // per-listing chart was read, detailQuality when none was and the
  // product's own details are what we had. A result carrying neither (a
  // 'No style detected' badge re-derived from the size grid, say) adds
  // no step at all rather than a guess about evidence never gathered,
  // and qualityDetailText() is a whitelist, so an unrecognised value
  // adds nothing either.
  const qualityDetail = qualityDetailText(adjusted.chartQuality || adjusted.detailQuality);
  // Phase 350: with no chart, the line names where the STYLE was read, and a
  // "Sizing data used" label over it read as though the retailer had named
  // her size (SKIMS's Teardrop Push-Up, "32F"). No size came from there.
  if (qualityDetail) {
    addStep(adjusted.chartQuality ? 'Sizing data used' : 'Style identified from', qualityDetail);
  }

  // Fix 2: the panel's LAST step must always equal the real headline.
  // Phase 257: a "Not a bra size" result shows no headline, so the panel ends
  // without a "Recommended" step; "Your base size" above still names the size.
  // Phase 308: nor one the chart gives no single size.
  if (!adjusted.outOfScope && !adjusted.brandChartGap) {
    if (headlineLabel && headlineLabel !== adjusted.label) {
      addStep('Your size here', show(adjusted));
      // Phase 303: on a projected letter, the need above is band and cup and
      // the recommendation is a different letter, so the letter in between,
      // the one she actually measured as here, is named rather than skipped.
      if (projectedLetterText) {
        addStep('Your letter size here', `${projectedLetterText}, which isn't available here`);
      }
      // Phase 367, Part 4: not "(in stock)" where the page shows no stock for it.
      addStep(stockUnconfirmed ? 'Recommended' : 'Recommended (in stock)', headlineText || headlineLabel);
    } else {
      // Phase 383 (item 1): on a listing sold by band alone the recommendation
      // is its band ("36"); her band and cup, 36DDD, is a cup it never states.
      const bandOnlyShown = adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail
        && adjusted.confidenceFactors.matchDetail.type === 'bandOnly' && headlineText;
      addStep('Recommended', bandOnlyShown || show(adjusted));
    }
  }

  // Phase 239: never made, or sold out, for the calculated size, from a Shopify
  // store's own variant list. No step at all anywhere that list was not read.
  if (feedFactText) {
    addStep('About your size here', feedFactText);
  }

  if (adjusted.fitInstructionNote) {
    addStep('Also note', adjusted.fitInstructionNote);
  }

  // Phase 22 Fix 4: provenanceFor() (src/badgeCopy.js) is the single
  // decision for whether these two steps may say anything at all, and
  // what — including naming the RIGHT source (a chart-based result
  // cites the chart, not the prose description).
  const sourceProvenance = provenanceFor(adjusted.confidenceFactors, provenance && provenance.extractionTier);
  if (provenance && provenance.sourceSnippet && sourceProvenance) {
    const readDate = new Date(provenance.timestamp).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    addStep('Source', `${sourceProvenance.sourceLabel}, read ${readDate}.`);
    // Phase 433 (the final audit's S9): the extraction tier's internal name ("generic
    // heuristic") was shown here as "Detected via"; the Source step above says what she needs.
  }
}

/**
 * Phase 382 (K19): the nearby letter rows this listing has in stock, where it
 * marks its sold-out options (a grid with both offered and available letters);
 * a listing that marks none keeps every row. The rows are the chart's letters,
 * and a plain letter listing's showed its sold-out ones.
 *
 * @param {Array<{label:string, relation:string}>} rows
 * @param {object|null} alphaGrid - response.alphaGrid
 * @returns {Array<{label:string, relation:string}>}
 */
function nearbyLettersInStock(rows, alphaGrid) {
  if (!alphaGrid || !Array.isArray(alphaGrid.offeredLabels) || !Array.isArray(alphaGrid.availableLabels)) return rows;
  const canon = (label) => {
    const upper = String(label || '').trim().toUpperCase();
    return SIZING_CONSTANTS.LETTER_SPELLINGS[upper] || upper;
  };
  const inStock = new Set(alphaGrid.availableLabels.map(canon));
  return rows.filter((row) => inStock.has(canon(row.label)));
}

/**
 * Renders the per-product result per this phase's layout (size,
 * confidence badge, availability, "Why this size?" click-through, then
 * "Considering another size?" — see popup.html's own comment for the
 * full explicit order) and its three real availability states (size
 * available / size unavailable with closest shown / the whole product
 * unavailable).
 *
 * Brand-data trust ("how do we know this retailer's real sizing") is
 * deliberately NOT a separate visual signal — it's implicit in the
 * confidence badge itself. "Best Match" (internally 'Great match')
 * comes only from chartMatcher.js's position scoring on a size chart,
 * a live-verified brand formula, or a brand calculator's verified
 * letter table (styleAdjustment.js). "Strong Match" ('Good match')
 * needs no chart: decideAnswer.js's ratedByWhatWasConfirmed() gives it
 * to her own size found on the listing and in stock.
 *
 * @param {object} product - response.product from content.js
 * @param {object} adjusted - styleAdjustment.js's getAdjustedSize() result
 * @param {object|null} gridResult - sizeAvailability.js's findAvailableSize() / src/alphaSizeAvailability.js's findAvailableAlphaSize() result, or null
 * @param {'alpha-sized'|'no-grid-data'|'no-size-resolved'|'not-sized-like-a-bra'|null} gridSkippedReason - Phase 262: 'not-sized-like-a-bra' is set by this function itself, never by a caller, when an out-of-scope result arrived with a grid verdict attached
 * @param {boolean} [productUnavailable] - content.js's detectProductUnavailable()
 * @param {{underbust:number, bust:number}} measurements - raw, for Level 2's own detail
 * @param {{sourceSnippet:string, extractionTier:string, timestamp:number}|null} [provenance] - a later phase's Part 2: content.js's response.provenance, threaded through to Level 2 only
 * @param {{label:string}} baseSize - this phase's Fix 1/2: the PRE-adjustment base size (brandFormula's/fitEngine's raw calculation) — needed both to exclude it from "Considering another size?" (it's a guaranteed mathematical restatement, not a real alternative) and to show it as its own step in the calculation narrative
 * @param {{state:string, unitsLeft?:number}|null} [stockStatus] - Phase 52's stockStatus.js classification of what the retailer itself says about stock, when it says anything
 * @param {{label:string, availableLabels:string[]}|null} [alphaProjection] - Phase 61: set when gridResult came from projecting a calculated band/cup onto this retailer's own alpha sizing (src/styleAdjustment.js's projectVerifiedAlphaLabel()) rather than a direct band/cup grid match — lets "see nearby sizes" ask adjacentAlphaSizes() the same way a genuinely alpha-sized result already does, instead of selectAlternateCandidates()'s band/cup-only relation vocabulary, which this gridResult's candidates don't use
 * @param {object|null} [brandEntry] - Phase 134: this listing's brands.json entry, read ONLY to show sizes in the brand's own cup letters (src/cupDisplay.js). Nothing computed here reads it
 * @param {{grid:object|null, alphaGrid:object|null, variantFeed?:object|null}|null} [grids] - Phase 239: variantFeed is content.js's Shopify variant list, read only for the calculation panel's never-made/sold-out step. Phase 237: content.js's raw response.grid and response.alphaGrid, read by the size override layer, which looks a shopper-chosen size up in them, and (Phase 339) by the nearby-sizes rows, to name a letter the way a paired listing sells it. The calculated result itself never reads them here; gridResult already carries its answer
 */
function showProductMatch(product, adjusted, gridResult, gridSkippedReason, productUnavailable, measurements, provenance, baseSize, stockStatus, alphaProjection, brandEntry, grids) {
  // Phase 237: kept so choosing or clearing a size can re-render this same
  // result in place, without a new read of the page.
  lastProductMatchArgs = [product, adjusted, gridResult, gridSkippedReason, productUnavailable, measurements, provenance, baseSize, stockStatus, alphaProjection, brandEntry, grids];
  // Phase 24 Fix 1: this function IS the moment a real result becomes
  // visible, so it clears the loading UI itself rather than trusting
  // every caller to have already done so. Belt-and-braces alongside
  // renderState()'s single settle point, because the bug being fixed
  // here was precisely "one path forgot".
  hideLoadingState();
  // Phase 451 (Dan, release 1.0.4 rebuilt, item 1): without the size the store
  // writes into the name ("... SE6990 - Beige 34A: ..." above "Your size 32DDD").
  productName.textContent = typeof displayedProductName === 'function' ? displayedProductName(product.name) : product.name;

  // Phase 262 (Phase 257's "Found, not fixed", live-confirmed on Athleta's
  // Transcend Crossback Built-In Bra Tank, athleta.gap.com, 2026-09-19):
  // out-of-scope outranks any availability verdict, because the two answer
  // different questions and only one of them was actually asked.
  //
  // An out-of-scope result carries the shopper's own base bra size as its
  // label (styleAdjustment.js's outOfScope branch keeps baseSize.label so the
  // calculation panel can still name it) with band and cup null. The caller's
  // band == null branch therefore looks that label up in whatever grid the
  // page did publish, and a garment sold in clothing sizes publishes a
  // perfectly readable one: "32DD" against ['XS','S','M','L','XL'] comes back
  // 'out-of-range'. True of the lookup, and the lookup should never have run,
  // since "this listing is not sold in band and cup sizes" is exactly what the
  // out-of-scope classification already said. Taken at face value it made
  // notActionable true, which hid the "Not a bra size" badge and left a greyed
  // "32DD" as the entire answer: the one render of this state that explains
  // nothing, on the state that exists to explain.
  //
  // Dropped here, before anything below reads it, so all four out-of-scope
  // styles render the same way whether or not the page has a readable grid,
  // which is the render Phase 257 built and verified. Deliberately NOT applied
  // to productUnavailable: a listing that is genuinely gone is a fact about the
  // listing rather than a verdict about a size. (Phase 329 hides the size on
  // such a listing too, in noSizeToShow below, not by touching this.)
  if (adjusted && adjusted.outOfScope && gridResult) {
    gridResult = null;
    gridSkippedReason = 'not-sized-like-a-bra';
  }

  const outOfRange = gridResult && gridResult.status === 'out-of-range';
  // Phase 383 (Dan's decision at the merge of Phases 381 and 382, item 2): a
  // listing sold in one size only shows no size: her own size greyed under
  // "Your size", with the line saying why, and no closest size.
  const oneSizeOnly = gridSkippedReason === 'one-size-only';
  // Phase 383 (item 1): a listing sold by band alone (decideAnswer.js).
  const bandOnlyCard = !!(gridResult && gridResult.bandOnly);
  // A discontinued/out-of-stock LISTING makes every size on it equally
  // non-actionable, same visual treatment (and same reasoning) as the
  // existing out-of-range case — a confidence badge and "why" have
  // nothing purchasable left to explain either way.
  const notActionable = outOfRange || productUnavailable || oneSizeOnly;

  // --- Confidence badge — hidden entirely when nothing is actionable.
  // This phase's Fix 1 (real bug, live-confirmed on a real Old Navy
  // balconette bra): an unrecognized/no-shift style used to always
  // show 'No style detected' here, hiding a real confidence signal
  // even when this listing has a genuine, readable band/cup selector.
  // gridMatchConfidence() (src/sizeAvailability.js) reuses the SAME
  // grid-match quality already computed for every candidate — only
  // when there's truly no usable grid data does the badge stay hidden. ---
  //
  // Phase 44: WHICH of those outcomes happened is now recorded and reported.
  // The badge and the internal confidence value are deliberately different
  // things, and a diagnostic showed both without saying why they differed:
  // two products with an identical `internalConfidenceValue: "No style
  // detected"` produced a "Strong Match" badge and no badge at all, and the
  // report gave no way to see that the deciding input was the size grid.
  // They looked like a contradiction, and cost real time to chase.
  let displayConfidence = adjusted.confidence;
  let showConfidenceBadge = !notActionable;
  let badgeSource = 'the style this listing was classified as';
  // Phase 411: the step below that last moved the badge, for its words (ratingReasonKey()).
  let ratingCause = null;
  if (!showConfidenceBadge) {
    badgeSource = 'hidden: nothing on this listing is purchasable, so there is no recommendation to rate';
  } else if (adjusted.confidence === 'No style detected') {
    const fallbackConfidence = gridMatchConfidence(gridResult);
    if (fallbackConfidence) {
      // Phase 45: CAPPED, not promoted.
      //
      // Everywhere else in this project "Strong Match" means a real chart or
      // grid was consulted AND the garment's own style-specific fit was
      // accounted for. Here style classification failed outright, so no
      // cut-specific adjustment ever ran. What is genuinely confirmed is
      // narrower: this size is purchasable somewhere on the page. That is a
      // real signal and worth showing, which is why the badge is not hidden,
      // but it is not the claim "Strong Match" makes everywhere else.
      //
      // Rating confidence on grid PRESENCE rather than on understanding the
      // cut is the same shape of thing this project's confidence-honesty
      // principle rules out elsewhere. A cap rather than a fixed value:
      // gridMatchConfidence can already return something lower than this
      // (a same-band cup step, or an uncertain match), and a lower rating
      // must stay lower rather than being lifted to meet the ceiling.
      displayConfidence = fallbackConfidence === 'Good match' ? 'Likely fits' : fallbackConfidence;
      ratingCause = 'noStyleGrid';
      badgeSource = "capped at 'Likely fits' from this listing's own size grid: no style was detected, so only the size was confirmed against a real selector and nothing about the cut was";
    } else {
      showConfidenceBadge = false;
      badgeSource = 'hidden: no style was detected AND this listing has no readable size grid, so there is nothing to rate';
    }
  }

  // Phase 380, Stage 4 (Dan's decision on scope section 6, item 9, B19): no
  // "Not carried here" label on a card that shows a size in stock. Her band is
  // past the brand's own range and her size is not made here, and the size shown
  // is its sister size, which the card's line says ("Your 40FF isn't made here;
  // 38G is its sister size."); it is rated as her own size not found here is,
  // Possible Match (item 2), and capped as any substitute is below.
  // Phase 444 (Phase 445's group C): and where the page doesn't show that
  // size's stock (Target before its stock answer: `stockUnconfirmed`), the size
  // is still one the listing makes, so it isn't "Not carried here", struck: the
  // card is the same, its stock line "Check stock when you pick your size"
  // (Phase 430: stock doesn't rate a size). The Auden at 30/34 read "32C, Not
  // carried here" on Black, which makes 32C. Only where the listing's own list
  // of the combinations it makes (Target's tree, `availablePairs`) names that
  // size: on two rows with no such list (Fantasie's 40H, its bands ending at 38)
  // nothing says the size shown is made, and "Not carried here" stands.
  const shownTop = gridResult && gridResult.candidates && gridResult.candidates[0];
  const shownIsMade = !!(shownTop && grids && grids.grid && Array.isArray(grids.grid.availablePairs)
    && grids.grid.availablePairs.includes(`${shownTop.band}${shownTop.cup}`));
  if (showConfidenceBadge && adjusted.confidence === "Outside this brand's range" && adjusted.bandClamped
    && gridResult && gridResult.candidates && gridResult.candidates.length && (!gridResult.stockUnconfirmed || shownIsMade)) {
    displayConfidence = 'Likely fits';
    ratingCause = 'pastBrandRange';
    badgeSource = gridResult.stockUnconfirmed
      ? "rated as her own size not found here: her band is past the brand's range, and the size shown is made here, its stock not shown"
      : "rated as her own size not found here: her band is past the brand's range, and the size shown is in stock";
  }

  // Phase 382 (B11): her own size's badge, taken before the unread-letters cap
  // below, which is about the substitute shown, not her size: every size she
  // chose on such a listing was capped at Limited Data.
  const ownSizeConfidence = displayConfidence;

  // Phase 353: a substitute leads, and the listing offers in stock cup
  // letters this project could not read, one of which may be her size
  // (src/sizeAvailability.js unreadCupsNearSize()). One of those may be closer
  // to her than the substitute, so the substitute is not rated as a fit: the
  // rating it gets is the one whose words say what to do, check the chart.
  const unreadNearSize = (!notActionable && gridResult && gridResult.candidates.length
    && gridResult.candidates[0].relation !== 'exact' && Array.isArray(gridResult.unreadNearSize)
    && gridResult.unreadNearSize.length) ? gridResult.unreadNearSize : null;
  // The fit ratings above Limited Data (src/sizingConstants.js RATING_LADDER).
  if (showConfidenceBadge && unreadNearSize && SIZING_CONSTANTS.RATING_LADDER.slice(0, 3).includes(displayConfidence)) {
    displayConfidence = 'Uncertain, check size chart';
    ratingCause = 'unreadLetters';
    badgeSource = 'capped: the listing has cup letters in stock that could not be read, and one of them may be your size or closer to it than the one shown';
  }

  // Phase 360: the badge rates the size SHOWN. Until now it rated her own size
  // wherever a substitute led (Phases 305, 345, 349 and 358 each recorded it):
  // live on Brooks's sale Underwire a 34"/41" shopper, 34G, was shown 34D,
  // three cup letters smaller, as "Strong Match". Now a substitute takes the
  // weaker of her own size's badge and its own fit to her
  // (src/sizeAvailability.js ratingForSizeShown(), the owner's rule of
  // 2026-09-26): a true sister size keeps her badge, her own band one cup
  // letter off is at most Possible Match, anything further Limited Data. Her
  // own size's badge is kept apart, because the chosen-size layer rates a
  // chosen size against HER size, not against the substitute. (Phase 382:
  // taken above the unread-letters cap.)
  const shownSubstitute = (!notActionable && gridResult && gridResult.candidates.length && gridResult.candidates[0].relation !== 'exact')
    ? gridResult.candidates[0] : null;
  if (showConfidenceBadge && shownSubstitute) {
    const forShown = ratingForSizeShown(displayConfidence, shownSubstitute, gridResult.trueSize || { band: adjusted.band, cup: adjusted.cup });
    if (forShown !== displayConfidence) {
      displayConfidence = forShown;
      ratingCause = 'substitute';
      badgeSource = `rates the size shown: ${shownSubstitute.label} is a substitute (${shownSubstitute.relation}), so the badge is the weaker of your own size's and how well ${shownSubstitute.label} fits you`;
    }
  }

  if (!showConfidenceBadge) {
    styleFitSignalWrap.hidden = true;
  } else {
    styleFitSignalWrap.hidden = false;
    // Phase 418 (Dan's decisions 1 to 4, 2026-10-10): green for Strong Match and
    // for her sister size shown, Best Match with its one marker, the other tiers
    // calm, a warning only for a real problem (src/badgeCopy.js ratingLookClass()).
    const sisterShown = !!(shownSubstitute && /^sister-size-(up|down)$/.test(shownSubstitute.relation || ''));
    styleFitBadge.className = 'signalBadge styleFitBadge ' + (typeof ratingLookClass === 'function'
      ? ratingLookClass(displayConfidence, { sisterShown }) : confidenceClass(displayConfidence));
    // Phase 430 (Dan's decision 2): no marker on any badge, Best Match included.
    if (styleFitIcon) styleFitIcon.textContent = '';
    styleFitBadgeTextEl.textContent = styleFitBadgeText(displayConfidence);
    renderConfidenceLegend(displayConfidence);
  }
  // Phase 411 (Dan's decision, 2026-10-09): the rating's main reason under the
  // badge, from the same facts "Why" is built from (src/badgeCopy.js).
  const ratingReason = (showConfidenceBadge && typeof ratingReasonKey === 'function') ? ratingReasonKey({
    confidence: displayConfidence,
    cause: ratingCause,
    relation: shownSubstitute ? shownSubstitute.relation : null,
    factors: adjusted.confidenceFactors || null,
    ratedBy: adjusted.ratedBy || null,
  }) : null;
  // Phase 429: a reason that is the brand's own table names the brand ("From New Balance's size chart").
  // Phase 447: and a chart listing her sister size names it ("Chart lists 34DD, your sister size").
  const chartMatchDetail = adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail;
  const ratingReasonText = showRatingReason(ratingReason, {
    brandName: (brandEntry && brandEntry.display_name) || null,
    sisterSize: (chartMatchDetail && chartMatchDetail.type === 'chartMatch' && chartMatchDetail.sisterListed) || null,
    // Phase 482: "From the usual French size conversion".
    labelSystem: adjusted.ratedBySystem || null,
    // Phase 509: the bust reader's letter, its measurement and the two sizes it picked between.
    bustChart: (chartMatchDetail && chartMatchDetail.bustChart) || null,
  });
  // Phase 418 (decision 1): a card whose rating rests on her sister size (the size
  // shown is it, or the listing or its chart names it for the size shown) is green.
  if (showConfidenceBadge && ['sister-size', 'chart-sister', 'listed-sister'].includes(ratingReason) && typeof ratingLookClass === 'function') {
    styleFitBadge.className = 'signalBadge styleFitBadge ' + ratingLookClass(displayConfidence, { sisterShown: true });
  }

  // The always-visible style-adjustment note that used to sit here is
  // gone. It surfaced composeAdjustmentSummary()'s "no adjustment" case
  // as a shallow, default-visible line ("No cup adjustment for this
  // push-up style."), which fired on every push-up listing whether or
  // not the final size had actually moved, and read as filler. The deep
  // panel's "This product's adjustment" step (renderCalculationDetail()
  // above) already carries that exact information, every time, one
  // click away, and is unchanged. The note directly under the number
  // covers the opposite, genuinely interesting case.

  // --- Availability (a gate, not a confidence level; three real states) ---
  // product.name — the same name shown at the top of this popup, and
  // literally on the page — not product.brand (VS's own JSON-LD
  // "brand" field is the product's LINE, e.g. "Very Sexy", additive
  // marketing text a user doesn't scan the page for) and not the
  // retailer's own display name either — a user identifies a specific
  // listing by its product name, not the store it's sold at.
  // Phase 134: every size below (Phase 303: moved above the availability badge, which now names one too) is written through showLabel(), which is the
  // brand's own letters for an entry declaring `cup_display` (Knix) and the
  // computed label for every other entry. headlineSize keeps the internal
  // label for the comparisons further down; only text on screen converts.
  const displayed = (size) => ((typeof displaySizeLabel === 'function') ? displaySizeLabel(size, brandEntry || null) : size.label);
  // Phase 178: an S/M/L style with no conversion hands back the base size's
  // band and cup label with band and cup set to null (styleAdjustment.js's
  // unresolvedAlphaSizeResult()), so displaySizeLabel() had nothing to convert
  // and the headline, the "Why" link and the panel's last step showed it in
  // this project's letters. A Torrid bralette read 38G, which on Torrid's own
  // options is the next cup up. That label is the base size's, so it is shown
  // the way the base size is. Every other size is converted as before.
  const showLabel = (size) => ((size && size.unresolvedAlphaSize && baseSize && size.label === baseSize.label) ? displayed(baseSize) : displayed(size));
  // Phase 382 (B15): a size that is one of the listing's own options, as the
  // listing prints it ("Small+" for SM+), on every card line that names it, as
  // the headline and the closest line already did. The "Why" and the panel keep
  // Measured's spelling (Dan's decision, Phase 366 Part 7).
  // Phase 383 (item 1): a listing sold by band alone names each size by the
  // band it prints (sizeAvailability.js bandOnlyStock()).
  // Phase 438 (RELEASE_1_0_3.md item 7): a bare letter size printed in lower
  // case ("m", "xxl", "2x" on Target) shown in capitals (src/badgeCopy.js
  // printedLabelsShown()), so no line reads "Why m?".
  const shownInCapitals = (labels) => (typeof printedLabelsShown === 'function' ? printedLabelsShown(labels) : labels);
  const optionLabels = shownInCapitals((grids && ((grids.grid && grids.grid.printedLabels) || (grids.alphaGrid && grids.alphaGrid.printedLabels)))
    || (gridResult && gridResult.bandOnly && gridResult.printedLabels) || null);
  const asPrinted = (size) => {
    if (!size) return null;
    const key = (size.band != null && size.cup) ? `${size.band}${size.cup}` : size.label;
    return (optionLabels && key && Object.prototype.hasOwnProperty.call(optionLabels, key)) ? optionLabels[key] : showLabel(size);
  };
  // Phase 408 (Dan's decision, 2026-10-09): her size, where the card names it in
  // the store's own label and that label is not the one she knows it by ("32F"
  // on a Glamorise listing for her 32DDD). Every place that names her size first
  // connects the two through src/badgeCopy.js storeLabelFor(). A band and cup
  // size only: a letter size is the store's own size, not a relabel of hers. A
  // letter style with no conversion shows her base size (Phase 178's showLabel()
  // rule above), so that is the size named.
  const herBandCup = (adjusted && adjusted.band != null && adjusted.cup) ? adjusted
    : (adjusted && adjusted.unresolvedAlphaSize && baseSize && baseSize.band != null && baseSize.cup && adjusted.label === baseSize.label) ? baseSize : null;
  // Phase 457 (the readers phase, item 5; Phase 454's rule, Dan's answer 1: the
  // store's own label first, her US size beside it): where the listing prints her
  // size in a European band ("85F" on Maison Lejaby's and Livy's own US stores,
  // read 2026-10-22), that printed label is the one her size is connected to, so
  // the line says "Your 32DDD is 85F here." (it said only "Your size here is 85F.").
  const printedHers = herBandCup ? asPrinted(adjusted) : null;
  // Phase 478 (Dan's brief, item 1: one system on the card): on a listing printing European
  // bands, for a brand whose own stores print them (Naturana, House of Silk, Livy, Maison
  // Lejaby), a size of hers the listing doesn't print is named in the brand's own label
  // (src/europeanBandLabels.js brandOwnEuropeanLabel(): her 30D is Naturana's 65D), never
  // its US band with its own cup letter ("32F"). Null on any other listing or brand.
  const europeanListing = !!(optionLabels && Object.keys(optionLabels).length
    && Object.values(optionLabels).every((p) => /^(?:[6-9]\d|1[0-4]\d)\s*[A-Z]{1,4}$/.test(String(p).trim().toUpperCase())));
  const ownLabelOf = (key) => {
    if (!europeanListing || typeof brandOwnEuropeanLabel !== 'function' || !brandEntry || !brandEntry.band_labels || brandEntry.band_labels.printed_on_own_stores !== true) return null;
    const m = /^(\d{2})(AA|A|B|C|D|DD|DDD|G|H|I|J|K|L|M|N|O)$/.exec(String(key || ''));
    const own = m ? brandOwnEuropeanLabel({ band: Number(m[1]), cup: m[2] }, brandEntry) : null;
    return own ? own.label : null;
  };
  const printedOrOwn = printedHers && /^(?:[6-9]\d|1[0-3]\d)[A-Z]{1,4}$/.test(String(printedHers).trim()) ? printedHers
    : (herBandCup ? ownLabelOf(`${adjusted.band}${adjusted.cup}`) : null);
  const herShown = printedOrOwn || showLabel(adjusted);
  const herLabel = (herBandCup && typeof storeLabelFor === 'function') ? storeLabelFor(herBandCup.label, herShown) : null;
  // Phase 436 (Dan's brief, item 1): where the listing's own cup row leaves her
  // size out, its cups are named as the listing prints them (Cacique's F is our
  // G), for "This listing's cups stop at DDD, before your 32G."
  if (gridResult && gridResult.rowsLeaveOut && gridResult.rowsLeaveOut.axis === 'cup') {
    const atBand = (gridResult.trueSize && gridResult.trueSize.band) || adjusted.band;
    const cupShown = (cup) => String(displayed({ band: atBand, cup, label: `${atBand}${cup}` })).replace(/^\d+/, '');
    const left = gridResult.rowsLeaveOut;
    gridResult = { ...gridResult, rowsLeaveOut: { ...left, fromShown: cupShown(left.from), toShown: cupShown(left.to), printedShown: (left.printed || []).map(cupShown) } };
  }
  // Phase 447 (Dan's brief, item 4): her size isn't one the listing makes, and the
  // ends of what it makes are named as the listing prints them ("34B to 40D").
  if (gridResult && gridResult.herNotMade) {
    const notMade = gridResult.herNotMade;
    // Phase 448: the cups of a range said as bands and cups, and a sister size not made
    // either, as the listing prints them too.
    const cupOf = (cup) => String(displayed({ band: notMade.from.band, cup, label: `${notMade.from.band}${cup}` })).replace(/^\d+/, '');
    gridResult = { ...gridResult, herNotMade: {
      ...notMade, fromShown: asPrinted(notMade.from), toShown: asPrinted(notMade.to),
      ...(Array.isArray(notMade.cups) ? { cupsShown: notMade.cups.map(cupOf) } : {}),
      ...(notMade.sisterNotMade ? { sisterNotMadeShown: asPrinted(notMade.sisterNotMade) } : {}),
    } };
  }
  // Phase 448 (Dan's brief, item 3): the closest size past reach, where it is her
  // sister size one cup off, names that sister size as the card names sizes.
  if (gridResult && gridResult.nearestBeyondReach && !gridResult.nearestBeyondReach.unnamed && typeof gridResult.nearestBeyondReach.band === 'number' && gridResult.nearestBeyondReach.cup
    && typeof gridResult.nearestBeyondReach.volumeDiff === 'number' && typeof sisterOnBandOf === 'function') {
    const near = gridResult.nearestBeyondReach;
    const sister = sisterOnBandOf(near, near.volumeDiff);
    if (sister) gridResult = { ...gridResult, nearestBeyondReach: { ...near, sisterShown: asPrinted(sister) } };
  }
  // Phase 303: the size that WAS worked out, for the one reason whose tooltip
  // used to say no size could be. Only an unresolved letter conversion carries
  // it; every other result passes nothing and keeps its sentence.
  const unresolvedSizeText = (hasNoResolvableAlphaSize(adjusted) && adjusted.label)
    ? showLabel(adjusted)
    : null;
  // Phase 333: a size the listing is never made in is named as shown, in the
  // brand's own letters, by the same parameter.
  // Phase 349: so is a band/cup size refused past the outer limit, and the
  // nearest size named with it.
  // Phase 458: a closest past two steps (`unnamed`) is named nowhere.
  const beyondBandCup = (gridResult && gridResult.nearestBeyondReach && !gridResult.nearestBeyondReach.unnamed && typeof gridResult.nearestBeyondReach.inches === 'number')
    ? gridResult.nearestBeyondReach : null;
  // Phase 364: on a letter listing no source gives her size a letter, and the
  // closest size it sells is named with the cell the source gave it to, shown
  // in the brand's own letters as every size is.
  const closestLetterCell = (gridResult && gridResult.noLetterSource && gridResult.closestLetter)
    ? (() => { const m = /^(\d+)([A-Z]+)$/.exec(gridResult.closestLetter.cell); return m ? { band: Number(m[1]), cup: m[2], label: gridResult.closestLetter.cell } : null; })()
    : null;
  // Phase 418: computed here, ahead of the headline, which a closest suggestion
  // (below) leads only where her size isn't in stock in another colour.
  // Phase 366, Part 2: and where her size is not in stock in the colour shown,
  // whether it is in another colour of the same listing, from data the page
  // already holds, said plainly on the same line: "34G isn't available in
  // Black. It's in stock in Nude and Navy." Where no other colour has it and
  // nothing is offered here, the size Measured would offer from the other
  // colours, named the same way. At most three colours.
  // Phase 382 (K21): on a listing whose options list the sizes they are made
  // for, or a brand's cup-group sizes, her size is her option, as the other
  // colours list it ("L (32DD, 34D, 36C)", "M (C-E)"); the band/cup pair
  // (gridResult.trueSize) is never among their options, so it was never found.
  const herOptionHere = adjusted.band == null && !!(adjusted.listedSize
    || (adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail && adjusted.confidenceFactors.matchDetail.cupGroupSize));
  const herOwnSize = herOptionHere ? { band: null, cup: null, label: adjusted.label }
    : (gridResult && gridResult.trueSize && typeof gridResult.trueSize.band === 'number')
    ? gridResult.trueSize
    : (alphaProjection ? { band: null, cup: null, label: alphaProjection.label }
      : (adjusted.band != null ? { band: adjusted.band, cup: adjusted.cup, label: adjusted.label } : { band: null, cup: null, label: adjusted.label }));
  const herSizeHere = !!(gridResult && gridResult.candidates && gridResult.candidates[0] && gridResult.candidates[0].relation === 'exact');
  const otherColour = (grids && grids.otherColours && gridResult && !herSizeHere && !(adjusted && adjusted.outOfScope)
    && !gridResult.noLetterSource && typeof otherColourAvailability === 'function')
    ? otherColourAvailability(grids.otherColours, herOwnSize, !!(gridResult.candidates && gridResult.candidates.length))
    : null;
  const otherColourText = otherColour
    ? otherColourCardLine(otherColour,
      herOwnSize.band != null ? asPrinted(herOwnSize) : asPrinted({ band: null, cup: null, label: herOwnSize.label }),
      otherColour.own ? null : asPrinted(otherColour.band != null ? { band: otherColour.band, cup: otherColour.cup, label: otherColour.label } : { band: null, cup: null, label: otherColour.label }),
      grids.otherColours.shown || null,
      // Phase 408: her size as she knows it, named with the store's label for it.
      (herOwnSize.band != null && herOwnSize.cup) ? herOwnSize.label : null)
    : null;
  // Phase 447 (Dan's brief, item 2): her own size leads, sold out in the colour on
  // screen and in stock in another (decideAnswer.js herSizeInAnotherColour()); the
  // size beside it in stock in this colour, as the listing prints it, in one line.
  const inThisColour = (gridResult && gridResult.herInAnotherColour && gridResult.herInAnotherColour.inThisColour) || null;
  const thisColourText = (inThisColour && !/^sister-size-(up|down)$/.test(inThisColour.relation || '') && typeof thisColourLine === 'function')
    ? thisColourLine(asPrinted(inThisColour), substituteGap(inThisColour, (gridResult && gridResult.trueSize) || { band: adjusted.band, cup: adjusted.cup }))
    : null;
  const availInfo = availabilityInfo(gridResult, gridSkippedReason, product.name, productUnavailable, stockStatus,
    unresolvedSizeText || (((gridResult && (gridResult.notMade || gridResult.nothingInStock || gridResult.noLetterSource
      || (gridResult.nearestBeyondReach && gridResult.nearestBeyondReach.unnamed))) || beyondBandCup) ? showLabel(adjusted) : null),
    beyondBandCup ? asPrinted(beyondBandCup) : (closestLetterCell ? displayed(closestLetterCell) : null));
  // 'availNeutral' is "Availability not tracked", the default outcome on
  // most retailers: no stock data was published in a form this project
  // can read ("Not confirmed here" shares the class). Since Phase 289 it
  // is painted like every other state (applyAvailabilityInfo()'s own
  // comment says why), with the same click-to-reveal tooltip.
  // Phase 237: applyAvailabilityInfo() is the same code, moved so the size
  // override layer paints its own recomputed answer through the same rules.
  // Phase 430 (Dan's decision 3): where a rated size is on the card and its stock
  // wasn't read, the stock line says so on its own, apart from the rating.
  applyAvailabilityInfo(availInfo, !!(showConfidenceBadge && SIZING_CONSTANTS.RATING_LADDER.includes(displayConfidence)));

  // Phase 418 (Dan's decision 6 and his answer 2 at the merge of Phase 417,
  // 2026-10-10): where her size isn't on this listing or its chart but her
  // sister size is, one or two band sizes away, that size leads the card as the
  // closest suggestion, never as her size, and the card says what will fit and
  // what won't (src/badgeCopy.js cardSuggestion()). Each is the closest in stock
  // the refusal already named; nothing here picks a size. Not where her size is
  // listed and sold out, backordered, or in stock in another colour: those say so.
  const herTrueSize = (gridResult && gridResult.trueSize && typeof gridResult.trueSize.band === 'number' && gridResult.trueSize.cup) ? gridResult.trueSize : herBandCup;
  const herKey = herTrueSize ? `${herTrueSize.band}${herTrueSize.cup}` : null;
  // Phase 450: or her band selected on split rows, her cup's chip crossed (decideAnswer.js onSelectedBandRows()).
  const herListedHereSoldOut = !!(herKey && grids && grids.grid && Array.isArray(grids.grid.offeredPairs) && grids.grid.offeredPairs.includes(herKey)
    && !(Array.isArray(grids.grid.availablePairs) && grids.grid.availablePairs.includes(herKey)))
    || !!(herKey && gridResult && gridResult.soldOutOnRows === herKey);
  const herBackorderedHere = !!(herKey && grids && grids.grid && Array.isArray(grids.grid.backorderedPairs) && grids.grid.backorderedPairs.includes(herKey));
  const suggestionBeyond = (gridResult && gridResult.nearestBeyondReach && !gridResult.nearestBeyondReach.unnamed && !gridResult.noLetterSource && typeof gridResult.nearestBeyondReach.band === 'number') ? gridResult.nearestBeyondReach : null;
  const suggestionPastChart = (gridResult && gridResult.noLetterSource && gridResult.closestLetter && gridResult.closestLetter.closestInStock) || null;
  // Phase 451 (Dan, item 1e): never on Phase 450's safety net (decideAnswer.js
  // `rowsSafetyNet`), where the closest comes from the band selected: the headline
  // stays her size at every band she taps, the closest said on the line.
  const suggestionAsk = (outOfRange && !productUnavailable && !oneSizeOnly && !alphaProjection && !otherColourText && !herBackorderedHere
    && !(gridResult && gridResult.rowsSafetyNet === true)
    && herTrueSize && !adjusted.outOfScope && !adjusted.brandChartGap && typeof cardSuggestion === 'function')
    ? {
      refusal: availInfo.label,
      her: { band: herTrueSize.band, cup: herTrueSize.cup },
      herShown: showLabel(adjusted),
      herLabel: herLabel ? { own: herLabel.own, store: herLabel.store } : null,
      herListedSoldOut: herListedHereSoldOut,
      // Phase 451: "sold out in this color" where the listing's stock is per colour.
      inThisColour: !!((grids && grids.grid && grids.grid.colourShown) || (grids && grids.otherColours && grids.otherColours.shown)),
      // Phase 450 (Dan's brief, item 5: "32DDD struck as not made at every band
      // selection"): and where a listing's combinations were read (Target's tree)
      // but its band row leaves her band out, the suggestion says she isn't made
      // here, as on rows alone, never "isn't available here".
      rowsLeaveOut: gridResult.rowsLeaveOut || (herTrueSize && grids && grids.grid && grids.grid.splitSelector === true && typeof rowsLeaveOut === 'function'
        ? ((left) => (left && left.axis === 'band' ? left : null))(rowsLeaveOut(grids.grid, herTrueSize)) : null),
      beyond: suggestionBeyond,
      beyondShown: suggestionBeyond ? asPrinted(suggestionBeyond) : null,
      pastChart: suggestionPastChart,
      pastChartShown: suggestionPastChart ? asPrinted({ band: null, cup: null, label: suggestionPastChart.label }) : null,
      pastChartCellShown: (suggestionPastChart && typeof suggestionPastChart.band === 'number' && suggestionPastChart.cup)
        ? displayed({ band: suggestionPastChart.band, cup: suggestionPastChart.cup, label: suggestionPastChart.cell }) : null,
      chartOwner: (gridResult.closestLetter && gridResult.closestLetter.sourceName) || null,
      listingChartOwner: (brandEntry && brandEntry.display_name) || null,
      listingChart: (grids && grids.listingChart) || null,
      named: (gridResult.closestInStockNamed || (gridResult.closestLetter && gridResult.closestLetter.closestInStockNamed)) || null,
      noLetterSource: !!gridResult.noLetterSource,
      inStock: (grids && grids.alphaGrid && grids.alphaGrid.availableLabels) || [],
      printed: (label) => asPrinted({ band: null, cup: null, label }),
      letterWithinReason: (label) => (typeof letterWithinReason === 'function' ? letterWithinReason(label, { band: herTrueSize.band, cup: herTrueSize.cup }) : true),
    }
    : null;
  const suggestion = suggestionAsk ? cardSuggestion(suggestionAsk) : null;
  // Phase 453 (Dan, 2026-10-20): where the listing's own chart's closest row holds her
  // sister size only two or more bands away, it doesn't lead; the closest line names it
  // with the warning, and "Why" says so (src/badgeCopy.js farSisterOnListingChart()).
  const farSisterListing = (suggestionAsk && !suggestion && !suggestionPastChart && typeof farSisterOnListingChart === 'function') ? farSisterOnListingChart(suggestionAsk) : null;
  // The line under it is the suggestion's own stock: the closest size named is
  // in stock by definition. Her own size's refusal moves to "Why", and the
  // headline keeps it for the retailer benchmark (data-refusal below).
  // Phase 436: except a size the listing's own rows sell whose stock they don't
  // show (split rows with no list of their pairs): no stock is claimed for it.
  if (suggestion && suggestionBeyond && suggestionBeyond.stockNotShown === true) {
    applyAvailabilityInfo({ label: AVAILABILITY_NOT_TRACKED_LABEL, icon: '\u25cb', cls: 'availNeutral', tooltip: "This size is one this listing's rows sell, and they don't say whether it's in stock, so no stock is claimed. Check it when you pick your size." }, true);
  } else if (suggestion) {
    applyAvailabilityInfo({ label: 'This size is in stock', icon: '\u2713', cls: 'availGood', tooltip: 'This size is available on this listing.' });
  }

  // --- Headline number + the critical constraint from an earlier phase ---
  const topCandidate = (gridResult && gridResult.candidates.length) ? gridResult.candidates[0] : null;
  // This phase's Fix 1: a real substitute already leading the headline
  // (below) IS the complete "your ideal size isn't available, here's
  // the real fallback" story on its own — showing that SAME fallback
  // again in a secondary "Considering another size?" list would
  // compete with, not complement, this primary answer.
  const isSubstituted = !!(topCandidate && topCandidate.relation !== 'exact');
  // Phase 20 Fix 3: the substitution fact (previously a standalone
  // "Substituted: true sister size" badge, now removed entirely) is
  // folded directly into the "why" sentence via styleFitExplanation()'s
  // own substitution parameter — see src/badgeCopy.js.
  const headlineSize = (!notActionable && topCandidate) ? topCandidate : adjusted;
  // Phase 239 (scope item 3l): a Shopify store's own variant list can say
  // whether the calculated size is never made in this style or sold out
  // right now. Said only where the page's own stock check did not already
  // find that size in stock (an exact match would contradict it), and only
  // for a real band/cup calculation. Phase 250 (scope item 3g): computed
  // here, before the "why" sentence, because that sentence now says it too
  // when a substitute leads. The page's own size list cannot tell the two
  // apart, so without the feed the sentence says neither.
  const feedFact = (grids && grids.variantFeed && adjusted.band != null
    && !adjusted.beyondLadder && !adjusted.beyondBandLadder
    && !(topCandidate && topCandidate.relation === 'exact')
    && typeof variantFeedFactFor === 'function')
    ? variantFeedFactFor(grids.variantFeed, adjusted.label)
    : null;
  // Phase 380, Stage 4 (item 9, B19): her band past the brand's own range.
  const pastBrandRange = adjusted.confidence === "Outside this brand's range" && !!adjusted.bandClamped;
  // Phase 414 (Dan's decision at the merge of Phase 411, and his answer 2 at the
  // merge of Phase 413): her own size among the sizes the listing prints, read
  // sold out (listed, not among the pairs it has: sizeDataExtractor.js
  // offeredPairs), or named backordered by the store's own list
  // (victoriasSecret.js backorderedPairs). Only from what the page states.
  const herPairKey = (gridResult && gridResult.trueSize && typeof gridResult.trueSize.band === 'number' && gridResult.trueSize.cup)
    ? `${gridResult.trueSize.band}${gridResult.trueSize.cup}` : ((adjusted.band != null && adjusted.cup) ? `${adjusted.band}${adjusted.cup}` : null);
  const gridHere = (grids && grids.grid) || null;
  const herBackordered = !!(gridHere && herPairKey && Array.isArray(gridHere.backorderedPairs) && gridHere.backorderedPairs.includes(herPairKey));
  // Phase 444 (Dan's brief, item 3): and on a listing whose own data names what
  // the colour on screen is made in (Target's variation tree, `madeInColour`),
  // her size made in that colour and marked sold out, which the card says in
  // her words ("32DDD is sold out in this colour"), never "isn't available here".
  // Phase 450 (Dan's brief, item 3): or, where the listing's combinations aren't
  // read, her band selected and her cup's chip crossed on its row ("Cup Size, DDD
  // - Out of Stock"), as the page states it (decideAnswer.js onSelectedBandRows()).
  const herMadeInColourSoldOut = !!(gridHere && herPairKey && !herBackordered && Array.isArray(gridHere.madeInColour) && gridHere.madeInColour.includes(herPairKey)
    && Array.isArray(gridHere.soldOutPairs) && gridHere.soldOutPairs.includes(herPairKey))
    || !!(gridResult && herPairKey && gridResult.soldOutOnRows === herPairKey);
  const herListedSoldOut = herMadeInColourSoldOut || !!(gridHere && herPairKey && !herBackordered && Array.isArray(gridHere.offeredPairs) && gridHere.offeredPairs.includes(herPairKey)
    && Array.isArray(gridHere.availablePairs) && !gridHere.availablePairs.includes(herPairKey));
  const soldOutInColour = herListedSoldOut && !!((gridHere && gridHere.colourShown) || (grids && grids.otherColours && grids.otherColours.shown));
  const substitutionInfo = (isSubstituted && bandOnlyCard)
    // Phase 383 (item 1): on a band-only listing the band shown, as printed,
    // how many bands from hers, and her cup volume in that band.
    ? { headlineLabel: asPrinted(topCandidate), sisterLabel: showLabel(topCandidate), relation: topCandidate.relation, bandDiff: (topCandidate.band - ((gridResult.trueSize && gridResult.trueSize.band) || adjusted.band)) / 2 }
    : isSubstituted
    ? { headlineLabel: showLabel(topCandidate), relation: topCandidate.relation, availability: pastBrandRange ? 'brandRange' : (feedFact || (herListedSoldOut ? 'soldOutListed' : null)), inThisColour: soldOutInColour, substituteInStock: !gridResult.stockUnconfirmed, calculatedLabel: showLabel(adjusted), ownLabel: herLabel ? herLabel.own : null, projectedLabel: alphaProjection ? alphaProjection.label : null, unreadLetters: unreadNearSize, unreadAreSizes: !!(gridResult && gridResult.unreadAreSizes), gap: substituteGap(topCandidate, (gridResult && gridResult.trueSize) || { band: adjusted.band, cup: adjusted.cup }) }
    : null;

  // Phase 21 Part 1b: the standalone "Not currently available: 34G"
  // line is GONE. That fact now lives in exactly one default-visible
  // place — the "why" sentence, which states it in prose (Phase 20's
  // Fix 3) — plus the deep panel's "Calculated need / Recommended (in
  // stock)" steps for anyone who opens it. Three places circling the
  // same fact was the redundancy this removes.
  if (notActionable) {
    // Nothing purchasable — the calculation still shows (it's real
    // information: "this is what you'd need if it were available"),
    // but visibly marked as unconfirmed/non-actionable, never presented
    // as a confident recommendation.
    // Phase 305: on a letter listing reached by projection (Phase 61), the
    // size that is not available is the projected letter, not the band/cup
    // size it was projected from, which this listing does not sell at all.
    productSizeLabel.textContent = suggestion ? suggestion.shown : (alphaProjection ? alphaProjection.label : showLabel(adjusted));
    // Phase 418 (decision 6): the closest suggestion is never greyed out; her own
    // size, refused, is greyed where nothing close leads.
    productSizeLabel.classList.toggle('sizeUnavailable', !suggestion);
  } else {
    // A real substitute leads when one applies (sister size or closest
    // available); otherwise the calculation stands alone.
    productSizeLabel.textContent = showLabel(headlineSize);
    productSizeLabel.classList.remove('sizeUnavailable');
  }
  // Phase 366, Part 7 (Dan's decision at the 364-365 merge): where the size in
  // the headline is one of the listing's own options, the big number is that
  // option as the listing prints it, so it matches the button in front of her:
  // Nordstrom's "Small++" for ThirdLove's SM++. The brand's or Measured's
  // spelling stays in the "Why" line and the panel. The headline carries both,
  // data-size (the size as Measured spells it) and data-listing-option (the
  // option it is), which the retailer benchmark scores by.
  delete productSizeLabel.dataset.size;
  delete productSizeLabel.dataset.listingOption;
  delete productSizeLabel.dataset.suggestion;
  delete productSizeLabel.dataset.suggestionFor;
  delete productSizeLabel.dataset.refusal;
  delete productSizeLabel.dataset.refusalTooltip;
  delete productSizeLabel.dataset.refusalLine;
  delete productSizeLabel.dataset.substitute;
  delete productSizeLabel.dataset.herNote;
  delete productSizeLabel.dataset.fitOption;
  // Phase 429 (Dan's Montelle card, 2026-10-12: "38E (your 38DDD)" read as if
  // 38E were her size): a size shown that isn't hers carries how it relates to
  // hers, so the Shop tab's size bar (ios/shop/size-bar.js) puts her own size
  // beside it only where it is hers in the store's labels, and, where the store
  // labels her size differently, what hers is called there (herStoreSizeNote()).
  if (isSubstituted && !notActionable && !suggestion) {
    productSizeLabel.dataset.substitute = topCandidate.relation;
    const herNote = typeof herStoreSizeNote === 'function' ? herStoreSizeNote(substitutionInfo) : null;
    if (herNote) productSizeLabel.dataset.herNote = herNote;
  }
  // Phase 418: a suggestion card carries the size it suggests (as Measured spells
  // it), her own size it stands in for, and her size's refusal, which the
  // retailer benchmark scores the card by, as the refusal it still is.
  if (suggestion) {
    productSizeLabel.dataset.suggestion = suggestion.label;
    productSizeLabel.dataset.suggestionFor = showLabel(adjusted);
    productSizeLabel.dataset.refusal = availInfo.label;
    if (availInfo.tooltip) productSizeLabel.dataset.refusalTooltip = availInfo.tooltip;
  } else {
    const shownSize = notActionable ? adjusted : headlineSize;
    const headlineKey = (notActionable && alphaProjection) ? alphaProjection.label
      : (shownSize && shownSize.band != null && shownSize.cup ? `${shownSize.band}${shownSize.cup}` : (shownSize && shownSize.label));
    const printedLabels = optionLabels;
    // The size's own key, or the text the headline shows: a band/cup size shown
    // in the brand's letter sizes (ThirdLove's Precise Size, 30DD shown as SM+)
    // is the letter option it names.
    const has = (key) => !!(printedLabels && key && Object.prototype.hasOwnProperty.call(printedLabels, key));
    // Phase 433 (the final audit's S-5): a refused size the listing doesn't print, on a
    // listing printing European band numbers (Maison Lejaby's "105H"), in its labels.
    // Phase 437 (the live sweep): or the paired letter option holding it, where
    // the listing sells letters in pairs (Bluebella's "XXS/XS", read live
    // 2026-10-17: an XS refused there was headlined "XS", which it doesn't print).
    const pairHolding = (key) => {
      if (!printedLabels || !key || /\d/.test(String(key))) return null;
      const pair = Object.keys(printedLabels).find((label) => /\//.test(label) && label.split('/').map((part) => part.trim().toUpperCase()).includes(String(key).toUpperCase()));
      return pair ? printedLabels[pair] : null;
    };
    const printed = has(headlineKey) ? printedLabels[headlineKey]
      : (has(productSizeLabel.textContent) ? printedLabels[productSizeLabel.textContent]
        : ((notActionable && typeof europeanPrintedLabelFor === 'function' && europeanPrintedLabelFor(headlineKey, printedLabels))
          // Phase 478: or, where the listing's own labels can't name it (its cups stop before
          // hers), the brand's own label for it, never "32F" (ownLabelOf() above).
          || (notActionable && ownLabelOf(headlineKey)) || pairHolding(headlineKey)));
    if (printed && !adjusted.brandChartBetween) {
      productSizeLabel.dataset.size = productSizeLabel.textContent;
      productSizeLabel.dataset.listingOption = printed;
      productSizeLabel.textContent = printed;
    }
    // Phase 426: where the listing sells each letter in fits that name their
    // cups (Kindred Bravely's "Busty (E-H)"), the fit her cup is in is part of
    // the size she picks, so it is shown with the letter: "M, Busty (E-H)".
    const fitDetail = adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail && adjusted.confidenceFactors.matchDetail.fitOption;
    if (fitDetail && fitDetail.fits === true && fitDetail.label && !fitDetail.inLabel && !notActionable && shownSize && shownSize.label === fitDetail.letter) {
      if (!productSizeLabel.dataset.size) productSizeLabel.dataset.size = productSizeLabel.textContent;
      productSizeLabel.dataset.fitOption = fitDetail.label;
      productSizeLabel.textContent = `${productSizeLabel.textContent}, ${fitDetail.label}`;
    }
  }
  // Phase 308: a bust between two rows of the brand's chart headlines both
  // printed sizes, "34C or 34D", in the brand's own letters, and picks neither.
  if (adjusted.brandChartBetween) {
    // Phase 437 (the live sweep): each named as the listing prints it, its own
    // option or the paired option holding it. Bluebella's Salome Open Heart Bra
    // (read live 2026-10-17) sells XXS/XS, S/M and L/XL, and a 36" underbust,
    // on its chart's M and L rows both, was shown "M or L", options the page
    // doesn't print: it is "S/M or L/XL" there.
    const alpha = (grids && grids.alphaGrid) || null;
    const offered = (alpha && Array.isArray(alpha.offeredLabels)) ? alpha.offeredLabels : [];
    const printedOf = shownInCapitals((alpha && alpha.printedLabels) || {});
    const asListing = (size) => {
      if (Object.prototype.hasOwnProperty.call(printedOf, size)) return printedOf[size];
      const pair = offered.find((label) => /\//.test(label) && label.split('/').map((part) => part.trim().toUpperCase()).includes(String(size).toUpperCase()));
      return pair ? (printedOf[pair] || pair) : size;
    };
    // Only where the listing's names keep the two sizes apart: two chart rows in one
    // option ("S" and "M" both in "S/M") stay as the chart prints them, the card
    // saying both are shown, as before.
    const chartSizes = [...new Set(adjusted.brandChartBetween)];
    const listingSizes = [...new Set(chartSizes.map(asListing))];
    productSizeLabel.textContent = (listingSizes.length === chartSizes.length ? listingSizes : chartSizes).join(' or ');
  }
  // Phase 257: a "Not a bra size" result has no size to recommend. Its label is
  // the shopper's base size, carried for the calculation panel, and headlining
  // it as "Recommended size 34C" above a badge saying our chart does not apply
  // here read as a confident answer. The label and the number are hidden for
  // that one state; the text stays set, so nothing else reading it changes.
  // Phase 306: nor does a body the brand's own size calculator refused. Its
  // label is this project's size, which on this brand's shelf is another body.
  // Phase 308: nor a body the brand's printed chart has no size for, and that
  // one is hidden even on a listing with nothing to buy: struck through, the
  // label would still read as a size of the brand's, and it is not.
  // Phase 313: and so is a body the brand's own calculator refused. Read live
  // 2026-09-21 on two Pepper listings sold out in every size: a refused 37"/40"
  // headlined "Recommended size 38B", struck through, a size Pepper sells.
  // Phase 329: and so is an out-of-scope result on a listing with nothing to
  // buy, the owner's decision, for consistency with 313. Phases 257 and 262
  // kept the shopper's base size struck through there; it is hidden now, so
  // the render is 313's: the product name and "Product unavailable". Phase 262
  // drops the grid for out-of-scope results above, so only productUnavailable
  // reaches this; no live listing did when Phase 325 looked.
  const noSizeToShow = !!adjusted.outOfScope
    || !!(adjusted.brandChartGap && !adjusted.brandChartBetween);
  sizeSubLabel.hidden = noSizeToShow;
  productSizeLabel.hidden = noSizeToShow;
  keepHeadlineWhole(productSizeLabel);
  // Phase 442: her own band/cup size on the card, and her sister sizes on this
  // listing (the line under the size and "See nearby sizes", below).
  const herSizeShown = !!(!notActionable && !isSubstituted && !noSizeToShow && !bandOnlyCard && topCandidate && topCandidate.relation === 'exact'
    && typeof topCandidate.band === 'number' && gridResult && Array.isArray(gridResult.candidates));
  const sisterRows = herSizeShown ? sisterSizesOf(gridResult) : [];
  // Phase 448 (Dan's brief, item 2a): where her measurements put her on the edge
  // between two band/cup sizes (src/badgeCopy.js bandCupEdge(): within a quarter
  // inch of where her band or cup rounds), the card's line names the other size and
  // which way it goes, where the listing makes it: across a band, it is her sister
  // size the stock step found; across a cup, a pair the listing's own list has in stock.
  const edge = (herSizeShown && measurements && !adjusted.brandChartBetween && typeof bandCupEdge === 'function')
    ? bandCupEdge(measurements, topCandidate, (baseSize && baseSize.band != null && baseSize.cup) ? baseSize : null) : null;
  const edgeMade = !!edge && (edge.axis === 'band'
    ? sisterRows.some((c) => c.band === edge.size.band && c.cup === edge.size.cup)
    : !!(grids && grids.grid && Array.isArray(grids.grid.availablePairs) && grids.grid.availablePairs.includes(edge.size.label)));
  const edgeLineText = (edge && edgeMade && typeof bandCupEdgeLine === 'function') ? bandCupEdgeLine(edge, asPrinted(edge.size)) : null;

  // --- "Why [size]? ›" click-through disclosure (Level 1 + Level 2) ---
  // Phase 241 (scope item 3h): the "when it arrives" check under the sentence,
  // keyed to what is actually shown: the headline's relation to the shopper's
  // own size and the rating on the badge, never the internal value the badge
  // may differ from. Null for a confident result, so nothing shows.
  const fitCheckTip = notActionable ? null : fitCheckTipKey({
    relation: isSubstituted ? topCandidate.relation : null,
    confidence: showConfidenceBadge ? displayConfidence : null,
    matchDetail: adjusted.confidenceFactors ? adjusted.confidenceFactors.matchDetail : null,
    letterSized: headlineSize.band == null,
  });
  showFitCheckTip(fitCheckTip);
  // Phase 414 (Phase 411's fresh-eyes point 1): "Not carried here" over
  // "Recommended size 28D" in black read as "buy this". Under that badge the size
  // is her own, which this brand doesn't make, so it is shown as "Your size",
  // greyed, as any size with nothing to buy is.
  const notCarriedHere = showConfidenceBadge && displayConfidence === "Outside this brand's range";
  if (notCarriedHere && !noSizeToShow) productSizeLabel.classList.add('sizeUnavailable');
  if (suggestion) {
    // Phase 418 (decision 6): what will fit and what won't, as a fitter says it.
    whyThisSizeLabelEl.textContent = `Why ${productSizeLabel.textContent}?`;
    fitExplanationEl.textContent = suggestion.why;
    calculationDetailList.innerHTML = '';
    appendCalculationStep('Your measurements', measurementsAsEntered(measurements, 'list'));
    appendCalculationStep('From your measurements', baseSizeStepText(baseSize, showLabel(baseSize), (brandEntry && brandEntry.display_name) || null));
    whyThisSizeDetails.hidden = false;
  } else if (notActionable && outOfRange && !noSizeToShow && availInfo && availInfo.tooltip) {
    // Phase 414 (Phase 411's fresh-eyes point 3): a refusal ("Not available
    // here", "Not confirmed here") had no "Why"; it says why now, in the stock
    // line's own words, with her measurements and base size beside them.
    // Phase 448 (Dan's brief, item 5): "Not available here" once, on the stock line;
    // the link under it was "Why not available?".
    whyThisSizeLabelEl.textContent = availInfo.label === 'Check your size on the page' ? 'Why check this size?' : 'Why?';
    // Her size in the store's label is connected to the size she knows first (Phase 408).
    // Phase 453: the listing chart's closest row holding her sister size too far to
    // lead says so in place of its bare "Closest in stock: Medium.".
    // And a brand chart's size for her sister size too far to lead says what it is.
    const pastChartFar = (suggestionPastChart && !suggestion && typeof farSisterOnBrandChartWhy === 'function' && typeof suggestionPastChart.band === 'number' && suggestionPastChart.cup)
      ? farSisterOnBrandChartWhy(suggestionPastChart, displayed({ band: suggestionPastChart.band, cup: suggestionPastChart.cup, label: suggestionPastChart.cell })) : null;
    const refusalWhy = farSisterListing ? `${availInfo.tooltip.replace(/\s*Closest in stock: [^.]+\.$/, '')} ${farSisterListing.why}`
      : (pastChartFar ? `${availInfo.tooltip} ${pastChartFar}` : availInfo.tooltip);
    fitExplanationEl.textContent = `${herLabel && herLabel.sentence ? `${herLabel.sentence} ` : ''}${refusalWhy}`;
    calculationDetailList.innerHTML = '';
    appendCalculationStep('Your measurements', measurementsAsEntered(measurements, 'list'));
    appendCalculationStep('From your measurements', baseSizeStepText(baseSize, showLabel(baseSize), (brandEntry && brandEntry.display_name) || null));
    whyThisSizeDetails.hidden = false;
  } else if (notActionable) {
    whyThisSizeDetails.hidden = true;
  } else {
    // Fix 3 (this phase): names the real, actually-shown size, not a
    // generic placeholder.
    // Phase 257: with the headline hidden there is no size on screen to name.
    whyThisSizeLabelEl.textContent = noSizeToShow ? 'Why no size?' : `Why ${productSizeLabel.textContent}?`;
    // Phase 172: the base size in the brand's own letters, for the sentence
    // crediting the brand's own chart. Phase 178: every sentence names sizes
    // this way now, so the adjusted size is passed too (src/badgeCopy.js).
    // Phase 363: a letter looked up by her own size where the brand's band
    // range clamped her carries that size (adjusted.ownLetterBase), and the
    // sentence names it, not the clamped pair.
    const whyBase = adjusted.ownLetterBase || baseSize;
    // Phase 408: where her size is in the store's label, the "Why" opens by
    // connecting the two and saying why the label differs.
    const brandName = (brandEntry && brandEntry.display_name) || null;
    const whyStoreLabel = herLabel
      ? { herLabel, brandLetters: brandCupLetterSentence(herBandCup, herLabel.store, brandName) }
      : null;
    fitExplanationEl.textContent = styleFitExplanation(adjusted.confidence, adjusted.confidenceFactors, substitutionInfo, whyBase ? showLabel(whyBase) : null, showLabel(adjusted), whyStoreLabel);
    // A letter result can name her base size in the brand's letters ("the
    // charts that list your 32F put it in an M"); where it does, the "Why" opens
    // by connecting it, in the brand's letters, since the listing sells letters.
    const baseHere = (!herLabel && whyBase && whyBase.band != null && whyBase.cup) ? storeLabelFor(whyBase.label, showLabel(whyBase), brandName) : null;
    if (baseHere && new RegExp(`(^|[^0-9A-Z])${baseHere.store}([^A-Z0-9+]|$)`).test(fitExplanationEl.textContent)) {
      fitExplanationEl.textContent = styleFitExplanation(adjusted.confidence, adjusted.confidenceFactors, substitutionInfo, showLabel(whyBase), showLabel(adjusted),
        { herLabel: { ...baseHere, sentence: baseHere.inBrandLetters }, brandLetters: brandCupLetterSentence(whyBase, baseHere.store, brandName) });
    }
    // Phase 382 (B17): her letter sold in two overlapping options, both in
    // stock, the larger shown: the "Why" says so and names the other, which the
    // stock step's note had said and nothing showed.
    if (gridResult && gridResult.bothInStock && Array.isArray(gridResult.soldInPairs) && topCandidate && !noSizeToShow) {
      const otherPair = gridResult.soldInPairs.find((label) => label !== topCandidate.label);
      if (otherPair) fitExplanationEl.textContent += ` Your ${gridResult.pairedFrom} is sold here as ${gridResult.soldInPairs[0]} and ${gridResult.soldInPairs[1]}, both in stock; ${topCandidate.label}, the larger, is shown, and ${otherPair} may suit you as well.`;
    }
    // Phase 360: her own band is below the ladder and no stock check put a size
    // in its place, so the sentence names the 28 most stores sell her in.
    if (adjusted.belowBandFloor && !topCandidate && !noSizeToShow) {
      fitExplanationEl.textContent += ` ${belowBandFloorSentence(showLabel(adjusted), showLabel(adjusted.belowBandFloor.sister), adjusted.belowBandFloor.steps)}`;
    }
    // Phase 239: the same fact as a step of its own in the calculation
    // panel (feedFact, computed above the headline).
    // Phase 353: or, where there is no list, the unread letters her size may be.
    const feedFactText = feedFact ? variantFeedFactText(feedFact, showLabel(adjusted))
      : (unreadNearSize ? unreadLettersStepText(unreadNearSize, showLabel(adjusted), gridResult.unreadAreSizes === true) : null);
    // Phase 303: the letter she measured as, when it was replaced by another.
    const projectedLetterText = (isSubstituted && alphaProjection && alphaProjection.label !== topCandidate.label) ? alphaProjection.label : null;
    // Phase 414 (Dan's answer 7 at the merge of Phase 409): the rating's stock
    // reason, where stock or the listing's sizes decided it, or rule A's.
    const stockWhy = typeof ratingStockWhy === 'function' ? ratingStockWhy({
      ratedBy: adjusted.ratedBy || null,
      sizeLabel: productSizeLabel.textContent,
      substituted: isSubstituted,
      disputed: (adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail && adjusted.confidenceFactors.matchDetail.verifiedFormulaDisputed) || null,
      brandName: adjusted.ratedByBrand || null,
      // Phase 482: the label system a size its own chart doesn't pair is in ("the usual French size conversion").
      labelSystem: adjusted.ratedBySystem || null,
      // Phase 430: the style a disputed style names, and a listing that contradicts itself.
      styleKey: (adjusted.confidenceFactors && adjusted.confidenceFactors.styleKey) || (product && product.styleKey) || null,
      contradiction: (adjusted.confidenceFactors && adjusted.confidenceFactors.listingContradiction) || null,
      // Phase 447: the colours her size is in stock in, where it leads sold out in this colour.
      otherColours: (gridResult && gridResult.herInAnotherColour) || null,
      // Phase 430: the rating the card shows, so a sentence naming one is said only under it.
      shown: showConfidenceBadge ? displayConfidence : null,
      // Phase 436: her band and her cup each on the listing's own two rows, which
      // were read; only which combinations are in stock wasn't.
      onRows: !!(grids && grids.grid && grids.grid.splitSelector === true && adjusted.band != null && adjusted.cup
        && [].concat(grids.grid.offeredBands || [], grids.grid.availableBands || []).map(Number).includes(Number(adjusted.band))
        && [].concat(grids.grid.offeredCups || [], grids.grid.availableCups || []).includes(adjusted.cup)),
    }) : null;
    if (stockWhy && !noSizeToShow) fitExplanationEl.textContent += ` ${stockWhy}`;
    renderCalculationDetail(measurements, adjusted, baseSize, provenance, headlineSize.label, showLabel, productSizeLabel.textContent, feedFactText, projectedLetterText, (brandEntry && brandEntry.display_name) || null, !!(gridResult && gridResult.stockUnconfirmed));
    // Phase 414 (Dan's answer 4 at the merge of Phase 411, his question 7): where
    // no stock line shows because stock can't be read, the line's own
    // explanation is a step here, in the same words it had on the line.
    if (availInfo.label === AVAILABILITY_NOT_TRACKED_LABEL && availInfo.tooltip && !adjusted.outOfScope) appendCalculationStep('Stock', availInfo.tooltip);
    whyThisSizeDetails.hidden = false;
  }

  // --- Phase 286 (scope item 5b): where else this size is made ---
  //
  // ADDITIVE, and nothing above this line reads it. The candidates, their
  // ratings and the headline are already decided and are not touched by this
  // phase; this is one more true thing said about a result that is finished.
  // src/crossRetailerRouting.js owns every decision it takes (is the source
  // Amazon at all, is the destination's tier at least as good as what this
  // listing is offering, does that brand's own cup ladder really cover her
  // cup). What is decided HERE is only the one thing this function already
  // knows and that module cannot: whether the size she needs is buyable on
  // this listing.
  //
  // The three ways it is not, each already computed above for its own reasons:
  //   bandClamped    this brand's band range stops before her band (item 3c)
  //   outOfRange     the grid holds no purchasable candidate at all
  //   isSubstituted  a real substitute leads, so her own size is not there
  //
  // Excluded deliberately, and for one shared reason: each is a case where no
  // band-and-cup size was established, so there is no size to check any
  // brand's range against. `beyondLadder` and `beyondBandLadder` are past the
  // end of this project's own ladder, `outOfScope` is not a bra at all, and
  // `unresolvedAlphaSize` never resolved to a band and cup. "We cannot name
  // your size" is a different answer from "this shop does not carry it", and
  // offering a destination for the first would be answering a question nobody
  // could ask yet.
  // Phase 382 (K6): and a listing that can't be bought at all, which this
  // module exists for and was silent on. (K22): but not a refusal that says
  // her size may be one of the listing's unread letters ("Not confirmed
  // here"), where "isn't available here" would contradict the card.
  const notConfirmedHere = !!(gridResult && Array.isArray(gridResult.unreadNearSize) && gridResult.unreadNearSize.length);
  const sizeUnobtainableHere = !!(adjusted.bandClamped || outOfRange || isSubstituted || productUnavailable)
    && !notConfirmedHere
    && !adjusted.beyondLadder && !adjusted.beyondBandLadder
    && !adjusted.outOfScope && !adjusted.unresolvedAlphaSize;
  // Phase 321: a letter-sized result has no band and cup of its own, so it is
  // routed from her base size, the one the letter was built from. A band/cup
  // result is routed from its own size, as before (routingSizeFor()).
  const routingSize = routingSizeFor(adjusted, baseSize);
  const crossRetailer = crossRetailerSuggestion({
    sourceHost: hostFromUrl(lastProductPageUrl),
    sourceBrandEntry: brandEntry || null,
    brandData: lastBrandData,
    band: routingSize.band,
    cup: routingSize.cup,
    sizeFromBase: routingSize.fromBase,
    sizeUnobtainableHere,
    // Phase 316: the rating exactly as the badge shows it, which is what the
    // shopper is reacting to, and not adjusted.confidence, which a grid-only
    // result caps and a hidden badge never shows. Null when no badge shows.
    // The same value Phase 241's tip reads, above, for the same reason.
    displayedConfidence: showConfidenceBadge ? displayConfidence : null,
    // Phase 316: her own measurements, read on the second trigger only, to ask
    // each destination's own printed chart whether it names her size.
    measurements: measurements || null,
    // Phase 380, Stage 4 (Dan's decision): the listing's own style reading, so
    // only brands selling the same kind of bra are named (listingKind()).
    listing: product ? { styleKey: product.styleKey || adjusted.styleKey || null, ambiguous: product.ambiguous === true, name: product.name || '', styleAttributes: product.styleAttributes || [] } : null,
  });
  // Named through showLabel() like every other size on screen, so the sentence
  // and the headline cannot disagree about what her size is called here
  // (Phase 134). What the DESTINATION calls it is the suggestion's own
  // `destinationLabel`, converted through that brand's ladder, not this one's.
  // Phase 321: her base size as the calculation panel shows it, when that is
  // the size routed.
  showCrossRetailerNote(crossRetailer, showLabel(routingSize.fromBase ? baseSize : adjusted));

  // The delta note that used to render here, directly under the number
  // ("Sized using ThirdLove's own verified band formula."), is removed,
  // for the same reason the style-adjustment note above it was: true,
  // but not something a shopper acts on, and this project already has a
  // place for "why" — the "Why [size]?" click-through and the
  // calculation panel behind it, both untouched and both still carrying
  // every one of these facts. A default-visible line under the number
  // was re-solving a problem that place already solves.

  // --- "See nearby sizes ›" (this phase's Fix 7): an optional,
  //     click-only affordance, available uniformly whenever anything
  //     is actionable at all — exact, substituted, or approximate
  //     alike — not gated by confidence or boundary-nearness anymore.
  //     selectAlternateCandidates() comes from src/sizeAvailability.js;
  //     `isNearBoundary` is forced true here since this is now a
  //     user-INITIATED exploration, not an automatic uncertainty
  //     signal — the boundary gate that used to decide whether to show
  //     this automatically has no bearing on an explicit click. ---
  if (notActionable) {
    seeNearbySizesLink.hidden = true;
    considerAnotherSize.hidden = true;
    pendingNearbyAlternates = [];
    pendingNearbyHeadline = null;
    pendingNearbyBase = null;
    pendingNearbyHeadlineOwn = null;
    pendingNearbyBaseOwn = null;
    pendingNearbyMatchDetail = null;
  } else {
    // Phase 23 Fix 2: an alpha-sized result (a letter, no band/cup pair)
    // has no sister sizes to offer, but the adjacent LETTER is just as
    // real and useful a suggestion. adjacentAlphaSizes()
    // (src/alphaSizeAvailability.js) only ever returns a letter the
    // producing source itself lists, so nothing is invented; the same
    // "only when there's something real to show" gate then applies,
    // exactly as it does for the band/cup path.
    //
    // Phase 61: alphaProjection is the SAME situation as a genuinely
    // alpha-sized result for this specific purpose — gridResult's
    // candidates came from findAvailableAlphaSize() either way, so
    // selectAlternateCandidates()'s band/cup-only relation vocabulary
    // ('sister-size-up'/'same-band-larger-cup') would just find nothing
    // and silently return an empty list. adjacentAlphaSizes() is the
    // correct reader for both; it just needs the translated label and
    // this page's own available letters instead of adjusted's.
    // Phase 86 (item 3b): nearby sizes are computed by stepping the cup
    // ladder from the recommendation. When the recommendation itself was
    // clamped, every step is measured from a letter this person is not,
    // so the whole list would be confidently wrong in the same way the
    // headline was. Suppressed outright rather than shown with a caveat.
    // Phase 306: and a body the brand's own calculator refused has no size to
    // step from at all.
    // Phase 308: nor one the brand's chart gives no single size.
    // Phase 339: on a listing sold in PAIRS of letters the rows are stepped
    // through the brand's chart all the same, then named the way this listing
    // sells them (nearbyRowsOnPairedGrid(), src/alphaSizeAvailability.js): a
    // row that is really her own option is dropped, and so is a letter this
    // listing sells under no name at all. A no-op on a plain letter grid.
    // Phase 383 (item 1): a band-only listing's other bands are not cup sizes
    // to step through, so no nearby sizes are listed.
    pendingNearbyAlternates = (adjusted.beyondLadder || adjusted.brandChartGap || bandOnlyCard)
      ? []
      : (adjusted.band == null && adjusted.alphaSequence)
      ? nearbyLettersInStock(nearbyRowsOnPairedGrid(
          adjacentAlphaSizes(adjusted.label, adjusted.alphaSequence, (grids && grids.alphaGrid) || null),
          (grids && grids.alphaGrid) || null,
          adjusted.label,
        ), (grids && grids.alphaGrid) || null)
      : alphaProjection
        ? adjacentAlphaSizes(alphaProjection.label, alphaProjection.availableLabels)
        // Phase 448 (Dan's brief, item 2c): her sister sizes and the same-band sizes
        // the listing makes; one up and one down are picked once the card's line is
        // known, so no row repeats a size it names (nearbyBandCupRows(), below).
        : nearbyBandCupSizes(gridResult, herSizeShown ? sisterRows : [], (grids && grids.grid) || null);
    // Phase 448 (Dan's brief, item 2c): on a letter card where she is on the edge of a
    // chart size (the "why" names the other letter, Phase 328), the letter the other
    // way clearly doesn't suit her, so only her way's row is offered.
    if (adjusted.band == null && adjusted.alphaSequence) {
      const leansTo = whyLineArguedAlternate(fitExplanationEl.textContent, adjusted.confidenceFactors ? adjusted.confidenceFactors.matchDetail : null);
      if (leansTo && pendingNearbyAlternates.some((c) => c.relation === leansTo.relation)) {
        pendingNearbyAlternates = pendingNearbyAlternates.filter((c) => c.relation === leansTo.relation);
      }
    }
    // Phase 330: the letter rows are stepped from the calculated letter, so
    // where a substitute leads one of them can be the headline itself (Calvin
    // Klein's Modern Cotton at 34"/39": XL calculated, L leads, and the one row
    // was "L: Worth trying if you'd like a closer, more fitted feel."). It is
    // already on screen, so it is not offered again. selectAlternateCandidates()
    // already leaves the headline out of a band/cup list.
    if (isSubstituted) {
      const headlineKey = String(headlineSize.label || '').trim().toUpperCase();
      pendingNearbyAlternates = pendingNearbyAlternates.filter((c) => String(c.label || '').trim().toUpperCase() !== headlineKey);
    }
    // Phase 134: chosen above on internal labels, shown in the brand's letters.
    // An alpha row has no band, so showLabel() hands it back unchanged.
    pendingNearbyAlternates = pendingNearbyAlternates.map((c) => ({ ...c, label: showLabel(c), ...(c.nearbyBandCup ? { printed: asPrinted(c) } : {}) }));
    // Phase 57: what the list is comparing against. Every row reads as a
    // comparison, and all of them are relative to the recommendation, so
    // the shopper's own calculated size has to be named somewhere or the
    // relationship is left to be inferred.
    // Phase 326: named from the size the rows were stepped from, which is the
    // calculated size (style-adjusted, or the letter it projected onto), not
    // the headline. Where the calculated size is sold the two are the same
    // size. Where a substitute leads they are not, and the heading used to
    // name the substitute: "compared with 34DD" over a 32DD row that is a
    // same-band swap from the calculated 32DDD, and a band down from 34DD.
    pendingNearbyHeadline = alphaProjection ? alphaProjection.label : showLabel(adjusted);
    pendingNearbyBase = baseSize ? showLabel(baseSize) : null;
    // Phase 408: each named with the size she knows it by, where the store's label differs.
    pendingNearbyHeadlineOwn = alphaProjection ? null : (herLabel ? herLabel.own : null);
    pendingNearbyBaseOwn = (baseSize && baseSize.band != null && baseSize.cup) ? baseSize.label : null;
    pendingNearbyMatchDetail = adjusted.confidenceFactors ? adjusted.confidenceFactors.matchDetail : null;
    pendingNearbyBaseKind = 'base';
    seeNearbySizesLink.hidden = pendingNearbyAlternates.length === 0;
    considerAnotherSize.hidden = true; // always collapsed until clicked
    seeNearbySizesLabelEl.textContent = 'See nearby sizes';
  }

  // Phase 52: the retailer's own stock statement, where it makes one.
  //
  // Separate from the unavailable treatment above, deliberately. "Only 3
  // left" is a purchasable product, so hiding the recommendation would be
  // wrong; the shopper just deserves to know. The retailer's own sentence is
  // NOT relayed verbatim, because it is written to sell ("order soon") and
  // this project reports what is true rather than passing on urgency copy.
  // (Phase 366, Part 2's other-colour line is computed above the headline since Phase 418.)
  //
  // Phase 367 (Dan's decision at the Phase 366 merge): where her size is
  // refused because nothing in stock is close enough, the closest size that is
  // in stock is named here, on the visible line, with how far it is: "Closest
  // in stock: 36DD, two band sizes larger, same cup volume." It stays in view
  // without being the big number. Phase 379: one sentence shows, so this no
  // longer names the colour after an other-colour sentence; where both apply,
  // her size in another colour is the one shown (cardLine() below), and the
  // "Not available here" tooltip names this closest size already.
  const beyond = (gridResult && gridResult.status === 'out-of-range' && gridResult.nearestBeyondReach && !gridResult.nearestBeyondReach.unnamed && !gridResult.noLetterSource)
    ? gridResult.nearestBeyondReach : null;
  let closestText = null;
  // Phase 378, Part 3.7 (Dan's decision): a refusal because the brand's own
  // letter chart does not reach her names the closest size this listing has
  // in stock too, with the chart's size it is and how far that is from hers:
  // "Closest in stock: S, HATCH's size for 30C, one band size larger, same cup
  // volume." (styleAdjustment.js closestLetterBeyondSources()).
  const pastChart = (gridResult && gridResult.noLetterSource && gridResult.closestLetter && gridResult.closestLetter.closestInStock) || null;
  if (pastChart && pastChart.label && typeof closestInStockSentence === 'function') {
    const owner = gridResult.closestLetter.sourceName ? `${possessiveName(gridResult.closestLetter.sourceName)}` : "the brand's";
    // Phase 451 (Dan, item 1b): "medium (Jockey's 34D)", was "medium, Jockey's size for 34D".
    closestText = closestInStockSentence(pastChart, `${pastChart.label} (${owner} ${displayed({ band: pastChart.band, cup: pastChart.cup, label: pastChart.cell })})`, null);
  }
  if (beyond && typeof closestInStockSentence === 'function') {
    const printedLabels = optionLabels;
    const bandCup = typeof beyond.band === 'number' && !!beyond.cup;
    const key = bandCup ? `${beyond.band}${beyond.cup}` : beyond.label;
    const printed = (printedLabels && key && Object.prototype.hasOwnProperty.call(printedLabels, key)) ? printedLabels[key] : null;
    const shown = printed || (bandCup ? displayed(beyond) : beyond.label);
    if (bandCup || (typeof beyond.distance === 'number' && beyond.distance > SIZING_CONSTANTS.MAX_ALPHA_SUBSTITUTION_DISTANCE)) {
      closestText = closestInStockSentence(beyond, shown, null);
    }
  }
  // Phase 380, Stage 4 (Dan's decision, item 1, and his format, 2026-09-29): a
  // letter refusal that names the closest size in stock says it on the visible
  // line too, in the same words and with how far it is ("Closest in stock: XS,
  // six sizes smaller."; src/badgeCopy.js namedClosestSentence()).
  const namedClosest = (gridResult && gridResult.status === 'out-of-range')
    ? (gridResult.closestInStockNamed || (gridResult.closestLetter && gridResult.closestLetter.closestInStockNamed) || null) : null;
  // Phase 453: the listing chart's closest row, for her sister size too far to lead, with its warning.
  const farSisterListingShown = !closestText && !!farSisterListing && !!namedClosest && namedClosest.stockNotShown !== true;
  if (farSisterListingShown) closestText = farSisterListing.line;
  if (!closestText && namedClosest && typeof namedClosestSentence === 'function') closestText = namedClosestSentence(namedClosest);
  // Phase 450 (Dan's brief, item 3): where the rows leave her size out and no row
  // confirms a closest size to name (450.2: a cup row speaks only for its own
  // band), the line still says why: "This listing's bands start at 32, above
  // your 28D." Was the closest from another band's cup row ("32B, your sister size").
  if (!closestText && notActionable && !suggestion && gridResult && gridResult.rowsLeaveOut && typeof rowsLeaveOutSentence === 'function'
    && !(herKey && gridResult.soldOutOnRows === herKey)) {
    closestText = rowsLeaveOutSentence(gridResult.rowsLeaveOut, showLabel(adjusted));
  }
  // Phase 450 (Dan's brief, item 5: "Black and Red say her 32DDD is sold out in
  // this color"): where the rows state her size sold out (her band selected, her
  // cup's chip crossed) and nothing close enough leads, the line says so first.
  if (gridResult && herKey && gridResult.soldOutOnRows === herKey && notActionable && !suggestion) {
    // Phase 451 (Dan, item 1e): where the size beside it is her true sister size (one
    // band away, the same cups), said as the card says a sister size: "32DDD is sold out
    // in this color; 34DD is your sister size." (Phase 453: "its" until then; one band
    // away by the one rule, sisterCloseEnoughToLead()).
    const sisterBeside = beyond && typeof beyond.band === 'number' && sisterCloseEnoughToLead(beyond);
    closestText = sisterBeside
      ? `${asPrinted(herTrueSize)} is sold out in this color; ${displayed(beyond)} is your sister size.`
      : `${asPrinted(herTrueSize)} is sold out in this color.${closestText ? ` ${closestText}` : ''}`;
  }
  // Phase 418 (decision 6): the suggestion's own line says what the closest
  // line said, the size and how close, in a fitter's words. The refusal's line
  // stays on the headline for the retailer benchmark, as data-refusal does.
  if (suggestion) {
    if (closestText) productSizeLabel.dataset.refusalLine = closestText;
    closestText = suggestion.line;
  }
  // Phase 379 (Dan's rule 1, 2026-09-28): the card shows at most ONE short
  // sentence without a click, and only when it changes what she does. Until
  // now this line joined the store's stock words, her size in another colour
  // and the closest size in stock, up to 38 words in three sentences, and a
  // substitute or a body between two chart sizes was said only inside "Why".
  // cardLine() (src/badgeCopy.js) picks one; each one it leaves out is said
  // elsewhere already (the "Why" lead, or the tooltip below), except the
  // store's stock words, which join the availability tooltip.
  const whyMatchDetail = adjusted.confidenceFactors ? adjusted.confidenceFactors.matchDetail : null;
  const substituteLine = (!notActionable && isSubstituted && !noSizeToShow && !bandOnlyCard) ? substituteCardLine({ ...substitutionInfo, headlineLabel: asPrinted(topCandidate) }) : null;
  const betweenLine = (!notActionable && !isSubstituted && !noSizeToShow && !whyThisSizeDetails.hidden
    && whyLineArguedAlternate(fitExplanationEl.textContent, whyMatchDetail))
    ? chartBetweenCardLine(whyMatchDetail) : null;
  // Phase 380, Stage 4, item 1 (Dan's decision): a size from a two-size cell of
  // the brand's own chart says both, and which is in stock.
  const twoSizes = whyMatchDetail && whyMatchDetail.twoSizes;
  const alphaPrinted = shownInCapitals((grids && grids.alphaGrid && grids.alphaGrid.printedLabels) || {});
  const printedAs = (label) => (Object.prototype.hasOwnProperty.call(alphaPrinted, label) ? alphaPrinted[label] : label);
  const twoSizesLine = (twoSizes && !noSizeToShow && typeof twoSizesCardLine === 'function')
    ? twoSizesCardLine(twoSizes, printedAs(adjusted.label), printedAs)
    : null;
  // Phase 380, Stage 4, items 2 and 7a: her band one past a letter chart's edge.
  const pastEdge = whyMatchDetail && whyMatchDetail.pastChartEdge;
  const pastEdgeLine = (pastEdge && !noSizeToShow && typeof pastChartEdgeCardLine === 'function') ? pastChartEdgeCardLine(pastEdge) : null;
  // Phase 458 (Dan's standing rule, 2026-10-22): between two of a brand's sizes, the
  // one picked and the trade ("M fits your cup; the band may feel a little loose.").
  const betweenSizesLine = (!notActionable && !isSubstituted && !noSizeToShow && typeof betweenSizesCardLine === 'function')
    ? betweenSizesCardLine(whyMatchDetail, printedAs) : null;
  const matchType = whyMatchDetail && whyMatchDetail.type;
  // Phase 408 (Dan's decision, 2026-10-09): the headline is her own size in the
  // store's label, struck through or not, so the line opens "32F here (your
  // 32DDD)." before anything else (src/badgeCopy.js cardLine()).
  const headlineIsHers = !!herLabel && !isSubstituted && !noSizeToShow && !adjusted.brandChartBetween && !bandOnlyCard
    && !(notActionable && alphaProjection) && !suggestion;
  const headlineLabelled = headlineIsHers ? storeLabelFor(herLabel.own, productSizeLabel.textContent) : null;
  const line = cardLine({
    herLabel: headlineLabelled ? headlineLabelled.main : null,
    // Phase 383 (Dan's decisions at the merge of Phases 381 and 382), his words:
    // one size only (item 2), brand data that failed to load (item 5), and a
    // listing sold by band alone (item 1), whose refusal for a cup range its own
    // words leave hers out of says that instead.
    oneSize: oneSizeOnly ? ONE_SIZE_ONLY_LINE : null,
    // Phase 414 (Dan's answer 2 at the merge of Phase 413): her size, on backorder.
    backorder: (herBackordered && !noSizeToShow && typeof backorderCardLine === 'function')
      ? backorderCardLine(herOwnSize.band != null ? asPrinted(herOwnSize) : showLabel(adjusted)) : null,
    brandData: matchType === 'brandDataUnavailable' ? BRAND_DATA_UNAVAILABLE_LINE : null,
    // Phase 384 (item 1): a store Measured does not know, whose sizes it could not read.
    // Phase 433 (S-8): with the usual letter on a bra sold in letter sizes ("28D, or XXS in letter sizes").
    // Phase 450: on a listing whose sizes haven't shown on the page yet, said so.
    // Phase 466 (Dan's answer 8): the letter leads there; the line names her band and cup size as the "Why" does.
    storeSizes: matchType === 'storeSizesUnread' ? storeSizesUnreadLine(whyMatchDetail.letter && baseSize ? showLabel(baseSize) : showLabel(adjusted), whyMatchDetail.letter || null, whyMatchDetail.notShownYet === true) : null,
    bandOnly: bandOnlyCard ? ((gridResult.cupRangeExcluded && gridResult.note) || BAND_ONLY_LINE) : null,
    // Phase 447 (Dan's brief, item 2): her own size leads, sold out in this colour,
    // and the size beside it in stock in this colour is named, unless it is a
    // sister size, which her sister line names already (418.2).
    thisColour: thisColourText,
    otherColour: otherColourText,
    // Phase 447 (Dan's brief, item 3): her sister size, made here and sold out (in
    // this colour, where the stock is per colour), on a refusal with nothing leading.
    sisterSoldOut: (notActionable && outOfRange && !suggestion && gridResult && gridResult.sisterSoldOut && typeof sisterSoldOutLine === 'function')
      ? sisterSoldOutLine(gridResult.sisterSoldOut, asPrinted(gridResult.sisterSoldOut)) : null,
    closest: closestText,
    substitute: substituteLine,
    twoSizes: twoSizesLine,
    pastChartEdge: pastEdgeLine,
    betweenSizes: betweenSizesLine,
    between: betweenLine,
    // Phase 448 (Dan's brief, item 2a): her measurements on the edge between two band/cup sizes.
    edge: edgeLineText,
    // Phase 382 (B12): whether the size on the card is hers here, for the
    // unavailable listing's "this is your size if it comes back".
    stock: stockStatusNote(stockStatus, {
      sizeShownIsHers: !noSizeToShow && !(gridResult && gridResult.status === 'out-of-range') && !hasNoResolvableAlphaSize(adjusted)
        && !(adjusted.band != null && grids && grids.alphaGrid && !grids.grid),
    }),
  });
  // Phase 411: the rating's words, not repeating what this line says in full.
  if (ratingReason && line.kind && typeof ratingReasonPhrase === 'function' && !ratingReasonPhrase(ratingReason, { lineKind: line.kind })) showRatingReason(null);
  // Phase 451 (Dan, item 1b, ThirdLove's clear fit): "Your size, on this listing" isn't
  // said under a line that says it ("Your 32DDD is 32F here.").
  if (ratingReason === 'stock-confirmed' && headlineLabelled && line.text && line.text.startsWith(headlineLabelled.main)) showRatingReason(null);
  // Phase 448 (Dan's brief, item 4: each thing said once). Where the card's line says
  // her size in the store's label ("Your 32DDD is 32F here."), the "Why" doesn't open
  // by saying it again; and the "Why" doesn't end on the headline it explains ("Your
  // size here is 32F." under "Why 32F?"). Its useful parts stay: whose F is which US
  // cup, how the cut fits.
  if (headlineLabelled && line.text && line.text.startsWith(headlineLabelled.main) && herLabel && herLabel.sentence
    && fitExplanationEl.textContent.startsWith(`${herLabel.sentence} `)) {
    fitExplanationEl.textContent = fitExplanationEl.textContent.slice(herLabel.sentence.length + 1);
  }
  if (!whyThisSizeDetails.hidden && productSizeLabel.textContent && !suggestion) {
    const headlineSaid = ` Your size here is ${productSizeLabel.textContent}.`;
    const whyText = ` ${fitExplanationEl.textContent}`;
    if (whyText.includes(headlineSaid)) fitExplanationEl.textContent = whyText.replace(headlineSaid, '').trim();
  }
  // Phase 449 (Dan's answer 9 at the merge of Phase 448: each thing said once). Where the
  // card's line is the edge line ("You're on the edge between M and L; L is worth trying
  // if you'd like more room."), the "Why" doesn't end on its own "L is worth trying if
  // you'd like a little more room to move."; the Nearby rows read it from the line.
  if (line.kind === 'between' && typeof whyWithoutCardLineNudge === 'function') {
    fitExplanationEl.textContent = whyWithoutCardLineNudge(fitExplanationEl.textContent, line.text, whyMatchDetail);
  }
  if (line.text) {
    stockStatusNoteEl.textContent = line.text;
    stockStatusNoteEl.hidden = false;
  } else {
    stockStatusNoteEl.textContent = '';
    stockStatusNoteEl.hidden = true;
  }
  // Phase 414 (rule C, Dan's decision at the merge of Phase 409): the store's own
  // fit field, as one line under the card's line, wherever a size is shown. It
  // is the store's word, said as the store's; nothing above read it.
  // Phase 453 (Dan's brief, item 2b: Nordstrom's Norah showed three lines under the
  // badge): one line under the size. Where the card already shows its line, the
  // store's fit words are said in "Why", last; under the size only where nothing else is.
  const storeFit = (grids && grids.storeFitNote && typeof grids.storeFitNote.line === 'string') ? grids.storeFitNote.line : null;
  const storeFitInWhy = !!(storeFit && !noSizeToShow && line.text && !whyThisSizeDetails.hidden && fitExplanationEl.textContent);
  const storeFitUnder = !!(storeFit && !noSizeToShow && !storeFitInWhy);
  if (storeFitNoteEl) {
    storeFitNoteEl.textContent = storeFitUnder ? storeFit : '';
    storeFitNoteEl.hidden = !storeFitUnder;
  }
  if (storeFitInWhy && !fitExplanationEl.textContent.includes(storeFit)) {
    fitExplanationEl.textContent = `${fitExplanationEl.textContent} ${storeFit}`;
  }
  // Phase 418 (Dan's decision 5, 2026-10-10, placed by his note of 2026-10-11 in the
  // card space "Choose a different size" had): her sister size, one line, where the
  // card shows her own band/cup size and the listing carries a
  // sister size of it: the first the stock step found (the same row "See nearby
  // sizes" lists first), with its stock where the store's stock was read.
  // Phase 442 (Dan's brief, item 2, and his decisions of 2026-10-18): each sister
  // size one band away the listing carries (gridResult.sisterSizes, both where
  // both are there), how each fits ("a looser band", "a firmer band"), and each
  // size's own stock, never her size's: "in stock" only where that size's own
  // was read in stock (`stockUnread` on a split grid's rows, sizeAvailability.js
  // sistersOnRows(), and on a size whose stock the page doesn't show,
  // withStockShown()). At most two lines (fitSisterSizeLine()).
  // Phase 448 (Dan's decision of 2026-10-19, the brief's item 2): the line moved off
  // the card into "See nearby sizes", where each sister size is a row of its own; on
  // the card a sister size leads only where her size is sold out or not made (the
  // substitute's line, 418.4's suggestion). The element stays, empty and hidden.
  if (sisterSizeLineEl) fitSisterSizeLine(sisterSizeLineEl, []);
  // Phase 448 (Dan's brief, item 2c): the band/cup rows, one up and one down, none a
  // size the card already names (the headline, the line's sizes).
  if (pendingNearbyAlternates.length && pendingNearbyAlternates[0] && pendingNearbyAlternates[0].nearbyBandCup && typeof nearbyBandCupRows === 'function') {
    // Named from what the card shows, as the listing prints it, never by reading the
    // line's words: a line can name her own size in Measured Size's letters, and on
    // Knix's listing our 34A is printed 34B and its 34A is our 34AA.
    const named = [productSizeLabel.textContent,
      line.kind === 'edge' && edge ? asPrinted(edge.size) : null,
      line.kind === 'thisColour' && inThisColour ? asPrinted(inThisColour) : null,
      line.kind === 'otherColour' && otherColour && !otherColour.own && otherColour.label
        ? asPrinted(otherColour.band != null ? otherColour : { band: null, cup: null, label: otherColour.label }) : null];
    pendingNearbyAlternates = nearbyBandCupRows(pendingNearbyAlternates, named, edge ? edge.bandLean : 0)
      .map((c) => ({ ...c, label: c.printed || c.label }));
    seeNearbySizesLink.hidden = pendingNearbyAlternates.length === 0;
  }
  const displacedStock = line.displaced.find((d) => d.kind === 'stock');
  // Phase 382 (B21): not where the stock line itself is the store's own stock
  // words ("Low stock", "Product unavailable"), whose tooltip already says them:
  // "only 3 left of this listing ... The store says stock is low on this listing."
  const stockLineIsTheStoreWords = availInfo.label === 'Low stock' || availInfo.label === 'Product unavailable';
  if (displacedStock && !stockLineIsTheStoreWords && availabilityPopover.textContent.indexOf(displacedStock.text) === -1) {
    availabilityPopover.textContent = `${availabilityPopover.textContent} ${displacedStock.text}`.trim();
    // Phase 411: the stock line is not shown where stock can't be read, but the
    // store's own stock words moved into its tooltip must stay reachable, so here
    // it shows as before (none of the benchmark's 3,146 cards reaches this).
    availabilitySignalWrap.hidden = false;
  }

  // Phase 237 (scope item 3c): everything above is the calculated result,
  // rendered exactly as it was before this phase. Only now, and only while
  // the shopper has chosen a size for this page, is that choice laid on top.
  const sizeOverrideRender = renderSizeOverrideLayer({
    product, adjusted, alphaProjection, brandEntry, productUnavailable, stockStatus, notActionable, showLabel, gridSkippedReason, bandOnlyCard, notCarriedHere,
    // Phase 418: the closest suggestion leads (its own caption).
    suggestion: !!suggestion,
    // Phase 408: her size in the store's label, connected where the layer names it.
    herLabel: alphaProjection ? null : herLabel,
    // Phase 384 (item 1): her base size, under "Your size", on a store Measured can't read.
    storeSizesUnread: gridSkippedReason === 'store-sizes-unread',
    // Phase 360: her own size's badge, not the substitute's (see above).
    calculatedConfidence: showConfidenceBadge ? ownSizeConfidence : null,
    grids: grids || { grid: null, alphaGrid: null },
  });

  // Phase 418: a size she chose is on screen, not hers, so no sister line under it.
  if (sisterSizeLineEl && !calculatedSizeLine.hidden) sisterSizeLineEl.hidden = true;
  // Phase 436 (Dan's brief, item 4): every line on the card names a letter size
  // the way the listing prints it, as the headline does ("2XL", never "XXL"
  // under it). Plain-text lines only; the calculation panel keeps Measured's own.
  if (optionLabels && typeof sizesAsPrinted === 'function') {
    [fitExplanationEl, stockStatusNoteEl, availabilityPopover, productNote].forEach((el) => {
      // Phase 478: with the brand's own labels, so her size is named in them too (ownLabelOf()).
      if (el && el.children.length === 0 && el.textContent) el.textContent = sizesAsPrinted(el.textContent, optionLabels, ownLabelOf);
    });
  }
  productMatch.hidden = false;
  baseSizeCaption.hidden = false;
  // Phase 411: her base size once, now that the size, the line and any chosen size are set.
  showBaseSizeLine(measurements);
  syncReportControl();
  document.body.classList.add('has-product-match');
  // Phase 379: measured now that the card is on screen.
  fitCrossRetailerSummary();
  // Phase 442: so is the sister line (two lines at most on the phone, three in a popup).
  if (sisterSizeLineEl && !sisterSizeLineEl.hidden) pickSisterSizeLine(sisterSizeLineEl);
  // Part 3 (a later phase): a real, chart-verified, specifically-
  // reasoned recommendation is now showing — the flat, generic,
  // unverified garment-type estimate must never appear alongside it
  // (that's the exact "which number do I trust" confusion this
  // relocation exists to prevent). Its real home is the base-
  // measurements screen, restored by resetProductSection() whenever
  // there's no active product match.
  garmentBreakdownDetails.hidden = true;
  applyFirstUseHintIfNeeded();
  // Phase 416: "Show me on the page", for a size she can buy here, named once
  // (not two chart rows), never on a size greyed out or "Not carried here",
  // and not where the store's own sizes were not read.
  // Phase 418: and on the closest suggestion, a size she can buy here.
  offerShowOnPage((!notActionable || !!suggestion) && !noSizeToShow && !notCarriedHere && !adjusted.brandChartBetween
    && gridSkippedReason !== 'store-sizes-unread');

  // What this render ACTUALLY put on screen, returned so the diagnostic
  // recorder can report it instead of re-deriving it.
  //
  // Re-deriving is what went wrong. The recorder computed the badge from
  // adjusted.confidence, which is right most of the time and wrong in
  // two real cases decided only in here: a 'No style detected' result
  // with a usable grid is re-badged from gridMatchConfidence(), and one
  // with no usable grid hides the badge entirely. Any recorder that
  // does not read this value will drift from the UI again the next time
  // a display rule is added, which is exactly the failure being fixed.
  return {
    badgeShown: showConfidenceBadge,
    badgeText: showConfidenceBadge ? styleFitBadgeText(displayConfidence) : null,
    displayConfidence: showConfidenceBadge ? displayConfidence : null,
    // Still reported for the same reason badgeText is, so a diagnostic
    // reads what was actually rendered rather than re-deriving it. It
    // now lives in the calculation panel rather than under the badge,
    // which is a change of placement, not of what was shown.
    qualityDetail: qualityDetailText(adjusted.chartQuality || adjusted.detailQuality),
    // Phase 44: the same argument one step further. Reporting WHAT was shown
    // stopped the recorder drifting from the UI; reporting WHY stops the
    // report reading as a contradiction when the badge legitimately differs
    // from the internal confidence value.
    badgeSource,
    // Phase 61: the letter a calculated band/cup was projected onto, or
    // null when no projection happened. A real diagnostic capture is what
    // surfaced this gap in the first place (alphaGridFound:true sitting
    // next to a band/cup recommendation, with nothing saying why the two
    // never met), so the projection is reported rather than left to be
    // inferred from the headline again.
    projectedAlphaLabel: alphaProjection ? alphaProjection.label : null,
    // Phase 237: the fields above describe the CALCULATED result. When the
    // shopper was viewing a size they chose, what that layer showed instead,
    // as its shape only (how it relates to the calculation, the badge, the
    // stock answer), never the size itself. Null when no choice was active.
    sizeOverride: sizeOverrideRender,
    // Phase 241: which "when it arrives" check the calculated result showed,
    // as its key (src/badgeCopy.js's FIT_CHECK_TIP_TEXT), or null for none.
    fitCheckTip,
    // Phase 286: which brand the cross-retailer line named, or null when none
    // showed. The brand id only, the same way the size override is reported
    // by its shape: enough to tell a report that routing fired and where it
    // pointed, without the shopper's own size travelling with it.
    crossRetailerBrandId: crossRetailer ? crossRetailer.brandId : null,
    // Phase 411: the rating's reason under the badge, by its key, or null for none.
    ratingReason: ratingReasonText ? ratingReason : null,
  };
}

// ===========================================================================
// Phase 237 (scope item 3c): the shopper's own size choice, as a layer.
//
// "Edit measurements" re-runs the calculation from new numbers. This picks a
// SIZE instead. showProductMatch() renders the calculated result exactly as it
// always has; renderSizeOverrideLayer() then, only while a choice is active,
// replaces what is shown FOR the chosen size (headline, confidence badge,
// availability, the "why" sentence, nearby sizes), each recomputed for that
// size by src/sizeOverride.js rather than relabelled, and keeps the calculated
// size on screen twice: in its own labelled line under the headline, and in
// the calculation panel, whose steps are unchanged with the choice appended.
// Nothing upstream of the render ever reads the choice.
//
// Persistence, decided: per product page, in chrome.storage.session, until
// "Show calculated size", saving new measurements, or the browser closing
// (see src/sizeOverride.js's module doc). Where chrome.storage.session is
// missing, the choice lives for this popup only.
// ===========================================================================
let currentSizeOverride = null;
let lastProductMatchArgs = null;
let lastProductPageUrl = null;
// Phase 286: the whole parsed brands.json for this render, not just the
// listing's own entry. Cross-retailer routing has to look at every other
// brand's ranges and tier, and at `amazon_generic_sellers`, none of which the
// single brandEntry showProductMatch() already receives can answer. Set
// beside lastProductPageUrl in renderProductResponse(), so a Phase 237
// re-render from lastProductMatchArgs reads the same data the first one did.
let lastBrandData = null;
let sizeOverrideChoicesShown = null;
let sizeOverrideMemoryMap = {};

/**
 * Phase 295: this popup can have two reads of the same page in flight at
 * once, and nothing used to order the answers.
 *
 * checkForProductMatch() is reached from three shipped places, all of them
 * showResultView(): the popup opening, "Cancel" on the measurement form,
 * and saving new measurements. Each invocation carries its OWN `settled`
 * flag, so the second one does not cancel the first — it simply runs
 * beside it, and whichever settles last paints last. That is not the same
 * thing as a race inside renderProductResponse(): the read itself is the
 * long part (seconds, on a page still loading or one the content script is
 * retrying), and the fetches under the render are tens of milliseconds.
 *
 * Measured live (Phase 295, real popup, unpacked build, Amazon, popup
 * opened 120 ms into a navigation, new measurements saved 1.5 s later):
 * the open read settled AFTER the save's read in every one of three runs,
 * and painted a product size computed from the measurements the shopper
 * had just replaced — 34C over the 34G the base size beside it was
 * already showing. It is not always an overlap, either: in one run the
 * newer render had fully painted 32 ms before the older read even
 * reached its render.
 *
 * So the sequence number cannot be minted inside renderProductResponse()
 * — by then the stale read is the most recent caller and a counter would
 * hand it the panel. It is minted where the read is ASKED for, and the
 * watermark below is what a render has to beat to be allowed to paint.
 */
let productReadSequence = 0;
let latestPaintedRead = 0;

/**
 * Whether this read may still apply its outcome, and claims the panel for
 * it when so. Called once per read, at the moment it would paint.
 *
 * A `readId` that is not a number means a caller outside checkForProductMatch()
 * (nothing ships one today; it keeps a direct call renderable rather than
 * silently inert), and is always allowed through without moving the
 * watermark, so it can never lock a real read out.
 */
function mayPaintRead(readId) {
  if (typeof readId !== 'number') return true;
  if (readId < latestPaintedRead) return false;
  latestPaintedRead = readId;
  return true;
}

// ===========================================================================
// Phase 416 (Dan's decision, 2026-10-09): "Show me on the page".
//
// Once the card shows a size she can buy, the popup asks the page whether
// that size is exactly one option it shows (content.js, src/sizeOnPage.js
// locateSizeOnPage()), by the headline as printed and the listing's own
// option it is (data-listing-option), or, on a page with a band row and a
// cup row, by its band and cup. Only on "found" is the button shown: never a
// guess. Her tap asks the page to scroll there and outline it; once it has,
// the card closes so she sees the page (on every browser: a card left open on
// a computer would be closed by her next click on the page, which also clears
// the outline). Nothing on the store's page is clicked or selected.
//
// Phase 418 (Dan's decision at the merge of Phase 415): in the app's Shop tab
// too, by the same rules; there the card's closing is its sheet or popover
// closing (ios/shop/shop-bridge.js window.close, the bridge's "close").
// ===========================================================================
/**
 * Phase 416: what the card says where it has no tabs API (the size pill's
 * sheet in Firefox for Android): how to open Measured Size from the browser's
 * own menu, where it can read the listing.
 */
/**
 * Phase 420: the tabs API, where the card may call it (src/browserCompat.js
 * measuredCardTabs(): none for a card in a frame on a store's page in Safari,
 * which crashes that page).
 */
function cardTabs(runtime, tabs, win) {
  return typeof measuredCardTabs === 'function' ? measuredCardTabs(runtime, tabs, win) : (tabs && typeof tabs.query === 'function' ? tabs : null);
}

function cardWithoutTabsNote() {
  const browser = typeof measuredBrowser === 'function' ? measuredBrowser(chrome.runtime) : 'chrome';
  const ua = navigator.userAgent;
  if (browser === 'firefox') return PANEL_MESSAGES.openFromFirefoxMenu;
  if (browser === 'safari' && typeof measuredPopupIsIPad === 'function' && measuredPopupIsIPad(browser, ua, navigator.maxTouchPoints)) return PANEL_MESSAGES.openFromIPadMenu;
  if (browser === 'safari') return PANEL_MESSAGES.openFromIPhoneMenu;
  return PANEL_MESSAGES.notAWebPage;
}

let showOnPageTarget = null;
let showOnPageSequence = 0;
// What the card last asked the page, or null where it asked nothing (read by
// audits/show-on-page-check.js, as lastProductMatchArgs is by others).
let showOnPageAsked = null;

function offerShowOnPage(eligible) {
  const asked = ++showOnPageSequence;
  showOnPageTarget = null;
  showOnPageAsked = null;
  if (!showOnPageButton) return;
  showOnPageButton.hidden = true;
  if (!eligible || productSizeLabel.hidden || productSizeLabel.classList.contains('sizeUnavailable')) return;
  if (!cardTabs(chrome.runtime, chrome.tabs, window)) return;
  const printed = productSizeLabel.textContent.replace(/\s+/g, ' ').trim();
  if (!printed || printed === '--') return;
  const bandCup = /^(\d{2})\s*([A-Za-z]{1,4})$/.exec(printed);
  const target = {
    texts: [printed, productSizeLabel.dataset.listingOption].filter(Boolean),
    band: bandCup ? Number(bandCup[1]) : null,
    cup: bandCup ? bandCup[2].toUpperCase() : null,
  };
  showOnPageAsked = target;
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (asked !== showOnPageSequence || !tab || typeof tab.id !== 'number') return;
    chrome.tabs.sendMessage(tab.id, { type: 'MEASURED_LOCATE_SIZE', target }, (answer) => {
      if (chrome.runtime.lastError) return;
      if (asked !== showOnPageSequence || !answer || answer.found !== true) return;
      showOnPageTarget = { tabId: tab.id, target };
      showOnPageButton.hidden = false;
    });
  });
}

if (showOnPageButton) {
  showOnPageButton.addEventListener('click', () => {
    const chosen = showOnPageTarget;
    if (!chosen) return;
    chrome.tabs.sendMessage(chosen.tabId, { type: 'MEASURED_SHOW_SIZE', target: chosen.target }, (answer) => {
      if (chrome.runtime.lastError || !answer || answer.shown !== true) {
        // The page changed under the card: the option is gone, so is the offer.
        showOnPageTarget = null;
        showOnPageButton.hidden = true;
        return;
      }
      window.close();
    });
  });
}

function sizeOverrideSessionStore() {
  // Phase 404: in a private window a chosen size lives for this popup only,
  // as where storage.session is missing. storage.session outlasts a private
  // window and is shared with her other windows, keyed by the listing.
  if (popupInPrivateWindow) return null;
  try {
    return (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session) || null;
  } catch (err) {
    return null;
  }
}

/** The stored choice for a page, or null. Never rejects: a choice that cannot be read costs the choice, not the recommendation. */
function loadSizeOverride(pageUrl) {
  const key = sizeOverridePageKey(pageUrl);
  return new Promise((resolve) => {
    if (!key) { resolve(null); return; }
    const store = sizeOverrideSessionStore();
    if (!store) { resolve(sizeOverrideMemoryMap[key] || null); return; }
    try {
      store.get(SIZE_OVERRIDE_STORAGE_KEY, (result) => {
        const map = result && result[SIZE_OVERRIDE_STORAGE_KEY];
        resolve((map && map[key]) || null);
      });
    } catch (err) {
      resolve(null);
    }
  });
}

/** Best effort, like every other popup write: sets or (override null) clears one page's choice. */
function saveSizeOverride(pageUrl, override) {
  const key = sizeOverridePageKey(pageUrl);
  if (!key) return;
  const store = sizeOverrideSessionStore();
  if (!store) {
    sizeOverrideMemoryMap = withSizeOverride(sizeOverrideMemoryMap, key, override, Date.now());
    return;
  }
  try {
    store.get(SIZE_OVERRIDE_STORAGE_KEY, (result) => {
      store.set({ [SIZE_OVERRIDE_STORAGE_KEY]: withSizeOverride(result && result[SIZE_OVERRIDE_STORAGE_KEY], key, override, Date.now()) });
    });
  } catch (err) {
    // Best effort.
  }
}

/** New measurements are a request for a fresh calculation, so no earlier choice survives them, on any page. */
function clearAllSizeOverrides() {
  currentSizeOverride = null;
  sizeOverrideMemoryMap = {};
  // Phase 404: a removal stores nothing, so it runs from a private window too.
  let store = null;
  try { store = (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.session) || null; } catch (err) { store = null; }
  if (!store) return;
  try {
    store.remove(SIZE_OVERRIDE_STORAGE_KEY);
  } catch (err) {
    // Best effort.
  }
}

const AVAILABILITY_NOT_TRACKED_LABEL = 'Availability not tracked';

/**
 * The availability badge, painted. Moved out of showProductMatch() unchanged
 * so the override layer applies its own answer through the same rules.
 *
 * PHASE 289, THE OWNER'S DECISION: every state this function is handed is now
 * painted, including 'availNeutral'. It used to be the one exception -- the
 * wrapper was hidden and the three text nodes emptied, so "Availability not
 * tracked" reached no shopper on any retailer.
 *
 * The reasoning for hiding it was real and is worth keeping on the record:
 * that state is an absence of data rather than an answer to anything the
 * shopper asked, it is the outcome on most listings, and rendering it by
 * default read as filler. What changed is not that argument but what the
 * state now means. Phase 283 made it load-bearing: on a host declaring
 * `stockPairsRequired` (ThirdLove there, Montelle as of this phase) the popup
 * reaches this state precisely when it has WITHDRAWN a stock claim it would
 * otherwise have made wrongly -- five of nine live ThirdLove cases on
 * 2026-09-20. Hidden, that withdrawal is indistinguishable from never having
 * looked, and the shopper is left to infer a stock line's absence means
 * nothing at all. Honest refusal that says nothing out loud is not visibly
 * honest.
 *
 * It is a line, not an alarm. `availNeutral` is the muted grey in popup.css,
 * its icon is an open circle, its label names a limitation of this extension
 * rather than a problem with the listing, and its click-to-reveal tooltip
 * (src/badgeCopy.js, four distinct sentences, unchanged by this phase) says
 * which of the four reasons applies. No copy is changed here; what changes is
 * that it is on screen.
 *
 * The clearing the old neutral branch did is not lost, it is subsumed: every
 * path now writes all four fields, so a previous listing's "Low stock" can no
 * more be left behind in the node than before. That regression is still
 * covered, by popup.dom.test.html's Scenario 41b, which now reads the new
 * label out of the node rather than an empty string.
 */
function applyAvailabilityInfo(availInfo, ratedSizeShown) {
  // Phase 411 (Dan's decision, 2026-10-09): where stock can't be read, no stock
  // line at all. "In stock", "Out of stock" and every other answer show as
  // before; the label and its tooltip are still written, so nothing a previous
  // listing left is kept, and the report email and the diagnostic read the same
  // state (Phase 289's reasons for showing it are in its comment above).
  // Phase 430 (Dan's decision 3, 2026-10-12): stock no longer lowers her own
  // size's rating, so where a rated size is on the card and its stock wasn't
  // read, the line says so on its own: "Stock not checked on this listing"
  // (src/badgeCopy.js STOCK_NOT_CHECKED_LINE). Elsewhere (no size, not a bra
  // size, one size only) it stays hidden, as Phase 411 had it.
  // Phase 512 (Dan, 2026-11-20, ANSWERS_512_SCREENS_1.md item 2): that line is
  // retired everywhere: "either we check stock or the user will do it anyway."
  // Where stock wasn't read, no stock line at all, rated size or not (Phase 411's
  // way again); the label and tooltip are still written, as Phase 411 had them.
  // The card, the Shop tab's bar (ios/shop/size-bar.js reads this element) and
  // the app's sheet all lose it here. ratedSizeShown is kept for the callers.
  const notTracked = availInfo.label === AVAILABILITY_NOT_TRACKED_LABEL;
  availabilitySignalWrap.hidden = notTracked;
  availabilityBadge.className = 'signalBadge availabilityBadge ' + availInfo.cls;
  // Phase 448 (Dan's brief, item 1): a line that states no stock ("Check stock when
  // you pick your size", "Check your size on the page") is plain muted text with no
  // icon; its hollow circle read as an unticked radio button. A line that states
  // something ("This size is in stock", "Not available here") keeps its icon. The
  // Shop tab's bar copies this icon (ios/shop/size-bar.js), so it has none there too.
  availabilityIcon.textContent = availInfo.cls === 'availNeutral' ? '' : availInfo.icon;
  availabilityBadgeTextEl.textContent = availInfo.label;
  availabilityPopover.textContent = availInfo.tooltip;
}

/** One label/value step of the calculation panel. Shared by renderCalculationDetail() and the override layer. */
function appendCalculationStep(label, value) {
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  dd.textContent = value;
  calculationDetailList.appendChild(dt);
  calculationDetailList.appendChild(dd);
}

function fillOverrideSelect(select, values, textFor, selected) {
  select.innerHTML = '';
  values.forEach((value) => {
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent = textFor(value);
    if (String(value) === String(selected)) option.selected = true;
    select.appendChild(option);
  });
}

/**
 * The picker, pre-set to the size on screen: the chosen one when a choice is
 * active, otherwise the calculated one. Cups are shown in the brand's own
 * letters where it declares them (Phase 134), our letter where its vocabulary
 * stops, the same rule the headline follows.
 */
function populateSizeOverridePicker(choices, override, brandEntry) {
  const isBandCup = choices.kind === 'bandCup';
  overrideBandField.hidden = !isBandCup;
  overrideCupField.hidden = !isBandCup;
  overrideAlphaField.hidden = isBandCup;
  const current = override || choices.calculated;
  if (isBandCup) {
    fillOverrideSelect(overrideBandSelect, choices.bands, (band) => String(band), current.band);
    fillOverrideSelect(overrideCupSelect, choices.cups, (cup) => ((typeof displayCup === 'function' && displayCup(cup, brandEntry || null)) || cup), current.cup);
  } else {
    fillOverrideSelect(overrideAlphaSelect, choices.labels, (label) => label, current.label);
  }
  chooseSizeLabelEl.textContent = sizeOverridePicker.hidden ? CHOOSE_SIZE_LABEL : HIDE_CHOOSE_SIZE_LABEL;
}

/**
 * @param {object} ctx - showProductMatch()'s own values for this render
 * @returns {{relation:string, badgeText:string|null, stock:string|null}|null} what the layer showed, as a shape, or null when no choice is active
 */
function renderSizeOverrideLayer(ctx) {
  // Phase 308: two printed sizes are not a recommendation.
  const chartRows = ctx.adjusted && ctx.adjusted.brandChartBetween;
  sizeSubLabel.textContent = chartRows
    ? (new Set(chartRows).size > 1 ? BETWEEN_CHART_ROWS_LABEL : SAME_ON_BOTH_CHART_ROWS_LABEL)
    : ctx.suggestion ? SUGGESTION_LABEL
    : ((ctx.notActionable || ctx.storeSizesUnread || ctx.notCarriedHere) ? YOUR_SIZE_LABEL : RECOMMENDED_SIZE_LABEL);
  calculatedSizeLine.hidden = true;
  calculatedSizeTextEl.textContent = '';

  // Offered on the same gate as "See nearby sizes": nothing purchasable, nothing to choose.
  // Phase 383 (item 1): nor on a listing sold by band alone, whose cups a chosen size would name.
  const choices = (ctx.notActionable || ctx.bandOnlyCard) ? null : sizeOverrideChoices(ctx.adjusted, ctx.grids.alphaGrid, ctx.alphaProjection);
  sizeOverrideChoicesShown = choices;
  chooseSizeLink.hidden = !choices;
  // Phase 318: the hint shows with the link, until a choice is on screen.
  chooseSizeHintEl.textContent = CHOOSE_SIZE_HINT_TEXT;
  chooseSizeHintEl.hidden = !choices;
  if (!choices) {
    sizeOverridePicker.hidden = true;
    chooseSizeLabelEl.textContent = CHOOSE_SIZE_LABEL;
    return null;
  }

  const override = normalizeSizeOverride(currentSizeOverride, choices);
  populateSizeOverridePicker(choices, override, ctx.brandEntry);
  if (!override) return null;
  const resolved = resolveSizeOverride(override, {
    choices,
    calculatedConfidence: ctx.calculatedConfidence,
    grid: ctx.grids.grid,
    alphaGrid: ctx.grids.alphaGrid,
    alphaSequence: ctx.adjusted.alphaSequence || null,
  });
  if (!resolved) return null;
  chooseSizeHintEl.hidden = true;

  const showLabel = ctx.showLabel;
  const recommendedText = productSizeLabel.textContent;
  // Phase 382 (B14): the headline printed as the listing's own option ("Medium")
  // keeps Measured's spelling in data-size, which says whether it is her size.
  const recommendedKey = productSizeLabel.dataset.size || recommendedText;
  const calculatedText = ctx.alphaProjection ? choices.calculated.label : showLabel(ctx.adjusted);
  const chosenText = showLabel(resolved.size);

  // Headline: the chosen size, labelled as chosen; the calculation directly under it.
  // Phase 379: that line is the card's one sentence while a choice is shown;
  // the card line describes the calculated result, so it steps aside.
  stockStatusNoteEl.hidden = true;
  sizeSubLabel.textContent = 'Size you chose';
  // Phase 366: the recommendation's listing option no longer describes the headline.
  delete productSizeLabel.dataset.size;
  delete productSizeLabel.dataset.listingOption;
  productSizeLabel.textContent = chosenText;
  productSizeLabel.classList.remove('sizeUnavailable');
  calculatedSizeTextEl.textContent = calculatedSizeLineText(recommendedText, calculatedText, recommendedKey === calculatedText, ctx.herLabel ? ctx.herLabel.own : null);
  calculatedSizeLine.hidden = false;

  // Confidence, recomputed for the chosen size (never above the calculated rating).
  // Phase 414 (Phase 411's fresh-eyes point 2): a chosen size this listing
  // doesn't have to buy gets no rating, as a calculated size with nothing to buy
  // gets none.
  const chosenBuyable = !['not-offered', 'nothing-in-stock'].includes(resolved.stock);
  if (resolved.confidence && chosenBuyable) {
    styleFitSignalWrap.hidden = false;
    styleFitBadge.className = 'signalBadge styleFitBadge ' + confidenceClass(resolved.confidence);
    styleFitBadgeTextEl.textContent = styleFitBadgeText(resolved.confidence);
    renderConfidenceLegend(resolved.confidence);
    // Phase 411: a chosen size is rated against her calculated size, so its
    // words say how far it is from hers ("Your sister size", "One cup from your size").
    showRatingReason(typeof ratingReasonKey === 'function' ? ratingReasonKey({ confidence: resolved.confidence, relation: resolved.relation, oneStep: resolved.oneStep, halfStep: !!resolved.halfStep }) : null);
  } else {
    styleFitSignalWrap.hidden = true;
    showRatingReason(null);
  }

  // Stock, looked up for the chosen size. No per-size answer falls back to the
  // same no-grid badge the calculated result would get, low-stock line included.
  // Phase 382 (B3): with the calculated card's own reason ("the sizes hadn't
  // loaded", "the store's list couldn't be read just now"), where every choice
  // got "doesn't publish which sizes are in stock ... Nothing went wrong."
  const skipped = ['stock-list-unread', 'size-list-unread'].includes(ctx.gridSkippedReason) ? ctx.gridSkippedReason : 'no-grid-data';
  applyAvailabilityInfo(sizeOverrideAvailabilityInfo(resolved.stock)
    || availabilityInfo(null, skipped, ctx.product.name, ctx.productUnavailable, ctx.stockStatus), !!(resolved.confidence && chosenBuyable));

  // "Why": whose size this is and how it relates; the panel keeps every
  // calculated step and ends on the choice.
  whyThisSizeLabelEl.textContent = `Why ${chosenText}?`;
  // Phase 408: opened, as the calculated "Why" is, by her size connected to the store's label.
  fitExplanationEl.textContent = `${ctx.herLabel ? `${ctx.herLabel.sentence} ` : ''}${sizeOverrideExplanation(resolved, chosenText, calculatedText)}`;
  // Phase 241: the check follows the chosen size's relation to the calculated
  // one and its own re-rated badge, replacing whatever the calculated render set.
  const fitCheckTip = fitCheckTipKey({
    relation: resolved.relation,
    confidence: resolved.confidence,
    matchDetail: ctx.adjusted.confidenceFactors ? ctx.adjusted.confidenceFactors.matchDetail : null,
    letterSized: resolved.kind === 'alpha',
  });
  showFitCheckTip(fitCheckTip);
  appendCalculationStep('Size you chose', chosenText);
  whyThisSizeDetails.hidden = false;

  // Nearby sizes, stepped from the chosen size.
  pendingNearbyAlternates = resolved.alternates.map((c) => ({ ...c, label: showLabel(c) }));
  pendingNearbyHeadline = chosenText;
  pendingNearbyBase = calculatedText;
  // Phase 408: the chosen size is not hers; the calculated one is.
  pendingNearbyHeadlineOwn = null;
  pendingNearbyBaseOwn = ctx.herLabel ? ctx.herLabel.own : null;
  pendingNearbyMatchDetail = null;
  pendingNearbyBaseKind = 'calculated';
  seeNearbySizesLink.hidden = pendingNearbyAlternates.length === 0;
  considerAnotherSize.hidden = true;
  seeNearbySizesLabelEl.textContent = 'See nearby sizes';

  return {
    relation: resolved.relation,
    badgeText: resolved.confidence ? styleFitBadgeText(resolved.confidence) : null,
    stock: resolved.stock,
    fitCheckTip,
  };
}

/**
 * Phase 241 (scope item 3h): paints fitCheckTipKey()'s answer under the "why"
 * sentence, or hides the line when there is none.
 *
 * @param {string|null} key
 */
function showFitCheckTip(key) {
  const text = fitCheckTipText(key);
  fitCheckTipEl.textContent = text || '';
  fitCheckTipEl.hidden = !text;
}

/**
 * Phase 286 (scope item 5b): paints crossRetailerSuggestion()'s answer, or
 * hides the line when there is none.
 *
 * Deliberately NOT repainted by the size-override layer, unlike the "why"
 * sentence and the Phase 241 tip directly above it. Those two describe the
 * size currently being shown, which the override changes. This one describes
 * the shopper's own CALCULATED size, which the override does not change and
 * which that layer keeps on screen in its own labelled line: it is still true
 * that her calculated size cannot be bought here while she is looking at a
 * different one.
 *
 * @param {object|null} suggestion - src/crossRetailerRouting.js's answer
 * @param {string|null} shownCalculatedLabel - her calculated size as shown
 */
function showCrossRetailerNote(suggestion, shownCalculatedLabel) {
  const parts = crossRetailerNoteParts(suggestion, shownCalculatedLabel);
  crossRetailerNoteEl.open = false;
  crossRetailerSummaryEl.textContent = '';
  crossRetailerLeadEl.textContent = '';
  crossRetailerListEl.innerHTML = '';
  crossRetailerCaveatEl.textContent = '';
  crossRetailerNoteEl.hidden = !parts;
  crossRetailerSummaryForms = [];
  if (!parts) return;
  crossRetailerSummaryForms = parts.summaries;
  fitCrossRetailerSummary();
  crossRetailerLeadEl.textContent = parts.lead;
  // Phase 448: no lead where it would only repeat the summary.
  crossRetailerLeadEl.hidden = !parts.lead;
  // Built as nodes, never markup: the names and stores are brands.json's.
  const link = (item) => {
    const a = document.createElement('a');
    a.href = item.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = item.host;
    return a;
  };
  parts.brands.forEach((brand) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'crossRetailerBrand';
    name.textContent = brand.name;
    li.appendChild(name);
    li.appendChild(document.createTextNode(', '));
    li.appendChild(link(brand));
    const detail = document.createElement('span');
    detail.className = 'crossRetailerDetail';
    detail.textContent = [brand.detail, brand.sells].filter(Boolean).join(' ');
    li.appendChild(detail);
    crossRetailerListEl.appendChild(li);
  });
  if (parts.moreCount > 0) {
    const li = document.createElement('li');
    const more = document.createElement('details');
    more.className = 'crossRetailerMore';
    const label = document.createElement('summary');
    label.textContent = `and ${parts.moreCount} more`;
    more.appendChild(label);
    if (parts.more.length) {
      const list = document.createElement('ul');
      parts.more.forEach((item) => {
        const row = document.createElement('li');
        row.appendChild(document.createTextNode(`${item.name}, `));
        row.appendChild(link(item));
        list.appendChild(row);
      });
      more.appendChild(list);
    }
    li.appendChild(more);
    crossRetailerListEl.appendChild(li);
  }
  crossRetailerCaveatEl.textContent = parts.caveat;
}

/**
 * Phase 379: the other-brands line is the first of its forms that fits one
 * line at the popup's width, measured, where the fonts are the ones she sees.
 * The last form is short enough always to fit (copyAudit.test.js), and the
 * summary ends in an ellipsis rather than wrap if a font ever makes it not.
 * Nothing can be measured while the card is still hidden, so showProductMatch()
 * calls this again once the card is on screen.
 */
let crossRetailerSummaryForms = [];
function fitCrossRetailerSummary() {
  if (crossRetailerNoteEl.hidden || !crossRetailerSummaryForms.length) return;
  const summary = crossRetailerSummaryEl.parentElement;
  summary.classList.remove('crossRetailerWraps');
  for (const text of crossRetailerSummaryForms) {
    crossRetailerSummaryEl.textContent = text;
    if (!summary.clientWidth || summary.scrollWidth <= summary.clientWidth) return;
  }
  // Phase 411: at a large text size even the shortest form can be wider than
  // the card; it wraps rather than being cut off (popup.css).
  summary.classList.add('crossRetailerWraps');
}

function rerenderProductMatch() {
  if (lastProductMatchArgs) showProductMatch(...lastProductMatchArgs);
  // Phase 469: a size she chose changes what Save would keep; nothing else on the card moves.
  if (typeof savedBrasCardDrawn === 'function') savedBrasCardDrawn();
}

chooseSizeLink.addEventListener('click', () => {
  sizeOverridePicker.hidden = !sizeOverridePicker.hidden;
  chooseSizeLabelEl.textContent = sizeOverridePicker.hidden ? CHOOSE_SIZE_LABEL : HIDE_CHOOSE_SIZE_LABEL;
});

applySizeOverrideButton.addEventListener('click', () => {
  const choices = sizeOverrideChoicesShown;
  if (!choices) return;
  const picked = choices.kind === 'bandCup'
    ? { kind: 'bandCup', band: Number(overrideBandSelect.value), cup: overrideCupSelect.value }
    : { kind: 'alpha', label: overrideAlphaSelect.value };
  // Picking the calculated size normalizes to null, the same as going back to it.
  currentSizeOverride = normalizeSizeOverride(picked, choices);
  saveSizeOverride(lastProductPageUrl, currentSizeOverride);
  sizeOverridePicker.hidden = true;
  rerenderProductMatch();
});

clearSizeOverrideButton.addEventListener('click', () => {
  currentSizeOverride = null;
  saveSizeOverride(lastProductPageUrl, null);
  sizeOverridePicker.hidden = true;
  rerenderProductMatch();
});

// ===========================================================================
// Phase 512 (SU-8 and SU-9; RULEBOOK 512.2 to 512.8): the swim and underwear card, with the swimUnderwear flag on.
// A listing the page gate names swim or underwear (or refuses as a kind it doesn't size) takes this card; a bra keeps
// the bra card exactly as before. The answer is src/garmentCard.js's (pure); this only draws it, into the card's own
// elements, so it looks and behaves as the bra card does. The swim and underwear charts and the brand records are
// read only here, with the flag on. With the flag off nothing below runs and no element is added.
// ===========================================================================
const APPAREL_CHARTS_URL = 'apparel-charts.json';
let garmentCardDataPromise = null;
let garmentCardSequence = 0;
// What the swim and underwear card last showed, for the tests and the gates (null: none).
let lastGarmentCard = null;
// The bra card's elements the garment card hid or showed, each with what it was, put back by resetProductSection().
let garmentCardTouched = [];

/** Sets an element's hidden, remembering what it was so the next card (a bra's) starts from the page's own state. */
function garmentCardSetHidden(el, hidden) {
  if (!el) return;
  if (!garmentCardTouched.some((t) => t.el === el)) garmentCardTouched.push({ el, hidden: el.hidden });
  el.hidden = hidden;
}

/** Puts back what the garment card changed and takes away what it added. Nothing to do once no garment card was drawn. */
function restoreAfterGarmentCard() {
  if (lastGarmentCard) lastGarmentCard.shown = false;
  if (productMatch.dataset.garment !== undefined) delete productMatch.dataset.garment;
  if (!garmentCardTouched.length && !document.querySelector('.garmentCardExtra')) return;
  garmentCardTouched.forEach((t) => { t.el.hidden = t.hidden; });
  garmentCardTouched = [];
  document.querySelectorAll('.garmentCardExtra').forEach((el) => el.remove());
  productSizeLabel.classList.remove('sizeUnavailable');
}

/** Whether this answer is the swim and underwear card's: the gate names swim or underwear, or refuses a page that isn't a bra. */
function garmentCardWanted(response) {
  const read = response && response.garmentRead;
  const gate = read && !read.error ? read.gate : null;
  if (!gate) return false;
  if (gate.garment && gate.garment !== 'bra') return true;
  // The 1.1.0 audit (F4.7): a kind refused where only a store's shared category said "bra" (Macy's "Bras, Underwear &
  // Lingerie", Old Navy's "Bras & Underwear"; RULEBOOK 510.5's exception) is the garment card's refusal too. A bra the
  // bra gate passed on its own keeps the bra card's refusal (507).
  return !!(gate.refused && (gate.passed !== true || gate.braWordOnlyInCategory === true));
}

/** The flag-on lines for a page that is none of them (RULEBOOK 512.3); the bra lines, word for word, with the flag off. */
function swimUnderwearPanelLine(text) {
  if (!popupSwimUnderwear || typeof PANEL_MESSAGES !== 'object') return text;
  if (text === PANEL_MESSAGES.notAProduct) return 'Couldn\'t find a bra, swimsuit or underwear here. Here is your Measured Size.';
  if (text === PANEL_MESSAGES.openABra) return 'Open a bra, swimsuit or underwear to see your size.';
  if (text === PANEL_MESSAGES.notAWebPage) return 'Open a bra, swimsuit or underwear listing and click Measured Size there to see your size in its labels.';
  return text;
}

/** The brand records the card can reach (the bra records and the apparel-only ones) and the charts, read once. */
function garmentCardData() {
  if (!garmentCardDataPromise) {
    garmentCardDataPromise = Promise.all([
      fetch(BRAND_DATA_URL).then((res) => res.json()),
      fetch(APPAREL_CHARTS_URL).then((res) => res.json()),
      // Phase 535: for her bra size at a brand, where a swim top is sold in a band picker and a cup picker.
      fetch(STYLE_MODIFIERS_URL).then((res) => res.json()).catch(() => null),
    ]).then(([brandData, chartData, styleModifiers]) => ({
      brands: apparelBrandEntries((brandData && brandData.brands) || []),
      charts: (chartData && chartData.charts) || [],
      brandData,
      styleModifiers,
    })).catch(() => {
      garmentCardDataPromise = null;
      return null;
    });
  }
  return garmentCardDataPromise;
}

/**
 * Phase 531: the card's answer to a size chart that came into the page after its read (content.js
 * MEASURED_GARMENT_CHARTS), or null where no swim or underwear card is drawn.
 */
let garmentChartsArrived = null;
/** Phase 531 (answer 6 at MERGE_531): the card's answer to sizes the page drew after its read (MEASURED_GARMENT_SIZES). */
let garmentSizesArrived = null;

/** The card for a swim or underwear listing (or the refusal), drawn once the data is read. */
function renderGarmentCard(garmentRead, measurements) {
  const asked = ++garmentCardSequence;
  garmentChartsArrived = null;
  garmentSizesArrived = null;
  garmentCardData().then((data) => {
    if (asked !== garmentCardSequence) return;
    if (!data) { showProductNote(PANEL_MESSAGES.extractionError); return; }
    const page = garmentRead.page || {};
    // Phase 535: garmentCardBrandFor(): as before, then a brand that sells its swim tops in its bra sizes (Freya) with no chart.
    const brand = garmentCardBrandFor({ brands: data.brands, charts: data.charts, host: page.host || null, storeBrandId: page.storeBrandId || null, names: page.names || [], title: page.title || null,
      match: { byName: matchBrandByName, chartByName: matchChartBrandByName, byTitle: matchBrandByTitlePrefix } });
    let braSize = null;
    try { braSize = calculateSize(measurements.underbust, measurements.bust).label; } catch (err) { braSize = null; }
    // Phase 523 (UX-7, A): the listing's own size charts, as the page read them (content.js readGarmentPageCharts()).
    let listingCharts = garmentRead.charts || null;
    let shownSizes = garmentRead.sizes;
    // Phase 535: her bra size at the brand from the bra engine, asked only for a swim top sold in a band and a cup picker.
    const braAtBrand = (brandId) => {
      if (!data.styleModifiers) return null;
      try { return garmentBrandBraSize({ brandId, measurements, brandData: data.brandData, styleModifiers: data.styleModifiers }); } catch (err) { return null; }
    };
    const answerFor = (sizes) => garmentCardAnswer({ gate: garmentRead.gate, read: sizes, brand, charts: data.charts, measurements, braSize, listingCharts, braAtBrand });
    let model = answerFor(garmentRead.sizes);
    // A brand joined with no chart names the card (and Save) only where the card was sized by it (535.2).
    const shownBrand = (m) => (brand && brand.chartless && m.rule !== 'bra_size_two_pickers' ? null : brand);
    drawGarmentCard(model, page.title || '', measurements, shownBrand(model), garmentRead.gate && garmentRead.gate.garment);
    // Phase 531 (the store sweep's cause 9; the coordinator's answer 4): a chart the shopper brought into the page (her
    // size guide, opened) is read with the sizes on screen; the card is redrawn only where the answer differs
    // (src/garmentCard.js garmentAnswerKey()), and then tells the page's host (the app's bar reads it again).
    garmentChartsArrived = (charts, port) => {
      if (asked !== garmentCardSequence || !Array.isArray(charts)) return;
      const next = garmentCardAnswer({ gate: garmentRead.gate, read: shownSizes, brand, charts: data.charts, measurements, braSize, listingCharts: charts, braAtBrand });
      listingCharts = charts;
      if (garmentAnswerKey(next) === garmentAnswerKey(model)) return;
      model = next;
      drawGarmentCard(model, page.title || '', measurements, shownBrand(model), garmentRead.gate && garmentRead.gate.garment);
      try { if (port) port.postMessage({ type: 'MEASURED_CARD_REDRAWN' }); } catch (err) { /* the page went away */ }
    };
    // Phase 531 (the coordinator's answer 6 at MERGE_531): the size list a store draws only after her tap, read by the
    // page once drawn; the card is redrawn only where the answer differs, as for the guide she opens.
    garmentSizesArrived = (sizes, port) => {
      if (asked !== garmentCardSequence || !sizes || sizes.read !== true || (shownSizes && shownSizes.read === true)) return;
      const next = answerFor(sizes);
      shownSizes = sizes;
      if (garmentAnswerKey(next) === garmentAnswerKey(model)) return;
      model = next;
      drawGarmentCard(model, page.title || '', measurements, shownBrand(model), garmentRead.gate && garmentRead.gate.garment);
      try { if (port) port.postMessage({ type: 'MEASURED_CARD_REDRAWN' }); } catch (err) { /* the page went away */ }
    };
    // Stock the page doesn't state (Dan's answer 3 at MERGE_511): the page is asked once, the bra card's ways
    // (content.js MEASURED_GARMENT_STOCK); a size it then reads redraws the card. Never "in stock" without seeing it.
    const sizes = garmentRead.sizes;
    // The 1.1.0 audit (F8.3): asked of every read listing whose stock the page didn't state, whatever her size, so what
    // the store sees never follows her body (content.js, Dan's ruling for Brooks, 2026-09-26). The card is redrawn only
    // where it shows a size.
    if (!sizes || sizes.read !== true || sizes.stockRead) return;
    if (!cardTabs(chrome.runtime, chrome.tabs, window)) return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (asked !== garmentCardSequence || !tab || typeof tab.id !== 'number') return;
      chrome.tabs.sendMessage(tab.id, { type: 'MEASURED_GARMENT_STOCK', swimUnderwear: true }, (answer) => {
        if (chrome.runtime.lastError || asked !== garmentCardSequence || !answer || !answer.sizes || answer.sizes.stockRead !== true) return;
        if (!['size', 'set', 'notMade'].includes(model.kind)) return;
        shownSizes = answer.sizes;
        model = answerFor(answer.sizes);
        drawGarmentCard(model, page.title || '', measurements, shownBrand(model), garmentRead.gate && garmentRead.gate.garment);
      });
    });
  });
}

function _garmentExtra(tag, className, text) {
  const el = document.createElement(tag);
  el.className = `${className} garmentCardExtra`;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Draws the model into the card's own elements (the bra card's look); every extra element carries garmentCardExtra. */
function drawGarmentCard(model, title, measurements, brand, gateGarment) {
  resetProductSection();
  // Named after resetProductSection(), which marks the last card gone: named before it, every garment card read as not
  // shown, and Save kept the last bra card's brand and name for a swim or underwear item (found with the 1.1.0 audit's F7.1).
  lastGarmentCard = { model, brand: brand ? brand.id : null, brandName: brand ? brand.name : '', title, shown: true };
  // The 1.1.0 audit (F7.2): the bra card's legend and stock note are not this card's; a tap on its badge or stock line
  // opens nothing. The next bra card writes its own.
  styleFitPopover.textContent = '';
  availabilityPopover.textContent = '';
  // Phase 513 (SU-10): what the item is, for Save (src/savedBras.js savedReadCard()); taken off with the card.
  productMatch.dataset.garment = model.garment || gateGarment || '';
  if (model.kind === 'unread') {
    // The 1.1.0 audit (F7.4, RULEBOOK 512.23): no bra block under it, as on every swim and underwear card. Its words (N8,
    // Dan 2026-11-23): "Couldn't read this listing's sizes. Here is your Measured Size." and under it her size for that
    // piece at that brand with no listing (or the ask, where the piece needs her hips).
    if (model.measured) {
      drawGarmentCard(model.measured, title, measurements, brand, gateGarment);
      showProductNote(PANEL_MESSAGES.couldNotReadProduct);
      return;
    }
    [document.getElementById('baseResult'), document.getElementById('fitGuideCardRow'), document.getElementById('fitGuideWhyLink'),
      document.getElementById('shapeGuideWhyLink')].forEach((el) => garmentCardSetHidden(el, true));
    // Phase 538 (fix 4): her size past the brand's chart: the card's own note, Dan's line (2026-12-01, RULEBOOK 538.4), and
    // nothing under it.
    if (model.note) { showProductNote(model.note); return; }
    showProductNote(PANEL_MESSAGES.couldNotReadProduct);
    return;
  }
  productMatch.hidden = false;
  productName.textContent = title;
  [ratingReasonEl, stockStatusNoteEl, sisterSizeLineEl, baseSizeLineEl, howCalculatedDetails, showOnPageButton,
    document.getElementById('fitGuideWhyLink'), document.getElementById('shapeGuideWhyLink')].forEach((el) => garmentCardSetHidden(el, true));
  // No bra block on a swim or underwear card, refusals included (Dan, 2026-11-20, ANSWERS_512_SCREENS_1.md item 1): her
  // bra size and its measurements line, "Your rough size in other bra types" (all in #baseResult), and the app's "How
  // should it fit?" row (shown by the Shop tab at load). "Report a problem" and More stay. resetProductSection() puts
  // each back for the next card, so a bra card keeps its block exactly.
  [document.getElementById('baseResult'), document.getElementById('fitGuideCardRow')].forEach((el) => garmentCardSetHidden(el, true));
  garmentCardSetHidden(availabilitySignalWrap, false);
  garmentCardSetHidden(styleFitSignalWrap, false);
  const badge = (text, cls) => {
    styleFitBadge.className = `signalBadge styleFitBadge ${cls}`;
    styleFitBadgeTextEl.textContent = text;
    styleFitIcon.textContent = '';
    // The 1.1.0 audit's words (N23, F7.2, Dan 2026-11-23): the badge opens the bra card's rating legend, this badge
    // marked; the stock line opens nothing.
    renderConfidenceLegend(null, text);
  };
  const stockLine = (stock) => {
    // Stock unknown: nothing about stock ("Check stock when you pick your size" retired, Dan, 2026-11-20).
    if (!stock || !stock.line) { garmentCardSetHidden(availabilitySignalWrap, true); return; }
    availabilityBadge.className = `signalBadge availabilityBadge ${stock.cls}`;
    availabilityIcon.textContent = stock.icon || '';
    availabilityBadgeTextEl.textContent = stock.line;
  };
  const why = (label, lines) => {
    if (!lines || !lines.length) return;
    whyThisSizeLabelEl.textContent = label;
    fitExplanationEl.textContent = lines.join(' ');
    garmentCardSetHidden(whyThisSizeDetails, false);
  };
  const noSize = () => { garmentCardSetHidden(sizeSubLabel, true); garmentCardSetHidden(productSizeLabel, true); };

  if (model.kind === 'refused') {
    noSize();
    badge(model.badge, 'confidenceNeutral');
    garmentCardSetHidden(availabilitySignalWrap, true);
    // Its own line under the badge (the bra card's line element stays cardLine()'s alone, Phase 379).
    styleFitSignalWrap.after(_garmentExtra('p', 'styleAdjustmentNote garmentCardLine', model.line));
  } else if (model.kind === 'ask') {
    noSize();
    garmentCardSetHidden(styleFitSignalWrap, true);
    garmentCardSetHidden(availabilitySignalWrap, true);
    const holder = _garmentExtra('div', 'garmentAsk');
    // The 1.1.0 audit (F6.1 / F4.4, N11): what it asks for, for the Shop tab's bar (ios/shop/size-bar.js).
    holder.dataset.missing = (model.missing || []).join(' ');
    productName.after(holder);
    renderAddMeasurementsPiece(holder, { saved: measurements, keys: model.missing, onSave: (saved) => {
      const sharedStamp = typeof measuredSharedStamp === 'function' ? measuredSharedStamp(chrome.runtime) : {};
      chrome.storage.local.set({ [STORAGE_KEY]: saved, ...sharedStamp }, () => {
        if (typeof measuredTellApp === 'function') measuredTellApp(chrome.storage.local, chrome.runtime, 'save', { [STORAGE_KEY]: saved, ...sharedStamp });
        showResultView(saved);
      });
    } });
  } else if (model.kind === 'notOnChart' || model.kind === 'notConfirmed') {
    noSize();
    if (model.kind === 'notOnChart') { badge(model.badge, 'confidenceNeutral'); garmentCardSetHidden(availabilitySignalWrap, true); } else { garmentCardSetHidden(styleFitSignalWrap, true); stockLine(model.stock); }
    why('Why no size?', model.why);
  } else if (model.kind === 'set') {
    sizeSubLabel.textContent = model.subLabel;
    garmentCardSetHidden(productSizeLabel, true);
    const two = _garmentExtra('div', 'garmentSetSizes');
    model.pieces.forEach((piece) => {
      const col = _garmentExtra('div', 'garmentSetPiece');
      col.append(_garmentExtra('p', 'sizeSubLabel', piece.name), _garmentExtra('p', 'sizeLabel productSizeHeadline', piece.size));
      two.append(col);
    });
    sizeSubLabel.after(two);
    badge(model.badge.text, model.badge.cls);
    ratingReasonEl.textContent = model.reason;
    garmentCardSetHidden(ratingReasonEl, false);
    garmentCardSetHidden(availabilitySignalWrap, true);
    const lines = _garmentExtra('div', 'garmentSetStock');
    model.pieces.filter((piece) => piece.stockLine).forEach((piece) => lines.append(_garmentExtra('p', 'styleAdjustmentNote', piece.stockLine)));
    availabilitySignalWrap.after(lines);
    why(model.whyLabel, model.why);
  } else {
    productSizeLabel.textContent = model.size;
    productSizeLabel.classList.toggle('sizeUnavailable', !!model.struck);
    badge(model.badge.text, model.badge.cls);
    ratingReasonEl.textContent = model.reason;
    garmentCardSetHidden(ratingReasonEl, !model.reason);
    stockLine(model.stock);
    if (model.note) availabilitySignalWrap.after(_garmentExtra('p', 'styleAdjustmentNote garmentCardLine', model.note));
    why(`Why ${model.size}?`, model.why);
    // "Show me on the page" for her size (Phase 416's rules), and for the other size between two (RULEBOOK 512.3).
    // Not for her size from her measurements alone (N8): the listing's sizes weren't read.
    offerShowOnPage(model.kind === 'size' && !model.struck && !model.fromMeasurements);
    if (model.otherSize) offerShowOtherOnPage(model.otherSize);
  }
  // Phase 521 (F7.6): which report control shows, by whether this card gives a size.
  syncReportControl();
  if (typeof savedBrasCardDrawn === 'function') savedBrasCardDrawn();
}

/** RULEBOOK 512.3: "Show me [M] on the page", only where the page has exactly one M option (Phase 416's rule). */
function offerShowOtherOnPage(label) {
  const asked = garmentCardSequence;
  if (!cardTabs(chrome.runtime, chrome.tabs, window)) return;
  const target = { texts: [label], band: null, cup: null };
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (asked !== garmentCardSequence || !tab || typeof tab.id !== 'number') return;
    chrome.tabs.sendMessage(tab.id, { type: 'MEASURED_LOCATE_SIZE', target }, (answer) => {
      if (chrome.runtime.lastError || asked !== garmentCardSequence || !answer || answer.found !== true) return;
      const button = _garmentExtra('button', 'showOnPageButton', GARMENT_CARD_WORDS.showMeOther.replace('{size}', label));
      button.type = 'button';
      button.addEventListener('click', () => {
        chrome.tabs.sendMessage(tab.id, { type: 'MEASURED_SHOW_SIZE', target }, (shown) => {
          if (chrome.runtime.lastError || !shown || shown.shown !== true) { button.remove(); return; }
          window.close();
        });
      });
      showOnPageButton.after(button);
    });
  });
}

function showProductNote(text, links) {
  // Phase 512: with the swimUnderwear flag on, the lines for a page that is none of them name swim and underwear too.
  productNote.textContent = swimUnderwearPanelLine(text);
  // Phase 312: a set's pieces, each a link to its own page (src/popupPanelState.js
  // productSetPanel(), which lets only https links through). Built as nodes,
  // never as markup, since the names come from the page.
  (Array.isArray(links) ? links : []).forEach((link) => {
    const line = document.createElement('span');
    line.className = 'productNoteLink';
    const anchor = document.createElement('a');
    anchor.href = link.url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.textContent = link.text;
    line.appendChild(anchor);
    productNote.appendChild(line);
  });
  productNote.hidden = false;
  syncReportControl();
  // Phase 503: away from a listing, where it works, under her size.
  whereItWorksFor(text);
}

/**
 * Phase 22 Fix 2: an honest, immediate loading state. The panel must
 * never be blank while real work is in flight — a blank panel reads as
 * "this extension is broken", which is exactly how the reported bug
 * was experienced.
 *
 * @param {string} message
 */
function showLoadingState(message) {
  productLoading.textContent = message;
  productLoading.hidden = false;
  productNote.hidden = true;
  whereItWorksFor(null);
  // The base size stays visible underneath: it is real, already
  // computed, and useful on its own while the per-product check runs.
}

function hideLoadingState() {
  productLoading.hidden = true;
}

/**
 * Phase 444 (Dan's brief, 2026-10-18): the page changed under the card it
 * answered (another colour or size chosen in place, or the store's own stock
 * answer arriving after the card read the page: content.js
 * watchForPageChange()). Nothing it said about stock may stay on screen for
 * a colour or size no longer there, so the answer comes down at once, in this
 * same task, and the page is asked again; the card shows what that read says,
 * or its honest note. The iPhone app's Shop tab reads its size bar again from
 * the card (ShopBridge.swift `pageChanged`), which shows it waiting meanwhile.
 *
 * @param {{underbust:number, bust:number}} measurements
 */
function pageChangedUnderCard(measurements) {
  resetProductSection();
  showLoadingState(PANEL_MESSAGES.loading);
  checkForProductMatch(measurements);
}

/**
 * Ask the active tab's content script (put on the page by this popup, on
 * her click, since Phase 384) what it found and render a product-specific recommendation alongside the
 * base size. Every failure path here (a browser-internal tab, no
 * content script attached, page not recognized as a bra product)
 * just leaves the base result as-is — this never blocks or breaks
 * the core measurement flow.
 *
 * @param {{underbust:number, bust:number}} measurements - raw, as saved
 */
function checkForProductMatch(measurements, forceFresh, onSettled) {
  // Phase 295: which read this is. Minted HERE, when the read is asked
  // for, not when its render is reached — see mayPaintRead() for why the
  // difference is the whole fix.
  const readId = ++productReadSequence;
  // Phase 416: the card in the size pill's sheet (src/sizePill.js) is a page of
  // the extension inside the store's page. Firefox for Android gives such a page
  // no tabs API at all (found on the emulator, Firefox 157), so it can neither
  // find nor read the listing: it says, in one line, how to open Measured Size
  // from the browser's own menu, and reads nothing.
  // Phase 420: nor in a frame on a store's page in Safari (cardTabs()).
  if (!cardTabs(chrome.runtime, chrome.tabs, window)) {
    if (mayPaintRead(readId)) showProductNote(cardWithoutTabsNote());
    if (typeof onSettled === 'function') onSettled();
    return;
  }
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    // Phase 404: first, before this read can write anything.
    const privateWindow = notePrivateWindow(tab);
    if (!tab || !isMessageableTabUrl(tab.url)) {
      // A browser-internal page (chrome://, a new tab, a file): no script can
      // run there at all. Phase 384: said, in one short line, rather than
      // leaving her base size alone with no word on why.
      if (mayPaintRead(readId)) showProductNote(PANEL_MESSAGES.notAWebPage);
      if (typeof onSettled === 'function') onSettled();
      return;
    }
    // Phase 416 (Dan, 2026-10-10): a search, results, category or home page,
    // known from its address alone, is never given a size, and nothing is put
    // on it or read from it (src/listingAddress.js).
    if (typeof listingAddressKind === 'function' && listingAddressKind(tab.url) === 'browse') {
      if (mayPaintRead(readId)) showProductNote(PANEL_MESSAGES.openABra);
      if (typeof onSettled === 'function') onSettled();
      return;
    }

    // ===================================================================
    // Phase 22 Fix 2: this popup is EPHEMERAL. Chrome destroys it, and
    // every callback it is waiting on, the instant it closes. Since
    // Phase 21 made chart reading genuinely slow (real waits, retries,
    // backoff), a plain sendMessage callback was routinely never
    // reached — the answer arrived after the popup no longer existed —
    // and the panel was left blank in the meantime. That is the whole
    // "wait a few seconds and reopen it" workaround, explained.
    //
    // Three things fix it, and all three are needed:
    //   1. render a loading state IMMEDIATELY, so the panel is never blank
    //   2. let the content script own the work, so it survives this
    //      popup closing (see content.js's extraction state machine)
    //   3. hold a port open while this popup instance lives, so a result
    //      that lands WHILE it is open updates the panel in place
    // ===================================================================
    const startedAt = Date.now();
    currentTabUrl = tab.url;
    // Phase 39: recorded HERE rather than in the button handler because
    // this is the first point that knows which page the read is for, and
    // it must outlive this popup (see FORCE_FRESH_MARKER_KEY).
    if (forceFresh) {
      lastForceFreshRequestedAt = startedAt;
      try {
        // Phase 404: the note names the listing, so never from a private window.
        if (!privateWindow) chrome.storage.local.set({ [FORCE_FRESH_MARKER_KEY]: { at: startedAt, url: tab.url } });
      } catch (err) {
        // Best effort. A marker that cannot be written costs a precise
        // report, never the read itself.
      }
    }
    let settled = false;
    let changedWhileReading = false;
    // Phase 38: on a forced re-check the panel is already showing a real
    // answer, and this owns taking it down. The button handler used to
    // do it synchronously on press, before anything knew whether a
    // replacement was milliseconds away. See FAST_RESULT_GRACE_MS.
    let teardownPending = !!forceFresh;

    function tearDownPreviousAnswer() {
      if (!teardownPending) return;
      teardownPending = false;
      resetProductSection();
    }

    function renderState(response, lastError) {
      if (settled) return;
      const panel = resolvePanelState({ response, elapsedMs: Date.now() - startedAt, lastError });

      // The 1.1.0 audit (F7.1): a first answer that is still "pending" (the bra read under way, where the bra gate passed
      // on a store's shared category) already carries the swim or underwear read: that card is drawn now, and the bra
      // answer the port pushes later, which carries none, is never drawn over it (this read has settled).
      if (panel.state === 'loading' && !(popupSwimUnderwear && garmentCardWanted(response))) {
        // Still inside the grace period: say nothing and change nothing.
        // The previous answer is the most honest thing on screen until
        // there is a reason to believe a new one is not imminent, and
        // the button already reads "Re-checking live, ignoring cache...".
        // The grace timer below re-enters here once that stops being true.
        if (teardownPending) return;
        showLoadingState(panel.message);
        return;
      }

      // Phase 24 Fix 1: ONE place where reaching any settled state
      // clears the loading UI, rather than each branch below having to
      // remember to do it. Every path that can produce a final result
      // funnels through here: the direct reply, a cached result
      // answered immediately, and a result pushed later over the port.
      settled = true;
      clearTimeout(loadingTimeoutTimer);
      clearTimeout(graceTimer);
      clearTimeout(retryTimer);
      // Phase 462: the page changed while this read was still on its way here
      // (told once only: content.js watchForPageChange() doesn't tell twice for
      // one page), so this answer may be the page before her tap: read it again.
      if (changedWhileReading) setTimeout(() => { if (readId === productReadSequence) pageChangedUnderCard(measurements); }, 0);
      // Phase 37: tells a forced re-check that it has genuinely
      // finished, so its button can stop claiming to be in progress
      // only when that is actually true.
      if (typeof onSettled === 'function') onSettled();

      // Phase 38: hiding the loading line is itself a teardown, so it
      // waits for the replacement too. It used to run here, at settle,
      // which on a fast read left the panel collapsed AND blank for the
      // length of renderProductResponse's two fetch() calls: the loading
      // text was already gone and the result had not arrived yet.
      const paintReplacement = () => {
        hideLoadingState();
        tearDownPreviousAnswer();
      };

      // Phase 512 (SU-8): with the swimUnderwear flag on, a listing the page gate names swim or underwear (or refuses as a
      // kind it doesn't size) takes the swim and underwear card; a bra keeps the bra card exactly as before.
      if (popupSwimUnderwear && garmentCardWanted(response)) {
        if (!mayPaintRead(readId)) return;
        paintReplacement();
        lastProductPageUrl = pageUrl;
        renderGarmentCard(response.garmentRead, measurements);
        return;
      }

      if (panel.state === 'failed') {
        // Phase 295: a stale read's failure note must not land on top of a
        // newer read's real answer either. Claimed here rather than inside
        // renderProductResponse() because this branch never reaches it.
        if (!mayPaintRead(readId)) return;
        paintReplacement();
        showProductNote((pageRefusesScripts && panel.message === PANEL_MESSAGES.noContentScript) ? PANEL_MESSAGES.notAWebPage : panel.message, panel.links);
        // Phase 452: developer mode only, after the note is up: did the reader refuse a listing?
        if (popupDevMode && typeof runSelfChecks === 'function') runSelfChecks(response, measurements);
        return;
      }
      renderProductResponse(response, measurements, pageUrl, paintReplacement, readId);
    }

    // Phase 259: one "ask" is a port plus a message, and an ask can go
    // unanswered because the tab is between pages: the old page's script
    // is gone and Chrome has not injected the new one yet (see
    // nextTabReadRetryMs in src/popupPanelState.js). Only the latest ask
    // may speak; an older one's late reply or disconnect is ignored.
    let attempt = 0;
    let retryPlannedFor = 0;
    let retriedAfterLoad = false;
    let retryTimer = null;
    let pageUrl = tab.url;
    // Phase 402: another injection's claim held the page at the last ask.
    let pageClaimed = false;
    // Phase 433 (the final audit's S6): the browser refused to let any extension
    // run on this page (the Chrome Web Store or Firefox Add-ons page she has just
    // installed from, a PDF): her first click there reads the line for a page no
    // extension can read, not "Couldn't read this page".
    let pageRefusesScripts = false;

    // Phase 384: the page scripts go on the page only now, on her click
    // (activeTab; src/pageScripts.js), and on every ask, so a retry after the
    // tab moved to a new page puts them on that page too. Already there (on
    // *.gap.com, or from an earlier click), nothing is injected.
    function askTab() {
      const scripting = (typeof chrome !== 'undefined' && chrome.scripting) || null;
      if (typeof ensurePageScripts !== 'function') { askTabNow(); return; }
      // Phase 450: and the page-world listener, where the browser hadn't run it
      // from the page's start (Safari, before she let Measured Size read the site).
      if (typeof ensurePageWorldScripts === 'function' && chrome.runtime && typeof chrome.runtime.getManifest === 'function') {
        ensurePageWorldScripts(scripting, tab.id, pageUrl, chrome.runtime.getManifest());
      }
      ensurePageScripts(scripting, tab.id, (outcome) => {
        pageClaimed = outcome === 'injecting';
        pageRefusesScripts = outcome === 'unavailable' && !!scripting;
        if (!settled) askTabNow();
      });
    }

    function askTabNow() {
      attempt += 1;
      const thisAttempt = attempt;
      // A result that completes while this popup is still open arrives
      // here and updates the panel in place — no close-and-reopen needed.
      try {
        const port = chrome.tabs.connect(tab.id, { name: 'measured-popup' });
        port.onMessage.addListener((message) => {
          if (thisAttempt !== attempt) return;
          if (message && message.type === 'MEASURED_RESULT') renderState(message.payload, false);
          // Phase 444: the page changed under this card (content.js watchForPageChange()).
          // Phase 462: told before this read settled, it is read again once it has (was: dropped, the card kept the page before).
          // Phase 531 (the store sweep's cause 9): a size chart came into the page after this card read it (her size
          // guide, opened); the swim and underwear card redraws only where it gives another answer.
          if (message && message.type === 'MEASURED_GARMENT_CHARTS' && readId === productReadSequence && settled && typeof garmentChartsArrived === 'function') {
            garmentChartsArrived(message.charts, port);
          }
          // Phase 531 (answer 6 at MERGE_531): the size list came into the page after this card read it (her tap).
          if (message && message.type === 'MEASURED_GARMENT_SIZES' && readId === productReadSequence && settled && typeof garmentSizesArrived === 'function') {
            garmentSizesArrived(message.sizes, port);
          }
          if (message && message.type === 'MEASURED_PAGE_CHANGED' && readId === productReadSequence) {
            if (settled) pageChangedUnderCard(measurements);
            else changedWhileReading = true;
          }
        });
        // content.js never closes this port itself, so losing it before an
        // answer means the page that held it went away.
        port.onDisconnect.addListener(() => {
          void chrome.runtime.lastError; // read, so Chrome does not log it as unchecked
          if (thisAttempt === attempt) retryOrGiveUp(thisAttempt);
        });
      } catch (err) {
        // no content script to connect to; the sendMessage below reports it honestly
      }

      // Phase 404: privateWindow tells the page reader to keep nothing it reads.
      const productRequest = { type: 'MEASURED_GET_PRODUCT_INFO', forceFresh: !!forceFresh, privateWindow, ...(popupDevMode ? { devMode: true } : {}) };
      // Phase 511 (SU-6): with the swimUnderwear flag on (and only then), the page also says what the listing is and
      // reads a swim or underwear listing's sizes (content.js readGarmentSizesForPage()); no card reads it until SU-8.
      if (popupSwimUnderwear) productRequest.swimUnderwear = true;
      chrome.tabs.sendMessage(tab.id, productRequest, (response) => {
        // Checking lastError first matters: it's what fires when no
        // content script is attached to this tab (e.g. it loaded before
        // the extension did, or it's mid-navigation) — left unchecked,
        // it logs an unhandled console error even though nothing here
        // actually breaks.
        const noReceiver = !!chrome.runtime.lastError;
        if (thisAttempt !== attempt) return;
        if (noReceiver) {
          retryOrGiveUp(thisAttempt);
          return;
        }
        renderState(response, false);
      });
    }

    function retryOrGiveUp(fromAttempt) {
      if (settled || retryPlannedFor >= fromAttempt) return;
      retryPlannedFor = fromAttempt; // the port and the message can both report one failed ask
      readTabNow((status, url) => {
        if (settled) return;
        const delay = nextTabReadRetryMs({ elapsedMs: Date.now() - startedAt, tabStatus: status, retriedAfterLoad, pageClaimed });
        if (delay === null) {
          renderState(null, true);
          return;
        }
        if (status !== 'loading' && !pageClaimed) retriedAfterLoad = true;
        if (url) {
          pageUrl = url;
          currentTabUrl = url;
        }
        retryTimer = setTimeout(askTab, delay);
      });
    }

    function readTabNow(callback) {
      if (!chrome.tabs.get) {
        callback(null, null);
        return;
      }
      chrome.tabs.get(tab.id, (current) => {
        if (chrome.runtime.lastError || !current) {
          callback(null, null); // the tab has closed
          return;
        }
        callback(current.status || null, current.url || null);
      });
    }

    // An honest end state rather than a spinner that never stops, for
    // when the retailer's page genuinely never cooperates.
    const loadingTimeoutTimer = setTimeout(() => renderState(null, false), PANEL_TIMEOUT_MS);

    // Phase 38: the point at which a re-check stops being fast enough to
    // swap in place. Taking the previous answer down and putting the
    // loading state up happen together, in this one task, so the panel
    // is never briefly collapsed and blank.
    const graceTimer = teardownPending
      ? setTimeout(() => {
          if (settled) return;
          tearDownPreviousAnswer();
          renderState(null, false);
        }, FAST_RESULT_GRACE_MS)
      : null;

    // Show the loading state up front, before anything replies. On a
    // forced re-check this is a deliberate no-op until the grace period
    // elapses (see renderState's loading branch).
    renderState(null, false);

    askTab();
  });
}

/**
 * Renders a real, finished result. Split out of checkForProductMatch()
 * so it can be reached from EITHER the initial reply or a later push
 * over the port (Phase 22 Fix 2) — the same rendering either way.
 */
/**
 * This phase's Fix 2. Best-effort and fire-and-forget: a diagnostic
 * write must never delay or break the recommendation it is observing,
 * and this popup can be destroyed mid-write at any moment (see the MV3
 * lifecycle comment in checkForProductMatch), which is fine. The
 * content script's session is already saved by the time this runs.
 */
function saveDiagnosticRecommendation(pageUrl, recommendation) {
  try {
    if (!pageUrl || typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    // Phase 404: the record names the listing, so never from a private window.
    if (popupInPrivateWindow) return;
    chrome.storage.local.get(DIAGNOSTICS_STORAGE_KEY, (stored) => {
      try {
        const next = recordRecommendation(stored && stored[DIAGNOSTICS_STORAGE_KEY], pageUrl, recommendation);
        chrome.storage.local.set({ [DIAGNOSTICS_STORAGE_KEY]: next });
      } catch (err) {
        // Intentionally silent.
      }
    });
  } catch (err) {
    // Intentionally silent.
  }
}

/**
 * This phase's Fix 2: hands the whole recorded chain to the person, in
 * one click, from where they are already standing when they see a wrong
 * recommendation. Falls back to logging the report rather than failing
 * silently, since a clipboard write can legitimately be refused.
 */
/**
 * Phase 32: force a genuinely live read of the current page.
 *
 * Exists because four consecutive phases captured diagnostics for one
 * specific product and every one of them was a cache replay, so real
 * work was done reasoning about behaviour that had not run. Getting a
 * live read previously meant clearing extension storage by hand, and
 * even that missed the content script's in-memory extraction state,
 * which replays a finished payload for the life of the page.
 */
/**
 * When the last forced read was ASKED for. Compared against the newest
 * diagnostic session's start time so a report copied too early can be
 * recognized as the wrong read rather than handed over silently.
 */
let lastForceFreshRequestedAt = 0;

/**
 * Phase 39: where the "a forced read was asked for" marker lives now.
 *
 * It used to live in `lastForceFreshRequestedAt` above and nowhere else,
 * which is a variable in this popup's module scope. An MV3 popup is
 * destroyed when it closes, so that variable is 0 again in every freshly
 * opened popup, and the guard that read it was written as
 * `lastForceFreshRequestedAt && ...` - a 0 short-circuits the whole
 * condition away. The guard was therefore inert by construction in
 * exactly the situation people hit most: press re-check, close the
 * popup, reopen it, copy the report.
 *
 * Persisting it is only half the fix; see selectSessionToReport() in
 * src/extractionDiagnostics.js for why the guard's SHAPE was wrong too.
 *
 * The URL is stored alongside so a forced read on one page cannot make
 * the report for a different page refuse or mislead, and the age cap
 * stops a forgotten marker from pinning the report to an old forced
 * read forever.
 */
const FORCE_FRESH_MARKER_KEY = 'measuredLastForceFreshRequest';
const FORCE_FRESH_MARKER_MAX_AGE_MS = 10 * 60 * 1000;
/** The tab this popup is looking at, as checkForProductMatch saw it. */
let currentTabUrl = null;

const RECHECK_LABEL = 'Re-check this page, ignoring cache';
const RECHECK_RUNNING_LABEL = 'Re-checking live, ignoring cache...';
/**
 * Phase 38. With the panel no longer collapsing on a fast re-check, a
 * 13ms read would otherwise leave no evidence at all that the button did
 * anything: the label changes and changes back inside a single frame,
 * and on a page like Blush the new answer is identical to the old one.
 *
 * This is shown only AFTER the read has genuinely settled, so it cannot
 * reintroduce the Phase 37 bug of a button announcing completion while
 * the work is still running.
 */
const RECHECK_DONE_LABEL = 'Re-checked live just now';
const RECHECK_ACK_MS = 1400;
let reCheckAckTimer = null;

if (forceFreshButton) {
  forceFreshButton.addEventListener('click', () => {
    // The label used to reset SYNCHRONOUSLY, one line after firing a
    // read that takes seconds. It therefore announced completion almost
    // immediately while the real extraction was still running, and a
    // report copied in that window returned the PREVIOUS, non-forced
    // session, because the popup also fires an ordinary cache-honouring
    // read the moment it opens and that one finishes first.
    //
    // This cost real trust: a live check on a second Old Navy colour
    // reported "served from cache, no live extraction ran" for a read
    // that had genuinely been forced. The bypass itself was never
    // broken; only the report was. So the button now stays in its
    // in-progress state until the read actually settles.
    lastForceFreshRequestedAt = Date.now();
    clearTimeout(reCheckAckTimer);
    forceFreshButton.disabled = true;
    forceFreshButton.textContent = RECHECK_RUNNING_LABEL;
    const restore = () => {
      forceFreshButton.disabled = false;
      forceFreshButton.textContent = RECHECK_DONE_LABEL;
      reCheckAckTimer = setTimeout(() => {
        forceFreshButton.textContent = RECHECK_LABEL;
      }, RECHECK_ACK_MS);
    };
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      const measurements = result && result[STORAGE_KEY];
      if (!measurements) {
        forceFreshButton.disabled = false;
        forceFreshButton.textContent = 'Save your measurements first';
        return;
      }
      // Phase 38: the reset used to happen HERE, on press. That emptied
      // the product section immediately, which shrinks the popup window
      // itself, and on a fast retailer it was undone a few milliseconds
      // later. checkForProductMatch owns it now and performs it in the
      // same paint as the replacement.
      checkForProductMatch(measurements, true, restore);
    });
  });
}

/**
 * Phase 46: the only way the staged candidate queue ever leaves the browser.
 *
 * Reads its own storage namespace directly, the same way the diagnostic copy
 * does, rather than receiving it in a message. The queue is deliberately kept
 * out of the content script's payload so it cannot travel with anything else,
 * which means this is the single exit point and it requires a person to press
 * it.
 */
if (copyBrandQueueButton) {
  copyBrandQueueButton.addEventListener('click', () => {
    chrome.storage.local.get(BRAND_CANDIDATES_STORAGE_KEY, (stored) => {
      const raw = stored && stored[BRAND_CANDIDATES_STORAGE_KEY];
      // Phase 49: pruned at READ too, not only on write. The write-side prune
      // only runs when some other brand fails to match, so on its own it
      // could leave a researched brand sitting in the list indefinitely. What
      // a person actually looks at has to be accurate at the moment they look.
      fetch(BRAND_DATA_URL)
        .then((res) => res.json())
        .then(publishedBrandData) // Phase 505: a record awaiting the bust reader is no record
        .then((data) => pruneResolvedCandidates(raw, (data && data.brands) || []))
        .catch(() => raw)
        .then((pruned) => copyBrandQueueReport(formatBrandCandidateQueue(pruned)));
    });
  });
}

/**
 * Hands the queue over. Split out of the click handler so the pruned path and
 * the fall-back-to-unpruned path (when brand data cannot be loaded) end the
 * same way rather than duplicating the clipboard handling.
 */
function copyBrandQueueReport(report) {
  const announce = (text) => { copyBrandQueueButton.textContent = text; };
  try {
    navigator.clipboard.writeText(report).then(
      () => announce('Copied. Paste it somewhere to review.'),
      () => { console.info(report); announce("Could not copy. The queue is in this popup's console."); }
    );
  } catch (err) {
    console.info(report);
    announce("Could not copy. The queue is in this popup's console.");
  }
}

if (copyDiagnosticButton) {
  copyDiagnosticButton.addEventListener('click', () => {
    chrome.storage.local.get([DIAGNOSTICS_STORAGE_KEY, FORCE_FRESH_MARKER_KEY], (stored) => {
      const sessions = (stored && stored[DIAGNOSTICS_STORAGE_KEY] && stored[DIAGNOSTICS_STORAGE_KEY].sessions) || [];
      // Phase 37 safety net. Sessions are saved when a read FINISHES,
      // and a forced read is far slower than the cache-honouring one
      // the popup fires on open, so the newest session can still be the
      // earlier, non-forced one for several seconds after the button is
      // pressed. Copying in that window silently returned a report
      // describing the wrong read, which is how a genuinely forced
      // check came back saying "served from cache".
      //
      // Refusing beats warning here: the entire purpose of this report
      // is to be trusted evidence, and a report that might describe a
      // different read than the one asked for is worse than none.
      // Phase 39: the marker outlives this popup now, so a re-check
      // followed by a close and reopen is still recognized. Honoured
      // only for the page being looked at, and only while recent: a
      // forgotten marker must not pin this button to an old forced read.
      const marker = (stored && stored[FORCE_FRESH_MARKER_KEY]) || null;
      const markerApplies = !!marker
        && marker.url === currentTabUrl
        && (Date.now() - marker.at) < FORCE_FRESH_MARKER_MAX_AGE_MS;
      const forcedRequestedAt = markerApplies
        ? marker.at
        : lastForceFreshRequestedAt; // same-popup fallback if the write failed

      const chosen = selectSessionToReport(sessions, forcedRequestedAt);
      if (chosen.stillWaiting) {
        copyDiagnosticButton.textContent = 'Still re-checking. Nothing copied, wait and retry.';
        return;
      }
      const report = formatDiagnosticReport(chosen.session);
      const announce = (text) => {
        copyDiagnosticButton.textContent = text;
        // The forced report has been handed over, so the marker has done
        // its job. Leaving it set would keep pinning this button to that
        // read after the person has moved on to ordinary checks.
        if (markerApplies) {
          try { chrome.storage.local.remove(FORCE_FRESH_MARKER_KEY); } catch (err) { /* best effort */ }
        }
      };
      try {
        navigator.clipboard.writeText(report).then(
          () => announce('Copied. Paste it into your report.'),
          () => { console.info(report); announce('Could not copy. The report is in this popup\'s console.'); }
        );
      } catch (err) {
        console.info(report);
        announce('Could not copy. The report is in this popup\'s console.');
      }
    });
  });
}

/**
 * Builds the record of what the user was actually shown.
 *
 * Extracted from its single call site so a test can assert this
 * against the REAL rendered DOM rather than reimplementing the same
 * mapping and checking it agrees with itself. That matters here
 * specifically: the bug this fixes was a recorder that silently
 * disagreed with the UI, which only a comparison against the real
 * rendered output can catch.
 *
 * @param {object} adjusted - getAdjustedSize()'s return value
 * @param {object} response - the content script's payload
 * @returns {object} the recommendation SHAPE, never the person's size
 */
function buildDiagnosticRecommendation(adjusted, response, renderState) {
  const matchDetail = (adjusted.confidenceFactors && adjusted.confidenceFactors.matchDetail) || null;
  return {
    // The badge text the render ACTUALLY produced, taken from
    // showProductMatch()'s own return value rather than re-derived.
    //
    // This used to record adjusted.confidence directly, which is the
    // INTERNAL tier value ('Good match'), not the displayed one
    // ('Strong Match'). A real report showed `confidence: Good match`
    // for a page whose popup read "Strong Match", a label that is not
    // in the displayed vocabulary at all, which invites chasing a
    // vocabulary regression that does not exist.
    //
    // Mapping it through styleFitBadgeText() here was still not enough:
    // showProductMatch() can re-badge a 'No style detected' result from
    // the grid match, or hide the badge entirely, and a recorder that
    // re-derives cannot know that. Reading the renderer's own output is
    // the only version that cannot drift.
    confidence: renderState
      ? (renderState.badgeShown ? renderState.badgeText : 'no confidence badge was shown')
      : styleFitBadgeText(adjusted.confidence),
    // Kept alongside it, explicitly labelled, because the internal
    // value is what the code actually branches on and is genuinely
    // useful when debugging. A second field, never a substitute for
    // what the user saw.
    internalConfidenceValue: adjusted.confidence,
    // Phase 44: and WHY the two differ, when they do.
    //
    // Recording both values without this read as a contradiction. Two live
    // products with an identical internalConfidenceValue of 'No style
    // detected' showed a "Strong Match" badge and no badge at all, which
    // looks impossible from the report alone. It is not: the deciding input
    // is whether this listing has a readable size grid, one had one and the
    // other did not, and nothing in the report said so. Taken from the
    // render's own decision rather than re-derived here, for the same reason
    // `confidence` above is.
    whyThisBadge: renderState ? renderState.badgeSource : 'not recorded: nothing was rendered',
    codePathThatProducedIt: matchDetail ? matchDetail.type : 'no style rule matched at all',
    // Phase 34 follow-up: WHY a real chart match landed on the tier it
    // did. A live run produced a clean 10-bucket chart read and still
    // reported "Possible Match" (then displayed as "Worth Trying"), and the
    // report could not say whether
    // that was one dimension, an off-centre measurement, an unusually
    // wide bucket, or an ambiguous chart. Those have different answers,
    // and getChartConfidence scores from exactly these three inputs
    // (see chartMatcher.js), so recording them makes the question
    // answerable from a report instead of by reasoning about it.
    chartMatchPositions: (matchDetail && matchDetail.dimensionPositions) || null,
    chartMatchWasAmbiguous: !!(matchDetail && matchDetail.ambiguousChart),
    chartMatchWasNearest: !!(matchDetail && matchDetail.nearestMatch),
    // The Phase 21 honest-fallback flag. True here means every
    // alpha conversion in the chain failed and the person was
    // shown their calculated band and cup size instead, which is
    // exactly the reported symptom.
    fellBackToCalculatedBandAndCup: hasNoResolvableAlphaSize(adjusted),
    whyTheAlphaLookupFailed: matchDetail ? (matchDetail.reason || null) : null,
    // Which table came up short, and how. Without these two, a
    // report cannot tell "we never read this retailer's chart and
    // the borrowed backup does not cover DD cups" apart from
    // "this retailer's own chart genuinely omits your size."
    whichTableFailed: matchDetail ? (matchDetail.failedTable || null) : null,
    howItFailed: matchDetail ? (matchDetail.failureKind || null) : null,
    styleKey: response.product.styleKey,
    brandId: response.brandId,
    // Phase 237: whether the shopper was viewing a size they chose, and what
    // that showed, by relation, badge and stock answer only. Never the size.
    sizeOverrideShown: (renderState && renderState.sizeOverride) || null,
  };
}

function renderProductResponse(response, measurements, pageUrl, onBeforeRender, readId) {
      Promise.all([
        fetch(STYLE_MODIFIERS_URL).then((res) => res.json()),
        // Phase 383 (Dan's decision, item 5): Measured's own brand data failing
        // to load here is said on the card, as it is when the content script's
        // read of it fails, and her base size is shown; it was an error note.
        // Phase 505: a record awaiting the bust reader is no record (src/brandMatcher.js).
        fetch(BRAND_DATA_URL).then((res) => res.json()).then(publishedBrandData).catch(() => null),
        // Phase 237: this page's stored size choice, if any. Read here, with
        // the other inputs, so the render below stays one synchronous run.
        loadSizeOverride(pageUrl),
      ]).then(([styleModifiers, loadedBrandData, storedSizeOverride]) => {
        const brandData = (loadedBrandData && Array.isArray(loadedBrandData.brands)) ? loadedBrandData : { brands: [] };
        if (brandData !== loadedBrandData) response = { ...response, brandDataUnavailable: true };
        // Phase 295: the ordering guard, FIRST, ahead of the module state
        // three lines down. A read that a newer one has already answered
        // does nothing at all here: it does not paint, and it does not
        // leave its pageUrl, brand data or size override behind for the
        // next re-render to read back.
        if (!mayPaintRead(readId)) return;
        currentSizeOverride = storedSizeOverride;
        lastProductPageUrl = pageUrl;
        lastBrandData = brandData;
        // Phase 380, Stage 3: every decision, from her measurements and the
        // page's payload to the size, its badge's inputs and its stock, is made
        // by one pure function (src/decideAnswer.js); what follows paints it.
        const decided = decideAnswer(response, measurements, brandData, styleModifiers);
        const { adjusted, gridResult, gridSkippedReason, alphaProjection, displayEntry } = decided;
        const brandBaseSize = decided.baseSize;

        // Phase 38: the previous answer comes down HERE, in the same
        // synchronous run that paints the new one, so the browser has no
        // opportunity to paint the panel mid-swap. Everything above this
        // line is computation, and putting the teardown after it means a
        // throw lands in the catch below with the old answer still up
        // rather than leaving an empty panel behind.
        if (typeof onBeforeRender === 'function') onBeforeRender();

        const renderState = showProductMatch(response.product, adjusted, gridResult, gridSkippedReason, response.productUnavailable, measurements, response.provenance, brandBaseSize, response.stockStatus, alphaProjection, displayEntry, { grid: response.grid || null, alphaGrid: response.alphaGrid || null, variantFeed: response.variantFeed || null, otherColours: response.otherColours || null, storeFitNote: response.storeFitNote || null,
          // Phase 418: the listing's own chart as the engine used it, for the closest suggestion's words.
          listingChart: (decided.detectionMeta && decided.detectionMeta.listingChart) || null });

        // The content script's diagnostic session records everything up
        // to the payload; the recommendation is decided here, so without
        // this the report would stop one step short of the thing the
        // user actually saw and complained about. Records the
        // recommendation's SHAPE only, never the person's size or
        // measurements (see extractionDiagnostics.js).
        //
        // Deliberately AFTER the render, taking that render's own return
        // value: recording before it meant guessing at what the badge
        // would say, and the guess was wrong in two real cases.
        saveDiagnosticRecommendation(pageUrl, buildDiagnosticRecommendation(adjusted, response, renderState));
        // Phase 469: after the card is drawn, Save reads it; nothing on the card changes (src/savedBrasView.js).
        if (typeof savedBrasCardDrawn === 'function') savedBrasCardDrawn();
        // Phase 452: developer mode only, after the card is drawn: the self-checks read it
        // and the page's size buttons; nothing on the card changes (src/devCapture.js).
        if (popupDevMode && typeof runSelfChecks === 'function') runSelfChecks(response, measurements);
      })
      // Phase 38: this chain had no catch. That was survivable while it
      // only owed the caller a render, but it now also owes it the
      // teardown of whatever is currently on screen. A rejected fetch or
      // a throw in the computation above would otherwise leave the panel
      // showing a stale answer under a loading line that never clears.
      .catch(() => {
        // Phase 295: same guard on the failure path. A stale read whose
        // fetch rejects must not take down a newer read's answer.
        if (!mayPaintRead(readId)) return;
        if (typeof onBeforeRender === 'function') onBeforeRender();
        showProductNote(PANEL_MESSAGES.extractionError);
      });
}

/**
 * Phase 245 (scope item 3e): "Copy diagnostic report", "Copy candidate
 * brand queue" and "Re-check this page, ignoring cache" are developer
 * tools, so a shopper never sees them. popup.html ships their group
 * hidden, and it is shown only when chrome.storage.local holds
 * DEV_MODE_KEY set to exactly true. Anything else (absent, false, the
 * string "true") keeps them hidden, so a standard build shows nothing.
 *
 * Chosen over a build variant because this project has no build step:
 * the folder that is loaded unpacked is the folder that ships, so a
 * locally stored flag is the one switch that needs nothing new to
 * maintain. To turn it on, right-click the open popup, choose Inspect,
 * run chrome.storage.local.set({ measuredDevMode: true }) in that
 * console, and reopen the popup. It is read when the popup opens.
 *
 * Only visibility changes. The three click handlers are wired whether
 * or not the group is shown, exactly as before.
 */
const DEV_MODE_KEY = 'measuredDevMode';

// Phase 452: whether developer mode is on, for "Save page for testing" and the
// self-checks (src/devCapture.js), which run only while it is.
let popupDevMode = false;

function applyDevToolsVisibility() {
  if (!devTools) return;
  chrome.storage.local.get(DEV_MODE_KEY, (result) => {
    devTools.hidden = !(result && result[DEV_MODE_KEY] === true);
    popupDevMode = !devTools.hidden;
    if (popupDevMode && typeof setUpDevCapture === 'function') setUpDevCapture();
  });
}

applyDevToolsVisibility();

// Phase 380, Stage 2: what is stored is checked as the form checks it before
// anything is sized from it. Only the form validated, so a stored value the
// form would refuse (from an older version, or a damaged store) reached the
// engine: an unreadable underbust sized as "28undefined". Such a value opens
// the form instead, saying what the form would say.
function showSavedOrForm(saved) {
  const check = saved ? validateMeasurements(saved.underbust, saved.bust, saved.unit) : null;
  if (check && check.valid) {
    showResultView(saved);
    return;
  }
  showFormView(null);
  if (check) {
    errorText.textContent = check.message;
    errorText.hidden = false;
  }
}

// --- Startup: show whatever's saved, or the entry form ---
// Phase 404: not on the page that only hands a report email to Firefox for
// Android (src/browserCompat.js measuredEmailHandoff()), which reads nothing.
// Phase 419: in Safari on iPhone and iPad, her measurements are first brought
// level with the Measured Size app's (src/browserCompat.js
// measuredSyncWithApp()); in Chrome and Firefox that calls straight back, so
// the popup reads them at once, as before.
if (typeof measuredHandingOffEmail === 'undefined' || !measuredHandingOffEmail) {
  const showSaved = () => chrome.storage.local.get(STORAGE_KEY, (result) => {
    showSavedOrForm(result[STORAGE_KEY]);
  });
  // Phase 452: and the app's developer mode, which turns the developer tools on or off in Safari.
  if (typeof measuredSyncWithApp === 'function') measuredSyncWithApp(chrome.storage.local, chrome.storage.session, chrome.runtime, showSaved, { onDeveloper: () => applyDevToolsVisibility() });
  else showSaved();
}

// "Edit measurements": re-open the form, pre-filled with whatever is
// currently saved, so editing means "adjust" not "start over."
editButton.addEventListener('click', () => {
  chrome.storage.local.get(STORAGE_KEY, (result) => {
    showFormView(result[STORAGE_KEY] || null);
  });
});

// Phase 406: "How to use" (the first-open form and the foot of the card) opens
// the step-by-step guide for this browser in a new tab: Chrome's, Firefox's,
// Firefox for Android's, the iPhone's or the iPad's (src/browserCompat.js
// measuredHelpPage()). An https: address, so every browser's tabs.create()
// opens it as it is, Firefox for Android's included; the app's Shop tab opens
// it in Safari.
const HOW_TO_USE_URL = typeof measuredHelpPage === 'function'
  ? measuredHelpPage(chrome.runtime, navigator.userAgent, navigator.maxTouchPoints)
  : 'https://measuredsize.com/help/';
['howToUseLink', 'firstOpenHowToUseLink'].forEach((id) => {
  const link = document.getElementById(id);
  if (!link) return;
  link.href = HOW_TO_USE_URL;
  link.addEventListener('click', (event) => {
    event.preventDefault();
    const tabs = cardTabs(chrome.runtime, chrome.tabs, window);
    if (tabs && tabs.create) tabs.create({ url: HOW_TO_USE_URL });
    else window.open(HOW_TO_USE_URL, '_blank');
  });
});

// Phase 404: both report links open her email program through
// src/browserCompat.js measuredOpenEmail(): a new tab, as since Phase 384, but
// on Firefox for Android, whose tabs API loaded the mailto: address as a web
// page on measuredsize.com; there this extension's own page hands it over.
function openReportEmail(mailto) {
  // Phase 420: no tabs call from a frame on a store's page in Safari (cardTabs()).
  const tabs = cardTabs(chrome.runtime, chrome.tabs, window);
  if (typeof measuredOpenEmail === 'function') { measuredOpenEmail(mailto, chrome.runtime, tabs || undefined, window, navigator.userAgent); return; }
  if (tabs && tabs.create) tabs.create({ url: mailto });
  else window.open(mailto, '_blank');
}

// Phase 384: "Report a wrong size". The email is written when the link is
// pressed, from what the card shows at that moment, and opened in her own
// mail program; her measurements only if the box is ticked
// (src/wrongSizeReport.js). Nothing is sent by Measured.
if (reportWrongSizeLink) {
  reportWrongSizeLink.addEventListener('click', (event) => {
    event.preventDefault();
    if (typeof buildWrongSizeReport !== 'function') return;
    const shown = (el) => { for (let n = el; n; n = n.parentElement) if (n.hidden) return false; return !!el; };
    const text = (id) => { const el = document.getElementById(id); return el && shown(el) ? el.textContent.replace(/\s+/g, ' ').trim() : ''; };
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      let version = '';
      try { version = chrome.runtime.getManifest().version; } catch (err) { version = ''; }
      // Phase 408 (Dan's decision 3 at the Phase 404 merge): the browser's name,
      // as "Report a problem" gives it.
      let browserName = '';
      try {
        browserName = typeof measuredBrowserName === 'function'
          ? measuredBrowserName(chrome.runtime, navigator.userAgent, navigator.maxTouchPoints) : '';
      } catch (err) { browserName = ''; }
      // Phase 521 (F7.6): a swim or underwear card's size from its own model: one size, or a set's two, each named as
      // the card names its piece ("Top M, Bottom L").
      const garmentModel = lastGarmentCard && lastGarmentCard.shown ? lastGarmentCard.model : null;
      const setSizes = !garmentModel ? ''
        : garmentModel.kind === 'set' && Array.isArray(garmentModel.pieces)
          ? garmentModel.pieces.filter((p) => p && p.size).map((p) => `${p.name} ${p.size}`).join(', ')
          : (garmentModel.kind === 'size' && garmentModel.size ? String(garmentModel.size) : '');
      const report = buildWrongSizeReport({
        url: currentTabUrl || '',
        browser: browserName,
        sizeShown: setSizes || text('productSizeLabel') || null,
        badge: text('styleFitBadgeText') || null,
        stock: text('availabilityBadgeText') || null,
        baseSize: text('sizeLabel') || null,
        includeMeasurements: !!(reportIncludeMeasurements && reportIncludeMeasurements.checked),
        // The 1.1.0 audit (F7.6, RULEBOOK 512.5): a swim or underwear card's report adds waist and hips where saved.
        withWaistHips: !!(popupSwimUnderwear && lastGarmentCard && lastGarmentCard.shown),
        measurements: result && result[STORAGE_KEY],
        version,
      });
      openReportEmail(report.mailto);
    });
  });
}

/**
 * Phase 404 (Dan's decision, 2026-10-09): every card offers a way to report.
 * A card that gives a size offers "Report a wrong size"; a card that gives no
 * size (its product match hidden: "Couldn't verify this listing's sizing",
 * "Couldn't identify this as a bra product" and every other note under her base
 * size, or a read still under way) offers "Report a problem" in its place.
 * Exactly one of the two shows. Called wherever the product match is shown or
 * taken down, and where a note is shown.
 */
function syncReportControl() {
  if (!reportWrongSizeDetails || !reportProblemDetails) return;
  // Phase 521 (Fix E, the 1.1.0 audit's F7.6, the coordinator's decision under Dan's go-ahead of 2026-11-24): a swim or
  // underwear card shows its product match whether or not it names a size, so it gives a size where its model does (one
  // size, or a set's two): "Report a wrong size" (512.5); with none, "Report a problem" (512.23).
  const garment = lastGarmentCard && lastGarmentCard.shown ? lastGarmentCard.model : null;
  const givesSize = garment ? (garment.kind === 'size' || garment.kind === 'set') && !productMatch.hidden : !productMatch.hidden;
  if (reportWrongSizeDetails.hidden === !givesSize && reportProblemDetails.hidden === givesSize) return;
  reportWrongSizeDetails.hidden = !givesSize;
  reportProblemDetails.hidden = givesSize;
  reportWrongSizeDetails.open = false;
  reportProblemDetails.open = false;
}

// Phase 404: "Report a problem". The same flow as "Report a wrong size" above:
// written when the link is pressed, opened in her own mail program, her
// measurements only if this box is ticked, nothing sent by Measured Size. It
// carries the listing's address, the browser's name (src/browserCompat.js
// measuredBrowserName()) and the note the card showed (src/wrongSizeReport.js
// buildProblemReport()).
if (reportProblemLink) {
  reportProblemLink.addEventListener('click', (event) => {
    event.preventDefault();
    if (typeof buildProblemReport !== 'function') return;
    const note = productNote && !productNote.hidden && productNote.firstChild && productNote.firstChild.nodeType === 3
      ? productNote.firstChild.textContent.replace(/\s+/g, ' ').trim() : '';
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      let version = '';
      try { version = chrome.runtime.getManifest().version; } catch (err) { version = ''; }
      let browserName = '';
      try {
        browserName = typeof measuredBrowserName === 'function'
          ? measuredBrowserName(chrome.runtime, navigator.userAgent, navigator.maxTouchPoints) : '';
      } catch (err) { browserName = ''; }
      const report = buildProblemReport({
        url: currentTabUrl || '',
        browser: browserName,
        cardNote: note || null,
        includeMeasurements: !!(reportProblemIncludeMeasurements && reportProblemIncludeMeasurements.checked),
        withWaistHips: !!(popupSwimUnderwear && lastGarmentCard && lastGarmentCard.shown),
        measurements: result && result[STORAGE_KEY],
        version,
      });
      openReportEmail(report.mailto);
    });
  });
}

// Phase 384: "Delete my saved data". Everything Measured keeps is in this
// browser (PRIVACY_POLICY.md lists it): her measurements, the listings it read,
// its short diagnostic record, the brands it did not know, two settings, and
// any size she chose by hand. The first press asks; a second press within a
// few seconds deletes all of it and opens the form as on the first day.
function resetDeleteDataButton() {
  if (!deleteDataButton) return;
  clearTimeout(deleteDataArmedTimer);
  deleteDataArmedTimer = null;
  deleteDataButton.textContent = 'Delete my saved data';
  deleteDataButton.classList.remove('deleteDataArmed');
}
if (deleteDataButton) {
  deleteDataButton.addEventListener('click', () => {
    if (!deleteDataArmedTimer) {
      deleteDataButton.textContent = 'Press again to delete everything Measured Size saved';
      deleteDataButton.classList.add('deleteDataArmed');
      deleteDataArmedTimer = setTimeout(resetDeleteDataButton, DELETE_CONFIRM_MS);
      return;
    }
    resetDeleteDataButton();
    const done = () => {
      clearAllSizeOverrides();
      // Phase 419: in Safari on iPhone and iPad, deleted in the app too.
      if (typeof measuredTellApp === 'function') measuredTellApp(chrome.storage.local, chrome.runtime, 'delete');
      showFormView(null);
      // Phase 469: Saved went with it, in both places (Dan's answer 7).
      if (typeof savedBrasDeleted === 'function') savedBrasDeleted();
      // Phase 470: and her shape: every place back to its plain version.
      if (typeof shapeGuideRefresh === 'function') shapeGuideRefresh();
    };
    chrome.storage.local.clear(() => {
      const session = chrome.storage.session;
      if (session && session.clear) session.clear(done);
      else done();
    });
  });
}

// "Cancel": discard anything typed into the form and go back to
// whatever's actually saved — re-reading storage (rather than caching
// the previous view) guarantees this always reflects the real saved
// state, not a stale in-memory copy.
cancelButton.addEventListener('click', () => {
  chrome.storage.local.get(STORAGE_KEY, (result) => {
    showSavedOrForm(result[STORAGE_KEY]);
  });
});

/**
 * Part 1 (a later phase): after saving, briefly confirm what was saved
 * and why — closes the loop on why this app asked for these numbers in
 * the first place. Auto-advances to the real result view on its own
 * after a short pause, but "Continue" lets anyone move on immediately
 * rather than sit and wait for a timer.
 *
 * @param {{underbust:number, bust:number}} measurements
 * @param {{label:string}} size
 */
let saveConfirmationTimer = null;
function showSaveConfirmation(measurements, size) {
  // Phase 360: below the band ladder, her own size at her own band, as the
  // main card shows it.
  // Phase 433 (S7): "Your size", the words the card uses, not "Base size".
  saveConfirmationDetail.textContent = `${measurementsAsEntered(measurements, 'saved')}. Your size: ${size.belowBandFloor ? size.belowBandFloor.label : size.label}.`;
  saveConfirmation.hidden = false;
  formView.hidden = true;
  resultView.hidden = true;

  const advance = () => {
    clearTimeout(saveConfirmationTimer);
    saveConfirmation.hidden = true;
    resultView.hidden = false;
  };
  continueButton.onclick = advance;
  clearTimeout(saveConfirmationTimer);
  saveConfirmationTimer = setTimeout(advance, 2200);
}

// Form submit: validate, convert to inches, save, confirm, then flip
// to the result view.
measurementForm.addEventListener('submit', (event) => {
  // Stop the browser's default "reload the page" form behavior —
  // there's nowhere to reload to inside a popup.
  event.preventDefault();

  const rawUnderbust = parseFloat(underbustInput.value);
  const rawBust = parseFloat(bustInput.value);

  // Part 1's input-boundary unit conversion: this is the ONLY place a
  // cm-entered value is ever converted, and it happens before anything
  // else (validation below, storage, fitEngine.js) ever sees it —
  // everything downstream of this line works in inches exactly as it
  // did before this phase. Number.isNaN(parseFloat('')) is true, so a
  // blank field converts to NaN either way and is caught by
  // validateMeasurements() below, same as any other non-numeric input.
  const underbust = currentUnit === 'cm' ? Math.round((rawUnderbust / CM_PER_INCH) * 100) / 100 : rawUnderbust;
  const bust = currentUnit === 'cm' ? Math.round((rawBust / CM_PER_INCH) * 100) / 100 : rawBust;

  // This phase's Fix 5: validateMeasurements() comes from
  // src/measurementValidation.js — the authoritative check, since a
  // user can still get here with e.g. a pasted non-numeric value or a
  // realistic-looking but implausible measurement (this project's own
  // principle: out-of-realistic-range is more likely a data-entry
  // mistake than a genuine stress test, so it's rejected with a clear
  // message rather than silently computed into a nonsense size — same
  // reasoning now applied to bust<=underbust, which fitEngine.js's
  // calculateCupSize() would otherwise silently clamp to the cup floor).
  // Phase 508: with the flag on, waist and hips as she typed them, checked after underbust and bust; a blank box is
  // left out. With the flag off there are no boxes and the check is exactly as before.
  const optionalEntered = popupSwimUnderwear && optionalInputs().length
    ? optionalMeasurementsFromEntry(typedOptionalMeasurements(), currentUnit)
    : null;
  const validation = optionalEntered
    ? validateMeasurements(underbust, bust, currentUnit, optionalEntered.inches)
    : validateMeasurements(underbust, bust, currentUnit);
  if (!validation.valid) {
    errorText.textContent = validation.message;
    errorText.hidden = false;
    return;
  }

  // Phase 384: the inches above are what the sizing reads, exactly as before;
  // where she typed centimetres, those values are kept too, so an edit and the
  // lines that repeat her measurements back show what she typed.
  const braMeasurements = currentUnit === 'cm'
    ? { underbust, bust, unit: 'cm', underbustCm: rawUnderbust, bustCm: rawBust }
    : { underbust, bust, unit: 'in' };
  // Phase 508: and waist and hips after them, where she gave them (the declared list's order).
  // Phase 520 (the 1.1.0 audit, F7.7): with no boxes for them (the flag off), the waist and hips already saved are kept,
  // so a bra-only build never drops what a 1.1.0 build saved; with none saved, the record is exactly as before.
  const measurements = optionalEntered ? withOptionalMeasurements(braMeasurements, optionalEntered, currentUnit)
    : keptOptionalMeasurements(braMeasurements, formOpenedWith);

  // Phase 460: the size she wears now, both halves or neither.
  const worn = chosenWearNow();
  if (worn === false) {
    // Phase 521 (Fix E): Dan's line, 2026-11-24 (ANSWERS_521_WORDS.md line 2): "I'm not sure" is gone ("Band" and "Cup",
    // Phase 519). The app's half is Fix C's.
    errorText.textContent = 'Choose both a band and a cup, or leave both blank.';
    errorText.hidden = false;
    return;
  }

  // Phase 237: new measurements ask for a fresh calculation, so every size
  // the shopper chose against the old one is dropped, on every page.
  clearAllSizeOverrides();
  // Phase 419: in Safari on iPhone and iPad, saved with its time and given to
  // the Measured Size app too (src/browserCompat.js); Chrome and Firefox save
  // { measurements } alone, as before.
  // Phase 460: with the time she measured (the quiet line six months on), and the size she
  // wears now where the form offers it; neither in Safari on iPhone and iPad, whose card doesn't change.
  if (wearNowOffered && worn) chrome.storage.local.set({ [WEAR_NOW_KEY]: worn });
  if (wearNowOffered && !worn) chrome.storage.local.remove(WEAR_NOW_KEY);
  const notes = measuredNotesShown ? { [MEASURED_AT_KEY]: Date.now() } : {};
  const sharedStamp = typeof measuredSharedStamp === 'function' ? measuredSharedStamp(chrome.runtime) : {};
  chrome.storage.local.set({ [STORAGE_KEY]: measurements, ...notes, ...sharedStamp }, () => {
    if (typeof measuredTellApp === 'function') measuredTellApp(chrome.storage.local, chrome.runtime, 'save', { [STORAGE_KEY]: measurements, ...sharedStamp });
    showResultView(measurements);
    showSaveConfirmation(measurements, calculateSize(underbust, bust));
  });
});

// ===========================================================================
// Phase 469 (Dan, 2026-11-04): Saved bras, on the card (src/savedBrasView.js). What it saves is
// what the card shows, read from the card; this says only which listing that is. Not on the
// page that only hands a report email to Firefox for Android, which reads nothing.
// ===========================================================================
function savedBraContext() {
  // Phase 512: a swim or underwear card saves its own listing (its brand and title), not the last bra card's.
  if (lastGarmentCard && lastGarmentCard.shown) {
    return { address: lastProductPageUrl, brand: lastGarmentCard.brandName || '', style: lastGarmentCard.title || '', colourShown: '',
      private: popupInPrivateWindow, tabs: !!cardTabs(chrome.runtime, chrome.tabs, window) };
  }
  const args = lastProductMatchArgs || [];
  const product = args[0] || {};
  const brandEntry = args[10] || null;
  const grids = args[11] || {};
  const named = [grids.grid && grids.grid.colourShown, grids.otherColours && grids.otherColours.shown].find((c) => typeof c === 'string' && c);
  return {
    address: lastProductPageUrl,
    brand: (brandEntry && brandEntry.display_name) || product.brand || '',
    style: typeof displayedProductName === 'function' ? displayedProductName(product.name) : (product.name || ''),
    colourShown: named || '',
    private: popupInPrivateWindow,
    tabs: !!cardTabs(chrome.runtime, chrome.tabs, window),
  };
}
// When she last saved her measurements, for "Saved before you updated your measurements." A stand-in time
// (measurements older than the version that kept times) is not an update she made. On iPhone and iPad the app answers it.
function savedBraMeasuredAt() {
  return new Promise((resolve) => {
    chrome.storage.local.get([WEAR_NOW_KEY, MEASURED_AT_KEY, STORAGE_KEY, 'measuredSharedAt'], (stored) => {
      resolve(measuredAtUnknown(stored) ? null : measuredAtFrom(stored));
    });
  });
}
if (typeof savedBrasStart === 'function' && (typeof measuredHandingOffEmail === 'undefined' || !measuredHandingOffEmail)) savedBrasStart(savedBraContext, savedBraMeasuredAt);
// Phase 470: "How should it fit?" (src/fitGuideView.js).
if (typeof fitGuideStart === 'function') fitGuideStart();
if (typeof fitGuideShowCardRow === 'function' && typeof measuredIsShopTab === 'function' && measuredIsShopTab(chrome.runtime)) fitGuideShowCardRow();
// Phase 470: the Breast shape guide, but not in the app's Shop card: the app's own is in My sizes.
if (typeof shapeGuideStart === 'function') shapeGuideStart(!(typeof measuredIsShopTab === 'function' && measuredIsShopTab(chrome.runtime)));

// ===========================================================================
// Phase 503 (UX-5 of the 1.1.0 redesign, RULEBOOK 497.6; Dan's brief docs/archive/PHASE_NEXT_UX5_POPUP.md):
// "Where it works". Away from a listing only (a page no extension reads, or a store's search, category or
// home page: PANEL_MESSAGES.notAWebPage and openABra), under her size: "Works at [the first three of Dan's
// seven] and many more stores." and "See where it works", which opens the list in place, as Saved does:
// "Where it works", Dan's seven names "and many more.", Back, the search ("Find your store": typing filters
// the rows) and every store A to Z with its line. A row opens the store in a new tab (tabs.create, which
// needs no permission; the manifest is unchanged). Nothing is added to a listing's card (Phase 379), and
// nothing shows where the card has no tabs to open with (a card in a frame) or in the app's Shop tab,
// which has its own. The stores and words are ios/shop/stores.json's, through src/storeDirectory.js.
// The search lists stores only: the app's brand rows open My sizes, which the extension doesn't have.
// No Go and no address typed into the search (Dan, ANSWERS_503.md): she taps a store, and any other address
// goes in the browser's own address bar; so the no-match line and the hint are 497.3's without their last
// sentence (RULEBOOK 503.4).
// ===========================================================================
function whereEl(id) { return document.getElementById(id); }

function whereItWorksOffered() {
  if (typeof storeDirectoryWorksAt !== 'function' || typeof chrome === 'undefined' || !chrome.runtime) return false;
  if (typeof measuredIsShopTab === 'function' && measuredIsShopTab(chrome.runtime)) return false;
  return !!cardTabs(chrome.runtime, chrome.tabs, window);
}

/** stores.json, read once from the extension's own files. */
function whereStores() {
  if (!whereView.loading) {
    whereView.loading = fetch(STORE_DIRECTORY_URL)
      .then((answer) => answer.json())
      .then((data) => { whereView.data = data; return data; })
      .catch(() => { whereView.loading = null; return null; });
  }
  return whereView.loading;
}

/** The line under her size, for the note now on the card (null: none). */
function whereItWorksFor(note) {
  const line = whereEl('whereItWorksLine');
  if (!line) return;
  const asked = ++whereView.asked;
  line.hidden = true;
  const away = typeof PANEL_MESSAGES === 'object' && (note === PANEL_MESSAGES.notAWebPage || note === PANEL_MESSAGES.openABra);
  if (!away || !whereItWorksOffered()) return;
  whereStores().then((data) => {
    if (asked !== whereView.asked || !data) return;
    let works;
    try { works = storeDirectoryWorksAt(data); } catch (err) { return; }
    whereEl('whereItWorksText').textContent = works.text;
    whereEl('whereItWorksLinkText').textContent = works.link;
    line.hidden = false;
  });
}

function whereOpenAddress(url) {
  const tabs = cardTabs(chrome.runtime, chrome.tabs, window);
  if (tabs && typeof tabs.create === 'function') tabs.create({ url });
  else window.open(url, '_blank', 'noopener');
}

function whereRow(store) {
  const row = document.createElement('li');
  row.className = 'whereRow';
  row.dataset.storeId = store.id;
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'whereOpen';
  const name = document.createElement('span');
  name.className = 'whereName';
  name.textContent = store.name;
  const kind = document.createElement('span');
  kind.className = 'whereKind';
  kind.textContent = store.line || '';
  kind.hidden = !store.line;
  open.appendChild(name);
  open.appendChild(kind);
  open.addEventListener('click', () => whereOpenAddress(store.url));
  row.appendChild(open);
  return row;
}

function whereDraw(data) {
  const words = STORE_DIRECTORY_WORDS;
  const band = storeDirectoryBand(data);
  whereEl('whereBackButton').textContent = `\u2039 ${words.back}`;
  whereEl('whereHeadingText').textContent = band.title;
  whereEl('whereNames').textContent = band.text;
  const input = whereEl('whereSearchInput');
  input.placeholder = words.findYourStore;
  input.setAttribute('aria-label', words.findYourStore);
  whereEl('whereSearchHint').textContent = words.popupSearchHint;
  const list = whereEl('whereList');
  list.textContent = '';
  storeDirectoryAToZ(data).forEach((section) => section.stores.forEach((store) => list.appendChild(whereRow(store))));
  whereView.drawn = true;
}

/** What she typed: the matching rows, A to Z, or the no-match line. */
function whereSearchFor(text) {
  const data = whereView.data;
  if (!data) return null;
  const found = storeDirectorySearch(data, text, []);
  const ids = new Set(found.stores.map((s) => s.id));
  whereEl('whereList').querySelectorAll('.whereRow').forEach((row) => { row.hidden = !!found.query && !ids.has(row.dataset.storeId); });
  const none = whereEl('whereNoMatch');
  none.textContent = found.noMatch ? STORE_DIRECTORY_WORDS.popupNoMatch : '';
  none.hidden = !found.noMatch;
  whereEl('whereList').hidden = !!found.noMatch;
  return found;
}

async function whereOpenList() {
  const data = await whereStores();
  if (!data) return;
  if (!whereView.drawn) whereDraw(data);
  whereEl('whereSearchInput').value = '';
  whereSearchFor('');
  document.body.classList.add('showingWhere');
  whereEl('whereView').hidden = false;
  whereEl('whereBackButton').focus();
}

function whereCloseList() {
  document.body.classList.remove('showingWhere');
  whereEl('whereView').hidden = true;
  const link = whereEl('whereItWorksLink');
  if (link && !whereEl('whereItWorksLine').hidden) link.focus();
}

if (whereEl('whereItWorksLink')) {
  whereEl('whereItWorksLink').addEventListener('click', whereOpenList);
  whereEl('whereBackButton').addEventListener('click', whereCloseList);
  whereEl('whereSearchInput').addEventListener('input', (event) => whereSearchFor(event.target.value));
}
