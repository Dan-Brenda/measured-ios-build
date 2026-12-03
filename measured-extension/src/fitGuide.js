/**
 * Phase 470 (Dan's answers, 2026-11-04; SHAPE_RESEARCH_FINDINGS.md sections 5 and 10): the words
 * of "How should it fit?", F1 to F16, approved word for word. One place for the card, Safari, the
 * Shop card and, through ios/App/GuideData.swift, the app. Its small marks are look (b) (src/guideArt.js).
 *
 * F16 names the report button beside the screen: Report a wrong size on a card with a size, Report
 * a problem on a card with none (Phase 404), and where neither is in view, the card's.
 */
const FIT_GUIDE_LINES = {
  // Stage 2 of Phase 523 (Dan, 2026-11-27, RULEBOOK 523.8): the bra guide's title names the bra, beside the swim and
  // underwear guides. It was "How should it fit?" (Phase 470).
  title: 'How should a bra fit?',
  intro: 'These signs show how this bra is working on you.',
  firstStep: 'Fasten it on the loosest hook, lean forward and settle into the cups, then check.',

  itMeans: 'It often means',
  tryThis: 'Try',
  wirePoke: 'A wire poking through? Stop wearing that bra.',
  doctor: "A bra can rub or pinch, and a better fit may help. Pain that's new or won't go away, a lump, swelling, or a change in the skin or nipple isn't a fit question. Please see a doctor.",
};

const FIT_GUIDE_SIGNS = [
  { id: 'F4', see: 'The band rides up in the back', means: 'The band is too loose, or it has stretched.', tryThis: 'A tighter hook, then one band smaller. If the cups already fit, go up one cup letter too, which keeps the same cup room.' },
  { id: 'F5', see: 'The cups gape at the top or side', means: "The cup is too big, the straps are loose, or the shape isn't right for you.", tryThis: "Tighten the straps. Still a gap? Try one cup smaller. If that spills, it's the shape: try a plunge, demi or balconette." },
  { id: 'F6', see: 'You spill over the top or sides', means: 'The cup is usually too small.', tryThis: "One cup bigger. If it's only at the sides, side support can help too." },
  { id: 'F7', see: 'The wire sits on breast tissue', means: "The cup may be too small, or the wire's shape may not match yours.", tryThis: 'One cup bigger. Still on tissue? Try another style or wire shape.' },
  { id: 'F8', see: 'The wire pokes under your arm', means: 'The cup may be small, or the wire sits too tall for you.', tryThis: 'Check the cup first, then try a style with lower sides or no wire.' },
  { id: 'F9', see: "The center doesn't touch your chest", means: 'The cups are most often too small. Sometimes the center is too tall or wide for you.', tryThis: 'One cup bigger. If everything fits in the cup and it still stands off, try a plunge or a lower center.' },
  { id: 'F10', see: 'The straps dig in', means: "The straps are too tight, or they're carrying weight the band should hold.", tryThis: 'Loosen them. If the bra then sags, the band may be too big. Wider straps can help too.' },
  { id: 'F11', see: 'The straps slip', means: 'Straps stretch, and some sit too wide for your shoulders.', tryThis: "Tighten them. Still slipping? Try closer-set straps or a racerback, and check that the band isn't too big." },
  { id: 'F12', see: 'The cups wrinkle', means: 'The cup may be too big, or its shape may not match yours.', tryThis: 'One cup smaller. If the wrinkles stay, try a different cup shape.' },
  { id: 'F13', see: 'The band feels tight or leaves deep marks', means: 'The band is too small, or tight cups are pulling on it.', tryThis: 'A looser hook, then one band bigger. If the cups already fit, go down one cup letter too, which keeps the same cup room.' },
];

/**
 * F16, as it reads where the screen was opened.
 *
 * @param {'size'|'noSize'|'none'} beside - a card with a size, a card with no size, or neither in view
 * @returns {{before:string, button:string, after:string}} the button's name apart, so it can be a link
 */
function fitGuideLastLine(beside) {
  if (beside === 'noSize') return { before: 'Still not right? Tell us with ', button: 'Report a problem', after: '.' };
  if (beside === 'size') return { before: 'Still not right? Tell us with ', button: 'Report a wrong size', after: '.' };
  return { before: 'Still not right? Tell us with ', button: 'Report a wrong size', after: " on that bra's card." };
}

