// Copies the browser libraries the app needs out of node_modules into app/vendor,
// builds a local stylesheet for the UI fonts, and downloads the label fonts once
// into app/fonts so the packaged app works fully offline.
import { mkdir, copyFile, readFile, writeFile, access } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');
const vendor = join(root, 'app', 'vendor');
const fontsDir = join(root, 'app', 'fonts');

const exists = (p) => access(p).then(() => true, () => false);

async function copy(from, to) {
  const dest = join(vendor, to);
  await mkdir(dirname(dest), { recursive: true });
  await copyFile(join(nm, from), dest);
}

// --- Libraries -------------------------------------------------------------
const libs = [
  ['three/build/three.module.js', 'three/three.module.js'],
  ['three/examples/jsm/controls/OrbitControls.js', 'three/addons/controls/OrbitControls.js'],
  ['three/examples/jsm/utils/BufferGeometryUtils.js', 'three/addons/utils/BufferGeometryUtils.js'],
  ['manifold-3d/manifold.js', 'manifold/manifold.js'],
  ['manifold-3d/manifold.wasm', 'manifold/manifold.wasm'],
  ['opentype.js/dist/opentype.min.js', 'opentype.min.js'],
  ['js-clipper/clipper.js', 'clipper.js'],
  ['jszip/dist/jszip.min.js', 'jszip.min.js'],
];
for (const [from, to] of libs) await copy(from, to);

// --- Licences of everything above, for the app's Help > Licences window ------
// Built from the installed packages' own licence files, so it always matches what ships.
// (Electron's and Chromium's licences are added next to the app by electron-builder.)
const thirdParty = [
  // [package, licence file in the package (null: see note), note]
  ['three', 'LICENSE'],
  ['manifold-3d', 'LICENSE'],
  ['opentype.js', 'LICENSE'],
  ['tiny-inflate', 'LICENSE', 'Bundled inside opentype.min.js.'],
  ['string.prototype.codepointat', 'LICENSE-MIT.txt', 'Bundled inside opentype.min.js.'],
  ['js-clipper', null, 'Boost Software License 1.0. Copyright Angus Johnson 2010-2014; JavaScript translation by Timo. The notice is also kept at the top of clipper.js.'],
  ['jszip', 'LICENSE.markdown', 'Dual licensed MIT or GPLv3; used here under the MIT License.'],
  ['pako', 'LICENSE', 'Bundled inside jszip.min.js.'],
  ['tailwindcss', 'LICENSE', 'Its generated stylesheet is bundled as tailwind.css.'],
  ['@fontsource/inter', 'LICENSE', 'Interface font.'],
  ['@fontsource/jetbrains-mono', 'LICENSE', 'Interface font.'],
];
const bsl = await readFile(join(root, 'scripts', 'licenses', 'BSL-1.0.txt'), 'utf8');
let tp = 'Third-party software in MagLabel 3D\n===================================\n\n' +
  'The libraries and fonts below are bundled with the app, each under its own licence.\n' +
  'The label fonts\' licences are in fonts/OFL.txt and fonts/UFL.txt; Electron\'s and\n' +
  'Chromium\'s are in LICENSE.electron.txt and LICENSES.chromium.html next to the app.\n';
for (const [pkg, file, note] of thirdParty) {
  const meta = JSON.parse(await readFile(join(nm, pkg, 'package.json'), 'utf8'));
  const text = file ? await readFile(join(nm, pkg, file), 'utf8') : bsl;
  const lic = meta.license.startsWith('(') ? meta.license : `(${meta.license})`;
  tp += `\n${'-'.repeat(78)}\n${pkg} ${meta.version} ${lic}\n`;
  if (meta.homepage) tp += `${meta.homepage}\n`;
  if (note) tp += `${note}\n`;
  tp += `\n${text.replace(/\r\n/g, '\n').trim()}\n`;
}
await writeFile(join(vendor, 'THIRD-PARTY-LICENSES.txt'), tp);
await copyFile(join(root, 'LICENSE'), join(vendor, 'LICENSE.txt'));

// --- UI fonts (Inter 400-700, JetBrains Mono 400-600), latin + latin-ext ----
let uiCss = '';
const uiFonts = [
  ['@fontsource/inter', [400, 500, 600, 700]],
  ['@fontsource/jetbrains-mono', [400, 500, 600]],
];
for (const [pkg, weights] of uiFonts) {
  for (const w of weights) {
    for (const subset of ['latin-ext', 'latin']) {
      let css = await readFile(join(nm, pkg, `${subset}-${w}.css`), 'utf8');
      for (const [, file] of css.matchAll(/url\(\.\/files\/([^)]+\.woff2)\)/g)) {
        await copy(join(pkg, 'files', file), join('ui-fonts', file));
      }
      // Keep only the woff2 source (every Electron build supports it)
      css = css.replace(/src:\s*url\(\.\/files\/([^)]+\.woff2)\)[^;]*;/g, 'src: url(./ui-fonts/$1) format("woff2");');
      uiCss += css + '\n';
    }
  }
}
await writeFile(join(vendor, 'ui-fonts.css'), uiCss);

// --- Label fonts (TrueType, parsed by opentype.js) ---------------------------
// Downloaded once from Fontsource's CDN and kept in app/fonts (all SIL OFL / Apache /
// Ubuntu Font Licence, which allow bundling).
const labelFonts = [
  ['roboto', 700], ['inter', 700], ['montserrat', 800], ['oswald', 700],
  ['jetbrains-mono', 700], ['space-grotesk', 700], ['bebas-neue', 400],
  ['archivo-black', 400], ['poppins', 700], ['fira-code', 700], ['ubuntu', 700],
  ['rubik', 700], ['comfortaa', 700], ['righteous', 400], ['lobster', 400], ['pacifico', 400],
];
await mkdir(fontsDir, { recursive: true });
for (const [family, w] of labelFonts) {
  const name = `${family}-latin-${w}-normal.ttf`;
  const dest = join(fontsDir, name);
  if (await exists(dest)) continue;
  const url = `https://cdn.jsdelivr.net/fontsource/fonts/${family}@latest/latin-${w}-normal.ttf`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Font download failed (${res.status}): ${url}`);
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  console.log('downloaded', name);
}

console.log('vendor: done');
