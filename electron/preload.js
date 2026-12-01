'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') {
    throw new TypeError('El listener debe ser una función.');
  }
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const api = {
  getState: () => ipcRenderer.invoke('tiffy:get-state'),
  toggleGhostMode: () => ipcRenderer.invoke('tiffy:toggle-ghost'),
  cycleOpacity: () => ipcRenderer.invoke('tiffy:cycle-opacity'),
  hideWindow: () => ipcRenderer.invoke('tiffy:hide-window'),
  copyText: (text) => ipcRenderer.invoke('tiffy:copy-text', text),
  copyImage: (dataUrl) => ipcRenderer.invoke('tiffy:copy-image', dataUrl),
  setOpacity: (opacity) => ipcRenderer.invoke('tiffy:set-opacity', opacity),
  setTheme: (theme) => ipcRenderer.invoke('tiffy:set-theme', theme),
  captureScreen: () => ipcRenderer.invoke('tiffy:capture-screen'),
  proxyFetch: (payload) => ipcRenderer.invoke('proxy-fetch', payload),
  getVersion: () => ipcRenderer.invoke('tiffy:get-version'),
  updateShortcuts: (shortcuts) => ipcRenderer.invoke('tiffy:update-shortcuts', shortcuts),
  pauseShortcuts: () => ipcRenderer.invoke('tiffy:pause-shortcuts'),
  resumeShortcuts: () => ipcRenderer.invoke('tiffy:resume-shortcuts'),
  getShortcuts: () => ipcRenderer.invoke('tiffy:get-shortcuts'),
  installUpdate: (downloadUrl) => ipcRenderer.invoke('tiffy:install-update', downloadUrl),
  quit: () => ipcRenderer.send('tiffy:quit'),
  onGhostModeChange: (callback) => subscribe('tiffy:ghost-mode', callback),
  onOpacityChange: (callback) => subscribe('tiffy:opacity', callback),
  onThemeChange: (callback) => subscribe('tiffy:theme-changed', callback),
  onUpdateProgress: (callback) => subscribe('tiffy:update-progress', callback),
  onShortcutCaptureAskAI: (callback) => subscribe('shortcut-capture-ask-ai', callback),
  onShortcutCaptureSelf: (callback) => subscribe('shortcut-capture-self', callback),
  onShortcutCaptureRemote: (callback) => subscribe('shortcut-capture-remote', callback),
  onDebugLog: (callback) => subscribe('debug-log', callback),
  notifyModalOpen: () => ipcRenderer.send('tiffy:modal-open'),
  notifyModalClose: () => ipcRenderer.send('tiffy:modal-close'),
  // New channels for shortcut results
  onShortcutCaptureSelfResult: (callback) => subscribe('shortcut-capture-self-result', callback),
  onShortcutCaptureRemoteTrigger: (callback) => subscribe('shortcut-capture-remote-trigger', callback),
};

contextBridge.exposeInMainWorld('tiffy', Object.freeze(api));
