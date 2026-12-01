import { getApps, initializeApp } from 'firebase/app';
import { forceLongPolling, getDatabase, goOffline, goOnline, onValue, ref } from 'firebase/database';
import debugLog from '../utils/debugLog';

const ENV_NAMES = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  databaseURL: 'VITE_FIREBASE_DATABASE_URL',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  appId: 'VITE_FIREBASE_APP_ID',
};

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

function isPlaceholder(value) {
  if (!value || !String(value).trim()) return true;
  const normalized = String(value).trim();
  if (/^(tu[-_]|your[-_]|xxx|change[-_]?me|\.\.\.)/i.test(normalized)) return true;
  return /tu-proyecto|tu-api-key|123456789012|abcdef123456|your-/i.test(normalized);
}

export const missingConfigKeys = Object.entries(ENV_NAMES)
  .filter(([key]) => isPlaceholder(firebaseConfig[key]))
  .map(([, envName]) => envName);

export const isFirebaseConfigured = missingConfigKeys.length === 0;

let serverTimeOffset = 0;
let db = null;
let initError = null;

/*
 * Connection watchdog
 * -------------------
 * Realtime Database keeps a WebSocket open. On mobile hotspots and behind
 * roaming NATs that socket can die silently: the client never sees a close
 * event, `.info/connected` stays false forever and every write just hangs.
 * Firebase's own retry loop can sit in that state for many minutes.
 *
 * The watchdog reacts to `.info/connected === false` with a 5s (then 8/11/15s)
 * goOffline -> goOnline cycle, which throws away the dead socket and makes the
 * client dial from scratch. It also recycles on `window.online` and when the
 * window becomes visible again after being backgrounded.
 */

const RECONNECT_KICK_MS = 400;
const WATCHDOG_DELAYS_MS = [5000, 8000, 11000, 15000];
const HTTPS_PROBE_DELAY_MS = 4000;
const HTTPS_PROBE_TIMEOUT_MS = 4000;
const LONG_POLLING_FALLBACK_MS = 8000;
const FORCE_LP_STORAGE_KEY = 'tiffy_force_lp';

const watchdog = {
  connected: null,
  simulated: false,
  attempts: 0,
  lastRecycleAt: null,
  lastProbe: null,
  watchTimer: null,
  kickTimer: null,
  probeTimer: null,
  lpTimer: null,
};

const watchdogListeners = new Set();

function getConnectionSnapshot() {
  return {
    connected: watchdog.connected,
    simulated: watchdog.simulated,
    attempts: watchdog.attempts,
    lastRecycleAt: watchdog.lastRecycleAt,
    lastProbe: watchdog.lastProbe,
  };
}

function notifyWatchdog() {
  const snapshot = getConnectionSnapshot();
  watchdogListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // A debug listener must never break the watchdog.
    }
  });
}

export function getConnectionDebugState() {
  return getConnectionSnapshot();
}

export function subscribeToConnectionDebug(listener) {
  watchdogListeners.add(listener);
  listener(getConnectionSnapshot());
  return () => {
    watchdogListeners.delete(listener);
  };
}

/*
 * Long-polling fallback
 * ---------------------
 * Some mobile hotspots (and NATs that reset long-lived sockets) allow plain
 * HTTPS but silently kill the `wss://` upgrade. Firebase keeps retrying the
 * WebSocket forever, so `.info/connected` never turns true.
 *
 * When that happens for more than 8s while an HTTPS ping still succeeds, we
 * remember the choice in localStorage and reload once: on boot Firebase is
 * started with `forceLongPolling()`, which rides the HTTPS connection that is
 * already known to work.
 */

