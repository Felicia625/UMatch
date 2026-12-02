// UMatch for Windows: a small desktop window around the deployed website. All the app logic lives in the website
// (Vercel); this file only opens it in its own window and keeps the window from wandering off to other sites.
const { app, BrowserWindow, Menu, dialog, session, shell } = require('electron');

// The address of the deployed website. Change this one line to your own address (no trailing slash needed).
const APP_URL = "https://umatch-theta.vercel.app/";

const configured = !APP_URL.includes('REPLACE-WITH');
const appOrigin = configured ? new URL(APP_URL).origin : '';

function openInBrowser(url) {
  // Only web links ever leave the app, and only to the system browser.
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900, // the app switches to its desktop layout from 900 px wide
    minHeight: 600,
    title: 'UMatch',
    backgroundColor: '#FFFFFF',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });

  // The page never gets to open new app windows; links to other sites open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openInBrowser(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== appOrigin) {
      event.preventDefault();
      openInBrowser(url);
    }
  });

  win.webContents.on('did-fail-load', async (_e, errorCode, _desc, _url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return; // -3 = the load was cancelled by a newer one
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      title: 'UMatch',
      message: 'UMatch cannot connect.',
      detail: 'Check your internet connection and try again.',
      buttons: ['Try again', 'Quit'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) win.loadURL(APP_URL);
    else app.quit();
  });

  win.loadURL(APP_URL);
}

if (!app.requestSingleInstanceLock()) {
  app.quit(); // a second copy would only open a second login
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    if (!configured) {
      dialog.showErrorBox('UMatch', 'The website address is not set. Open desktop/main.js and replace APP_URL with your Vercel address.');
      app.quit();
      return;
    }
    Menu.setApplicationMenu(null);
    // The website needs no camera, microphone, location or notification access from this window.
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    createWindow();
  });

  app.on('window-all-closed', () => app.quit());
}
