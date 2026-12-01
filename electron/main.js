'use strict';

const {
  app,
  BrowserWindow,
  clipboard,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  session,
  shell,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const isDev = Boolean(DEV_SERVER_URL) && !app.isPackaged;

// Isolate dev userData to prevent cache collision with production
if (isDev) {
  app.setPath('userData', path.join(app.getPath('appData'), 'tiffy-dev'));
}

const WINDOW_WIDTH = 380;
const WINDOW_HEIGHT = 550;
const WINDOW_MARGIN = 24;
const OPACITY_LEVELS = [1.0, 0.75, 0.45, 0.20];

const DEFAULT_SHORTCUTS = {
  toggleWindow: 'CommandOrControl+1',
  toggleGhost: 'CommandOrControl+2',
  cycleOpacity: 'CommandOrControl+3',
  captureAskAI: 'CommandOrControl+4',
  captureSelfToChat: 'CommandOrControl+5',
  captureRemoteToChat: 'CommandOrControl+6',
};

let mainWindow = null;
let localServer = null;
let isQuitting = false;
let clickThrough = false;
let opacityIndex = 0;
let registeredShortcuts = { ...DEFAULT_SHORTCUTS };
let shortcutHandlers = {};
let modalOpen = false;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function startDistServer(distDir) {
  const resolvedRoot = path.resolve(distDir);
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
      const relativePath = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
      let targetPath = path.resolve(resolvedRoot, relativePath);

      if (!targetPath.startsWith(resolvedRoot) || !fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
        targetPath = path.join(resolvedRoot, 'index.html');
      }

      fs.readFile(targetPath, (err, data) => {
        if (err) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Internal Server Error');
          return;
        }
        const ext = path.extname(targetPath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });

    server.listen(0, '127.0.0.1', () => {
      localServer = server;
      const addr = server.address();
      resolve(`http://127.0.0.1:${addr.port}`);
    });

    server.on('error', reject);
  });
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function sendDebugLog(category, message, data = null) {
  sendToRenderer('debug-log', { category, message, data, timestamp: new Date().toISOString() });
}

function currentState() {
  return {
    ghostMode: clickThrough,
    opacity: OPACITY_LEVELS[opacityIndex],
    visible: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()),
    contentProtected: true,
    platform: process.platform,
    version: app.getVersion(),
  };
}

function setGhostMode(enabled) {
  clickThrough = Boolean(enabled);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setIgnoreMouseEvents(clickThrough, { forward: true });
    sendToRenderer('tiffy:ghost-mode', clickThrough);
  }
  sendDebugLog('WINDOW', `Ghost mode ${enabled ? 'enabled' : 'disabled'}`);
  return currentState();
}

function cycleOpacity() {
  opacityIndex = (opacityIndex + 1) % OPACITY_LEVELS.length;
  const opacity = OPACITY_LEVELS[opacityIndex];
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setOpacity(opacity);
    sendToRenderer('tiffy:opacity', opacity);
  }
  sendDebugLog('WINDOW', `Opacity changed to ${Math.round(opacity * 100)}%`);
  return currentState();
}

function toggleVisibility() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isVisible()) {
    mainWindow.hide();
    sendDebugLog('WINDOW', 'Window hidden');
  } else {
    mainWindow.showInactive();
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    sendDebugLog('WINDOW', 'Window shown (inactive)');
  }
}

function registerShortcut(name, accelerator, handler) {
  if (shortcutHandlers[name]) {
    globalShortcut.unregister(registeredShortcuts[name]);
  }
  registeredShortcuts[name] = accelerator;
  shortcutHandlers[name] = handler;
  let registered = false;
  try {
    registered = globalShortcut.register(accelerator, handler);
  } catch (error) {
    console.warn(`[tiffy] Invalid shortcut ${accelerator} for ${name}:`, error.message);
  }

  const logData = { name, accelerator, success: registered };
  if (!registered) {
    logData.error = 'Registration failed (possibly blocked by OS or conflict)';
    console.warn(`[tiffy] Failed to register shortcut ${accelerator} for ${name}`);
  } else {
    console.log(`[tiffy] Registered shortcut: ${name} = ${accelerator}`);
  }
  sendDebugLog('SHORTCUT', registered ? 'Shortcut registered' : 'Shortcut registration FAILED', logData);
  return registered;
}

