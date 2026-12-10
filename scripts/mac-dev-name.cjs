// macOS only: when running from source (`npm start`), the menu bar shows the name from the
// Electron.app bundle in node_modules ("Electron"). This renames that dev bundle to
// "MagLabel 3D". Packaged builds already get the right name from package.json productName.
if (process.platform !== 'darwin') process.exit(0);

const fs = require('node:fs');
const path = require('node:path');

// require('electron') from Node returns the executable path (downloading Electron if needed):
// .../Electron.app/Contents/MacOS/Electron
const exe = require('electron');
const plist = path.join(path.dirname(exe), '..', 'Info.plist');
const name = require('../package.json').productName;

let xml = fs.readFileSync(plist, 'utf8');
const before = xml;
for (const key of ['CFBundleName', 'CFBundleDisplayName']) {
  const re = new RegExp(`(<key>${key}</key>\\s*<string>)[^<]*(</string>)`);
  if (re.test(xml)) xml = xml.replace(re, `$1${name}$2`);
  else xml = xml.replace('<dict>', `<dict>\n\t<key>${key}</key>\n\t<string>${name}</string>`);
}
if (xml !== before) {
  fs.writeFileSync(plist, xml);
  console.log(`Dev Electron.app renamed to "${name}"`);
}
