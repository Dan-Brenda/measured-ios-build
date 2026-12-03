/**
 * Measured — extraction diagnostics recorder
 *
 * Why this exists, plainly: several rounds of work on one specific live
 * failure (a purely alpha-sized Old Navy product resolving to a band/cup
 * size with low confidence and no availability check) have not
 * converged, because every round had to reason from the FINAL rendered
 * result backwards through a chain with at least six places it could
 * have gone wrong, and no record of which one actually did. Caching has
 * since been ruled out by the reporter. Guessing further without new
 * information is not a strategy.
 *
 * The chain a recommendation actually passes through:
 *
 *   page -> product text -> cache tier -> style classification ->
 *   per-listing prose chart -> click-triggered Size Guide modal ->
 *   generic Tier 2/3 table scan -> live size selector -> the popup's
 *   own final adjustment
 *
 * Every one of those can degrade silently into the same visible
 * outcome. This module records what each step actually did, with real
 * timings, so a single reproduction on a real browser answers "which
 * step" instead of narrowing it by elimination over multiple rounds.
 *
 * Deliberately pure: no DOM, no chrome.*, no clock of its own (every
 * timestamp is passed in). content.js and popup.js do the real
 * recording and the real storage writes, exactly like every other
 * chrome/DOM boundary in this codebase, so all of the logic that
 * decides what a report SAYS is Node-testable.
 *
 * Privacy note, because this produces text a user may paste to someone
 * else: a session records the page URL, the product name, and this
 * app's own derived values. It never records the person's measurements
 * or their calculated size. recordRecommendation() below stores the
 * recommendation's SHAPE (which code path produced it, how confident,
 * what failed) rather than the size itself.
 */

// Small enough to stay well inside chrome.storage.local's quota even
// with long report lines, big enough that a user who reproduces a
// problem a few times before reporting it still has the first one.
var MAX_DIAGNOSTIC_SESSIONS = 5;

var DIAGNOSTICS_STORAGE_KEY = 'measuredExtractionDiagnostics';

/**
 * @param {{url:string, hostname:string, adapterName:string|null, now:number}} context
 */
function createDiagnosticSession(context) {
  return {
    url: (context && context.url) || '',
    hostname: (context && context.hostname) || '',
    adapterName: (context && context.adapterName) || null,
    startedAt: (context && context.now) || 0,
    finishedAt: null,
    stages: [],
    recommendation: null,
  };
}

/**
 * Records one step of the chain. `atMs` is relative to session start,
 * which is what makes a slow step visible: "the modal step took 12000ms
 * and then failed" is a completely different bug from "the modal step
 * returned nothing in 4ms."
 *
 * @param {object} session
 * @param {string} name
 * @param {object} data - plain, JSON-serializable facts about this step
 * @param {number} now
 */
function recordStage(session, name, data, now) {
  if (!session) return session;
  // The spread comes FIRST on purpose. A caller recording a fact that
  // happens to be called `name` (a product name, say) must not silently
  // overwrite the step's own label and make the report unreadable. This
  // was a real bug, caught by reading actual generated output rather
  // than by reasoning about the code.
  session.stages.push({
    ...(data || {}),
    name,
    atMs: Math.max(0, (now || 0) - session.startedAt),
  });
  return session;
}

/**
 * The safe way to record a step, and the one every call site should
 * use. `build` is a thunk, so the work of ASSEMBLING the facts happens
 * inside this try too, not just the storing of them.
 *
 * This exists because the alternative already shipped and broke
 * production twice in two phases. Both times a diagnostic line made an
 * assumption about the shape of a value it was only supposed to be
 * observing: first `.length` on something that was null, then `.map()`
 * on `{availableLabels: [...]}`, which is an object. The second threw a
 * TypeError inside the extraction, the extraction's catch turned that
 * into a generic failure payload, and the popup told people their
 * unmistakable bra product could not be identified as a bra product.
 *
 * Instrumentation that can break the thing it measures is worse than no
 * instrumentation, because it manufactures failures that look like the
 * ones you are hunting. A diagnostic that cannot be assembled is a
 * defect in the diagnostic, so it is recorded AS one and the real work
 * continues untouched.
 *
 * @param {object} session
 * @param {string} name
 * @param {() => object} build - returns the facts for this step
 * @param {number} now
 */
