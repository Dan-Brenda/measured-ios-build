/**
 * Phase 470 (Dan's answers, ANSWERS_470.md and ANSWERS_470_2.md, 2026-11-04): the Breast shape guide's
 * words and its one stored fact. Eight shapes the research's sources describe consistently, each with
 * the styles often suggested, as advice, not rules (SHAPE_RESEARCH_FINDINGS.md, sections 3 and 4). It
 * never changes her size: nothing that sizes a bra reads it, and the card's own code doesn't either.
 *
 * The shape she chooses stays on the device with her measurements, under its own key. In Safari on
 * iPhone and iPad the app and the extension share it by the measurements' route: the handler's
 * "measuredShared" messages, the newest winning (ios/Shared/SharedShape.swift). Elsewhere it is one key
 * that "Delete my saved data" clears. It goes in no report and in "Share my sizes" nowhere.
 */
const SHAPE_CHOICE_KEY = 'measuredShapeChoice';

const SHAPE_GUIDE_LINES = {
  title: 'Breast shape guide',
  top: "Your size doesn't change here. This guide only helps with styles.",
  under: 'Most people are a mix, so pick the one closest to you. You can change this anytime.',
  exit: 'Had surgery, or none of these describes you? You can skip this. Your size stays the same.',
  notSure: 'Not sure',
  suit: 'Styles that often suit',
  harder: 'Can be harder to fit',
  closing: "These are what brands and fitters commonly suggest, not rules. Research hasn't tested styles against shapes, so trust how a bra feels on you.",
  choose: 'This is closest to me',
  chosen: 'Your choice',
  // Dan's addendum, 2026-11-05: her shape where she sees it again. Honest impact only: nothing here speaks of her
  // size, rating or stock, or of a match with a listing (that is C1 to C3, after 1.0.8).
  yourShape: 'Your shape',
  suitYou: 'Styles that often suit you',
  reminder: 'See the styles that often suit you',
  savedApp: 'Saved. Your styles are now on Home and My sizes.',
  savedCard: "Saved. Find your styles again under Why on a bra's card.",
};

// Each style its own small card, by name. A reason several share shows once beneath them (Dan's review, 2026-11-04). A
// style with no reason in the research's sources has none written for it.
const SHAPE_GUIDE_SHAPES = [
  { id: 'round', name: 'Round', desc: 'About even fullness, top and bottom.', tip: '', styleGroups: [{ styles: ['Most styles'], reason: 'They can work, so start with the look you like.' }], harder: 'No style stands out as harder.', alt: 'Diagram: two round shapes, the same size.' },
  { id: 'bottom', name: 'Fuller at the bottom', desc: 'More fullness below, with less at the top.', tip: '', styleGroups: [{ styles: ['Demi', 'Balconette', 'Half-cup'], reason: 'A lower top edge leaves less empty cup.' }], harder: 'A high, firm top edge can stand away from you.', alt: 'Diagram: two drop shapes, wider at the bottom.' },
  { id: 'top', name: 'Fuller at the top', desc: 'More fullness above, with less below.', tip: '', styleGroups: [{ styles: ['A top edge that stretches', 'A top edge that sits lower'], reason: '' }], harder: 'A firm edge across the fullest part can cut in.', alt: 'Diagram: two drop shapes, wider at the top.' },
  { id: 'close', name: 'Close-set', desc: 'Breasts sit close together, with little or no gap.', tip: '', styleGroups: [{ styles: ['Plunge', 'Low, narrow center'], reason: 'They often sit more easily.' }, { styles: ['Wireless'], reason: '' }], harder: 'A tall, wide center can push against you.', alt: 'Diagram: two round shapes, close together.' },
  { id: 'side', name: 'Side-set, or east-west', desc: 'Breasts point outward, with a clear gap in the center.', tip: '', styleGroups: [{ styles: ['Balconette', 'Side support'], reason: 'The usual suggestions.' }], harder: 'No style stands out as harder.', alt: 'Diagram: two round shapes, far apart, with an arrow across the gap.' },
  { id: 'projected', name: 'Projected', desc: 'Breasts come farther forward from the chest.', tip: '', styleGroups: [{ styles: ['Deeper cups', 'Side support', 'Seamed cups'], reason: 'They tend to hold you better than shallow molded ones.' }], harder: 'Shallow molded cups.', alt: 'Diagram from the side: a long rounded shape against an upright bar.' },
  { id: 'closer', name: 'Closer to the chest', desc: 'Breasts sit closer to the chest, with less depth.', tip: '', styleGroups: [{ styles: ['Open top edge', 'Vertical seams'], reason: 'They often fill more evenly.' }, { styles: ['Light padding'], reason: 'It can smooth out any space.' }], harder: 'Horizontal or diagonal seams.', alt: 'Diagram from the side: a short rounded shape against an upright bar.' },
  { id: 'uneven', name: 'Asymmetric', desc: 'One side a little bigger than the other, which is very common.', tip: 'Fit the bigger side.', styleGroups: [{ styles: ['Stretchy top edge', 'Removable pad'], reason: 'They can even out the other side.' }], harder: 'No style stands out as harder.', alt: 'Diagram: two round shapes, one bigger than the other.' },
];

function shapeRowLabel(shape, chosen) {
  return `${shape.name}. ${shape.desc}${chosen ? ` ${SHAPE_GUIDE_LINES.chosen}.` : ''}`;
}
function shapeChooseLabel(shape) { return `${SHAPE_GUIDE_LINES.choose}: ${shape.name}`; }

