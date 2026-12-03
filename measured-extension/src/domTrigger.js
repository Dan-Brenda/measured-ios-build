/**
 * Measured — generic "trigger an element, wait for real content" utility
 *
 * Some retailers put their size chart behind a click: the data isn't in
 * the DOM at all until a "Size Guide" / "Size Chart" button is pressed,
 * and then it arrives asynchronously. Every adapter that needs such a
 * chart needs the same three things, and getting any of them wrong
 * fails silently:
 *
 *   1. Press the trigger.
 *   2. Wait for content that actually MATCHES WHAT WE NEED to appear —
 *      not a fixed timeout, which is simultaneously too slow on a fast
 *      page and too fast on a slow one. A MutationObserver watching for
 *      the caller's own readiness predicate is the honest version of
 *      "is it there yet."
 *   3. Wait for that content to STOP CHANGING before reading it, so a
 *      half-populated table is never parsed as if it were the whole
 *      chart.
 *
 * Phase 21 Part 2 built this after an investigation into why Old Navy's
 * Size Guide modal "never opened." The root cause turned out to be
 * environmental (see PHASE21-MODAL-INVESTIGATION.md), NOT a defect in
 * the opening code — but the investigation still surfaced a real
 * weakness worth fixing: the previous per-adapter implementation was a
 * fixed 2s poll with no retry and, critically, NO WAY TO TELL A CALLER
 * THAT IT FAILED. It returned the same `null` for "this page genuinely
 * has no chart" and "the modal didn't open in time," and callers then
 * silently fell through to a worse data source. That silent fallthrough
 * is exactly the chain that produced Phase 21 Part 1's user-visible
 * regression, so an explicit, inspectable failure result is the single
 * most valuable thing this module adds.
 *
 * Deliberately generic: it knows nothing about size charts. The caller
 * supplies the trigger selector and the readiness predicate, so the
 * same function serves any future retailer's click-triggered content.
 *
 * DOM-touching, but every dependency is injectable, so the retry,
 * backoff, settle and failure-reporting logic is all exercised by real
 * Node tests (src/domTrigger.test.js) against a lightweight fake DOM.
 */

var DEFAULT_ATTEMPTS = 3;
var DEFAULT_ATTEMPT_TIMEOUT_MS = 4000;
var DEFAULT_SETTLE_MS = 150;
var DEFAULT_BACKOFF_BASE_MS = 250;

/**
 * Exponential backoff delays between retry attempts: 250ms, 500ms,
 * 1000ms... A modal that hasn't opened is usually waiting on a network
 * round trip or a lazily-imported chunk, so giving it geometrically
 * more room between presses is more useful than pressing at a fixed
 * rate, while still bounding total time.
 *
 * @param {number} attempts
 * @param {number} [baseMs]
 * @returns {number[]} one delay per gap BETWEEN attempts (so length is attempts - 1)
 */
function computeBackoffDelays(attempts, baseMs) {
  const base = baseMs || DEFAULT_BACKOFF_BASE_MS;
  const delays = [];
  for (let i = 0; i < Math.max(0, attempts - 1); i++) delays.push(base * Math.pow(2, i));
  return delays;
}

/**
 * The honest failure vocabulary. A caller that gets one of these knows
 * WHICH thing went wrong, and can log it or degrade deliberately —
 * instead of receiving a bare null that means everything at once.
 */
var TRIGGER_FAILURE_REASONS = {
  TRIGGER_NOT_FOUND: 'trigger-not-found',
  CONTENT_NEVER_APPEARED: 'content-never-appeared',
};

/**
 * One plain-English line describing a result, for logging. Kept here
 * (not at the call site) so every adapter reports these the same way.
 *
 * @param {{ok:boolean, reason?:string, attempts:number, label?:string}} result
 * @returns {string}
 */