function recordStageSafely(session, name, build, now) {
  if (!session) return session;
  let data;
  try {
    data = build();
  } catch (err) {
    data = { diagnosticError: `this step could not be recorded: ${err && err.message}` };
  }
  return recordStage(session, name, data, now);
}

function finishSession(session, now) {
  if (!session) return session;
  session.finishedAt = now || 0;
  return session;
}

/**
 * The popup, not the content script, is where a payload finally becomes
 * a recommendation, so it appends its own outcome to the session the
 * content script already recorded for the same page. Without this the
 * report would stop one step short of the thing the user actually saw.
 *
 * Stores the recommendation's shape, never the size itself (see this
 * module's privacy note).
 *
 * @param {{sessions:object[]}} store
 * @param {string} url
 * @param {object} recommendation
 */
function recordRecommendation(store, url, recommendation) {
  const sessions = (store && Array.isArray(store.sessions)) ? store.sessions : [];
  // Newest first (see appendDiagnosticSession), so the first URL match
  // is the run the user is looking at right now.
  const index = sessions.findIndex((session) => session && session.url === url);
  if (index === -1) return { sessions };
  const updated = sessions.slice();
  updated[index] = { ...updated[index], recommendation };
  return { sessions: updated };
}

/**
 * @param {{sessions:object[]}|null|undefined} store - whatever storage handed back
 * @param {object} session
 * @param {number} [maxSessions]
 * @returns {{sessions:object[]}} newest first, bounded
 */
function appendDiagnosticSession(store, session, maxSessions) {
  const limit = maxSessions || MAX_DIAGNOSTIC_SESSIONS;
  const existing = (store && Array.isArray(store.sessions)) ? store.sessions : [];
  return { sessions: [session, ...existing].slice(0, limit) };
}

