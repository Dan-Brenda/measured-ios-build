/**
 * Phase 508 (SU-2, Dan's brief docs/archive/PHASE_NEXT_SU2_WAIST_HIPS.md; SWIM_UNDERWEAR_PLAN.md, "How it ships"):
 * the feature flags, one source of truth. Every surface reads this file:
 *
 *   - the extension's popup (Chrome, Edge, Brave, Firefox) and Safari's extension, the same popup: popup.html loads it;
 *   - the app: ios/App/ShopDirectory.swift AppFlags reads the line below from this file inside the Safari extension it
 *     carries (ExtensionFiles, as it reads the extension's manifest), the very copy Safari's extension runs, and
 *     passes its Debug answer to the popup it runs in the Shop tab;
 *   - the site's calculator: release/calculator-build.js puts this file in bra-size-calculator.js.
 *
 * `swimUnderwear` is on from 1.1.0 (Phase 520, Fix C: the flip, so the one Mac run tests the app as it ships; it was
 * false until then, SU-13). src/featureFlags.test.js fails if any flag is on in a
 * release before 1.1.0 (the extension's manifest, the app's MARKETING_VERSION), and release/package.js refuses to
 * build such a package.
 *
 * The flags' line is JSON inside `Object.freeze(...)`, on one line, so the app can read it without running it.
 *
 * Developer-only ways on, which no release build has:
 *   - the extension, loaded unpacked from this folder: chrome.storage.local `measuredSwimUnderwear` set to exactly
 *     true (as `measuredDevMode`, Phase 245), read when the popup opens. release/package.js writes
 *     MEASURED_FLAG_DEV_SWITCHES false into every package (Chrome, Firefox, and the copy Safari's extension is staged
 *     from), so a store's build ignores the key;
 *   - the app's Debug builds: the launch argument `-swimUnderwear on` (ios/App/ShopDirectory.swift AppFlags, compiled
 *     out of a Release build), which the app also hands the popup it runs (the Shop tab's card, the UI tests' stand-in
 *     for Safari) as `__measuredShopSetup.flags`.
 *
 * Pure and Node-testable, with the guarded module.exports pattern.
 */

const MEASURED_FEATURE_FLAGS = Object.freeze({"swimUnderwear": true});

// The developer switches: true in this folder, false in every package (release/package.js measuredFlagsForPackage()).
const MEASURED_FLAG_DEV_SWITCHES = true;

// Each flag's developer key in chrome.storage.local.
const MEASURED_FLAG_DEV_KEYS = Object.freeze({ swimUnderwear: 'measuredSwimUnderwear' });

/** The app's Debug setup for the popup it runs (ios/shop/shop-bridge.js reads the same object), or null. */
function measuredFlagAppSetup() {
  const root = typeof globalThis !== 'undefined' ? globalThis : null;
  const setup = root && root.__measuredShopSetup;
  return setup && typeof setup === 'object' && setup.flags && typeof setup.flags === 'object' ? setup.flags : null;
}

/**
 * Whether a flag is on: in this file, or by a developer's switch where switches are allowed. Calls `done(on)` once,
 * at once where no storage needs reading.
 *
 * @param {string} name - a key of MEASURED_FEATURE_FLAGS
 * @param {{get: Function}|null} storage - chrome.storage.local, or null where there is none (the site)
 * @param {function(boolean)} done
 * @param {{switches?: boolean, appFlags?: object|null}} [options] - for tests: the switches and the app's setup
 */
function measuredFlagOn(name, storage, done, options) {
  const opts = options || {};
  if (!Object.prototype.hasOwnProperty.call(MEASURED_FEATURE_FLAGS, name)) { done(false); return; }
  const switches = Object.prototype.hasOwnProperty.call(opts, 'switches') ? opts.switches : MEASURED_FLAG_DEV_SWITCHES;
  const appFlags = Object.prototype.hasOwnProperty.call(opts, 'appFlags') ? opts.appFlags : measuredFlagAppSetup();
  // The app hands its Debug answer to the popup it runs, either way; a Release build (and every extension) hands nothing.
  // Phase 520: it comes first, so a Debug launch with the flag off is off in the card too, the file on since the flip.
  if (appFlags && typeof appFlags[name] === 'boolean') { done(appFlags[name]); return; }
  if (MEASURED_FEATURE_FLAGS[name] === true) { done(true); return; }
  const key = MEASURED_FLAG_DEV_KEYS[name];
  if (switches !== true || !key || !storage || typeof storage.get !== 'function') { done(false); return; }
  let called = false;
  const finish = (on) => { if (!called) { called = true; done(on); } };
  try {
    storage.get(key, (result) => finish(!!result && result[key] === true));
  } catch (err) {
    finish(false);
  }
}

/** The flags as the source file sets them, without any developer switch (the site, and the release checks). */
function measuredFlagInSource(name) {
  return MEASURED_FEATURE_FLAGS[name] === true;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MEASURED_FEATURE_FLAGS, MEASURED_FLAG_DEV_SWITCHES, MEASURED_FLAG_DEV_KEYS, measuredFlagOn, measuredFlagInSource, measuredFlagAppSetup };
}