function shapeYourLine(shape) { return `${SHAPE_GUIDE_LINES.yourShape}: ${shape.name}`; }
function shapeReminderLine(shape) { return `${shapeYourLine(shape)}. ${SHAPE_GUIDE_LINES.reminder}`; }
// Two shapes' top two styles read badly run together, so Dan wrote their short lines (ANSWERS_470_WORDS, 2026-11-05).
// The cards themselves keep every style as it is.
const SHAPE_SHORT_STYLES = {
  top: 'Stretchy or lower top edges',
  close: 'Plunge and other low-center styles',
};
/** Her top two styles, in the card's order, the second running on from the first, unless Dan wrote the shape's line. */
function shapeSummaryLine(shape) {
  if (SHAPE_SHORT_STYLES[shape.id]) return `${SHAPE_GUIDE_LINES.suitYou}: ${SHAPE_SHORT_STYLES[shape.id]}`;
  const [first, second] = shape.styleGroups.flatMap((group) => group.styles);
  const rest = second ? `, ${second.charAt(0).toLowerCase()}${second.slice(1)}` : '';
  return `${SHAPE_GUIDE_LINES.suitYou}: ${first}${rest}`;
}

function shapeIsKnown(id) { return SHAPE_GUIDE_SHAPES.some((s) => s.id === id); }

/** The stored record: { shape, savedAt }, or null for anything else. `shape` null is cleared, kept only where shared. */
function shapeCleanRecord(value) {
  if (!value || typeof value !== 'object') return null;
  if (typeof value.savedAt !== 'number' || !Number.isFinite(value.savedAt) || value.savedAt < 0) return null;
  if (value.shape === null) return { shape: null, savedAt: value.savedAt };
  return shapeIsKnown(value.shape) ? { shape: value.shape, savedAt: value.savedAt } : null;
}

/** The app's Shop card asks the app directly (ios/shop/shop-bridge.js), as src/savedBras.js does for Saved bras. */
function _sgInShopTab(runtime) {
  return typeof measuredIsShopTab === 'function' && measuredIsShopTab(runtime) && typeof __measuredShopShape === 'function';
}
function _sgShared(runtime) {
  return _sgInShopTab(runtime) || (typeof measuredSharesWithApp === 'function' && measuredSharesWithApp(runtime));
}
function _sgAsk(runtime, message, waitMs) {
  if (!_sgInShopTab(runtime)) return measuredAskApp(runtime, message, waitMs);
  return Promise.resolve(__measuredShopShape(message)).then((answer) => (answer && typeof answer === 'object' ? answer : null), () => null);
}
function _sgGet(local) {
  return new Promise((resolve) => { local.get([SHAPE_CHOICE_KEY], (got) => resolve(shapeCleanRecord(got && got[SHAPE_CHOICE_KEY]))); });
}
function _sgSet(local, record) {
  return new Promise((resolve) => {
    if (record.shape === null && !record.keep) { local.remove(SHAPE_CHOICE_KEY, () => resolve()); return; }
    local.set({ [SHAPE_CHOICE_KEY]: { shape: record.shape, savedAt: record.savedAt } }, () => resolve());
  });
}

/**
 * The shape she chose, or null. In Safari on iPhone and iPad, level with the app first: the newer of the two wins.
 * If the handler doesn't answer, the copy here stands.
 *
 * @returns {Promise<string|null>}
 */
async function shapeRead(local, runtime, waitMs) {
  const mine = await _sgGet(local);
  if (!_sgShared(runtime)) return mine ? mine.shape : null;
  const answer = await _sgAsk(runtime, { op: 'shapeGet' }, waitMs);
  if (!answer || answer.ok !== true) return mine ? mine.shape : null;
  const theirs = shapeCleanRecord(answer.record);
  if (theirs && (!mine || theirs.savedAt > mine.savedAt)) {
    await _sgSet(local, { ...theirs, keep: true });
    return theirs.shape;
  }
  if (mine && (!theirs || mine.savedAt > theirs.savedAt)) await _sgAsk(runtime, { op: 'shapeSave', shape: mine.shape, savedAt: mine.savedAt }, waitMs);
  return mine ? mine.shape : null;
}

/**
 * Chooses a shape, or, with null ("Not sure"), clears it. In a browser a cleared shape keeps nothing; where it is
 * shared, a time with no shape, so an older copy on the other side can't come back. Anything but the eight is refused.
 */
async function shapeChoose(local, runtime, id, now) {
  if (id !== null && !shapeIsKnown(id)) return false;
  const savedAt = typeof now === 'number' ? now : Date.now();
  const shared = _sgShared(runtime);
  await _sgSet(local, { shape: id, savedAt, keep: shared });
  if (shared) await _sgAsk(runtime, { op: 'shapeSave', shape: id, savedAt });
  return true;
}

if (typeof module !== 'undefined' && module.exports) {
  // Under Node the sharing helpers come from the compatibility layer, as they are globals on the page.
  const compat = require('./browserCompat');
  if (typeof globalThis.measuredSharesWithApp !== 'function') globalThis.measuredSharesWithApp = compat.measuredSharesWithApp;
  if (typeof globalThis.measuredAskApp !== 'function') globalThis.measuredAskApp = compat.measuredAskApp;
  if (typeof globalThis.measuredIsShopTab !== 'function') globalThis.measuredIsShopTab = compat.measuredIsShopTab;
  module.exports = { SHAPE_CHOICE_KEY, SHAPE_GUIDE_LINES, SHAPE_GUIDE_SHAPES, shapeRowLabel, shapeChooseLabel, shapeYourLine, shapeReminderLine, shapeSummaryLine, shapeIsKnown, shapeCleanRecord, shapeRead, shapeChoose };
}
