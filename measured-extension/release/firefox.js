/**
 * Phase 399: the Firefox manifest, generated from manifest.json at package time.
 *
 *   node release/package.js --target firefox   -> dist/measured-size-firefox-<version>.zip
 *
 * One build for Firefox on computers and Firefox for Android (Dan's decision,
 * 2026-10-08). The extension's files are the Chrome package's, unchanged; only
 * the manifest differs, and only in these ways:
 *
 *   - `browser_specific_settings` is added: the add-on ID Dan chose, the
 *     oldest Firefox and Firefox for Android it installs on, and the data
 *     collection declaration Mozilla asks every new add-on for: nothing is
 *     collected (PHASE399_FIREFOX_DESKTOP_AND_ANDROID_FINDINGS.md has the
 *     audit behind "none").
 *   - `minimum_chrome_version` is left out: it is Chrome's key, and Firefox's
 *     own minimum is in browser_specific_settings.
 *
 * No background: Firefox's needs none (the popup injects the page reader on
 * her click; the declared content scripts load on their own). Phase 420 gave
 * the Chrome manifest one, src/cardOpener.js, which opens the card when the
 * size pill is tapped in Safari; Firefox's pill keeps its own sheet (Phase
 * 416), so the background is left out here with the Chrome-only key.
 *
 * Everything else, the name, description, permissions, content scripts,
 * icons, popup and web-accessible list, is copied as it is, in the same order,
 * so the Firefox manifest is the Chrome one plus one key and minus two.
 *
 * Phase 521 (Fix E, the 1.1.0 audit's F8.4, the coordinator's decision under
 * Dan's go-ahead of 2026-11-24): and one web-accessible entry added, popup.html
 * for www.target.com. Only Firefox for Android's size-pill sheet frames the card
 * (src/sizePill.js, sizePillOpensCardBy()), so only this package lists it; the
 * Chrome and Safari packages no longer let a target.com page frame the card.
 */

// Dan's decision (the Phase 399 brief): an email-style ID on the product's own domain.
const FIREFOX_ADDON_ID = 'extension@measuredsize.com';

// The oldest versions it installs on. The findings give the reasons in full:
// the declared Target listener runs in the page's own world ("world": "MAIN"
// in a manifest content script), which Firefox has run since 128; the data
// collection declaration is read from 140 on computers and from 142 on
// Android, and Mozilla's linter warns below those. 140 is also the current
// Extended Support Release.
const FIREFOX_MIN_DESKTOP = '140.0';
const FIREFOX_MIN_ANDROID = '142.0';

// Mozilla's data collection permissions: "none" says the add-on collects and
// transmits nothing.
const DATA_COLLECTION = { required: ['none'] };

// Keys left out of the Firefox manifest: Chrome's own minimum, and (Phase 420)
// the background that opens the card for Safari's size pill.
const CHROME_ONLY_KEYS = ['minimum_chrome_version', 'background'];

// Phase 521 (F8.4): web-accessible to Firefox's package alone, for the size pill's sheet on Target.
const FIREFOX_WEB_ACCESSIBLE = Object.freeze([{ resources: ['popup.html'], matches: ['https://www.target.com/*'] }]);

/**
 * The Firefox manifest for a Chrome manifest: a new object, the input untouched.
 * browser_specific_settings goes after the description, where a reader of the
 * manifest looks for what the add-on is.
 */
function firefoxManifest(manifest) {
  const out = {};
  for (const [key, value] of Object.entries(manifest)) {
    if (CHROME_ONLY_KEYS.includes(key)) continue;
    out[key] = JSON.parse(JSON.stringify(value));
    if (key === 'description') out.browser_specific_settings = browserSpecificSettings();
  }
  if (!out.browser_specific_settings) out.browser_specific_settings = browserSpecificSettings();
  out.web_accessible_resources = [...(out.web_accessible_resources || []), ...JSON.parse(JSON.stringify(FIREFOX_WEB_ACCESSIBLE))];
  return out;
}

function browserSpecificSettings() {
  return {
    gecko: {
      id: FIREFOX_ADDON_ID,
      strict_min_version: FIREFOX_MIN_DESKTOP,
      data_collection_permissions: JSON.parse(JSON.stringify(DATA_COLLECTION)),
    },
    gecko_android: {
      strict_min_version: FIREFOX_MIN_ANDROID,
    },
  };
}

/** The manifest as it goes into the Firefox zip: two-space JSON, one newline at the end. */
function serialiseFirefoxManifest(manifest) {
  return `${JSON.stringify(firefoxManifest(manifest), null, 2)}\n`;
}

module.exports = {
  FIREFOX_ADDON_ID, FIREFOX_MIN_DESKTOP, FIREFOX_MIN_ANDROID, DATA_COLLECTION, CHROME_ONLY_KEYS, FIREFOX_WEB_ACCESSIBLE,
  firefoxManifest, serialiseFirefoxManifest,
};