function registerGlobalShortcuts() {
  const results = {};
  results.toggleWindow = registerShortcut('toggleWindow', registeredShortcuts.toggleWindow, () => {
    console.log('[SHORTCUT] Fired: toggleWindow');
    toggleVisibility();
  });
  results.toggleGhost = registerShortcut('toggleGhost', registeredShortcuts.toggleGhost, () => {
    console.log('[SHORTCUT] Fired: toggleGhost');
    setGhostMode(!clickThrough);
  });
  results.cycleOpacity = registerShortcut('cycleOpacity', registeredShortcuts.cycleOpacity, () => {
    console.log('[SHORTCUT] Fired: cycleOpacity');
    cycleOpacity();
  });
  results.captureAskAI = registerShortcut('captureAskAI', registeredShortcuts.captureAskAI, () => {
    console.log('[SHORTCUT] Fired: captureAskAI');
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.showInactive();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
    }
    sendToRenderer('shortcut-capture-ask-ai', {});
  });
  results.captureSelfToChat = registerShortcut('captureSelfToChat', registeredShortcuts.captureSelfToChat, () => {
    console.log('[SHORTCUT] Fired: captureSelfToChat');
    handleCaptureSelfToChat();
  });
  results.captureRemoteToChat = registerShortcut('captureRemoteToChat', registeredShortcuts.captureRemoteToChat, () => {
    console.log('[SHORTCUT] Fired: captureRemoteToChat');
    handleCaptureRemoteToChat();
  });
  return results;
}

function unregisterAllShortcuts() {
  globalShortcut.unregisterAll();
  shortcutHandlers = {};
}

function reRegisterAllShortcuts() {
  unregisterAllShortcuts();
  return registerGlobalShortcuts();
}

async function handleCaptureSelfToChat() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  sendDebugLog('SHORTCUT', 'captureSelfToChat triggered');
  sendToRenderer('shortcut-capture-self', {});
}

async function handleCaptureRemoteToChat() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  sendDebugLog('SHORTCUT', 'captureRemoteToChat triggered');
  sendToRenderer('shortcut-capture-remote', {});
}

async function captureScreen() {
  if (!mainWindow || mainWindow.isDestroyed()) return null;
  try {
    const { size, scaleFactor = 1 } = screen.getPrimaryDisplay();
    const width = Math.round(size.width * scaleFactor);
    const height = Math.round(size.height * scaleFactor);
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width, height },
    });
    if (sources.length === 0) return null;
    const screenshot = sources[0].thumbnail;
    const dataUrl = screenshot.toDataURL('image/png');
    sendDebugLog('IPC', 'Screen capture successful', { length: dataUrl.length, width, height, scaleFactor });
    return dataUrl;
  } catch (error) {
    sendDebugLog('ERROR', 'Screen capture failed', { error: error.message });
    console.error('[tiffy] Screen capture failed:', error);
    return null;
  }
}

async function downloadFile(url, destPath, onProgress) {
  const res = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'Tiffy-Updater' },
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error('Download URL returned HTML (likely a GitHub tag page or Google Drive page), not a binary');
  }

  const total = parseInt(res.headers.get('content-length') || '0', 10);
  let downloaded = 0;

  const file = fs.createWriteStream(destPath);
  const reader = res.body.getReader();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      file.write(Buffer.from(value));
      downloaded += value.length;
      if (total > 0 && onProgress) {
        onProgress(Math.round((downloaded / total) * 100));
      }
    }
    await new Promise((resolve, reject) => {
      file.end((err) => (err ? reject(err) : resolve()));
    });
    return destPath;
  } catch (err) {
    fs.unlink(destPath, () => {});
    throw err;
  }
}

