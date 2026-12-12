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

// `npm run test:nogl` simulates a machine without WebGL (blocklisted GPU): the app must still
// build, list fonts and export, and show the "3D preview unavailable" note.
const noGL = process.env.MAGLABEL_NO_WEBGL === '1';
// Makes every WebGL request fail, as on a machine whose GPU driver is blocklisted
const NO_WEBGL_SCRIPT = `(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    return /webgl/i.test(type) ? null : orig.call(this, type, ...rest);
  };
})();`;

require('../main.js');

app.on('browser-window-created', async (_e, win) => {
  const wc = win.webContents;
  let skipFirstLoad = false;
  if (noGL) {
    skipFirstLoad = true;
    wc.debugger.attach('1.3');
    await wc.debugger.sendCommand('Page.enable');
    await wc.debugger.sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: NO_WEBGL_SCRIPT });
  }
  wc.on('console-message', (event) => {
    const { level, message } = event;
    if (noGL && /3D preview unavailable|WebGL/.test(message)) return; // expected in this mode
    if (level === 'error' || level === 3) problems.push('console: ' + message);
  });
  wc.on('did-fail-load', (_ev, code, desc, url) => problems.push(`load failed ${code} ${desc} ${url}`));

  session.defaultSession.on('will-download', (_ev, item) => {
    const dest = path.join(outDir, item.getFilename());
    item.setSavePath(dest); // skip the Save dialog during the test
    item.once('done', (_e2, state) => downloads.push({ name: item.getFilename(), state, dest }));
  });

  wc.on('did-finish-load', async () => {
    // In no-WebGL mode the first load may have started before the override was installed:
    // reload once so it is in place from the start.
    if (skipFirstLoad) { skipFirstLoad = false; wc.reloadIgnoringCache(); return; }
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

      const glNote = await js(`document.getElementById('viewportContainer').textContent.includes('3D preview unavailable')`);
      if (noGL !== glNote) problems.push(noGL ? 'no-WebGL note not shown' : 'no-WebGL note shown although WebGL works');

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
