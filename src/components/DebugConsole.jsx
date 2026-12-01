import { useCallback, useEffect, useRef, useState } from 'react';
import { Bug, X, Copy, Trash2, Monitor, RotateCcw, ChevronDown, ChevronUp, Terminal, WifiOff, Signal } from 'lucide-react';
import { cn } from '../lib/utils';
import { debugLog } from '../utils/debugLog';
import {
  db as firebaseDb,
  forceReconnect,
  getConnectionDebugState,
  isForceLongPollingEnabled,
  isOfflineSimulationActive,
  setForceLongPolling,
  setOfflineSimulation,
  subscribeToConnectionDebug,
} from '../lib/firebase';

const CATEGORY_COLORS = {
  INFO: 'text-sky-300',
  WARN: 'text-amber-300',
  ERROR: 'text-rose-300',
  IPC: 'text-violet-300',
  SHORTCUT: 'text-emerald-300',
  FIREBASE: 'text-orange-300',
  GEMINI: 'text-purple-300',
  THEME: 'text-pink-300',
  STORAGE: 'text-cyan-300',
  WINDOW: 'text-lime-300',
};

const CATEGORY_BG = {
  INFO: 'bg-sky-500/10',
  WARN: 'bg-amber-500/10',
  ERROR: 'bg-rose-500/10',
  IPC: 'bg-violet-500/10',
  SHORTCUT: 'bg-emerald-500/10',
  FIREBASE: 'bg-orange-500/10',
  GEMINI: 'bg-purple-500/10',
  THEME: 'bg-pink-500/10',
  STORAGE: 'bg-cyan-500/10',
  WINDOW: 'bg-lime-500/10',
};