function registerIpcHandlers() {
  ipcMain.handle('tiffy:get-state', () => currentState());
  ipcMain.handle('tiffy:toggle-ghost', () => setGhostMode(!clickThrough));
  ipcMain.handle('tiffy:cycle-opacity', () => cycleOpacity());
  ipcMain.handle('tiffy:hide-window', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
    return currentState();
  });
  ipcMain.handle('tiffy:copy-text', (_event, text) => {
    if (typeof text !== 'string' || text.length === 0) return false;
    clipboard.writeText(text.slice(0, 20000));
    return true;
  });
  ipcMain.handle('tiffy:copy-image', async (_event, dataUrl) => {
    try {
      if (!dataUrl || !dataUrl.startsWith('data:image/')) return false;
      const base64 = dataUrl.split(',')[1];
      const buffer = Buffer.from(base64, 'base64');
      const img = nativeImage.createFromBuffer(buffer);
      clipboard.writeImage(img);
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('tiffy:set-opacity', (_event, opacity) => {
    const idx = OPACITY_LEVELS.findIndex((o) => Math.abs(o - opacity) < 0.01);
    if (idx >= 0) opacityIndex = idx;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setOpacity(opacity);
      sendToRenderer('tiffy:opacity', opacity);
    }
    return currentState();
  });
  ipcMain.handle('tiffy:set-theme', (_event, theme) => {
    sendToRenderer('tiffy:theme-changed', theme);
    sendDebugLog('THEME', `Theme changed to ${theme}`);
    return { success: true };
  });
  ipcMain.handle('tiffy:capture-screen', async () => {
    return await captureScreen();
  });
  ipcMain.handle('proxy-fetch', async (_e, { url, method = 'POST', headers, body }) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
      return { ok: false, status: 400, text: JSON.stringify({ error: { message: 'Invalid URL' } }) };
    }
    const upperMethod = String(method || 'POST').toUpperCase();
    const res = await fetch(url, {
      method: upperMethod,
      headers,
      ...(body !== undefined && body !== null && upperMethod !== 'GET' && upperMethod !== 'HEAD'
        ? { body }
        : {}),
    });
    return { ok: res.ok, status: res.status, text: await res.text() };
  });
  ipcMain.handle('tiffy:get-version', () => app.getVersion());
  ipcMain.handle('tiffy:pause-shortcuts', () => {
    unregisterAllShortcuts();
    return { ok: true };
  });
  ipcMain.handle('tiffy:resume-shortcuts', () => {
    const results = registerGlobalShortcuts();
    const failed = Object.keys(results).filter((name) => !results[name]);
    return { ok: failed.length === 0, failed };
  });
  ipcMain.handle('tiffy:update-shortcuts', (_event, shortcuts) => {
    const nextShortcuts = { ...registeredShortcuts };
    for (const [name, accelerator] of Object.entries(shortcuts || {})) {
      if (DEFAULT_SHORTCUTS[name] && typeof accelerator === 'string' && accelerator.trim()) {
        nextShortcuts[name] = accelerator.trim();
      }
    }
    registeredShortcuts = nextShortcuts;
    const results = reRegisterAllShortcuts();
    const failed = Object.keys(results).filter((name) => !results[name]);
    return { ok: failed.length === 0, failed, shortcuts: { ...registeredShortcuts } };
  });
  ipcMain.handle('tiffy:get-shortcuts', () => ({ ...registeredShortcuts, defaults: DEFAULT_SHORTCUTS }));
  ipcMain.on('tiffy:quit', () => app.quit());
  ipcMain.handle('tiffy:install-update', async (_event, downloadUrl) => {
    try {
      const tempDir = app.getPath('temp');
      const fileName = `Tiffy-${app.getVersion()}-update.exe`;
      const filePath = path.join(tempDir, fileName);
      await downloadFile(downloadUrl, filePath, (progress) => {
        sendToRenderer('tiffy:update-progress', progress);
      });

      // Verify file exists and is at least 1 MB (basic sanity check)
      const stats = fs.statSync(filePath);
      if (stats.size < 1000000) {
        throw new Error(`Downloaded file too small (${stats.size} bytes), likely not a valid installer`);
      }

      const openErr = await shell.openPath(filePath);
      if (openErr) {
        throw new Error(openErr);
      }

      app.quit();
      return { success: true };
    } catch (error) {
      console.error('[tiffy] Update install failed:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.on('tiffy:modal-open', () => { modalOpen = true; });
  ipcMain.on('tiffy:modal-close', () => { modalOpen = false; });

  ipcMain.on('tiffy:self-capture-result', (_event, { roomCode, alias, senderId, dataUrl }) => {
    // The renderer will handle sending to Firebase
  });
}

// Idempotent window reveal - safe to call multiple times
function revealMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isVisible()) {
    mainWindow.focus();
    return;
  }
  mainWindow.setContentProtection(true);
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.center();
  mainWindow.setOpacity(1.0);
  mainWindow.show();
  mainWindow.focus();
  console.log('[tiffy] Window revealed');
}

async function createWindow() {
  console.log('[tiffy] Creating main window...');

  mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    minWidth: 300,
    minHeight: 380,
    show: false,
    frame: false,
    transparent: true,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    roundedCorners: false,
    backgroundColor: '#00000000',
    title: 'Tiffy',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged,
      navigateOnDragDrop: false,
    },
  });

  mainWindow.setSkipTaskbar(true);
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setContentProtection(true);
  mainWindow.setOpacity(OPACITY_LEVELS[opacityIndex]);

  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });

  mainWindow.once('ready-to-show', () => {
    console.log('[tiffy] Window ready to show');
    revealMainWindow();
  });

  // Fallback: force reveal after 2.5s if ready-to-show never fires
  setTimeout(revealMainWindow, 2500);

  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    if (modalOpen) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    mainWindow.hide();
  });

  mainWindow.on('blur', () => {
    if (modalOpen) return;
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
    const currentUrl = mainWindow.webContents.getURL();
    if (navigationUrl !== currentUrl) event.preventDefault();
  });

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    console.error(`[tiffy] Failed to load: ${errorDescription} (code: ${errorCode}) for ${validatedURL}`);
    sendDebugLog('ERROR', `Failed to load: ${errorDescription}`, { errorCode, url: validatedURL });

    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed() && isDev) {
        console.log('[tiffy] Retrying load...');
        mainWindow.loadURL(DEV_SERVER_URL);
      }
    }, 1000);
  });

  mainWindow.webContents.on('render-process-gone', (event, details) => {
    console.error('[tiffy] Render process gone:', details);
    sendDebugLog('ERROR', 'Render process gone', { reason: details.reason, exitCode: details.exitCode });

    if (!app.isPackaged && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.openDevTools({ mode: 'detach' });
    }
  });

  mainWindow.webContents.on('unresponsive', () => {
    console.warn('[tiffy] Renderer unresponsive');
    sendDebugLog('WARN', 'Renderer unresponsive');
  });

  mainWindow.webContents.on('responsive', () => {
    console.log('[tiffy] Renderer responsive again');
    sendDebugLog('INFO', 'Renderer responsive again');
  });

  if (isDev) {
    mainWindow.webContents.on('console-message', (event) => {
      const { level, message, line, sourceId } = event;
      if (level === 'error' || level === 0) {
        console.error(`[tiffy:renderer] ${message} (${sourceId}:${line})`);
      } else if (level === 1) {
        console.warn(`[tiffy:renderer] ${message} (${sourceId}:${line})`);
      } else {
        console.log(`[tiffy:renderer] ${message} (${sourceId}:${line})`);
      }
    });
  }

  if (isDev) {
    console.log('[tiffy] Loading dev server:', DEV_SERVER_URL);
    mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    const distPath = path.join(__dirname, '..', 'dist');
    try {
      const localUrl = await startDistServer(distPath);
      console.log('[tiffy] Loading production server:', localUrl);
      await mainWindow.loadURL(localUrl);
    } catch (err) {
      console.error('[tiffy] Local server failed, falling back to loadFile:', err);
      const indexPath = path.join(distPath, 'index.html');
      console.log('[tiffy] Loading production file:', indexPath);
      await mainWindow.loadFile(indexPath);
    }
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  console.log('[tiffy] Another instance is already running, quitting');
  app.quit();
} else {
  app.setAppUserModelId('com.tiffy.desktop');

  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    revealMainWindow();
  });

  app.whenReady().then(async () => {
    console.log('[tiffy] App ready, initializing...');
    Menu.setApplicationMenu(null);
    registerIpcHandlers();
    await createWindow();
    registerGlobalShortcuts();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('window-all-closed', () => {
    app.quit();
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    if (localServer) localServer.close();
  });
}