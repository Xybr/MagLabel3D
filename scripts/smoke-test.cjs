// Smoke test: starts the real app (main.js), waits for the label to build, checks the
// mesh is watertight, exports a 3MF and an STL through Electron's download path, saves a
// screenshot, and exits non-zero on any failure or console error.
//   npx electron scripts/smoke-test.cjs
const { app, BrowserWindow, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'maglabel-smoke-'));
const problems = [];
const downloads = [];

require('../main.js');

app.on('browser-window-created', (_e, win) => {
  const wc = win.webContents;
  wc.on('console-message', (event) => {
    const { level, message } = event;
    if (level === 'error' || level === 3) problems.push('console: ' + message);
  });
  wc.on('did-fail-load', (_ev, code, desc, url) => problems.push(`load failed ${code} ${desc} ${url}`));

  session.defaultSession.on('will-download', (_ev, item) => {
    const dest = path.join(outDir, item.getFilename());
    item.setSavePath(dest); // skip the Save dialog during the test
    item.once('done', (_e2, state) => downloads.push({ name: item.getFilename(), state, dest }));
  });

  wc.once('did-finish-load', async () => {
    const js = (code) => wc.executeJavaScript(code, true);
    try {
      // Wait for the first build to finish
      let status = '';
      for (let i = 0; i < 100; i++) {
        status = await js(`document.getElementById('csgStatusText')?.textContent || ''`);
        if (/Watertight|Open edges/.test(status)) break;
        await new Promise((r) => setTimeout(r, 200));
      }
      if (status !== 'Watertight Manifold') problems.push('status: ' + JSON.stringify(status));

      // Every bundled label font must load from the app folder
      const fontCount = await js(`document.getElementById('fontSelect').options.length`);
      const fontsBad = [];
      for (let f = 0; f < fontCount; f++) {
        await js(`(() => { const s = document.getElementById('fontSelect'); s.selectedIndex = ${f}; s.dispatchEvent(new Event('change')); })()`);
        let badge = '';
        for (let i = 0; i < 50; i++) {
          await new Promise((r) => setTimeout(r, 100));
          badge = (await js(`document.getElementById('fontStatusBadge').textContent`)).trim();
          if (!/load/i.test(badge)) break;
        }
        if (badge !== 'Ready') fontsBad.push(`${f}: ${badge}`);
      }
      if (fontsBad.length) problems.push('fonts: ' + fontsBad.join(', '));
      await js(`(() => { const s = document.getElementById('fontSelect'); s.selectedIndex = 0; s.dispatchEvent(new Event('change')); })()`);
      await new Promise((r) => setTimeout(r, 500));
      const fontStatus = `${fontCount - fontsBad.length}/${fontCount} fonts loaded`;

      await js(`document.getElementById('export3mfBtn').click()`);
      await js(`document.getElementById('exportStlBtn').click()`);
      for (let i = 0; i < 50 && downloads.length < 2; i++) await new Promise((r) => setTimeout(r, 200));

      for (const d of downloads) {
        const size = d.state === 'completed' ? fs.statSync(d.dest).size : 0;
        d.size = size;
        if (d.state !== 'completed' || size < 1000) problems.push(`download ${d.name}: ${d.state}, ${size} bytes`);
      }
      if (downloads.length < 2) problems.push(`only ${downloads.length} of 2 downloads happened`);

      const img = await wc.capturePage();
      fs.writeFileSync(path.join(outDir, 'screenshot.png'), img.toPNG());

      console.log(JSON.stringify({ status, fontStatus, downloads, outDir, problems }, null, 2));
    } catch (err) {
      problems.push('test error: ' + err.message);
      console.log(JSON.stringify({ problems }, null, 2));
    }
    app.exit(problems.length ? 1 : 0);
  });
});
