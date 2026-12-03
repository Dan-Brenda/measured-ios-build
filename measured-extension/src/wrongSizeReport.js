/**
 * Measured — "Report a wrong size" (Phase 384, the Chrome Web Store launch).
 *
 * The first real fit feedback the project gets. Clicking it opens the
 * shopper's own email program with a message to Measured already written:
 * the listing's address and the size the card showed. Her measurements go in
 * only if she ticks the box beside the link. Measured itself sends nothing:
 * the email is hers to read, change or discard, and only her own mail program
 * can send it.
 *
 * The address is trimmed to what names the listing (its origin, path and a few
 * parameters that pick a product, colour or size), so tracking parameters and
 * anything else a retailer puts in its links stay out of the email.
 *
 * MEASURED_SUPPORT_EMAIL is Measured Size's public support address, Dan's
 * choice: measuredsupport@gmail.com from 2026-09-30, support@measuredsize.com
 * (which forwards to it) from 1.0.1 (Phase 388). It is also in
 * PRIVACY_POLICY.md and the public site, and the personal-data check allows it
 * by name (benchmark/check-personal-data.js).
 * `node release/check-package.js` would report a placeholder here (an
 * `.invalid` address) as a launch blocker.
 */
const MEASURED_SUPPORT_EMAIL = 'support@measuredsize.com';

// Query parameters that pick the product, colour or size on the stores
// Measured reads (Shopify's variant, Target's preselect, and the common
// colour, size and product-id names). Everything else is dropped.
const _wsrKeptParams = /^(variant|preselect|colou?r|size|sku|skuid|pid|id|itemid|productid|style|selectedsize|selectedcolor)$/i;

/**
 * @param {string} url
 * @returns {string} the listing's address with only product-picking parameters
 */
function listingAddressForReport(url) {
  let u;
  try { u = new URL(url); } catch (err) { return ''; }
  if (!/^https?:$/.test(u.protocol)) return '';
  const kept = new URLSearchParams();
  u.searchParams.forEach((value, key) => { if (_wsrKeptParams.test(key)) kept.append(key, value); });
  const query = kept.toString();
  return `${u.origin}${u.pathname}${query ? `?${query}` : ''}`;
}

function _wsrNumber(n) {
  return String(Math.round(Number(n) * 100) / 100);
}

/**
 * Her measurements as she entered them: in centimetres where she typed
 * centimetres (the values she typed), else in inches. The 1.1.0 audit (F7.6,
 * RULEBOOK 512.5): on a swim or underwear answer (`withWaistHips`, the flag on
 * only), her waist and hips too, where saved.
 *
 * @param {{underbust:number, bust:number, unit?:string, underbustCm?:number, bustCm?:number, waist?:number, hips?:number, waistCm?:number, hipsCm?:number}} m
 * @param {boolean} [withWaistHips]
 * @returns {string}
 */
function measurementsForReport(m, withWaistHips) {
  if (!m) return '';
  const cm = m.unit === 'cm' && Number.isFinite(m.underbustCm) && Number.isFinite(m.bustCm);
  const parts = cm ? [`underbust ${_wsrNumber(m.underbustCm)} cm`, `bust ${_wsrNumber(m.bustCm)} cm`]
    : [`underbust ${_wsrNumber(m.underbust)}"`, `bust ${_wsrNumber(m.bust)}"`];
  if (withWaistHips === true) {
    ['waist', 'hips'].forEach((key) => {
      if (cm && Number.isFinite(m[`${key}Cm`])) parts.push(`${key} ${_wsrNumber(m[`${key}Cm`])} cm`);
      else if (Number.isFinite(m[key])) parts.push(`${key} ${_wsrNumber(m[key])}"`);
    });
  }
  return parts.join(', ');
}

/**
 * @param {{
 *   url: string,                  // the listing's address
 *   sizeShown?: string|null,      // the card's headline, as shown
 *   browser?: string|null,        // Phase 408: the browser's name (src/browserCompat.js measuredBrowserName())
 *   badge?: string|null,          // the card's rating badge, as shown
 *   stock?: string|null,          // the card's stock line, as shown
 *   baseSize?: string|null,       // her base size, for a page with no listing size
 *   includeMeasurements?: boolean,
 *   measurements?: object|null,
 *   version?: string,
 *   to?: string,
 * }} report
 * @returns {{to:string, subject:string, body:string, mailto:string}}
 */
function buildWrongSizeReport(report) {
  const r = report || {};
  const to = r.to || MEASURED_SUPPORT_EMAIL;
  const address = listingAddressForReport(r.url || '');
  let host = '';
  try { host = new URL(address).hostname.replace(/^www\./, ''); } catch (err) { host = ''; }
  const size = (r.sizeShown || '').trim();
  const subject = size ? `Wrong size: ${size}${host ? ` on ${host}` : ''}` : `Measured Size on ${host || 'a listing'}`;
  const details = [r.badge, r.stock].map((s) => (s || '').trim()).filter(Boolean);
  const lines = [
    'Measured Size showed the wrong size on this listing.',
    '',
    `Listing: ${address || '(not a web page)'}`,
    size ? `Size shown: ${size}${details.length ? ` (${details.join(', ')})` : ''}` : `Size shown: none for this listing${r.baseSize ? ` (my base size: ${r.baseSize})` : ''}`,
    // Phase 408 (Dan's decision 3 at the Phase 404 merge): the browser too, as
    // "Report a problem" names it, so a size wrong only in one browser is told apart.
    `Browser: ${(r.browser || '').trim() || '(not known)'}`,
  ];
  if (r.includeMeasurements && r.measurements) lines.push(`My measurements: ${measurementsForReport(r.measurements, r.withWaistHips === true)}`);
  lines.push('', 'What happened (for example, the size you wear in this bra, and how it fits):', '', '', `Measured Size ${r.version || ''}`.trim());
  const body = lines.join('\n');
  const mailto = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { to, subject, body, mailto };
}