function _formatValue(value) {
  if (value === null) return 'null';
  if (value === undefined) return 'not recorded';
  if (Array.isArray(value)) return value.length ? JSON.stringify(value) : '(none)';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/**
 * A plain-text report meant to be pasted into a bug report by a person
 * who is not looking at this code. Ordered by when each step ran, with
 * its elapsed time, so the reader can see where the chain broke without
 * knowing the chain in advance.
 *
 * No em dashes or en dashes anywhere: this is user-facing text, subject
 * to the same standing copy rule as everything else in this project
 * (src/copyAudit.test.js cannot see it, since it is composed at runtime,
 * so extractionDiagnostics.test.js checks the real output instead).
 *
 * @param {object} session
 * @returns {string}
 */
// Phase 430: the badge names before the rating rework, as today's. A function,
// not a top-level const: this file is also a page script, which may load twice
// (Phase 422).
function _edBadgeNow(value) {
  const before = { 'Possible Match': 'Good Match', 'Limited Data': 'Fair Match' };
  return (typeof value === 'string' && Object.prototype.hasOwnProperty.call(before, value)) ? before[value] : value;
}

function formatDiagnosticReport(session) {
  if (!session) return 'No diagnostic session recorded yet. Open a product page and reopen the extension, then try again.';

  const lines = [];
  lines.push('MEASURED EXTRACTION DIAGNOSTIC');
  lines.push(`page: ${session.url}`);
  lines.push(`adapter: ${session.adapterName || 'none registered for this host'}`);
  const totalMs = (session.finishedAt != null && session.startedAt != null)
    ? `${session.finishedAt - session.startedAt}ms`
    : 'did not finish';
  lines.push(`total extraction time: ${totalMs}`);
  lines.push('');
  lines.push('STEPS, in the order they ran:');

  if (!session.stages.length) {
    lines.push('  (no steps recorded, which itself means extraction never started)');
  }
  session.stages.forEach((stage, index) => {
    lines.push(`  ${index + 1}. ${stage.name}  (+${stage.atMs}ms)`);
    Object.keys(stage)
      .filter((key) => key !== 'name' && key !== 'atMs')
      .forEach((key) => {
        lines.push(`       ${key}: ${_formatValue(stage[key])}`);
      });
  });

  lines.push('');
  lines.push('WHAT THE USER ACTUALLY SAW:');
  if (!session.recommendation) {
    lines.push('  (not recorded, which means the popup never rendered a result for this page)');
  } else {
    Object.keys(session.recommendation).forEach((key) => {
      // Phase 430 (Dan's decision 1): a session saved before the rating rework
      // recorded the badge as it read then; it is shown in today's name
      // (src/badgeCopy.js BADGE_NAMES_BEFORE_430).
      const value = key === 'confidence' ? _edBadgeNow(session.recommendation[key]) : session.recommendation[key];
      lines.push(`  ${key}: ${_formatValue(value)}`);
    });
  }

  return lines.join('\n');
}

/**
 * Phase 39. Did this session bypass the cache, according to its own
 * recorded evidence rather than according to what anyone remembers
 * asking for? The content script writes this in its 'cache' stage
 * (content.js), which is the only place that knows what actually
 * reached buildProductPayload().
 *
 * @param {object} session
 * @returns {boolean}
 */
function sessionWasForcedFreshRead(session) {
  const stages = (session && Array.isArray(session.stages)) ? session.stages : [];
  return stages.some((stage) => stage && stage.name === 'cache' && stage.forcedFreshRead === true);
}

/**
 * Phase 39: which recorded session "copy the report" should hand over.
 *
 * Copying used to mean sessions[0], the newest, guarded by a timestamp
 * check that lived in the popup's own module scope. Both halves of that
 * were wrong, and together they are how a genuinely forced re-check
 * could be reported as "served from cache, no live extraction ran at
 * all":
 *
 *   1. An MV3 popup is destroyed when it closes, so the timestamp was
 *      back to 0 in every freshly opened popup and the guard, written
 *      as `lastForceFreshRequestedAt && ...`, short-circuited to
 *      nothing at all.
 *
 *   2. Even with the timestamp persisted the guard had the wrong shape.
 *      It only refused when the newest session was OLDER than the
 *      request. But every popup open fires an ordinary cache-honouring
 *      read, and after a forced read succeeds the cache it just
 *      repopulated is by definition fresh, so that read is a cache hit
 *      whose session is NEWER than the request. Nothing refused it, and
 *      it is the one that got copied.
 *
 * So this does not ask "is the newest session recent enough". It asks
 * for the session the person actually requested: the most recent read
 * that recorded itself as forced, at or after they asked for one. If
 * that read has not finished yet, refusing is still right - a report
 * that might describe a different read is worse than none.
 *
 * @param {object[]} sessions - newest first
 * @param {number} forcedRequestedAt - 0 when no forced read was asked for
 * @returns {{session:object|null, stillWaiting:boolean}}
 */
function selectSessionToReport(sessions, forcedRequestedAt) {
  const list = Array.isArray(sessions) ? sessions : [];
  if (!forcedRequestedAt) return { session: list[0] || null, stillWaiting: false };

  const forced = list.find((session) => session
    && session.startedAt >= forcedRequestedAt
    && sessionWasForcedFreshRead(session));
  if (forced) return { session: forced, stillWaiting: false };
  return { session: null, stillWaiting: true };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    MAX_DIAGNOSTIC_SESSIONS,
    DIAGNOSTICS_STORAGE_KEY,
    createDiagnosticSession,
    recordStage,
    recordStageSafely,
    finishSession,
    recordRecommendation,
    appendDiagnosticSession,
    formatDiagnosticReport,
    sessionWasForcedFreshRead,
    selectSessionToReport,
  };
}
