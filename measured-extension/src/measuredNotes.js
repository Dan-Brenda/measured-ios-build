/**
 * Phase 460 (Dan's brief, app features, for 1.0.5, with his coordinator's
 * addendum of 2026-10-24): two quiet lines about her own size, in the same
 * words in the app (Home and My sizes, through ios/mysizes/answers.js) and in
 * the card (popup.js):
 *
 *   - "What I wear now": the bra size she buys today, beside her size from her
 *     measurements (wearNowLine()). It is information, never an input: nothing
 *     the sizing reads looks at it (MEASURED_PRINCIPLES.md, principle 3: her
 *     measurements are the base). Each case its own line: the same size, her
 *     sister size one band step away, or anything else; and nothing where her
 *     measurements give no standard size.
 *   - How long ago she measured, once it is more than six months
 *     (measuredAgeLine()); dismissed, it stays away six months or until she
 *     updates.
 *
 * Both are kept only where she is: in the extension's own storage, or in the
 * app's file on the phone. Nothing here sends anything, they are never in a
 * capture, a report or the share text, and "Delete my saved data" deletes all
 * of it.
 *
 * Loaded after src/fitEngine.js (CUP_LETTERS, VALID_BANDS) in popup.html, and
 * after the calculator's files in the app's My sizes engine.
 */

// What the extension stores (chrome.storage.local), and the app beside her measurements
// (ios/App/ShopBridge.swift ShopStorage.keptKeys): { band: 34, cup: "C" }.
const WEAR_NOW_KEY = 'measuredWearNow';
// When she last saved her measurements in this browser, in milliseconds; for measurements
// saved before Phase 460, the first time this version opened with them (the addendum, item 8),
// kept as { firstOpened: <time> } so the quiet line can say it isn't a real date (measuredAtUnknown()).
const MEASURED_AT_KEY = 'measuredMeasuredAt';
// When she dismissed the "Measured in ..." line; it stays away six months, or until she updates.
const MEASURED_AGE_DISMISSED_KEY = 'measuredAgeLineDismissed';
// More than this many months after she measured, the quiet line shows; dismissed, it waits as long.
const MEASURED_AGE_MONTHS = 6;

const MEASURED_MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// The two US letters the engine prints with their other reading (src/cupDisplay.js alsoReads).
const WEAR_NOW_PAIRED = { DD: 'DD/E', DDD: 'DDD/F' };

/**
 * The bands and US cups she can pick from: the engine's own ladders, each cup with the
 * name shown (DD/E and DDD/F, where the ladder pairs them).
 */
function wearNowChoices() {
  return { bands: VALID_BANDS.slice(), cups: CUP_LETTERS.map((cup) => ({ value: cup, label: WEAR_NOW_PAIRED[cup] || cup })) };
}

/**
 * The size she wears now, from what is stored ({band, cup}, its JSON text, or a
 * label such as "34C"), or null where it isn't a band and US cup on the ladders.
 */
function wearNowFrom(value) {
  let v = value;
  if (typeof v === 'string') {
    const text = v.trim();
    if (text.startsWith('{')) {
      try { v = JSON.parse(text); } catch (err) { return null; }
    } else {
      const m = /^(\d{2})\s*([A-Za-z]{1,3})$/.exec(text);
      if (!m) return null;
      v = { band: Number(m[1]), cup: m[2].toUpperCase() };
    }
  }
  if (!v || typeof v !== 'object') return null;
  const band = Number(v.band);
  const cup = typeof v.cup === 'string' ? v.cup.toUpperCase() : '';
  if (!VALID_BANDS.includes(band) || !CUP_LETTERS.includes(cup)) return null;
  return { band, cup, label: `${band}${cup}` };
}

/**
 * The one honest line, where she has said what she wears now (the addendum, item 2):
 *   - the same size: "You've been buying 32DDD, the same as your size from your measurements."
 *   - her sister size one band step away (the same cup volume): "You've been buying 34DD, your
 *     sister size: same cups, one band looser. Your size from your measurements is 32DDD."
 *   - anything else, a sister two or more steps away too: "You've been buying 34C. From your
 *     measurements, your size is 32DDD."
 * Null where her measurements give no standard size (`yours` not a band and cup on the US
 * ladders: "40O+", "≤28", "54+", "26H"), or without the size she wears now.
 */
