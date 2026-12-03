/**
 * Phase 470 (Dan's answers, 2026-11-04): "How should it fit?" on the card. It opens in place from
 * "Why" and from Edit measurements, with Back, the same in Chrome, Firefox, Safari and the Shop card.
 * The words are src/fitGuide.js's. It reads nothing and stores nothing, and nothing on the card
 * changes: the card stays underneath, as the Saved list leaves it (a class on the body, not the
 * sections' `hidden`, so the Shop tab's size bar reads the same card).
 *
 * F16 names the report button beside the screen, and where there is one, its name is a link that goes
 * back and opens that row. Each row has a small mark, look (b), Dan's choice (src/guideArt.js): no body or bra drawing.
 *
 * Dan, 2026-11-05 (in the app, the guides can't be hidden): the app's Shop card also shows a row of its own, above
 * More (fitGuideShowCardRow); the extension's card keeps only the link inside "Why".
 */

const fitView = { from: null, drawn: false };

function fitEl(id) { return document.getElementById(id); }

/** What is behind the screen: a card with a size, a card with none, or neither (the form). */
function fitGuideBeside() {
  if (fitEl('resultView').hidden) return 'none';
  return fitEl('productMatch').hidden ? 'noSize' : 'size';
}

function fitText(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  return el;
}

function fitGuideSignRow(sign) {
  const row = document.createElement('div');
  row.className = 'fitSign';
  row.dataset.sign = sign.id;
  row.appendChild(fitMarkElement(document, sign.id));
  const words = document.createElement('div');
  words.className = 'fitSignWords';
  words.appendChild(fitText('h3', '', sign.see));
  [[FIT_GUIDE_LINES.itMeans, sign.means], [FIT_GUIDE_LINES.tryThis, sign.tryThis]].forEach(([label, said]) => {
    const line = document.createElement('p');
    line.appendChild(fitText('span', 'fitLabel', `${label}: `));
    line.appendChild(document.createTextNode(said));
    words.appendChild(line);
  });
  row.appendChild(words);
  return row;
}

function fitGuideDrawOnce() {
  if (fitView.drawn) return;
  fitView.drawn = true;
  fitEl('fitHeadingText').textContent = FIT_GUIDE_LINES.title;
  fitEl('fitIntro').textContent = FIT_GUIDE_LINES.intro;
  fitEl('fitFirstStep').textContent = FIT_GUIDE_LINES.firstStep;
  fitEl('fitWirePoke').textContent = FIT_GUIDE_LINES.wirePoke;
  fitEl('fitDoctor').textContent = FIT_GUIDE_LINES.doctor;
  FIT_GUIDE_SIGNS.forEach((sign) => fitEl('fitSigns').appendChild(fitGuideSignRow(sign)));
}

function fitGuideDrawLastLine(beside) {
  const holder = fitEl('fitLastLine');
  const words = fitGuideLastLine(beside);
  holder.textContent = '';
  holder.appendChild(document.createTextNode(words.before));
  if (beside === 'none') {
    holder.appendChild(document.createTextNode(words.button));
  } else {
    const link = fitText('button', 'linkButton', words.button);
    link.type = 'button';
    link.id = 'fitReportLink';
    link.addEventListener('click', () => fitGuideGoToReport(beside));
    holder.appendChild(link);
  }
  holder.appendChild(document.createTextNode(words.after));
}

function fitGuideOpen(from) {
  fitGuideDrawOnce();
  fitView.from = from;
  fitGuideDrawLastLine(fitGuideBeside());
  document.body.classList.add('showingFit');
  fitEl('fitView').hidden = false;
  fitEl('fitBackButton').focus();
}

function fitGuideClose() {
  document.body.classList.remove('showingFit');
  fitEl('fitView').hidden = true;
  if (fitView.from && !fitView.from.hidden) fitView.from.focus();
}

/** Back to the card, with the report row named in F16 open. */
function fitGuideGoToReport(beside) {
  fitView.from = null;
  fitGuideClose();
  const row = beside === 'noSize' ? fitEl('reportProblemDetails') : fitEl('reportWrongSizeDetails');
  if (beside !== 'noSize') fitEl('moreDetails').open = true;
  row.open = true;
  const summary = row.querySelector('summary');
  if (summary) {
    summary.focus();
    summary.scrollIntoView({ block: 'nearest' });
  }
}

function fitGuideStart() {
  ['fitGuideWhyLink', 'fitGuideFormLink', 'fitGuideCardRow'].forEach((id) => {
    const link = fitEl(id);
    if (link) link.addEventListener('click', () => fitGuideOpen(link));
  });
  const back = fitEl('fitBackButton');
  if (back) back.addEventListener('click', fitGuideClose);
}

/** The app's Shop card only (popup.js). */
function fitGuideShowCardRow() {
  const row = fitEl('fitGuideCardRow');
  if (row) row.hidden = false;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { fitGuideStart, fitGuideShowCardRow, fitGuideOpen, fitGuideClose, fitGuideBeside };
}
