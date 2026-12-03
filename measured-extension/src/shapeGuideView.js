/**
 * Phase 470 (Dan's OK on the mockup, 2026-11-04): the Breast shape guide on the card, in place with Back,
 * from "Why" and from Edit measurements, in Chrome, Firefox and Safari's extension (not the app's Shop
 * card: the app's own screen is in My sizes). The words and the choice are src/shapeGuide.js's. Nothing on
 * the card changes: the card stays underneath, as under the Saved list, and nothing it draws reads this.
 *
 * Dan's addendum, 2026-11-05: once she has chosen, the links name her shape and open her card, her shape tops the
 * list, and choosing confirms itself. The Shop card gets the "Why" line only then. Honest impact only: none of this
 * touches a size, a rating or stock, and it names no match with the listing.
 */

const shapeView = { from: null, chosen: null, open: null, inShop: false, justChose: false };

function shapeEl(id) { return document.getElementById(id); }

function shapeText(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  return el;
}

function shapeDrawList() {
  const list = shapeEl('shapeList');
  list.textContent = '';
  const first = SHAPE_GUIDE_SHAPES.filter((shape) => shape.id === shapeView.chosen);
  [...first, ...SHAPE_GUIDE_SHAPES.filter((shape) => shape.id !== shapeView.chosen)].forEach((shape) => {
    const chosen = shapeView.chosen === shape.id;
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'shapeRow';
    row.dataset.shape = shape.id;
    row.setAttribute('aria-label', shapeRowLabel(shape, chosen));
    const art = guideArtElement(document, SHAPE_ICONS[shape.id], shape.alt, 'shapeIcon');
    art.setAttribute('aria-hidden', 'true');
    art.removeAttribute('role');
    row.appendChild(art);
    const words = document.createElement('span');
    words.className = 'shapeRowWords';
    words.appendChild(shapeText('span', 'shapeRowName', shape.name));
    words.appendChild(shapeText('span', 'shapeRowDesc', shape.desc));
    if (chosen) words.appendChild(shapeText('span', 'shapeChosen', SHAPE_GUIDE_LINES.chosen));
    row.appendChild(words);
    row.appendChild(shapeText('span', 'chevron', '›'));
    row.addEventListener('click', () => shapeOpenCard(shape.id));
    list.appendChild(row);
  });
  const none = document.createElement('button');
  none.type = 'button';
  none.className = 'shapeRow shapeNotSure';
  none.id = 'shapeListNotSure';
  none.textContent = SHAPE_GUIDE_LINES.notSure;
  none.addEventListener('click', () => shapeChooseAndDraw(null));
  list.appendChild(none);
}

function shapeDrawCard() {
  const card = shapeEl('shapeCard');
  card.textContent = '';
  const shape = SHAPE_GUIDE_SHAPES.find((s) => s.id === shapeView.open);
  if (!shape) return;
  card.appendChild(guideArtElement(document, SHAPE_ICONS[shape.id], shape.alt, 'shapeIcon big'));
  card.appendChild(shapeText('h3', 'shapeCardName', shape.name));
  card.appendChild(shapeText('p', 'fitLine', shape.desc));
  if (shape.tip) card.appendChild(shapeText('p', 'shapeTip', shape.tip));
  card.appendChild(shapeText('h4', 'shapeListHeading', SHAPE_GUIDE_LINES.suit));
  shape.styleGroups.forEach((group) => {
    const names = document.createElement('div');
    names.className = 'styleCards';
    group.styles.forEach((style) => names.appendChild(shapeText('div', 'styleCard', style)));
    card.appendChild(names);
    if (group.reason) card.appendChild(shapeText('p', 'styleWhy', group.reason));
  });
  const soft = document.createElement('div');
  soft.className = 'softBox';
  soft.appendChild(shapeText('h4', 'shapeListHeading', SHAPE_GUIDE_LINES.harder));
  soft.appendChild(shapeText('p', '', shape.harder));
  card.appendChild(soft);
  card.appendChild(shapeText('p', 'fitNote', SHAPE_GUIDE_LINES.closing));
  if (shapeView.chosen === shape.id) {
    const marked = shapeText('p', `shapeChosen shapeChosenBig${shapeView.justChose ? ' shapeJustChosen' : ''}`, SHAPE_GUIDE_LINES.chosen);
    marked.tabIndex = -1;
    card.appendChild(marked);
    if (shapeView.justChose) {
      // Filled a moment after it is added, so a screen reader announces it, once.
      const saved = shapeText('p', 'shapeSavedLine', '');
      saved.id = 'shapeSavedLine';
      saved.setAttribute('role', 'status');
      card.appendChild(saved);
      setTimeout(() => { saved.textContent = shapeView.inShop ? SHAPE_GUIDE_LINES.savedApp : SHAPE_GUIDE_LINES.savedCard; }, 40);
    }
    const clear = shapeText('button', 'shapeClearButton', SHAPE_GUIDE_LINES.notSure);
    clear.type = 'button';
    clear.id = 'shapeCardNotSure';
    clear.addEventListener('click', () => shapeChooseAndDraw(null));
    card.appendChild(clear);
  } else {
    const choose = shapeText('button', 'shapeChooseButton', SHAPE_GUIDE_LINES.choose);
    choose.type = 'button';
    choose.id = 'shapeChoose';
    choose.setAttribute('aria-label', shapeChooseLabel(shape));
    choose.addEventListener('click', () => shapeChooseAndDraw(shape.id));
    card.appendChild(choose);
  }
}