/**
 * Phase 404 (Dan's decision, 2026-10-09): "Report a problem", on a card that
 * gives no size. The same flow and the same consent as "Report a wrong size":
 * the listing's address trimmed the same way, her measurements only if she
 * ticks the box, nothing sent until she sends it. It names the browser, so a
 * problem in Firefox for Android or Safari is told from one in Chrome, and the
 * note the card showed, so the email says what she saw. No size and no base
 * size: the card gave none for this listing.
 *
 * @param {{
 *   url: string,                  // the listing's address
 *   browser?: string|null,        // the browser's name (src/browserCompat.js measuredBrowserName())
 *   cardNote?: string|null,       // the card's note, as shown
 *   includeMeasurements?: boolean,
 *   measurements?: object|null,
 *   version?: string,
 *   to?: string,
 * }} report
 * @returns {{to:string, subject:string, body:string, mailto:string}}
 */
function buildProblemReport(report) {
  const r = report || {};
  const to = r.to || MEASURED_SUPPORT_EMAIL;
  const address = listingAddressForReport(r.url || '');
  let host = '';
  try { host = new URL(address).hostname.replace(/^www\./, ''); } catch (err) { host = ''; }
  const subject = `Problem with Measured Size${host ? ` on ${host}` : ''}`;
  const lines = [
    'Measured Size had a problem on this listing.',
    '',
    `Listing: ${address || '(not a web page)'}`,
    `Browser: ${(r.browser || '').trim() || '(not known)'}`,
  ];
  const note = (r.cardNote || '').trim();
  if (note) lines.push(`Measured Size said: ${note}`);
  if (r.includeMeasurements && r.measurements) lines.push(`My measurements: ${measurementsForReport(r.measurements, r.withWaistHips === true)}`);
  lines.push('', 'What happened (for example, what you expected to see):', '', '', `Measured Size ${r.version || ''}`.trim());
  const body = lines.join('\n');
  const mailto = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { to, subject, body, mailto };
}

/**
 * Phase 470 (Dan's answers, 2026-11-04): "Bought it? Tell us how it fit.", from a saved bra. The same
 * flow and the same consent as "Report a wrong size": the listing's address trimmed the same way, her
 * measurements only if she ticks the box, nothing sent until she sends it. It adds the bra's name, its
 * store and the date saved, as he named them. A bra that fit isn't a wrong size, so the subject and the
 * first line say how it fit. Word for word as approved. Nothing is stored.
 *
 * @param {{
 *   entry: {address:string, store?:string, size?:string, badge?:string},
 *   title: string,                // src/savedBras.js savedTitle()
 *   savedOn: string,              // src/savedBras.js savedDayWords(): "Nov 4"
 *   browser?: string|null,
 *   includeMeasurements?: boolean,
 *   measurements?: object|null,
 *   version?: string,
 *   to?: string,
 * }} report
 * @returns {{to:string, subject:string, body:string, mailto:string}}
 */
function buildHowItFitReport(report) {
  const r = report || {};
  const entry = r.entry || {};
  const to = r.to || MEASURED_SUPPORT_EMAIL;
  const address = listingAddressForReport(entry.address || '');
  let host = '';
  try { host = new URL(address).hostname.replace(/^www\./, ''); } catch (err) { host = ''; }
  const size = String(entry.size || '').trim();
  const badge = String(entry.badge || '').trim();
  const subject = `How it fit: ${size}${host ? ` on ${host}` : ''}`;
  // The 1.1.0 audit's words (N7, Dan 2026-11-23): a saved swim or underwear item (its `kind`) says "something" and "Item";
  // a bra's, as before. Its report adds her waist and hips where she ticks the box (N22, 512.5).
  const item = !!entry.kind;
  const lines = [
    item ? "I bought something I saved in Measured Size. Here's how it fit." : "I bought a bra I saved in Measured Size. Here's how it fit.",
    '',
    `${item ? 'Item' : 'Bra'}: ${String(r.title || '').trim()}`,
    `Store: ${String(entry.store || '').trim()}`,
    `Listing: ${address || '(not a web page)'}`,
    `Size shown: ${size}${badge ? ` (${badge})` : ''}`,
    `Saved: ${String(r.savedOn || '').trim()}`,
    `Browser: ${(r.browser || '').trim() || '(not known)'}`,
  ];
  if (r.includeMeasurements && r.measurements) lines.push(`My measurements: ${measurementsForReport(r.measurements, item)}`);
  lines.push('', 'How it fit (for example, the size you bought and how the band and cups feel):', '', '', `Measured Size ${r.version || ''}`.trim());
  const body = lines.join('\n');
  const mailto = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { to, subject, body, mailto };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MEASURED_SUPPORT_EMAIL, listingAddressForReport, measurementsForReport, buildWrongSizeReport, buildProblemReport, buildHowItFitReport };
}
