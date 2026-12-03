#!/usr/bin/env node
/**
 * Phase 398: checks a built app holds what was staged, byte for byte. Run by
 * .github/workflows/ios.yml after the simulator build.
 *
 *   node ios/scripts/check-bundle.js <MeasuredSizeExtension.appex> <MeasuredSize.app/Calculator> <staged folder>
 *
 * The extension must hold every file of the Chrome package, unchanged, at the
 * same paths, and nothing else beside the extension's own native files; the
 * app's Calculator/ folder must be the staged calculator exactly. Phase 400:
 * the app's Shop/ folder must be the staged shop/app/ exactly (the Shop tab's
 * bridge and its list of stores), and a Debug build's ShopTest/ the staged
 * shop/test/. Phase 410: the app's MySizes/ folder must be the staged
 * mysizes/ exactly. Phase 419: "the staged extension" is the Chrome package's
 * files with Safari's own manifest.json (stage.js safariManifest(), which adds
 * nativeMessaging alone), so the built extension's manifest is checked against
 * that copy.
 */
const fs = require('fs');
const path = require('path');

// What Xcode itself puts in the extension, beside the package's files.
const NATIVE = /^(Info\.plist|PkgInfo|MeasuredSizeExtension|PrivacyInfo\.xcprivacy|_CodeSignature\/.*|embedded\.mobileprovision|.*\.dylib|__preview\.dylib|MeasuredSizeExtension\.debug\.dylib)$/;

function files(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...files(full, base));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

function compare(label, built, staged, allowExtra) {
  const have = new Set(files(built));
  const want = files(staged);
  const problems = [];
  for (const rel of want) {
    if (!have.has(rel)) problems.push(`missing ${rel}`);
    else if (!fs.readFileSync(path.join(built, rel)).equals(fs.readFileSync(path.join(staged, rel)))) problems.push(`changed ${rel}`);
    have.delete(rel);
  }
  const extra = [...have].filter((rel) => !allowExtra(rel));
  for (const rel of extra) problems.push(`not staged: ${rel}`);
  console.log(`${label}: ${want.length} staged files, ${want.length - problems.filter((p) => !p.startsWith('not staged')).length} in the bundle unchanged${have.size ? `; beside them: ${[...have].join(', ')}` : ''}`);
  return problems.map((p) => `${label}: ${p}`);
}

if (require.main === module) {
  const [appex, calculator, staged] = process.argv.slice(2);
  if (!staged) {
    console.error('usage: node ios/scripts/check-bundle.js <appex> <app/Calculator> <staged folder>');
    process.exit(2);
  }
  const problems = [
    ...compare('extension', appex, path.join(staged, 'extension'), (rel) => NATIVE.test(rel)),
    ...compare('calculator', calculator, path.join(staged, 'calculator'), () => false),
    ...compare('shop', path.join(path.dirname(calculator), 'Shop'), path.join(staged, 'shop', 'app'), () => false),
    // Phase 406: the setup guide's pictures.
    ...compare('guide', path.join(path.dirname(calculator), 'Guide'), path.join(staged, 'guide'), () => false),
    // Phase 410: the My sizes tab's script.
    ...compare('mysizes', path.join(path.dirname(calculator), 'MySizes'), path.join(staged, 'mysizes'), () => false),
  ];
  const testFolder = path.join(path.dirname(calculator), 'ShopTest');
  if (fs.existsSync(testFolder)) problems.push(...compare('shop test (Debug)', testFolder, path.join(staged, 'shop', 'test'), () => false));
  const record = JSON.parse(fs.readFileSync(path.join(staged, 'staged.json'), 'utf8'));
  console.log(`staged: ${record.name} ${record.version} from ${record.commit}, package sha256 ${record.package.sha256}`);
  if (problems.length) {
    problems.forEach((p) => console.error(p));
    process.exit(1);
  }
  console.log('every staged file is in the app, unchanged');
}

module.exports = { files, compare };