function shapeDraw() {
  const onCard = !!shapeView.open;
  shapeEl('shapeListPart').hidden = onCard;
  shapeEl('shapeCard').hidden = !onCard;
  if (onCard) shapeDrawCard();
  else shapeDrawList();
}

async function shapeChooseAndDraw(id) {
  const done = await shapeChoose(chrome.storage.local, chrome.runtime, id);
  if (done) shapeView.chosen = id;
  shapeView.justChose = done && id !== null;
  shapeDraw();
  shapeDrawLinks();
  if (shapeView.justChose) {
    const marked = shapeEl('shapeCard').querySelector('.shapeChosenBig');
    if (marked) marked.focus();
  }
  shapeView.justChose = false;
}

function shapeLinkWords(link, words) {
  if (link) link.firstChild.nodeValue = `${words} `;
}

/** The links, for the shape chosen or none. */
function shapeDrawLinks() {
  const shape = SHAPE_GUIDE_SHAPES.find((s) => s.id === shapeView.chosen);
  const why = shapeEl('shapeGuideWhyLink');
  shapeLinkWords(why, shape ? shapeReminderLine(shape) : SHAPE_GUIDE_LINES.title);
  shapeLinkWords(shapeEl('shapeGuideFormLink'), shape ? shapeYourLine(shape) : SHAPE_GUIDE_LINES.title);
}

/** Reads her shape again and redraws the links. The card never waits for this. */
async function shapeGuideRefresh() {
  shapeView.chosen = await shapeRead(chrome.storage.local, chrome.runtime);
  shapeDrawLinks();
}

function shapeOpenCard(id) {
  shapeView.open = id;
  shapeDraw();
  shapeEl('shapeBackButton').focus();
}

async function shapeGuideOpen(from) {
  shapeView.from = from;
  shapeView.open = null;
  document.body.classList.add('showingShape');
  shapeEl('shapeView').hidden = false;
  shapeEl('shapeHeadingText').textContent = SHAPE_GUIDE_LINES.title;
  shapeEl('shapeTop').textContent = SHAPE_GUIDE_LINES.top;
  shapeEl('shapeUnder').textContent = SHAPE_GUIDE_LINES.under;
  shapeEl('shapeExit').textContent = SHAPE_GUIDE_LINES.exit;
  shapeView.chosen = await shapeRead(chrome.storage.local, chrome.runtime);
  // With a choice, her card. Back goes to the list, where she can change it.
  shapeView.open = shapeView.chosen;
  shapeDraw();
  shapeDrawLinks();
  shapeEl('shapeBackButton').focus();
}

function shapeBack() {
  if (shapeView.open) {
    const was = shapeView.open;
    shapeView.open = null;
    shapeDraw();
    const row = shapeEl('shapeList').querySelector(`[data-shape="${was}"]`);
    if (row) row.focus();
    return;
  }
  document.body.classList.remove('showingShape');
  shapeEl('shapeView').hidden = true;
  if (shapeView.from && !shapeView.from.hidden) shapeView.from.focus();
}

/**
 * @param {boolean} offered - false in the app's Shop card, which has no form. Its "Why" keeps the guide's link, plain
 *   until she chooses and her shape after, as everywhere else (Dan, ANSWERS_470_WORDS).
 */
function shapeGuideStart(offered) {
  shapeView.inShop = !offered;
  if (!offered) {
    const form = shapeEl('shapeGuideFormLink');
    if (form) form.remove();
  }
  ['shapeGuideWhyLink', 'shapeGuideFormLink'].map(shapeEl).filter(Boolean).forEach((link) => link.addEventListener('click', () => shapeGuideOpen(link)));
  const back = shapeEl('shapeBackButton');
  if (back) back.addEventListener('click', shapeBack);
  shapeGuideRefresh();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { shapeGuideStart, shapeGuideOpen, shapeGuideRefresh, shapeDrawLinks, shapeBack };
}