export default function DebugConsole({ open, onClose, desktop, shortcuts, theme }) {
  const [logs, setLogs] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [autoScroll, setAutoScroll] = useState(true);
  const [showState, setShowState] = useState(false);
  const [network, setNetwork] = useState(() => getConnectionDebugState());
  const [httpMode, setHttpMode] = useState(() => isForceLongPollingEnabled());
  const logContainerRef = useRef(null);
  const unsubscribeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const unsubscribe = subscribeToConnectionDebug(setNetwork);
    return unsubscribe;
  }, [open]);

  // Safety: never leave the app offline because the panel was closed while
  // the hotspot simulation was still running.
  useEffect(() => {
    if (open) return;
    if (firebaseDb && isOfflineSimulationActive()) {
      setOfflineSimulation(firebaseDb, false);
      debugLog.warn('Simulación de caída desactivada al cerrar la consola');
    }
  }, [open]);

  function toggleNetworkSimulation() {
    if (!firebaseDb) {
      debugLog.error('Simulador de red: Firebase no está configurado');
      return;
    }
    const next = !isOfflineSimulationActive();
    setOfflineSimulation(firebaseDb, next);
    debugLog.info(next ? 'Simulador: conexión pausada a mano' : 'Simulador: conexión restaurada, esperando reconexión');
  }

  function handleForceReconnect() {
    if (!firebaseDb) {
      debugLog.error('Forzar reconexión: Firebase no está configurado');
      return;
    }
    forceReconnect(firebaseDb);
  }

  function toggleHttpMode() {
    const next = !isForceLongPollingEnabled();
    setHttpMode(next);
    debugLog.warn(
      next
        ? 'Modo HTTP (datos móviles) activado: recargando con long-polling'
        : 'Modo HTTP (datos móviles) desactivado: recargando con WebSocket',
    );
    setForceLongPolling(next);
  }

  const getStateSnapshot = useCallback(() => {
    if (!desktop) return { room: 'N/A', alias: 'N/A', hasGeminiKey: false, activeTheme: 'N/A' };

    const ls = typeof window !== 'undefined' ? localStorage : null;
    const session = ls ? JSON.parse(ls.getItem('tiffy:session:v1') || 'null') : null;
    const settings = ls ? JSON.parse(ls.getItem('tiffy:settings:v1') || 'null') : null;

    return {
      room: session?.room ?? 'N/A',
      alias: session?.alias ?? 'N/A',
      hasGeminiKey: Boolean(settings?.geminiApiKey || import.meta.env.VITE_GEMINI_API_KEY),
      activeTheme: theme || 'N/A',
      registeredShortcuts: shortcuts || {},
      desktopAvailable: desktop.available,
      ghostMode: desktop.ghostMode,
      opacity: desktop.opacity,
    };
  }, [desktop, shortcuts, theme]);

  useEffect(() => {
    if (!open) return;

    setLogs(debugLog.getLogs());

    unsubscribeRef.current = debugLog.subscribe((entry) => {
      if (entry.type === 'CLEARED') {
        setLogs([]);
      } else if (entry) {
        setLogs((prev) => [entry, ...prev].slice(0, 500));
      }
    });

    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = 0;
    }

    return () => {
      if (unsubscribeRef.current) unsubscribeRef.current();
    };
  }, [open, autoScroll]);

  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = 0;
    }
  }, [logs, autoScroll]);

  function filteredLogs() {
    if (filter === 'ALL') return logs;
    return logs.filter((l) => l.category === filter);
  }

  function formatTime(iso) {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 });
  }

  async function copyLogs() {
    const text = filteredLogs()
      .map((l) => `[${formatTime(l.timestamp)}] [${l.category}] ${l.message}${l.data ? '\n  ' + JSON.stringify(l.data, null, 2) : ''}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      debugLog.info('Debug logs copied to clipboard');
    } catch {
      debugLog.error('Failed to copy logs');
    }
  }

  function clearLogs() {
    debugLog.clearLogs();
    setLogs([]);
  }

  async function testScreenCapture() {
    if (!desktop?.captureScreen) {
      debugLog.error('desktop.captureScreen not available');
      return;
    }
    debugLog.info('Testing screen capture...');
    try {
      const dataUrl = await desktop.captureScreen();
      if (dataUrl) {
        debugLog.info('Screen capture successful', { length: dataUrl.length, preview: dataUrl.slice(0, 60) + '...' });
      } else {
        debugLog.warn('Screen capture returned null');
      }
    } catch (err) {
      debugLog.error('Screen capture failed', err);
    }
  }

  if (!open) return null;

  const snapshot = getStateSnapshot();

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur" onClick={onClose}>
      <div
        className="w-full max-w-5xl h-[90vh] max-h-[90vh] rounded-2xl border border-[var(--tiffy-border)] bg-[var(--tiffy-glass)] p-0 shadow-2xl shadow-black/80 backdrop-blur-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-[var(--tiffy-border)] bg-[var(--tiffy-bgSecondary)]/50 rounded-t-2xl">
          <div className="flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-lg bg-emerald-500/20 text-emerald-400">
              <Bug size={18} />
            </div>
            <h2 className="text-[14px] font-semibold text-[var(--tiffy-text)]">Consola de Depuraci\u00f3n</h2>
            <span className="px-2 py-0.5 text-[9px] font-mono rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              EN VIVO
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowState(!showState)}
              className="px-2 py-1 rounded-lg text-[10px] font-medium transition bg-[var(--tiffy-border)] text-[var(--tiffy-textMuted)] hover:bg-[var(--tiffy-accent)]/20 hover:text-[var(--tiffy-accent)]"
            >
              {showState ? <ChevronUp size={12} /> : <ChevronDown size={12} />} Estado
            </button>
            <button
              type="button"
              onClick={copyLogs}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium transition bg-[var(--tiffy-border)] text-[var(--tiffy-textMuted)] hover:bg-[var(--tiffy-accent)]/20 hover:text-[var(--tiffy-accent)]"
            >
              <Copy size={12} />
              Copiar
            </button>
            <button
              type="button"
              onClick={clearLogs}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium transition bg-[var(--tiffy-border)] text-[var(--tiffy-textMuted)] hover:bg-rose-500/20 hover:text-rose-300"
            >
              <Trash2 size={12} />
              Limpiar
            </button>
            <button
              type="button"
              onClick={testScreenCapture}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium transition bg-[var(--tiffy-border)] text-[var(--tiffy-textMuted)] hover:bg-[var(--tiffy-accent)]/20 hover:text-[var(--tiffy-accent)]"
            >
              <Monitor size={12} />
              Test Captura
            </button>
            <button
              type="button"
              onClick={onClose}
              className="grid size-8 place-items-center rounded-lg text-[var(--tiffy-textMuted)] hover:bg-[var(--tiffy-border)] hover:text-[var(--tiffy-text)]"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--tiffy-border)] px-4 py-2">
          <span
            className={cn(
              'flex h-6 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium',
              network.simulated
                ? 'bg-amber-500/15 text-amber-300'
                : network.connected === true
                  ? 'bg-emerald-500/12 text-emerald-400'
                  : 'bg-amber-500/12 text-amber-400',
            )}
            title={network.connected === null ? 'Esperando .info/connected' : undefined}
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                network.simulated
                  ? 'bg-amber-400'
                  : network.connected === true
                    ? 'bg-emerald-400'
                    : 'bg-amber-400',
              )}
            />
            {network.simulated
              ? 'Simulando caída'
              : network.connected === true
                ? 'Conectado'
                : network.connected === null
                  ? 'Conectando…'
                  : 'Sin conexión'}
          </span>

          {network.attempts > 0 && (
            <span className="text-[10px] text-[var(--tiffy-textMuted)]">
              {network.attempts} reciclaje{network.attempts === 1 ? '' : 's'}
            </span>
          )}

          {network.lastProbe && (
            <span
              className={cn(
                'text-[10px]',
                network.lastProbe.ok ? 'text-[var(--tiffy-textMuted)]' : 'text-rose-400',
              )}
              title={`Comprobación HTTPS de ${network.lastProbe.ms}ms`}
            >
              HTTPS {network.lastProbe.ok ? `ok ${network.lastProbe.status}` : 'sin salida'}
            </span>
          )}

          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={toggleNetworkSimulation}
              aria-pressed={network.simulated}
              className={cn(
                'flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-medium transition-colors duration-150',
                network.simulated
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'text-[var(--tiffy-textSoft)] hover:bg-[var(--tiffy-border)] hover:text-[var(--tiffy-text)]',
              )}
            >
              <WifiOff size={13} />
              Simular caída / Hotspot
            </button>
            <button
              type="button"
              onClick={handleForceReconnect}
              className="flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-medium text-[var(--tiffy-textSoft)] transition-colors duration-150 hover:bg-[var(--tiffy-border)] hover:text-[var(--tiffy-text)]"
            >
              <RotateCcw size={13} />
              Forzar reconexión
            </button>
            <button
              type="button"
              onClick={toggleHttpMode}
              aria-pressed={httpMode}
              title="Usa HTTP Long-Polling en vez de WebSocket (redes móviles que bloquean wss://)"
              className={cn(
                'flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-medium transition-colors duration-150',
                httpMode
                  ? 'bg-[var(--tiffy-accent)]/15 text-[var(--tiffy-accent)]'
                  : 'text-[var(--tiffy-textSoft)] hover:bg-[var(--tiffy-border)] hover:text-[var(--tiffy-text)]',
              )}
            >
              <Signal size={13} />
              Modo HTTP (Datos móviles)
            </button>
          </div>
        </div>

        {showState && (
          <div className="p-4 border-b border-[var(--tiffy-border)] bg-[var(--tiffy-bgSecondary)]/30">
            <h3 className="text-[11px] font-semibold text-[var(--tiffy-textMuted)] uppercase tracking-wide mb-3">Estado Actual</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[10px] font-mono">
              <div className="flex flex-col">
                <span className="text-[var(--tiffy-textMuted)]">Sala</span>
                <span className="text-[var(--tiffy-text)]">{snapshot.room}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[var(--tiffy-textMuted)]">Alias</span>
                <span className="text-[var(--tiffy-text)]">{snapshot.alias}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[var(--tiffy-textMuted)]">Gemini Key</span>
                <span className={cn('font-medium', snapshot.hasGeminiKey ? 'text-emerald-400' : 'text-rose-400')}>
                  {snapshot.hasGeminiKey ? 'Configurada' : 'Faltante'}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[var(--tiffy-textMuted)]">Tema</span>
                <span className="text-[var(--tiffy-text)] capitalize">{snapshot.activeTheme}</span>
              </div>
              <div className="flex flex-col sm:col-span-2">
                <span className="text-[var(--tiffy-textMuted)]">Desktop</span>
                <span className={cn('font-medium', snapshot.desktopAvailable ? 'text-emerald-400' : 'text-rose-400')}>
                  {snapshot.desktopAvailable ? 'Disponible' : 'No disponible'}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[var(--tiffy-textMuted)]">Ghost Mode</span>
                <span className={cn('font-medium', snapshot.ghostMode ? 'text-emerald-400' : 'text-slate-400')}>
                  {snapshot.ghostMode ? 'ON' : 'OFF'}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[var(--tiffy-textMuted)]">Opacidad</span>
                <span className="text-[var(--tiffy-text)]">{Math.round(snapshot.opacity * 100)}%</span>
              </div>
              <div className="flex flex-col sm:col-span-2">
                <span className="text-[var(--tiffy-textMuted)]">Atajos registrados</span>
                <span className="text-[var(--tiffy-text)] font-mono">{Object.keys(snapshot.registeredShortcuts || {}).length || 0} / 6</span>
              </div>
            </div>

            {Object.keys(snapshot.registeredShortcuts || {}).length > 0 && (
              <details className="mt-3 group">
                <summary className="text-[10px] text-[var(--tiffy-textMuted)] cursor-pointer flex items-center gap-1 select-none">
                  <Terminal size={10} className="transition-transform group-open:rotate-90" />
                  Ver atajos registrados
                </summary>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[9px] font-mono">
                  {Object.entries(snapshot.registeredShortcuts).map(([name, accel]) => (
                    <div key={name} className="flex items-center justify-between px-2 py-1 rounded bg-[var(--tiffy-bg)]">
                      <span className="text-[var(--tiffy-textMuted)] capitalize">{name.replace(/([A-Z])/g, ' $1').trim()}</span>
                      <span className="text-[var(--tiffy-text)]">{accel}</span>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}

        <div className="flex-1 overflow-hidden flex flex-col">
          <div className="px-4 py-2 border-b border-[var(--tiffy-border)] flex items-center gap-2 flex-wrap">
            <label className="text-[10px] text-[var(--tiffy-textMuted)]">Filtro:</label>
            <div className="flex gap-1 flex-wrap">
              {['ALL', 'ERROR', 'WARN', 'IPC', 'SHORTCUT', 'FIREBASE', 'GEMINI', 'THEME', 'STORAGE', 'WINDOW'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter(cat)}
                  className={cn(
                    'px-2 py-0.5 rounded text-[9px] font-medium transition',
                    filter === cat
                      ? 'bg-[var(--tiffy-accent)] text-[var(--tiffy-bg)]'
                      : 'bg-[var(--tiffy-border)] text-[var(--tiffy-textMuted)] hover:bg-[var(--tiffy-accent)]/20 hover:text-[var(--tiffy-accent)]',
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-[10px] text-[var(--tiffy-textMuted)]">
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={(e) => setAutoScroll(e.target.checked)}
                  className="size-3 rounded border-[var(--tiffy-border)] bg-[var(--tiffy-bg)] accent-[var(--tiffy-accent)]"
                />
                Auto-scroll
              </label>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            <div ref={logContainerRef} className="flex flex-col-reverse gap-1 min-h-full">
              {filteredLogs().length === 0 ? (
                <div className="flex flex-1 items-center justify-center text-[var(--tiffy-textMuted)]/50">
                  <p className="text-center text-[11px]">Sin logs. Los logs aparecer\u00e1n aqu\u00ed en tiempo real.</p>
                </div>
              ) : (
                filteredLogs().map((log, idx) => (
                  <div
                    key={`${log.id}-${idx}`}
                    className={cn(
                      'flex gap-2 px-2 py-1.5 rounded text-[9px] font-mono transition',
                      'hover:bg-[var(--tiffy-border)]/50',
                      CATEGORY_BG[log.category],
                    )}
                  >
                    <span className="text-slate-500 shrink-0 font-mono tabular-nums">{formatTime(log.timestamp)}</span>
                    <span className={cn('shrink-0 px-1.5 py-0.5 rounded text-[7px] font-medium uppercase tracking-wide', CATEGORY_COLORS[log.category])}>
                      {log.category}
                    </span>
                    <span className="flex-1 min-w-0 text-[var(--tiffy-text)] break-all whitespace-pre-wrap">{log.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 });
}