export function isForceLongPollingEnabled() {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(FORCE_LP_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setForceLongPolling(enabled) {
  if (typeof window === 'undefined') return false;

  const next = Boolean(enabled);
  try {
    if (next) window.localStorage.setItem(FORCE_LP_STORAGE_KEY, '1');
    else window.localStorage.removeItem(FORCE_LP_STORAGE_KEY);
  } catch (error) {
    debugLog.error('No se pudo guardar el modo HTTP Long-Polling', error);
    return false;
  }

  debugLog.firebase(
    next ? 'HTTP Long-Polling activado: recargando la app' : 'HTTP Long-Polling desactivado: recargando la app',
    { value: next },
  );
  window.location.reload();
  return next;
}

function clearTimer(key) {
  if (watchdog[key]) {
    clearTimeout(watchdog[key]);
    watchdog[key] = null;
  }
}

function clearAllTimers() {
  clearTimer('watchTimer');
  clearTimer('kickTimer');
  clearTimer('probeTimer');
  clearTimer('lpTimer');
}

function recycleSocket(database, reason) {
  if (!database) return false;

  clearTimer('kickTimer');

  try {
    goOffline(database);
    watchdog.lastRecycleAt = Date.now();
    debugLog.firebase(`Socket cerrado (${reason})`, { reason, attempt: watchdog.attempts });
  } catch (error) {
    debugLog.error('goOffline falló al reciclar el socket', error);
    return false;
  }

  watchdog.kickTimer = setTimeout(() => {
    watchdog.kickTimer = null;
    if (watchdog.simulated) {
      debugLog.firebase('goOnline omitido: la simulación de caída está activa');
      return;
    }
    try {
      goOnline(database);
      debugLog.firebase(`goOnline enviado (${reason})`, { reason, attempt: watchdog.attempts });
    } catch (error) {
      debugLog.error('goOnline falló al reciclar el socket', error);
    }
  }, RECONNECT_KICK_MS);

  notifyWatchdog();
  return true;
}

function scheduleWatchdog(database) {
  if (!database || watchdog.simulated || watchdog.watchTimer) return;

  const delay = WATCHDOG_DELAYS_MS[Math.min(watchdog.attempts, WATCHDOG_DELAYS_MS.length - 1)];
  debugLog.warn(
    `Sin conexión con Firebase: reciclando el socket en ${Math.round(delay / 1000)}s (intento ${watchdog.attempts + 1})`,
    { delayMs: delay, attempt: watchdog.attempts + 1 },
  );

  watchdog.watchTimer = setTimeout(() => {
    watchdog.watchTimer = null;
    if (!database || watchdog.simulated || watchdog.connected === true) return;
    watchdog.attempts += 1;
    recycleSocket(database, 'watchdog');
    scheduleWatchdog(database);
  }, delay);
}

async function probeHttps() {
  const base = String(firebaseConfig.databaseURL || '').replace(/\/$/, '');
  if (!base) return;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), HTTPS_PROBE_TIMEOUT_MS);
  const startedAt = Date.now();

  try {
    const response = await fetch(`${base}/.json?shallow=true`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    watchdog.lastProbe = {
      ok: true,
      status: response.status,
      ms: Date.now() - startedAt,
      at: Date.now(),
    };
    debugLog.warn(
      `HTTPS sí llega a Firebase (HTTP ${response.status}, ${watchdog.lastProbe.ms}ms) pero el WebSocket wss:// sigue caído: probable NAT/hotspot bloqueando la conexión persistente`,
      watchdog.lastProbe,
    );
  } catch (error) {
    const reason = error?.name === 'AbortError' ? 'timeout' : String(error?.message || error);
    watchdog.lastProbe = {
      ok: false,
      status: null,
      ms: Date.now() - startedAt,
      at: Date.now(),
      error: reason,
    };
    debugLog.warn(
      'HTTPS tampoco llega a Firebase: la red no tiene salida a internet (hotspot sin datos, DNS roto o captive portal)',
      watchdog.lastProbe,
    );
  } finally {
    clearTimeout(timeoutId);
    notifyWatchdog();
  }
}

function scheduleHttpsProbe(database) {
  if (!database || watchdog.simulated || watchdog.probeTimer) return;
  if (!firebaseConfig.databaseURL) return;

  watchdog.probeTimer = setTimeout(() => {
    watchdog.probeTimer = null;
    if (watchdog.connected === true || watchdog.simulated) return;
    void probeHttps();
  }, HTTPS_PROBE_DELAY_MS);
}

async function maybeSwitchToLongPolling(database) {
  if (!database || watchdog.simulated || watchdog.connected === true) return;
  if (isForceLongPollingEnabled()) return;

  await probeHttps();

  if (!database || watchdog.simulated || watchdog.connected === true) return;
  if (!watchdog.lastProbe?.ok) return;

  try {
    window.localStorage.setItem(FORCE_LP_STORAGE_KEY, '1');
  } catch (error) {
    debugLog.error('No se pudo activar el HTTP Long-Polling en localStorage', error);
    return;
  }

  debugLog.warn('WebSocket bloqueado por red móvil: cambiando a HTTP Long-Polling', {
    probe: watchdog.lastProbe,
    afterMs: LONG_POLLING_FALLBACK_MS,
  });
  window.location.reload();
}

function scheduleLongPollingFallback(database) {
  if (!database || watchdog.simulated || watchdog.lpTimer) return;
  if (!firebaseConfig.databaseURL) return;
  if (isForceLongPollingEnabled()) return;

  watchdog.lpTimer = setTimeout(() => {
    watchdog.lpTimer = null;
    if (watchdog.connected === true || watchdog.simulated) return;
    void maybeSwitchToLongPolling(database);
  }, LONG_POLLING_FALLBACK_MS);
}

function recycleNow(database, reason) {
  if (!database) return;
  clearTimer('watchTimer');
  clearTimer('probeTimer');
  watchdog.attempts = 0;
  recycleSocket(database, reason);
  scheduleWatchdog(database);
}

function startConnectionMonitor(database) {
  return onValue(
    ref(database, '.info/connected'),
    (snapshot) => {
      const next = snapshot.val() === true;
      const previous = watchdog.connected;
      watchdog.connected = next;

      if (next) {
        const recoveredAfter = watchdog.attempts;
        watchdog.attempts = 0;
        clearTimer('watchTimer');
        clearTimer('probeTimer');
        clearTimer('lpTimer');
        if (previous === false) {
          debugLog.firebase(
            recoveredAfter > 0
              ? `WebSocket reconectado tras ${recoveredAfter} reciclaje(s)`
              : 'WebSocket conectado',
          );
        }
      } else if (previous !== false) {
        debugLog.firebase('.info/connected = false', { simulated: watchdog.simulated });
        if (watchdog.simulated) {
          debugLog.firebase('Watchdog en pausa: la simulación de caída está activa');
        } else {
          scheduleHttpsProbe(database);
          scheduleWatchdog(database);
          scheduleLongPollingFallback(database);
        }
      }

      notifyWatchdog();
    },
    (error) => {
      watchdog.connected = false;
      debugLog.error('No se pudo observar .info/connected', error);
      notifyWatchdog();
    },
  );
}

/*
 * Debug hooks
 * -----------
 * `setOfflineSimulation` is what the 🐞 panel toggles to reproduce a hotspot:
 * it pauses the watchdog so the connection stays down until the toggle is off.
 */

export function isOfflineSimulationActive() {
  return watchdog.simulated;
}

export function setOfflineSimulation(database, enabled) {
  const target = database ?? db;
  if (!target) {
    debugLog.error('Simulador de red: Firebase no está configurado');
    return false;
  }

  const next = Boolean(enabled);
  clearAllTimers();
  watchdog.simulated = next;
  watchdog.attempts = 0;

  if (next) {
    try {
      goOffline(target);
    } catch (error) {
      debugLog.error('goOffline falló al simular la caída', error);
    }
    debugLog.warn('Simulación de caída activada (goOffline): watchdog en pausa hasta desactivarla');
  } else {
    try {
      goOnline(target);
    } catch (error) {
      debugLog.error('goOnline falló al salir de la simulación', error);
    }
    debugLog.firebase('Simulación desactivada: goOnline enviado, verificando recuperación automática');
    scheduleWatchdog(target);
    scheduleHttpsProbe(target);
    scheduleLongPollingFallback(target);
  }

  notifyWatchdog();
  return next;
}

export function forceReconnect(database) {
  const target = database ?? db;
  if (!target) {
    debugLog.error('Forzar reconexión: Firebase no está configurado');
    return false;
  }

  if (watchdog.simulated) {
    debugLog.warn('Reconexión forzada: la simulación de caída está activa, desactívala para volver a conectar');
  } else {
    debugLog.firebase('Reconexión forzada manualmente desde la consola');
  }

  recycleNow(target, 'manual');
  return true;
}

function installNetworkListeners() {
  if (typeof window === 'undefined') return;

  window.addEventListener('online', () => {
    if (!db || watchdog.simulated) return;
    debugLog.firebase('El navegador recuperó la red (online): reciclando socket');
    recycleNow(db, 'window.online');
  });

  document.addEventListener('visibilitychange', () => {
    if (!db || watchdog.simulated) return;
    if (document.visibilityState !== 'visible') return;
    if (watchdog.connected === true) return;
    debugLog.firebase('App visible de nuevo: reciclando socket por si el NAT lo dejó colgado');
    recycleNow(db, 'visibilitychange');
  });
}

if (isFirebaseConfigured) {
  try {
    // Must run before getDatabase: it decides which transport the
    // persistent connection is allowed to use.
    if (isForceLongPollingEnabled()) {
      try {
        forceLongPolling();
        debugLog.firebase('Iniciando Firebase en modo HTTP Long-Polling');
      } catch (error) {
        debugLog.error('No se pudo iniciar Firebase en HTTP Long-Polling', error);
      }
    }

    const app = getApps()[0] ?? initializeApp(firebaseConfig);
    db = getDatabase(app);

    onValue(
      ref(db, '.info/serverTimeOffset'),
      (snapshot) => {
        const offset = Number(snapshot.val());
        serverTimeOffset = Number.isFinite(offset) ? offset : 0;
      },
      () => {
        // Offset is optional; fall back to local time if it fails.
      },
    );

    startConnectionMonitor(db);
    installNetworkListeners();
  } catch (error) {
    initError = error instanceof Error ? error : new Error(String(error));
  }
}

export function getServerNow() {
  return Date.now() + serverTimeOffset;
}

export { db, initError };
