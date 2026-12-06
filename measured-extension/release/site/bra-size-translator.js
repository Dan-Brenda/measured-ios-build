/* Measured Size's bra size translator (Phase 475). Built by release/site.js from the repository: the published brand list, the letters a US or UK size is read in, then release/translator/fromSize.js and release/translator/page.js, comments out. Not edited by hand. */
const MEASURED_TRANSLATOR_BRANDS = {"list":[{"id":"victorias_secret","name":"Victoria's Secret","aliases":["VS","PINK by Victoria's Secret"]},{"id":"auden_target","name":"Auden (Target)","aliases":["Auden","Target Auden"]},{"id":"vanity_fair","name":"Vanity Fair","aliases":["VF","Vanity Fair Lingerie"]},{"id":"bali","name":"Bali","aliases":["Bali Bras"]},{"id":"hanes","name":"Hanes","aliases":[]},{"id":"playtex","name":"Playtex","aliases":["Playtex 18 Hour","Playtex Secrets"]},{"id":"warners","name":"Warner's","aliases":["Warners","Warners Blissful Benefits"]},{"id":"maidenform","name":"Maidenform","aliases":[]},{"id":"lilyette","name":"Lilyette by Bali","aliases":["Lilyette"]},{"id":"ninety_degree_by_reflex","name":"90 Degree by Reflex","aliases":[]},{"id":"adidas","name":"adidas","aliases":["adidas Originals","adidas by Stella McCartney"]},{"id":"adore_me","name":"Adore Me","aliases":["AdoreMe"]},{"id":"aerie","name":"Aerie","aliases":["American Eagle Aerie"]},{"id":"agent_provocateur","name":"Agent Provocateur","aliases":[]},{"id":"all_in_motion","name":"All in Motion","aliases":[]},{"id":"alo_yoga","name":"Alo Yoga","aliases":["ALO"]},{"id":"ambrielle","name":"Ambrielle","aliases":[]},{"id":"amoena","name":"Amoena","aliases":["Amoena USA"]},{"id":"araks","name":"Araks","aliases":[]},{"id":"arizona_body","name":"Arizona Body","aliases":["Arizona Jean Co"]},{"id":"asics","name":"ASICS","aliases":[]},{"id":"athleta","name":"Athleta","aliases":[]},{"id":"aubade","name":"Aubade","aliases":["Aubade Paris"]},{"id":"avia","name":"Avia","aliases":[]},{"id":"b_tempt_d","name":"b.tempt'd","aliases":["b.tempt'd by Wacoal"]},{"id":"bare","name":"Bare","aliases":[]},{"id":"beyond_yoga","name":"Beyond Yoga","aliases":[]},{"id":"bluebella","name":"Bluebella","aliases":[]},{"id":"blush","name":"Blush Lingerie","aliases":["blush","blush lingerie"]},{"id":"body_up","name":"Body Up","aliases":[]},{"id":"boux_avenue","name":"Boux Avenue","aliases":[]},{"id":"bravado","name":"Bravado Designs","aliases":["Bravado"]},{"id":"bravissimo","name":"Bravissimo","aliases":[]},{"id":"brooks","name":"Brooks","aliases":["Brooks Running"]},{"id":"bustz","name":"BUSTZ","aliases":["Bustz"]},{"id":"cake_maternity","name":"Cake Maternity","aliases":[]},{"id":"calia","name":"CALIA","aliases":["Calia"]},{"id":"calvin_klein","name":"Calvin Klein","aliases":["CK"]},{"id":"camio_mio","name":"Camio Mio","aliases":[]},{"id":"champion","name":"Champion","aliases":[]},{"id":"chantelle","name":"Chantelle","aliases":["Chantelle Lingerie","Chantelle Paris"]},{"id":"cliff_keen","name":"Cliff Keen","aliases":[]},{"id":"commando","name":"Commando","aliases":["COMMANDO LLC"]},{"id":"cortland_intimates","name":"Cortland Intimates","aliases":["Cortland","Cortland Intimates a Division of Rago"]},{"id":"cosabella","name":"Cosabella","aliases":[]},{"id":"cotton_on_body","name":"COTTON ON BODY","aliases":[]},{"id":"curvy_couture","name":"Curvy Couture","aliases":["Curvy Couture Innovation"]},{"id":"curvy_kate","name":"Curvy Kate","aliases":["Scantilly"]},{"id":"cuup","name":"CUUP","aliases":["Cuup"]},{"id":"dita_von_teese","name":"Dita Von Teese","aliases":["DitaVonTeeseLingerie USA","DitaVonTeeseLingerie AUS"]},{"id":"dkny","name":"DKNY","aliases":["DKNY Intimates"]},{"id":"dominique_intimates","name":"Dominique Intimates","aliases":["Dominique"]},{"id":"dsg","name":"DSG","aliases":[]},{"id":"elila","name":"Elila","aliases":[]},{"id":"elomi","name":"Elomi","aliases":[]},{"id":"etam","name":"Etam","aliases":["ETAM"]},{"id":"evelyn_bobbie","name":"Evelyn & Bobbie","aliases":["Evelyn and Bobbie"]},{"id":"exquisite_form","name":"Exquisite Form","aliases":[]},{"id":"fabletics","name":"Fabletics","aliases":[]},{"id":"fantasie","name":"Fantasie","aliases":["Fantasie Lingerie"]},{"id":"fashion_forms","name":"Fashion Forms","aliases":[]},{"id":"felina","name":"Felina","aliases":["Paramour by Felina","Paramour"]},{"id":"fleur_du_mal","name":"Fleur du Mal","aliases":[]},{"id":"fleurt","name":"Fleur't","aliases":["Fleurt"]},{"id":"forever_21","name":"Forever 21","aliases":[]},{"id":"fp_movement","name":"FP Movement","aliases":["Free People Movement"]},{"id":"freya","name":"Freya","aliases":[]},{"id":"fruit_of_the_loom","name":"Fruit of the Loom","aliases":["Fruit Of The Loom"]},{"id":"gap","name":"Gap","aliases":["GapBody","Gap Body"]},{"id":"glamorise","name":"Glamorise","aliases":["Glamorise Sport"]},{"id":"goddess","name":"Goddess","aliases":[]},{"id":"gymshark","name":"Gymshark","aliases":["Gymshark | We Do Gym","Gymshark | Be a visionary."]},{"id":"hm","name":"H&M","aliases":["HM","H and M"]},{"id":"halara","name":"Halara","aliases":[]},{"id":"hanro","name":"Hanro","aliases":["HANRO"]},{"id":"harper_wilde","name":"Harper Wilde","aliases":[]},{"id":"hatch","name":"HATCH","aliases":["HATCH Collection"]},{"id":"honey_birdette","name":"Honey Birdette","aliases":[]},{"id":"honeydew","name":"Honeydew","aliases":["Honeydew Intimates"]},{"id":"honeylove","name":"Honeylove","aliases":[]},{"id":"house_of_silk","name":"House of Silk","aliases":[],"own":{"system":"EU","example":{"us":"32D","theirs":"70D"}}},{"id":"huit","name":"Huit","aliases":[]},{"id":"hunkemoller","name":"Hunkemöller","aliases":["Hunkemoller"]},{"id":"icebreaker","name":"icebreaker","aliases":["Icebreaker"]},{"id":"ingrid_isabel","name":"Ingrid & Isabel","aliases":["Isabel Maternity by Ingrid & Isabel","Ingrid & Isabel For Every Belly","Ingrid & Isabel Everyday Maternity"]},{"id":"free_people","name":"Intimately","aliases":["Intimately FP","Free People"]},{"id":"intimissimi","name":"Intimissimi","aliases":[]},{"id":"jockey","name":"Jockey","aliases":["Jockey Essentials"]},{"id":"journelle","name":"Journelle","aliases":[]},{"id":"joyspun","name":"Joyspun","aliases":[]},{"id":"just_my_size","name":"Just My Size","aliases":["JMS","Hanes Just My Size"]},{"id":"kat_the_label","name":"Kat The Label","aliases":[]},{"id":"kiki_de_montparnasse","name":"Kiki de Montparnasse","aliases":[]},{"id":"kilo_brava","name":"KILO BRAVA","aliases":["Kilo Brava"]},{"id":"kindred_bravely","name":"Kindred Bravely","aliases":[]},{"id":"knix","name":"Knix","aliases":["Knixwear"]},{"id":"lagence","name":"L'AGENCE","aliases":["LAGENCE"]},{"id":"l_space","name":"L*Space","aliases":["LSPACE","L SPACE"]},{"id":"la_perla","name":"La Perla","aliases":[]},{"id":"la_senza","name":"La Senza","aliases":[]},{"id":"la_vie_en_rose","name":"la Vie en Rose","aliases":["La Vie en Rose"]},{"id":"cacique_lane_bryant","name":"Lane Bryant / Cacique","aliases":["Cacique","Lane Bryant"]},{"id":"lascana","name":"LASCANA","aliases":["Lascana"]},{"id":"laura_ashley","name":"Laura Ashley","aliases":[]},{"id":"lauren_intimates","name":"Lauren Intimates","aliases":[]},{"id":"le_mystere","name":"Le Mystère","aliases":["Le Mystere"]},{"id":"leonisa","name":"Leonisa","aliases":[]},{"id":"lise_charmel","name":"Lise Charmel","aliases":["Antigel by Lise Charmel"]},{"id":"livy","name":"Livy","aliases":["Li-vy"],"own":{"system":"FR","example":{"us":"32DD","theirs":"85E"}}},{"id":"lululemon","name":"lululemon","aliases":["Lululemon","lululemon athletica"]},{"id":"maison_lejaby","name":"Maison Lejaby","aliases":["Lejaby","Maison Lejaby Elixir"],"own":{"system":"FR","example":{"us":"32DD","theirs":"85E"}}},{"id":"mapale","name":"Mapale","aliases":["Mapalé"]},{"id":"marie_jo","name":"Marie Jo","aliases":["Marie Jo L'Aventure"]},{"id":"marika","name":"Marika","aliases":[]},{"id":"marlies_dekkers","name":"Marlies Dekkers","aliases":[]},{"id":"medela","name":"Medela","aliases":[]},{"id":"miel_seamless","name":"Miel Seamless","aliases":["Miel"]},{"id":"mizuno","name":"Mizuno","aliases":[]},{"id":"momcozy","name":"Momcozy","aliases":[]},{"id":"montelle","name":"Montelle Intimates","aliases":["Montelle"]},{"id":"natori","name":"Natori","aliases":[]},{"id":"naturana","name":"Naturana","aliases":[],"own":{"system":"EU","example":{"us":"32DD","theirs":"70E"}}},{"id":"nautica","name":"Nautica","aliases":["Nautica Intimates"]},{"id":"new_balance","name":"New Balance","aliases":[]},{"id":"nike","name":"Nike","aliases":[]},{"id":"no_boundaries","name":"No Boundaries","aliases":["No Boundaries Juniors'","No Boundaries Juniors"]},{"id":"nordstrom","name":"Nordstrom","aliases":[]},{"id":"oh_la_la_cheri","name":"Oh La La Cheri","aliases":["Oh La La Chéri","Oh là là Chéri"]},{"id":"old_navy","name":"Old Navy","aliases":[]},{"id":"olga","name":"Olga","aliases":["Olga by Warner's"]},{"id":"on_running","name":"On","aliases":[]},{"id":"on_gossamer","name":"On Gossamer","aliases":[]},{"id":"pact","name":"Pact","aliases":["PACT Organic"]},{"id":"panache","name":"Panache","aliases":["Panache Lingerie"]},{"id":"parfait","name":"Parfait","aliases":["Parfait Lingerie","Affinitas"]},{"id":"passionata","name":"Passionata","aliases":["Passionata by Chantelle"]},{"id":"patagonia","name":"Patagonia","aliases":[]},{"id":"pepper","name":"Pepper","aliases":[]},{"id":"polo_ralph_lauren","name":"Polo Ralph Lauren","aliases":[]},{"id":"popflex","name":"POPFLEX","aliases":[]},{"id":"popilush","name":"Popilush","aliases":[]},{"id":"pour_moi","name":"Pour Moi (other stores)","aliases":[]},{"id":"pour_moi_us_store","name":"Pour Moi (pourmoiclothing.com)","aliases":[]},{"id":"prana","name":"prAna","aliases":[]},{"id":"prima_donna","name":"PrimaDonna","aliases":["Prima Donna","PrimaDonna Twist"]},{"id":"puma","name":"PUMA","aliases":["Puma"]},{"id":"rago","name":"Rago","aliases":[]},{"id":"reebok","name":"Reebok","aliases":["REEBOK"]},{"id":"reveal","name":"Reveal","aliases":[]},{"id":"rhone","name":"Rhone","aliases":[]},{"id":"rip_it","name":"RIP-IT","aliases":[]},{"id":"savage_x_fenty","name":"Savage X Fenty","aliases":["Savage X"]},{"id":"sculptresse","name":"Sculptresse","aliases":[]},{"id":"secret_treasures","name":"Secret Treasures","aliases":[]},{"id":"seven_til_midnight","name":"Seven 'til Midnight","aliases":["Seven Til Midnight"]},{"id":"sewn","name":"sewn.","aliases":["sewn","Shop Sewn"]},{"id":"shapellx","name":"Shapellx","aliases":["SHAPELLX"]},{"id":"shapermint","name":"Shapermint","aliases":["Shapermint Essentials"]},{"id":"shefit","name":"SHEFIT","aliases":[]},{"id":"simone_perele","name":"Simone Perele","aliases":["Simone Pérèle"]},{"id":"skarlett_blue","name":"Skarlett Blue","aliases":[]},{"id":"skims","name":"SKIMS","aliases":[]},{"id":"so_kohls","name":"SO","aliases":[]},{"id":"soma","name":"Soma","aliases":["Soma Intimates"]},{"id":"spanx","name":"SPANX","aliases":[]},{"id":"state_of_day","name":"State of Day","aliases":[]},{"id":"sweaty_betty","name":"Sweaty Betty","aliases":["Sweaty Betty London"]},{"id":"terez","name":"Terez","aliases":[]},{"id":"the_natural","name":"The Natural","aliases":[]},{"id":"the_north_face","name":"The North Face","aliases":["North Face"]},{"id":"thirdlove","name":"ThirdLove","aliases":["Kit Undergarments"]},{"id":"threads_4_thought","name":"Threads 4 Thought","aliases":[]},{"id":"torrid","name":"Torrid (Curve Intimates)","aliases":["Torrid","Torrid Curve Intimates"]},{"id":"true_and_co","name":"True & Co","aliases":["True & Co.","True and Co"]},{"id":"under_armour","name":"Under Armour","aliases":["UA"]},{"id":"uniqlo","name":"UNIQLO","aliases":["Uniqlo"]},{"id":"urban_outfitters","name":"Urban Outfitters","aliases":["Out From Under"]},{"id":"va_bien","name":"Va Bien","aliases":[]},{"id":"varley","name":"Varley","aliases":[]},{"id":"vuori","name":"Vuori","aliases":["Vuori Clothing"]},{"id":"wacoal","name":"Wacoal","aliases":[]},{"id":"wolford","name":"Wolford","aliases":[]},{"id":"wonderbra","name":"Wonderbra","aliases":[]},{"id":"yitty","name":"YITTY","aliases":[]},{"id":"yogalicious","name":"Yogalicious","aliases":[]},{"id":"zara","name":"Zara","aliases":[]},{"id":"zella","name":"Zella","aliases":["Z by Zella"]}]};
const trIndefiniteArticle = (text) => {
const AN_LETTERS = 'AEFHILMNORSX';
const s = String(text == null ? '' : text).trim();
const digits = /^\d+/.exec(s);
if (digits) {
const n = Number(digits[0]);
return (n === 8 || n === 11 || n === 18 || (n >= 80 && n <= 89) || (n >= 800 && n <= 899)) ? 'an' : 'a';
}
const letters = /^[A-Za-z]+/.exec(s);
if (!letters) return 'a';
const run = letters[0];
if (run.length <= 2 || !/[aeiouy]/i.test(run)) return AN_LETTERS.includes(run[0].toUpperCase()) ? 'an' : 'a';
if (/^(?:one|once|uni|use|usu|eu)/i.test(run)) return 'a';
if (/^(?:hour|honest|honou?r)/i.test(run)) return 'an';
return /^[aeiou]/i.test(run) ? 'an' : 'a';
}
;
const MEASURED_TRANSLATOR_LETTERS = {"us":{"cups":["AA","A","B","C","D","DD","DDD","G","H","I","J","K","L","M","N","O"],"pairs":{"E":"DD","F":"DDD"},"alone":{"E":["DD","DDD"],"F":["DDD","G"]}},"uk":{"cups":{"AA":"AA","A":"A","B":"B","C":"C","D":"D","DD":"DD","E":"DDD","F":"G","FF":"H","G":"I","GG":"J","H":"K","HH":"L","J":"M","JJ":"N","K":"O"}}};
const TR_FROM_SYSTEMS = ['us', 'uk'];
function trStandardLetters(ladder, vocabularies, shared) {
const pairs = {};
const dual = vocabularies.dual_label;
dual.theirs.forEach((label, i) => {
const joined = /^([A-Z]+)\/([A-Z]+)$/.exec(label);
if (joined && joined[1] === dual.ours[i]) pairs[joined[2]] = dual.ours[i];
});
const alone = {};
Object.keys(pairs).forEach((letter) => {
const means = new Set();
Object.keys(vocabularies).forEach((name) => {
const at = vocabularies[name].theirs.indexOf(letter);
if (at !== -1) means.add(vocabularies[name].ours[at]);
});
alone[letter] = ladder.filter((cup) => means.has(cup));
});
const uk = {};
shared.forEach((cup) => { uk[cup] = cup; });
vocabularies.uk.theirs.forEach((cup, i) => { if (!(cup in uk)) uk[cup] = vocabularies.uk.ours[i]; });
return { us: { cups: ladder.slice(), pairs, alone }, uk: { cups: uk } };
}
function trReadStandardSize(text, system, letters) {
const typed = typeof text === 'string' ? text.trim() : '';
if (!typed) return { ok: false, reason: 'no_size' };
let key = typed.replace(/[\s()]+/g, '').toUpperCase();
const before = /^(US|UK)(\d.*)$/.exec(key);
const after = before ? null : /^(\d.*[A-Z/])(US|UK)$/.exec(key);
const marked = before ? before[1] : (after ? after[2] : null);
if (before) key = before[2];
if (after) key = after[1];
if (marked && marked.toLowerCase() !== system) return { ok: false, reason: 'size_other_system', marked: marked.toLowerCase() };
if (!/\d/.test(key)) return { ok: false, reason: 'letter_size' };
const parts = /^(\d+)([A-Z]+)(?:\/([A-Z]+))?$/.exec(key);
if (!parts) return { ok: false, reason: 'size_not_read' };
const band = Number(parts[1]);
const otherSystem = system === 'us' ? 'uk' : 'us';
const hasOwn = (object, name) => Object.prototype.hasOwnProperty.call(object, name);
const isCup = (which, cup) => (which === 'us' ? letters.us.cups.includes(cup) || hasOwn(letters.us.pairs, cup) : hasOwn(letters.uk.cups, cup));
const read = (cup, paired) => {
if (system === 'uk') return hasOwn(letters.uk.cups, cup) ? letters.uk.cups[cup] : null;
if (letters.us.cups.includes(cup)) return cup;
return paired && hasOwn(letters.us.pairs, cup) ? letters.us.pairs[cup] : null;
};
const last = system === 'us' ? letters.us.cups[letters.us.cups.length - 1] : Object.keys(letters.uk.cups).pop();
const pastLast = (cup) => {
const run = /^([A-Z])\1?$/.exec(cup);
return !!run && last.length === 1 && (run[1] > last || (run[1] === last && cup.length === 2));
};
const cups = parts[3] ? [parts[2], parts[3]] : [parts[2]];
const choice = (cup, which, base) => ({ size: `${band}${cup}`, system: which, base: `${band}${base}` });
for (const cup of cups) {
if (read(cup, cups.length > 1) != null) continue;
if (system === 'us' && cups.length === 1 && hasOwn(letters.us.alone, cup)) {
const means = letters.us.alone[cup];
const choices = means.map((m) => choice(m, 'us', m));
if (hasOwn(letters.uk.cups, cup)) choices.push(choice(cup, 'uk', letters.uk.cups[cup]));
return { ok: false, reason: 'cup_ambiguous', cup, means, band, choices };
}
if (pastLast(cup)) return { ok: false, reason: 'cup_past_range', cup, last };
return { ok: false, reason: 'cup_not_read', cup, ...(isCup(otherSystem, cup) ? { otherSystem } : {}) };
}
const read0 = read(cups[0], cups.length > 1);
if (cups.length > 1 && read(cups[1], true) !== read0) {
const two = cups.map((cup) => ({ base: read(cup, true), mine: system === 'uk' ? cup : read(cup, true) }))
.sort((a, b) => letters.us.cups.indexOf(a.base) - letters.us.cups.indexOf(b.base));
return { ok: false, reason: 'size_two_cups', band, between: two.map((t) => t.mine), choices: two.map((t) => choice(t.mine, system, t.base)) };
}
return { ok: true, label: `${band}${cups.join('/')}`, base: `${band}${read0}`, band };
}
function trUkLabel(base, letters) {
const parts = /^(\d+)([A-Z]+)$/.exec(base);
if (!parts) return null;
const uk = Object.keys(letters.uk.cups).find((cup) => letters.uk.cups[cup] === parts[2]);
return uk ? `${parts[1]}${uk}` : null;
}
const TR_CALCULATOR_URL = 'https://measuredsize.com/bra-size-calculator.html';
const TR_STRONGER = 'For a stronger answer, use your measurements.';
const TR_INSTEAD = 'Use your measurements instead.';
const TR_CANNOT = "This size can't be translated.";
const TR_SAME = 'Same label at both brands.';
const TR_LOAD_FAILED = "This page didn't finish loading. Reload it and try again.";
const TR_SUGGESTIONS = 8;
const TR_STARTS = [
{ id: 'us', start: true, name: 'My size, US letters', example: '34DD', hint: 'Band and cup, such as 34DD or 34DDD/F.' },
{ id: 'uk', start: true, name: 'My size, UK letters', example: '32FF', hint: 'Band and cup, such as 32FF.' },
];
const TR_START_HINT = 'From a fitting or a bra size calculator.';
const TR_SIZE_LABEL = 'Your size there';
const TR_SIZE_LABEL_START = 'Your size';
const TR_SIZE_HINT = 'Band and cup, as the label prints it.';
function trWithArticle(text) {
return `${trIndefiniteArticle(text)} ${text}`;
}
function trLabelKey(text) {
return String(text).replace(/\s+/g, '').toUpperCase();
}
function trNameKey(text) {
return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '');
}
function trBrandById(brands, id) {
return brands.list.find((b) => b.id === id) || null;
}
function trStartById(id) {
return TR_STARTS.find((s) => s.id === id) || null;
}
function trNeedLine(from) {
return from && from.start ? `Enter your size, such as ${from.example}.` : 'Enter your size there, such as 34DD.';
}
function translatorAnswer(fromId, sizeText, toId, brands, table, letters) {
if (trStartById(fromId)) return translatorAnswerFromSize(fromId, sizeText, toId, brands, table, letters || MEASURED_TRANSLATOR_LETTERS);
const from = trBrandById(brands, fromId);
const to = trBrandById(brands, toId);
const typed = typeof sizeText === 'string' ? sizeText.trim() : '';
if (!typed) return { kind: 'need', line: 'Enter your size there, such as 34DD.' };
const key = trLabelKey(typed);
const cannot = (line) => ({ kind: 'cannot', line });
const fromLabels = table.labels[from.id];
if (!fromLabels) return cannot(`${from.name} sells letter sizes only, and a letter size covers several band and cup sizes.`);
if (!/\d/.test(key)) return cannot(`A letter size covers several band and cup sizes, so ${typed} at ${from.name} can't be matched to one.`);
const ownLabels = (table.own && table.own[from.id]) || [];
const matches = [];
const typedAs = {};
fromLabels.forEach((label, i) => {
const hit = [label, ownLabels[i]].find((l) => l != null && trLabelKey(l) === key);
if (hit != null) { matches.push(i); typedAs[i] = hit; }
});
if (!matches.length) return cannot(`Measured Size doesn't have ${trWithArticle(typed)} at ${from.name}. Check the label as ${from.name} prints it.`);
if (matches.length > 1) return cannot(`${typed} at ${from.name} can be more than one size, so it can't be matched to one.`);
const i = matches[0];
const toCells = table.answers[to.id];
if (!toCells) return cannot(`${to.name} sells letter sizes only. A band and cup label can't tell us its letter.`);
const [size, badge, reason] = toCells[i];
const fromLabel = typedAs[i];
const base = table.sizes[i];
const why = table.reasons[reason];
if (size == null) {
return { kind: 'notCarried', toName: to.name, badge: table.badges[badge], read: fromLabel === base ? null : `${fromLabel} at ${from.name} is a US ${base}.`, why };
}
return {
kind: 'answer',
toName: to.name,
size,
badge: table.badges[badge],
why,
same: trLabelKey(size) === trLabelKey(fromLabel) && !from.own && !to.own,
ownLine: to.own ? `Its own stores print ${to.own.system} sizes. A US ${to.own.example.us} is ${to.own.example.theirs} there.` : null,
};
}
function trCardOpening(answer) {
return answer && answer.kind === 'cannot' ? TR_CANNOT : null;
}
function translatorAnswerFromSize(system, sizeText, toId, brands, table, letters) {
const start = trStartById(system);
const to = trBrandById(brands, toId);
const typed = typeof sizeText === 'string' ? sizeText.trim() : '';
const letter = system.toUpperCase();
const cannot = (line) => ({ kind: 'cannot', line });
const read = trReadStandardSize(sizeText, system, letters);
if (!read.ok) {
if (read.reason === 'no_size') return { kind: 'need', line: trNeedLine(start) };
const otherName = (id) => `"${trStartById(id).name}"`;
const lines = {
size_other_system: () => `${typed} is marked ${read.marked.toUpperCase()}. Choose ${otherName(read.marked)} for it.`,
letter_size: () => `A letter size covers several band and cup sizes, so ${typed} can't be matched to one.`,
size_not_read: () => `Measured Size can't read ${typed} as a band and cup. Enter it like ${start.example}.`,
cup_not_read: () => `Measured Size doesn't read ${read.cup} as a ${letter} cup.${read.otherSystem ? ` If your size is in ${read.otherSystem.toUpperCase()} letters, choose ${otherName(read.otherSystem)}.` : ''}`,
cup_ambiguous: () => `In US letters, ${read.cup} can be ${read.means.join(' or ')}. Which is yours?`,
cup_past_range: () => `Measured Size's ${letter} cups stop at ${read.last}, so ${typed} can't be matched.`,
size_two_cups: () => `${typed} is between ${letter} ${read.between.join(' and ')}. Which is yours?`,
};
if (read.choices) {
const choices = read.choices.filter((c) => table.sizes.includes(c.base));
if (!choices.length) return cannot(trBandLine(table, typed));
return {
kind: 'choose',
line: lines[read.reason](),
choices: choices.map((c) => ({ label: c.system === system ? c.size : `Switch to ${c.system.toUpperCase()} letters`, size: c.size, system: c.system })),
};
}
return cannot(lines[read.reason]());
}
const i = table.sizes.indexOf(read.base);
if (i === -1) return cannot(trBandLine(table, typed));
const toCells = table.answers[to.id];
if (!toCells) return cannot(`${to.name} sells letter sizes only. A band and cup label can't tell us its letter.`);
const [size, badge, reason] = toCells[i];
const base = table.sizes[i];
const why = table.reasons[reason];
if (size == null) {
return { kind: 'notCarried', toName: to.name, badge: table.badges[badge], read: system === 'uk' ? `A UK ${read.label} is a US ${base}.` : null, why };
}
const yours = system === 'uk' ? [read.label] : [read.label, base];
return {
kind: 'answer',
toName: to.name,
size,
badge: table.badges[badge],
why,
same: yours.some((label) => trLabelKey(label) === trLabelKey(size)) && !to.own,
sameLine: `Same as your ${letter} size.`,
ownLine: to.own ? `Its own stores print ${to.own.system} sizes. A US ${to.own.example.us} is ${to.own.example.theirs} there.` : null,
};
}
function trBandLine(table, typed) {
const bands = table.sizes.map((size) => parseInt(size, 10));
return `Measured Size's sizes have even bands from ${Math.min(...bands)} to ${Math.max(...bands)}, so ${typed} can't be matched.`;
}
function trStartMatches(text) {
const key = trNameKey(text);
if (!key) return TR_STARTS.slice();
return TR_STARTS.filter((s) => [s.name, s.id].some((n) => trNameKey(n).startsWith(key)));
}
function trStartExact(text) {
const key = trNameKey(text);
if (!key) return null;
return TR_STARTS.find((s) => [s.name, s.id].some((n) => trNameKey(n) === key)) || null;
}
function trStartFromAddress(search) {
const id = new URLSearchParams(search).get('from');
return id ? trStartById(id.trim().toLowerCase()) : null;
}
function trMatches(brands, text) {
const key = trNameKey(text);
if (!key) return [];
const names = (b) => [b.name, ...b.aliases].map(trNameKey);
const starts = brands.list.filter((b) => names(b).some((n) => n.startsWith(key)));
const contains = brands.list.filter((b) => !starts.includes(b) && names(b).some((n) => n.includes(key)));
return [...starts, ...contains];
}
function trExact(brands, text) {
const key = trNameKey(text);
if (!key) return null;
return brands.list.find((b) => [b.name, b.id, ...b.aliases].some((n) => trNameKey(n) === key)) || null;
}
function trBrandFromAddress(search, brands) {
const id = new URLSearchParams(search).get('to');
return id ? trBrandById(brands, id) : null;
}
function trStartPage() {
const brands = MEASURED_TRANSLATOR_BRANDS;
const form = document.getElementById('tForm');
const result = document.getElementById('tResult');
const error = document.getElementById('tError');
const sizeInput = document.getElementById('tSize');
const sizeList = document.getElementById('tSizes');
const sizeLabel = document.getElementById('tSizeLabel');
const sizeHint = document.getElementById('tSizeHint');
let table = null;
let waiting = false;
const element = (tag, className, text) => {
const el = document.createElement(tag);
if (className) el.className = className;
if (text != null) el.textContent = text;
return el;
};
function fillSizes(id) {
sizeList.textContent = '';
if (!table || !id) return;
const start = trStartById(id);
if (!start && !table.labels[id]) return;
const labels = start
? table.sizes.map((size) => (id === 'uk' ? trUkLabel(size, MEASURED_TRANSLATOR_LETTERS) : size))
: [...table.labels[id], ...((table.own && table.own[id]) || [])];
labels.filter((label) => label != null).forEach((label) => {
const option = document.createElement('option');
option.value = label;
sizeList.appendChild(option);
});
}
function sizeWords(choice) {
const start = choice && choice.start ? choice : null;
sizeLabel.textContent = start ? TR_SIZE_LABEL_START : TR_SIZE_LABEL;
sizeHint.textContent = start ? start.hint : TR_SIZE_HINT;
sizeInput.placeholder = start ? start.example : '34DD';
}
function combobox(inputId, onChoose, withStarts) {
const input = document.getElementById(inputId);
const list = document.getElementById(`${inputId}List`);
const none = document.getElementById(`${inputId}None`);
const status = document.getElementById(`${inputId}Status`);
let chosen = null;
let options = [];
let active = -1;
const close = () => {
list.hidden = true;
input.setAttribute('aria-expanded', 'false');
input.removeAttribute('aria-activedescendant');
active = -1;
};
const setActive = (n) => {
active = n;
[...list.children].forEach((li, i) => li.setAttribute('aria-selected', i === n ? 'true' : 'false'));
if (n >= 0) {
input.setAttribute('aria-activedescendant', list.children[n].id);
list.children[n].scrollIntoView({ block: 'nearest' });
} else input.removeAttribute('aria-activedescendant');
};
const choose = (brand) => {
chosen = brand;
input.value = brand.name;
none.hidden = true;
close();
onChoose(brand);
};
const show = () => {
const text = input.value;
const starts = withStarts ? trStartMatches(text) : [];
options = [...starts, ...trMatches(brands, text).slice(0, TR_SUGGESTIONS)];
list.textContent = '';
none.hidden = !(text.trim() && options.length === 0);
status.textContent = options.length ? `${options.length} ${starts.length ? 'choices' : 'brands'} found. Use the up and down arrows to choose.` : '';
if (!options.length) { close(); return; }
options.forEach((brand, i) => {
const li = element('li', brand.start ? 'tStart' : null, brand.name);
if (brand.start) li.appendChild(element('span', 'tOptionHint', TR_START_HINT));
li.id = `${inputId}Option${i}`;
li.setAttribute('role', 'option');
li.setAttribute('aria-selected', 'false');
li.addEventListener('mousedown', (event) => { event.preventDefault(); choose(brand); });
list.appendChild(li);
});
list.hidden = false;
input.setAttribute('aria-expanded', 'true');
active = -1;
};
input.addEventListener('input', () => {
chosen = null;
onChoose(null);
show();
});
if (withStarts) input.addEventListener('focus', () => { if (!input.value.trim() && list.hidden) show(); });
input.addEventListener('keydown', (event) => {
if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
event.preventDefault();
if (list.hidden) show();
if (!options.length) return;
const step = event.key === 'ArrowDown' ? 1 : -1;
setActive((active + step + options.length) % options.length);
} else if (event.key === 'Enter' && !list.hidden && active >= 0) {
event.preventDefault();
choose(options[active]);
} else if (event.key === 'Escape' && !list.hidden) {
event.preventDefault();
close();
}
});
input.addEventListener('blur', () => {
close();
if (!chosen) {
const exact = trExact(brands, input.value) || (withStarts ? trStartExact(input.value) : null);
if (exact) choose(exact);
}
});
return {
get: () => chosen || trExact(brands, input.value) || (withStarts ? trStartExact(input.value) : null),
set: choose,
};
}
const fromField = combobox('tFrom', (choice) => { fillSizes(choice && choice.id); sizeWords(choice); }, true);
const toField = combobox('tTo', () => {});
const addressed = trBrandFromAddress(window.location.search, brands);
if (addressed) toField.set(addressed);
const startAddressed = trStartFromAddress(window.location.search);
if (startAddressed) fromField.set(startAddressed);
function showError(line) {
error.textContent = line;
error.hidden = false;
result.textContent = '';
}
const brandPages = new Set(String(result.getAttribute('data-brand-pages') || '').split(/\s+/).filter(Boolean));
const pagesUrl = result.getAttribute('data-brand-pages-url') || '';
function atLine(name, id) {
const p = element('p', 'tAt', 'Your size at ');
if (id && brandPages.has(id)) {
const a = element('a', null, name);
a.href = `${pagesUrl}${id.replace(/_/g, '-')}.html`;
p.appendChild(a);
} else {
p.appendChild(document.createTextNode(name));
}
return p;
}
function stronger(text) {
const p = element('p', 'tStronger');
const a = element('a', null, text);
a.href = TR_CALCULATOR_URL;
p.appendChild(a);
return p;
}
function render(answer, toId) {
error.hidden = true;
const card = element('section', 'tCard');
if (answer.kind === 'answer') {
card.appendChild(atLine(answer.toName, toId));
card.appendChild(element('p', 'tSize', answer.size));
card.appendChild(element('span', 'tBadge', answer.badge));
card.appendChild(element('p', 'tWhy', answer.why));
if (answer.same) card.appendChild(element('p', 'tSame', answer.sameLine || TR_SAME));
if (answer.ownLine) card.appendChild(element('p', 'tSame', answer.ownLine));
card.appendChild(stronger(TR_STRONGER));
} else if (answer.kind === 'notCarried') {
card.appendChild(atLine(answer.toName, toId));
card.appendChild(element('p', 'tRefusal', answer.badge));
if (answer.read) card.appendChild(element('p', 'tRead', answer.read));
card.appendChild(element('p', 'tWhy', answer.why));
card.appendChild(stronger(TR_STRONGER));
} else if (answer.kind === 'choose') {
const line = element('p', 'tWhy', answer.line);
line.id = 'tChoicesLine';
card.appendChild(line);
const group = element('div', 'tChoices');
group.setAttribute('role', 'group');
group.setAttribute('aria-labelledby', 'tChoicesLine');
answer.choices.forEach((choice) => {
const button = element('button', 'tChoice', choice.label);
button.type = 'button';
button.addEventListener('click', () => pick(choice));
group.appendChild(button);
});
card.appendChild(group);
card.appendChild(stronger(TR_INSTEAD));
} else {
card.appendChild(element('p', 'tNoSize', trCardOpening(answer)));
card.appendChild(element('p', 'tWhy', answer.line));
card.appendChild(stronger(TR_INSTEAD));
}
result.textContent = '';
result.appendChild(card);
}
function ask() {
const from = fromField.get();
const to = toField.get();
if (!from) { showError('Choose the brand you wear from the list.'); return; }
if (!sizeInput.value.trim()) { showError(trNeedLine(from)); return; }
if (!to) { showError("Choose the brand you're shopping from the list."); return; }
if (!table) { waiting = true; return; }
waiting = false;
render(translatorAnswer(from.id, sizeInput.value, to.id, brands, table), to.id);
}
function pick(choice) {
const from = fromField.get();
if (!from || from.id !== choice.system) fromField.set(trStartById(choice.system));
sizeInput.value = choice.size;
ask();
sizeInput.focus();
}
form.addEventListener('submit', (event) => {
event.preventDefault();
ask();
});
requestAnimationFrame(() => setTimeout(() => {
const script = document.createElement('script');
script.src = 'bra-size-translator-data.js';
script.addEventListener('load', () => {
table = window.MEASURED_TRANSLATOR_TABLE;
const from = fromField.get();
fillSizes(from && from.id);
if (waiting) ask();
});
script.addEventListener('error', () => { showError(TR_LOAD_FAILED); });
document.body.appendChild(script);
}, 0));
}
if (typeof document !== 'undefined') trStartPage();
