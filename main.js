// MagLabel 3D — Electron main process.
// Serves the app folder over a private `app://` scheme (so ES modules, the import map and
// Manifold's WebAssembly fetch behave exactly as they do on a web server) and lets
// Electron's built-in download handling show a native Save dialog for 3MF/STL exports.
const { app, BrowserWindow, Menu, protocol, net, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_DIR = path.join(__dirname, 'app');

// The 3D preview needs WebGL. Chromium refuses it on GPU drivers it has blocklisted (common
// on Linux: VMs, older Mesa, some NVIDIA/Wayland setups), which left the preview empty.
// Try the GPU anyway, and fall back to SwiftShader software rendering if it still fails.
// ("unsafe" refers to running untrusted web pages on it; this app only shows its own files.)
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function registerAppProtocol() {
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    const rel = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
    const filePath = path.normalize(path.join(APP_DIR, rel));
    // Refuse anything that resolves outside the app folder
    if (filePath !== APP_DIR && !filePath.startsWith(APP_DIR + path.sep)) {
      return new Response('Not found', { status: 404 });
    }
    return net.fetch(pathToFileURL(filePath).toString());
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b0e14',
    title: 'MagLabel 3D',
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => win.show());

  // Links that try to open a new window go to the user's browser instead
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // Never navigate the app window away from the app itself
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('app://')) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  win.loadURL('app://maglabel/index.html');
}

// The licences page (Help > Licences): MagLabel 3D's MIT License, the bundled fonts'
// licences and the third-party libraries'. One window, reused.
let licensesWin = null;
function showLicenses() {
  if (licensesWin && !licensesWin.isDestroyed()) {
    licensesWin.focus();
    return;
  }
  licensesWin = new BrowserWindow({
    width: 820,
    height: 760,
    backgroundColor: '#0b0e14',
    title: 'MagLabel 3D licences',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  licensesWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  licensesWin.webContents.on('will-navigate', (event) => event.preventDefault());
  licensesWin.loadURL('app://maglabel/licenses.html');
}

// A minimal menu: keeps standard Edit shortcuts (copy/paste in text fields) and
// zoom/devtools under View, the usual app menu on macOS, and Help > Licences.
function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
    { role: 'help', submenu: [{ label: 'Licences', click: showLicenses }] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  registerAppProtocol();
  buildMenu();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