function describeTriggerResult(result) {
  const what = (result && result.label) || 'content';
  if (result && result.ok) return `Measured: ${what} opened and rendered after ${result.attempts} attempt(s).`;
  if (result && result.reason === TRIGGER_FAILURE_REASONS.TRIGGER_NOT_FOUND) {
    return `Measured: no trigger element found for ${what} on this page, so it was never opened.`;
  }
  return `Measured: ${what} did not render after ${result ? result.attempts : 0} attempt(s). Falling back to a lower-confidence source.`;
}

function _resolveObserverCtor(doc) {
  const view = doc && doc.defaultView;
  if (view && view.MutationObserver) return view.MutationObserver;
  return (typeof MutationObserver !== 'undefined') ? MutationObserver : null;
}

function _resolveTimers(doc) {
  const view = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null);
  return {
    setTimeout: (view && view.setTimeout) ? view.setTimeout.bind(view) : setTimeout,
    clearTimeout: (view && view.clearTimeout) ? view.clearTimeout.bind(view) : clearTimeout,
  };
}

/**
 * Waits until `isReady(root)` returns something truthy AND the DOM has
 * then been quiet for `settleMs`, or until `timeoutMs` elapses.
 *
 * The settle step is the difference between "a table element exists"
 * and "the table has finished being filled in" — without it, a chart
 * whose rows stream in gets read at whatever partial state happened to
 * exist the instant the element appeared.
 *
 * @returns {Promise<any|null>} whatever isReady() returned, or null on timeout
 */
/**
 * A cheap fingerprint of "how much content is there right now", used to
 * tell real streaming (rows still arriving) apart from unrelated page
 * churn. Must be sensitive enough that a growing table looks different
 * on each tick, and stable enough that a scrolling page does not.
 */
function _defaultSignature(value) {
  if (value == null) return '';
  if (Array.isArray(value) || (typeof value === 'object' && typeof value.length === 'number')) {
    // A list of matched elements: both how many, and how much is in them.
    let inner = '';
    for (let i = 0; i < value.length; i++) {
      const node = value[i];
      inner += node && typeof node.textContent === 'string' ? `:${node.textContent.length}` : '';
    }
    return `len:${value.length}${inner}`;
  }
  if (typeof value === 'object') {
    // A single DOM element: its size and text length both change while
    // it is still being filled in.
    if (typeof value.childElementCount === 'number' || typeof value.textContent === 'string') {
      return `node:${value.childElementCount || 0}:${(value.textContent || '').length}`;
    }
    try {
      return JSON.stringify(value);
    } catch (err) {
      return 'present';
    }
  }
  return `val:${String(value)}`;
}

function waitForContent(root, isReady, timeoutMs, settleMs, doc, options) {
  const opts = options || {};
  const signatureOf = opts.contentSignature || _defaultSignature;
  const observeTarget = opts.observeTarget || root;

  return new Promise((resolve) => {
    const timers = _resolveTimers(doc);
    const ObserverCtor = _resolveObserverCtor(doc);

    let settleTimer = null;
    let deadlineTimer = null;
    let observer = null;
    let finished = false;
    let lastSignature = null;

    function finish(value) {
      if (finished) return;
      finished = true;
      if (settleTimer) timers.clearTimeout(settleTimer);
      if (deadlineTimer) timers.clearTimeout(deadlineTimer);
      if (observer) observer.disconnect();
      resolve(value);
    }

    function readReady() {
      try {
        return isReady(root);
      } catch (err) {
        return null; // a predicate that throws on half-built DOM is a "not yet", not a crash
      }
    }

    function check() {
      const found = readReady();
      if (!found) return;

      // Phase 22 Fix 1 (real bug, reproduced): the settle window used to
      // restart on EVERY mutation. On a page the user is scrolling —
      // lazy-loaded images, sticky headers, infinite scroll — mutations
      // never stop, so the window never elapsed even though the chart
      // had been sitting there ready the whole time. The attempt then
      // timed out and RETRIED, pressing the retailer's Size Guide
      // trigger again. That is the mechanism behind a size-chart modal
      // appearing to pop open by itself while someone scrolls.
      //
      // The settle window now restarts only when the CONTENT WE ARE
      // WAITING FOR actually changed (e.g. more rows streamed in), not
      // when something unrelated on the page moved. Background churn is
      // ignored; real streaming is still waited out.
      const signature = signatureOf(found);
      if (settleTimer && signature === lastSignature) return;
      lastSignature = signature;

      if (settleTimer) timers.clearTimeout(settleTimer);
      settleTimer = timers.setTimeout(() => finish(readReady() || found), settleMs);
    }

    deadlineTimer = timers.setTimeout(() => finish(null), timeoutMs);

    if (ObserverCtor) {
      observer = new ObserverCtor(check);
      // Scoped to the specific container the caller is waiting on when
      // one is supplied, rather than the whole document — far fewer
      // irrelevant callbacks on a busy page.
      observer.observe(observeTarget, { childList: true, subtree: true, attributes: true, characterData: true });
    }

    check(); // the content may already be there before any mutation happens
  });
}

