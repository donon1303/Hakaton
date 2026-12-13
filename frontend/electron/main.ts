import { app, BrowserWindow, Menu, net, protocol, session, ipcMain, shell, Notification, dialog } from 'electron';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

app.setName('AI TeamLead');
app.enableSandbox();
protocol.registerSchemesAsPrivileged([{
  scheme: 'teamlead', privileges: { standard: true, secure: true, supportFetchAPI: true }
}]);

const productionURL = 'teamlead://app/index.html';
const dist = join(app.getAppPath(), 'dist');
function developmentURL(): string | undefined {
  if (app.isPackaged || !process.env.TEAMLEAD_DEV_URL) return;
  const url = new URL(process.env.TEAMLEAD_DEV_URL);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password || url.pathname !== '/') {
    throw new Error('Vite должен работать на локальном адресе 127.0.0.1');
  }
  return url.href;
}
const devURL = developmentURL();
const entry = devURL ?? productionURL;

function openWindow() {
  const win = new BrowserWindow({
    title: 'AI TeamLead', width: 1280, height: 800, useContentSize: true,
    minWidth: 960, minHeight: 660, backgroundColor: '#30232d',
    autoHideMenuBar: true, show: false,
    webPreferences: { preload: join(app.getAppPath(), 'dist-electron', 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (url.split('#')[0] !== entry) event.preventDefault();
  });
  win.webContents.on('will-redirect', event => event.preventDefault());
  win.webContents.on('will-prevent-unload', event => {
    const response = dialog.showMessageBoxSync(win, {
      type: 'warning',
      message: 'Отказаться от изменений?',
      detail: 'Несохранённое описание будет потеряно.',
      buttons: ['Продолжить редактирование', 'Не сохранять'],
      defaultId: 0,
      cancelId: 0
    });
    if (response === 1) event.preventDefault();
  });
  win.once('ready-to-show', () => win.show());
  void win.loadURL(entry);
}

app.whenReady().then(() => {
  // Only static files from the built renderer can be served by this origin.
  protocol.handle('teamlead', request => {
    const url = new URL(request.url);
    if (url.host !== 'app' || request.method !== 'GET') return new Response(null, { status: 403 });
    let name: string;
    try { name = decodeURIComponent(url.pathname); }
    catch { return new Response(null, { status: 400 }); }
    if (name !== '/index.html' && !/^\/assets\/[\w.-]+$/.test(name)) return new Response(null, { status: 404 });
    const filename = resolve(dist, '.' + name);
    if (!filename.startsWith(dist + sep)) return new Response(null, { status: 403 });
    return net.fetch(pathToFileURL(filename).href);
  });
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  const policy = [
    "default-src 'self'", "script-src 'self'", devURL ? "style-src 'self' 'unsafe-inline'" : "style-src 'self'",
    "img-src 'self'", "font-src 'self'", "connect-src 'self' http://127.0.0.1:8000 http://localhost:8000" + (devURL ? ' ' + devURL.replace('http:', 'ws:') : ''),
    "object-src 'none'", "frame-src 'none'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'"
  ].join('; ');
  ses.webRequest.onHeadersReceived((details, callback) => {
    callback({ responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [policy] } });
  });

  const trusted = (frame: Electron.WebFrameMain | null) =>
    frame && !frame.parent && frame.url.split('#')[0] === entry;
  ipcMain.handle('teamlead:repository', async event => {
    if (!trusted(event.senderFrame)) return false;
    try {
      await shell.openExternal('https://github.com/donon1303/Hakaton');
      return true;
    } catch { return false; }
  });
  ipcMain.handle('teamlead:notification-support', event =>
    !!trusted(event.senderFrame) && Notification.isSupported());
  ipcMain.on('teamlead:notify', (event, title: unknown, body: unknown) => {
    if (!trusted(event.senderFrame) || !Notification.isSupported() || typeof title !== 'string' || typeof body !== 'string') return;
    const notification = new Notification({ title: title.slice(0, 120), body: body.slice(0, 240), silent: true });
    notification.show();
  });
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  openWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) openWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
