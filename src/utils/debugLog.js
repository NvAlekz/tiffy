const MAX_LOGS = 500;
const LOG_CATEGORIES = [
  'INFO', 'WARN', 'ERROR', 'IPC', 'SHORTCUT', 'FIREBASE', 'GEMINI', 'THEME', 'STORAGE', 'WINDOW'
];

let logs = [];
let listeners = [];

function addLog(category, message, data = null) {
  if (!LOG_CATEGORIES.includes(category)) category = 'INFO';
  
  const entry = {
    id: Date.now() + Math.random(),
    timestamp: new Date().toISOString(),
    category,
    message,
    data: data ? JSON.parse(JSON.stringify(data, null, 2)) : null,
  };
  
  logs.push(entry);
  if (logs.length > MAX_LOGS) logs.shift();
  
  listeners.forEach(cb => cb(entry));
  
  // Also log to native console
  const prefix = `[${category}]`;
  if (category === 'ERROR') console.error(prefix, message, data ?? '');
  else if (category === 'WARN') console.warn(prefix, message, data ?? '');
  else console.log(prefix, message, data ?? '');
}

function getLogs() {
  return [...logs].reverse(); // newest first
}

function clearLogs() {
  logs = [];
  notifyListeners({ type: 'CLEARED' });
}

function subscribe(callback) {
  listeners.push(callback);
  return () => {
    listeners = listeners.filter(cb => cb !== callback);
  };
}

function notifyListeners(event) {
  listeners.forEach(cb => cb(event));
}

// Pre-defined loggers for common categories
export const debugLog = {
  info: (msg, data) => addLog('INFO', msg, data),
  warn: (msg, data) => addLog('WARN', msg, data),
  error: (msg, data) => addLog('ERROR', msg, data),
  ipc: (msg, data) => addLog('IPC', msg, data),
  shortcut: (msg, data) => addLog('SHORTCUT', msg, data),
  firebase: (msg, data) => addLog('FIREBASE', msg, data),
  gemini: (msg, data) => addLog('GEMINI', msg, data),
  theme: (msg, data) => addLog('THEME', msg, data),
  storage: (msg, data) => addLog('STORAGE', msg, data),
  window: (msg, data) => addLog('WINDOW', msg, data),
  
  // Utility methods
  getLogs,
  clearLogs,
  subscribe,
  
  // Log shortcut registration result
  shortcutRegistered: (name, accelerator, success, error = null) => {
    if (success) {
      addLog('SHORTCUT', `Registered: ${name} = ${accelerator}`, { name, accelerator, success: true });
    } else {
      addLog('SHORTCUT', `FAILED to register: ${name} = ${accelerator}`, { name, accelerator, success: false, error: error?.message ?? error });
    }
  },
  
  // Log shortcut trigger
  shortcutTriggered: (name, accelerator, state = {}) => {
    addLog('SHORTCUT', `Triggered: ${name} (${accelerator})`, { name, accelerator, ...state });
  },
};

export default debugLog;