function wearNowLine(worn, yours) {
  const w = wearNowFrom(worn);
  const mine = wearNowFrom(typeof yours === 'string' && /^\d{2}[A-Z]{1,3}$/.test(yours.trim()) ? yours.trim() : null);
  if (!w || !mine) return null;
  if (mine.band === w.band && mine.cup === w.cup) {
    return `You've been buying ${w.label}, your Measured Size.`;
  }
  const bandStep = (w.band - mine.band) / 2;
  const cupStep = CUP_LETTERS.indexOf(w.cup) - CUP_LETTERS.indexOf(mine.cup);
  if (Math.abs(bandStep) === 1 && cupStep === -bandStep) {
    return `You've been buying ${w.label}, your sister size: same cups, one band ${bandStep > 0 ? 'looser' : 'firmer'}. Your Measured Size is ${mine.label}.`;
  }
  return `You've been buying ${w.label}. Your Measured Size is ${mine.label}.`;
}

/**
 * When she measured, from what the extension stores: the time of her last save
 * here, or, in Safari on iPhone and iPad, the time of the save shared with the app
 * (src/browserCompat.js MEASURED_SHARED_STAMP_KEY), whichever is newer; null with no
 * measurements, or with no time kept (popup.js then keeps today's, the addendum's item 8).
 */
function measuredAtFrom(stored) {
  if (!stored || !stored.measurements) return null;
  const times = [measuredAtKept(stored[MEASURED_AT_KEY]), stored.measuredSharedAt].filter(measuredTime);
  return times.length ? Math.max(...times) : null;
}

/**
 * The release of 1.0.5 (Dan, at the merge of Phase 460): measurements saved before this version
 * have no date of their own, so the time this version first opened with them stands in for it,
 * kept as { firstOpened: <time> }; the quiet line then names no month. True when that stand-in is
 * the time measuredAtFrom() gives.
 */
function measuredAtUnknown(stored) {
  if (!stored || !stored.measurements) return false;
  const kept = stored[MEASURED_AT_KEY];
  if (!kept || typeof kept !== 'object' || !measuredTime(kept.firstOpened)) return false;
  return !(measuredTime(stored.measuredSharedAt) && stored.measuredSharedAt > kept.firstOpened);
}

function measuredTime(t) {
  return typeof t === 'number' && Number.isFinite(t) && t > 0;
}

/** A save's time (a number), or the stand-in's ({ firstOpened }). */
function measuredAtKept(kept) {
  return kept && typeof kept === 'object' ? kept.firstOpened : kept;
}

/** A time this many months after `at`, in milliseconds. */
function measuredMonthsAfter(at, months) {
  const d = new Date(at);
  d.setMonth(d.getMonth() + months);
  return d.getTime();
}

/**
 * The quiet line, more than six months after she measured: "Measured in April. Sizes
 * can change over time; update anytime." The year is named when it isn't this one
 * ("April 2025"). Null sooner, or without a time. Where the time only stands in for an unknown
 * one (`unknown`, measuredAtUnknown()), no month: "It's been at least six months since you
 * measured. Update anytime." (Dan, at the merge of Phase 460; its middle sentence dropped by the 1.1.0 audit's words, E18).
 */
function measuredAgeLine(measuredAt, now, unknown) {
  if (typeof measuredAt !== 'number' || !Number.isFinite(measuredAt) || measuredAt <= 0) return null;
  const today = typeof now === 'number' ? now : Date.now();
  if (today <= measuredMonthsAfter(measuredAt, MEASURED_AGE_MONTHS)) return null;
  if (unknown) return 'It\'s been at least six months since you measured. Update anytime.';
  const at = new Date(measuredAt);
  const month = MEASURED_MONTH_NAMES[at.getMonth()];
  const when = at.getFullYear() === new Date(today).getFullYear() ? month : `${month} ${at.getFullYear()}`;
  return `Measured in ${when}. Update anytime.`;
}

/** The line, unless she dismissed it after this save and less than six months ago. */
function measuredAgeLineShown(measuredAt, dismissedAt, now, unknown) {
  const today = typeof now === 'number' ? now : Date.now();
  if (typeof dismissedAt === 'number' && dismissedAt > 0 && dismissedAt >= measuredAt
    && today <= measuredMonthsAfter(dismissedAt, MEASURED_AGE_MONTHS)) return null;
  return measuredAgeLine(measuredAt, today, unknown);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    WEAR_NOW_KEY, MEASURED_AT_KEY, MEASURED_AGE_DISMISSED_KEY, MEASURED_AGE_MONTHS,
    wearNowChoices, wearNowFrom, wearNowLine, measuredAtFrom, measuredAtUnknown, measuredAgeLine, measuredAgeLineShown,
  };
}
