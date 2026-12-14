# MagLabel 3D — desktop app

Electron wrapper for the MagLabel 3D label generator. Runs fully offline on Windows, macOS and Linux.

**Web app:** use it in your browser, no install needed, at
[themitch22.github.io/mitch3d.github.io/maglabel3d](https://themitch22.github.io/mitch3d.github.io/maglabel3d).

**Native app:** a Rust version with the same controls and exports and no browser engine
inside, so its downloads are much smaller. Download it for Windows, macOS or Linux from
[MagLabel 3D 0.1.0](https://github.com/Xybr/MagLabel3D-Rust/releases/tag/v0.1.0)
(source: [Xybr/MagLabel3D-Rust](https://github.com/Xybr/MagLabel3D-Rust)).

## Credits

MagLabel 3D is co-authored by Mitch 3D.

## License

MagLabel 3D is released under the [MIT License](LICENSE).

The bundled label fonts keep their own licences: 15 are under the SIL Open Font License 1.1
and Ubuntu is under the Ubuntu Font Licence 1.0. See [`app/fonts/`](app/fonts/README.md).

The libraries the app bundles (three.js, Manifold, opentype.js, Clipper, JSZip, Tailwind and the
interface fonts) keep their own licences too. `npm run vendor` collects them from the installed
packages into `app/vendor/THIRD-PARTY-LICENSES.txt`, and the app shows everything under
**Help → Licences**. electron-builder adds Electron's and Chromium's licences next to the app.

## Layout

| Path | What it is |
|---|---|
| `app/index.html` | **The app's page — edit this one.** Loads everything from `app/vendor` and `app/fonts`. |
| `app/fonts/` | The 16 label fonts (TrueType), downloaded once by `npm run vendor`, with their licences. |
| `app/vendor/` | Generated: Three.js, Manifold (+ WASM), opentype.js, Clipper, JSZip, UI fonts, compiled Tailwind CSS. |
| `main.js` | Electron main process: serves `app/` on a private `app://` scheme, Save dialog for exports. |
| `build/icon.svg` → `build/icon.png` | App icon (`npm run icon` re-renders the PNG). |
| `scripts/smoke-test.cjs` | Starts the app, checks the mesh, all fonts and both exports. |
| `app/licenses.html` | The Help → Licences page. |
| `scripts/licenses/` | Licence texts a bundled package doesn't ship itself (Boost, for Clipper). |
| `maglabel_3d_parametric_embedded_magnet_label_generator.html` | The original single-file web version (loads its libraries from CDNs). |

Keep this project out of OneDrive/iCloud: `node_modules` is ~300 MB and platform-specific.
Share it between machines through git instead; each machine runs its own `npm install`.

## Commands

```
npm install          # once
npm start            # run the app
npm test             # smoke test
npm run dist:win     # Windows installer + portable exe  -> dist/
npm run dist:mac     # macOS .dmg (arm64 + x64), run on a Mac
npm run dist:linux   # AppImage + .deb, run on Linux (or use CI)
```

`dist/` is build output and isn't in git, so it only exists on a machine that has run a
`dist` command. On macOS, `npm start` renames the dev Electron.app in `node_modules` so the
menu bar shows "MagLabel 3D" instead of "Electron".

## Builds for all three platforms

`.github/workflows/build.yml` builds Windows, macOS and Linux on GitHub Actions — run it from the
Actions tab, or push a `v*` tag to get a draft release with all installers attached.

Builds are unsigned: Windows SmartScreen shows "unknown publisher" (More info → Run anyway) and
macOS needs right-click → Open the first time (or `xattr -cr "/Applications/MagLabel 3D.app"`).
