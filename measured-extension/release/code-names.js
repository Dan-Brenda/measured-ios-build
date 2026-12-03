/**
 * Phase 384: which names the shipped code can use, with its comments taken
 * out. The brands.json trim keeps every brand field whose name the runtime code
 * spells anywhere (an identifier, a property, a destructured name, or a word in
 * a string), so a field read by name is never dropped; a field named only in a
 * comment ("brands.json sculptresse.off_ladder_letters ...") is not read.
 *
 * The stripper is a small tokenizer: strings, template literals (with their
 * `${...}` code), regular-expression literals and both comment forms. It errs
 * toward keeping text: anything it cannot classify stays as code, which can
 * only keep a field, never drop one.
 */
const KEYWORDS_BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await', 'instanceof']);

function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  const templateDepth = []; // brace depth at which each open template's ${ began
  let braceDepth = 0;
  let lastSignificant = ''; // last non-space code character, or a keyword
  const regexAllowed = () => {
    if (!lastSignificant) return true;
    if (KEYWORDS_BEFORE_REGEX.has(lastSignificant)) return true;
    return /^[(,=:[!&|?{};+\-*%<>~^]$/.test(lastSignificant);
  };
  const readString = (quote) => {
    let s = src[i];
    i += 1;
    while (i < n) {
      const c = src[i];
      s += c;
      i += 1;
      if (c === '\\') { s += src[i] || ''; i += 1; continue; }
      if (c === quote || c === '\n') break;
    }
    return s;
  };
  const readTemplateChunk = () => {
    // From just after ` or } (template resume) to the closing ` or ${.
    let s = '';
    while (i < n) {
      const c = src[i];
      if (c === '\\') { s += c + (src[i + 1] || ''); i += 2; continue; }
      if (c === '`') { s += c; i += 1; return { s, closed: true }; }
      if (c === '$' && src[i + 1] === '{') { s += '${'; i += 2; return { s, closed: false }; }
      s += c;
      i += 1;
    }
    return { s, closed: true };
  };
  while (i < n) {
    const c = src[i];
    const next = src[i + 1];
    if (c === '/' && next === '/') {
      while (i < n && src[i] !== '\n') { out += ' '; i += 1; }
      continue;
    }
    if (c === '/' && next === '*') {
      i += 2;
      out += '  ';
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { out += src[i] === '\n' ? '\n' : ' '; i += 1; }
      i += 2;
      out += '  ';
      continue;
    }
    if (c === '"' || c === "'") { out += readString(c); lastSignificant = 'x'; continue; }
    if (c === '`') {
      out += '`';
      i += 1;
      const chunk = readTemplateChunk();
      out += chunk.s;
      if (!chunk.closed) { templateDepth.push(braceDepth); braceDepth += 1; lastSignificant = '{'; } else lastSignificant = 'x';
      continue;
    }
    if (c === '/' && regexAllowed()) {
      let s = '/';
      i += 1;
      let inClass = false;
      while (i < n) {
        const d = src[i];
        s += d;
        i += 1;
        if (d === '\\') { s += src[i] || ''; i += 1; continue; }
        if (d === '[') inClass = true;
        else if (d === ']') inClass = false;
        else if (d === '/' && !inClass) break;
        else if (d === '\n') break;
      }
      while (i < n && /[a-z]/i.test(src[i])) { s += src[i]; i += 1; }
      out += s;
      lastSignificant = 'x';
      continue;
    }
    if (c === '{') { braceDepth += 1; }
    if (c === '}') {
      braceDepth -= 1;
      if (templateDepth.length && templateDepth[templateDepth.length - 1] === braceDepth) {
        templateDepth.pop();
        out += '}';
        i += 1;
        const chunk = readTemplateChunk();
        out += chunk.s;
        if (!chunk.closed) { templateDepth.push(braceDepth); braceDepth += 1; lastSignificant = '{'; } else lastSignificant = 'x';
        continue;
      }
    }
    if (/[A-Za-z_$]/.test(c)) {
      let word = '';
      while (i < n && /[A-Za-z0-9_$]/.test(src[i])) { word += src[i]; i += 1; }
      out += word;
      lastSignificant = KEYWORDS_BEFORE_REGEX.has(word) ? word : 'x';
      continue;
    }
    if (!/\s/.test(c)) lastSignificant = /[0-9.]/.test(c) ? 'x' : c;
    if (c === ')' || c === ']') lastSignificant = 'x';
    out += c;
    i += 1;
  }
  return out;
}

/** Every word (identifier-shaped run) in the code once comments are out. */
function wordsOf(code) {
  return new Set(stripComments(code).match(/[A-Za-z_$][A-Za-z0-9_$]*/g) || []);
}

module.exports = { stripComments, wordsOf };