/**
 * Phase 523, Stage 2 (Dan, 2026-11-27, RULEBOOK 523.8 and 523.9): "How should swim fit?" and "How should underwear fit?",
 * approved as drafted (PHASE523_UX7_TESTFLIGHT_FIXES_FINDINGS.md section 6), with Dan's one change: the underwear sign
 * "Skin bulges over the waistband or at the legs." reads "The waistband or leg openings press in." Drafted only from
 * brands' own published fit advice (Anne Cole, Knix, Bravissimo, Leonisa, TomboyX; the findings cite each page). Laid out
 * as the bra guide is: a title, a line under it, a first step, signs (what she sees, "It often means", "Try") and the
 * last lines. No doctor's line in either (Dan). No small marks: none was drawn or approved for them. `sheetLine` is the
 * guide's row on the Fit guides sheet. Shown in the app with the swimUnderwear flag on.
 */
const GARMENT_FIT_GUIDES = {
  swim: {
    title: 'How should swim fit?',
    sheetLine: 'Straps, top and bottoms, checked as you move',
    intro: 'These signs show how this swimsuit is working on you.',
    firstStep: 'Put it on, bend forward and lift your arms, then check.',
    signs: [
      { id: 'S1', see: 'The straps dig in or leave marks.', means: "They're too tight, or the suit is too small.", tryThis: 'Loosen them. Still digging? One size up.' },
      { id: 'S2', see: 'The straps keep slipping.', means: "They're loose, or they've stretched.", tryThis: 'Tighten them. Still slipping? One size down.' },
      { id: 'S3', see: 'A halter pulls on your neck.', means: 'Its straps are too tight.', tryThis: 'Loosen it. Still pulling? One size up, or wider straps.' },
      { id: 'S4', see: 'You spill out of the top.', means: 'The top is too small for you.', tryThis: 'One size up, or a style with more coverage.' },
      { id: 'S5', see: 'The top gapes or bunches.', means: "It's too loose, and it loosens more when wet.", tryThis: 'One size down.' },
      { id: 'S6', see: 'The bottoms ride up or cut in.', means: "They're too small.", tryThis: 'One size up, or a fuller cut.' },
      { id: 'S7', see: 'The bottoms sag at the seat.', means: "They're too loose.", tryThis: 'One size down.' },
      { id: 'S8', see: 'Your top and bottom need different sizes.', means: null, tryThis: 'A two-piece or a tankini, each part in its own size.' },
    ],
    closing: "You keep adjusting it? It doesn't fit yet: check the signs above.",
    lastLine: "Still not right? Tell us with Report a wrong size on that swimsuit's card.",
  },
  underwear: {
    title: 'How should underwear fit?',
    sheetLine: 'Waistband, legs and seat, checked as you wear them',
    intro: 'These signs show how this pair is working on you.',
    firstStep: 'Slip a finger under the waistband. It should go in easily and lie flat.',
    signs: [
      { id: 'U1', see: 'The waistband digs in or leaves marks.', means: "It's too small.", tryThis: 'One size up.' },
      { id: 'U2', see: 'The waistband or leg openings press in.', means: "It's too small.", tryThis: 'One size up.' },
      { id: 'U3', see: 'The legs cut into your thighs.', means: "They're too tight.", tryThis: 'One size up.' },
      { id: 'U4', see: 'It rides up or bunches in the back.', means: "It's too loose, or too tight across the seat.", tryThis: 'The next size, or another cut.' },
      { id: 'U5', see: 'Extra fabric, or it shows under your clothes.', means: "It's too big.", tryThis: 'One size down.' },
      { id: 'U6', see: 'The crotch sags or pinches.', means: "Sagging, it's too big. Pinching, it's too small.", tryThis: 'One size down if it sags, up if it pinches.' },
    ],
    closing: 'Still uncomfortable after a few hours? Try another size or cut.',
    lastLine: "Still not right? Tell us with Report a wrong size on that pair's card.",
  },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FIT_GUIDE_LINES, FIT_GUIDE_SIGNS, fitGuideLastLine, GARMENT_FIT_GUIDES };
}