/**
 * Press a trigger and wait for the content it produces, retrying with
 * backoff, and reporting exactly what happened.
 *
 * @param {{
 *   doc?: Document,
 *   root?: Element,
 *   triggerSelector: string,
 *   isReady: (root:Element|Document) => any,
 *   attempts?: number,
 *   attemptTimeoutMs?: number,
 *   settleMs?: number,
 *   backoffBaseMs?: number,
 *   label?: string,
 *   onReport?: (line:string, result:object) => void,
 *   deadlineAt?: number,
 *   now?: () => number
 * }} options
 *   `deadlineAt` - Phase 381 (P22): the time (ms since the epoch) by which
 *   the answer must be ready, or the popup has stopped waiting. Every wait
 *   is cut to what is left before it, and no attempt starts after it; the
 *   result then says `deadlineReached`. Absent, the budget is as before.
 * @returns {Promise<{ok:boolean, value:any, attempts:number, reason:string|null, label:string, deadlineReached?:boolean}>}
 */
async function triggerAndAwaitContent(options) {
  const opts = options || {};
  const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
  const root = opts.root || doc;
  const attempts = opts.attempts || DEFAULT_ATTEMPTS;
  const attemptTimeoutMs = opts.attemptTimeoutMs || DEFAULT_ATTEMPT_TIMEOUT_MS;
  const settleMs = opts.settleMs == null ? DEFAULT_SETTLE_MS : opts.settleMs;
  const label = opts.label || 'content';
  const timers = _resolveTimers(doc);
  // Phase 381 (P22): Victoria's Secret's and Old Navy's chart waits (4 s for
  // the trigger, three 4 s tries and the backoff between them) came on top of
  // the gate's and the size list's, 22.75 s at worst, past the popup's 20 s,
  // whose late answer is never shown.
  const now = typeof opts.now === 'function' ? opts.now : () => Date.now();
  const deadlineAt = typeof opts.deadlineAt === 'number' && Number.isFinite(opts.deadlineAt) ? opts.deadlineAt : null;
  const left = () => (deadlineAt === null ? Infinity : deadlineAt - now());
  const within = (ms) => Math.max(0, Math.min(ms, left()));

  function report(result) {
    const line = describeTriggerResult(result);
    if (opts.onReport) opts.onReport(line, result);
    return result;
  }

  if (!doc || !root) {
    return report({ ok: false, value: null, attempts: 0, reason: TRIGGER_FAILURE_REASONS.TRIGGER_NOT_FOUND, label });
  }

  // Content already present (e.g. a retailer that renders its chart
  // inline) needs no trigger at all — press nothing, read it directly.
  let already = null;
  try {
    already = opts.isReady(root);
  } catch (err) {
    already = null;
  }
  if (already) return report({ ok: true, value: already, attempts: 0, reason: null, label });

  // Phase 24 (real intermittency, live-reported): the trigger used to
  // be required to exist THE INSTANT this ran, and a miss returned
  // immediately with zero attempts spent. On a client-rendered
  // retailer page the button often isn't in the DOM yet when the popup
  // asks — so the entire retry budget went unused and the whole chart
  // read failed for that page load. Wait for it, bounded by the same
  // per-attempt budget, using the same observer machinery.
  let trigger = doc.querySelector(opts.triggerSelector);
  if (!trigger && left() > 0) {
    trigger = await waitForContent(
      root,
      () => doc.querySelector(opts.triggerSelector),
      within(attemptTimeoutMs),
      0, // no settle needed: an element either exists or it doesn't
      doc,
      { contentSignature: () => 'trigger', observeTarget: root }
    );
  }
  if (!trigger) {
    return report({ ok: false, value: null, attempts: 0, reason: TRIGGER_FAILURE_REASONS.TRIGGER_NOT_FOUND, label, ...(left() <= 0 ? { deadlineReached: true } : {}) });
  }

  const delays = computeBackoffDelays(attempts, opts.backoffBaseMs);
  let pressed = 0;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    // Phase 381 (P22): no press once there is no time left to read what it opens.
    if (left() <= settleMs) {
      return report({ ok: false, value: null, attempts: pressed, reason: TRIGGER_FAILURE_REASONS.CONTENT_NEVER_APPEARED, label, deadlineReached: true });
    }
    pressed = attempt;
    // Phase 24 (the real race, and the reason retrying wasn't helping):
    // the trigger element was resolved ONCE and the same node clicked on
    // every attempt. A client-rendered page REPLACES that node as it
    // hydrates and re-renders, so every retry after the first was
    // clicking a detached element that is no longer in the document —
    // silently doing nothing, burning the whole budget, and failing.
    // Whether that happened depended entirely on how the page's own
    // rendering lined up with when the popup was opened, which is
    // exactly why the same product resolved on one load and not the
    // next. Re-resolve immediately before each click so we always press
    // the node that is really on the page right now.
    const liveTrigger = doc.querySelector(opts.triggerSelector) || trigger;
    liveTrigger.click();

    const value = await waitForContent(root, opts.isReady, within(attemptTimeoutMs), settleMs, doc, {
      contentSignature: opts.contentSignature,
      // Re-resolved per attempt too: the container the content lands in
      // frequently does not exist until the trigger has been pressed.
      observeTarget: (opts.observeSelector && doc.querySelector(opts.observeSelector)) || opts.observeTarget || root,
    });
    if (value) return report({ ok: true, value, attempts: attempt, reason: null, label });

    const delay = attempt < attempts ? within(delays[attempt - 1] || 0) : 0;
    if (delay) await new Promise((r) => timers.setTimeout(r, delay));
  }

  return report({ ok: false, value: null, attempts, reason: TRIGGER_FAILURE_REASONS.CONTENT_NEVER_APPEARED, label, ...(left() <= settleMs ? { deadlineReached: true } : {}) });
}

/**
 * Best-effort: put the page back the way we found it after reading a
 * modal we opened ourselves.
 *
 * This matters more than it looks. Opening a retailer's size-chart
 * modal is a VISIBLE side effect: without this, simply having the
 * extension installed would pop a modal open in the user's face on
 * every product page, unprompted. Escape is the near-universal dismiss
 * affordance, with an explicit close-button fallback.
 *
 * Only ever called for a modal this code actually opened (callers skip
 * it when the content was already inline), so it can't close something
 * the user opened themselves.
 *
 * @param {Document} doc
 */
function dismissOpenedOverlay(doc) {
  if (!doc) return;
  try {
    const view = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    if (view && typeof view.KeyboardEvent === 'function') {
      doc.dispatchEvent(new view.KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
    }
    const closeBtn = doc.querySelector('[aria-label*="lose" i][role="button"], button[aria-label*="lose" i], [data-testid*="close" i]');
    if (closeBtn) closeBtn.click();
  } catch (err) {
    // Never let tidying up break the real extraction that just succeeded.
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    triggerAndAwaitContent,
    waitForContent,
    computeBackoffDelays,
    describeTriggerResult,
    dismissOpenedOverlay,
    TRIGGER_FAILURE_REASONS,
  };
}
