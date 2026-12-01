import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Loader2, RefreshCw, RotateCcw, X } from 'lucide-react';
import { cn } from '../lib/utils';

const DEFAULT_SHORTCUTS = {
  toggleWindow: 'CommandOrControl+1',
  toggleGhost: 'CommandOrControl+2',
  cycleOpacity: 'CommandOrControl+3',
  captureAskAI: 'CommandOrControl+4',
  captureSelfToChat: 'CommandOrControl+5',
  captureRemoteToChat: 'CommandOrControl+6',
};

function getAcceleratorKey(event) {
  if (/^Digit[0-9]$/.test(event.code)) return event.code.slice(5);
  if (/^Key[A-Z]$/.test(event.code)) return event.code.slice(3);
  if (/^F(?:[1-9]|1[0-2])$/.test(event.code)) return event.code;
  if (event.code === 'Space') return 'Space';

  const namedKeys = {
    Enter: 'Enter',
    Escape: 'Escape',
    Tab: 'Tab',
    Backspace: 'Backspace',
    Delete: 'Delete',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
  };
  return namedKeys[event.key] || null;
}

export default function SettingsModal({
  open,
  onClose,
  desktop,
  settings,
  updateSetting,
  updateGeminiKey,
  shortcuts,
  updateShortcut,
  resetShortcuts,
  defaults,
  version,
  onCheckUpdates,
  checkingUpdates = false,
}) {
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [updateCheckMessage, setUpdateCheckMessage] = useState('');
  const [recordingShortcut, setRecordingShortcut] = useState(null);
  const modalRef = useRef(null);
  const recordingListenerRef = useRef(null);

  // Sanitize shortcuts - merge defaults with stored, filter unknown keys
  const sanitizedShortcuts = useMemo(() => {
    const merged = { ...DEFAULT_SHORTCUTS };
    if (shortcuts && typeof shortcuts === 'object') {
      Object.entries(shortcuts).forEach(([key, value]) => {
        if (DEFAULT_SHORTCUTS[key] && typeof value === 'string' && value.trim()) {
          merged[key] = value.trim();
        }
      });
    }
    return merged;
  }, [shortcuts]);

  const sanitizedDefaults = useMemo(() => {
    const merged = { ...DEFAULT_SHORTCUTS };
    if (defaults && typeof defaults === 'object') {
      Object.entries(defaults).forEach(([key, value]) => {
        if (DEFAULT_SHORTCUTS[key] && typeof value === 'string' && value.trim()) {
          merged[key] = value.trim();
        }
      });
    }
    return merged;
  }, [defaults]);

  // Notify main process when modal opens/closes to prevent window hide on blur
  useEffect(() => {
    if (open) {
      desktop?.notifyModalOpen?.();
    } else {
      desktop?.notifyModalClose?.();
    }
    return () => {
      desktop?.notifyModalClose?.();
    };
  }, [open, desktop]);

  useEffect(() => {
    if (!open) {
      stopShortcutRecording();
      setUpdateCheckMessage('');
      return;
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }

    function onPointerDown(event) {
      if (modalRef.current && !modalRef.current.contains(event.target)) {
        onClose();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, onClose]);

  function stopShortcutRecording({ resume = true } = {}) {
    if (recordingListenerRef.current) {
      window.removeEventListener('keydown', recordingListenerRef.current, true);
      recordingListenerRef.current = null;
    }
    setRecordingShortcut(null);
    if (resume) void desktop?.resumeShortcuts?.();
  }

  async function startShortcutRecording(name) {
    stopShortcutRecording({ resume: false });
    setRecordingShortcut(name);
    await desktop?.pauseShortcuts?.();

    const handler = async (event) => {
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return;

      const key = getAcceleratorKey(event);
      if (!key || (!event.ctrlKey && !event.metaKey && !event.altKey)) return;

      event.preventDefault();
      event.stopPropagation();

      const modifiers = [];
      if (event.ctrlKey || event.metaKey) modifiers.push('CommandOrControl');
      if (event.altKey) modifiers.push('Alt');
      if (event.shiftKey) modifiers.push('Shift');
      const accelerator = [...modifiers, key].join('+');

      window.removeEventListener('keydown', handler, true);
      recordingListenerRef.current = null;
      setRecordingShortcut(null);
      try {
        await updateShortcut(name, accelerator, desktop?.updateShortcuts);
      } finally {
        await desktop?.resumeShortcuts?.();
      }
    };

    recordingListenerRef.current = handler;
    window.addEventListener('keydown', handler, true);
  }

  async function handleCheckUpdates() {
    if (!onCheckUpdates || checkingUpdates) return;
    setUpdateCheckMessage('');
    const found = await onCheckUpdates();
    if (found?.version) {
      setUpdateCheckMessage(`Nueva versión v${found.version} disponible.`);
      onClose();
    } else {
      setUpdateCheckMessage('No se encontraron actualizaciones disponibles.');
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55" onClick={onClose}>
      <div
        ref={modalRef}
        className="tiffy-enter max-h-[85vh] w-full max-w-[360px] overflow-y-auto rounded-[14px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] p-4 shadow-xl shadow-black/40"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[13px] font-medium text-[var(--tiffy-text)]">Ajustes</h2>
          <button
            type="button"
            onClick={onClose}
            className="no-drag grid size-7 place-items-center rounded-lg text-[var(--tiffy-textMuted)] transition hover:bg-[var(--tiffy-border)] hover:text-[var(--tiffy-text)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-4 space-y-6 pb-4">
          <div className="space-y-3">
            <label className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[var(--tiffy-text)]">Compartir pantalla con IA</span>
              <button
                type="button"
                onClick={() => updateSetting('shareScreenWithAI', !settings.shareScreenWithAI)}
                className={cn(
                  'relative h-5 w-10 rounded-full transition',
                  settings.shareScreenWithAI
                    ? 'bg-[var(--tiffy-accent)]'
                    : 'bg-[var(--tiffy-border)]',
                )}
              >
                <span
                  className={cn(
                    'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition',
                    settings.shareScreenWithAI ? 'right-0.5' : 'left-0.5',
                  )}
                />
              </button>
            </label>
            <p className="text-[9.5px] text-[var(--tiffy-textMuted)]">
              Captura la pantalla automáticamente al enviar mensaje a la IA.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block text-[11px] font-medium text-[var(--tiffy-text)]">API Key de Gemini</label>
            <div className="relative">
              <input
                type={showGeminiKey ? 'text' : 'password'}
                value={settings.geminiApiKey}
                onChange={(e) => updateGeminiKey(e.target.value)}
                placeholder="Introduce tu API key de Google AI Studio"
                className="w-full h-9 rounded-[10px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bg)] px-3 pr-10 text-[12px] text-[var(--tiffy-text)] outline-none transition placeholder:text-[var(--tiffy-textMuted)] focus:border-[var(--tiffy-accent)]/45"
              />
              <button
                type="button"
                onClick={() => setShowGeminiKey((v) => !v)}
                className="no-drag absolute right-2 top-1/2 -translate-y-1/2 text-[var(--tiffy-textMuted)] hover:text-[var(--tiffy-text)]"
              >
                {showGeminiKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p className="text-[9.5px] text-[var(--tiffy-textMuted)]">
              Obtén tu clave en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="text-[var(--tiffy-accent)] hover:underline">Google AI Studio</a>.
            </p>
          </div>

          <div className="pt-3 border-t border-[var(--tiffy-border)]">
            <h3 className="text-[11px] font-medium text-[var(--tiffy-textSoft)]">Atajos globales</h3>
            <p className="text-[9.5px] text-[var(--tiffy-textMuted)]">Haz clic en un atajo y presiona la nueva combinación.</p>
            <div className="mt-3 space-y-2">
              {Object.entries(DEFAULT_SHORTCUTS).map(([name, defaultAccel]) => (
                <div key={name} className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-[var(--tiffy-textSoft)] capitalize">{name.replace(/([A-Z])/g, ' $1').trim()}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startShortcutRecording(name)}
                      className="no-drag h-8 flex-1 rounded-lg border border-[var(--tiffy-line)] bg-[var(--tiffy-bg)] px-2 font-mono text-[10.5px] text-[var(--tiffy-textSoft)] outline-none transition-colors duration-150 hover:text-[var(--tiffy-text)] focus:border-[var(--tiffy-accent)]/45"
                    >
                      {recordingShortcut === name ? 'Presiona Ctrl o Alt + tecla…' : sanitizedShortcuts[name] || defaultAccel}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateShortcut(name, defaultAccel, desktop?.updateShortcuts)}
                      title="Restablecer por defecto"
                      className="no-drag grid size-8 place-items-center rounded-lg text-[var(--tiffy-textMuted)] hover:text-[var(--tiffy-accent)] hover:bg-[var(--tiffy-border)] transition"
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => resetShortcuts(desktop?.updateShortcuts)}
                className="w-full mt-2 px-2 py-1.5 rounded-lg text-[10px] font-medium text-[var(--tiffy-textMuted)] transition hover:bg-[var(--tiffy-border)] hover:text-[var(--tiffy-text)]"
              >
                Restablecer todos los atajos
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--tiffy-border)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[9.5px] text-[var(--tiffy-textMuted)]">
                Versión actual: <code className="text-[var(--tiffy-text)]">{version}</code>
              </p>
              {onCheckUpdates && (
                <button
                  type="button"
                  onClick={handleCheckUpdates}
                  disabled={checkingUpdates}
                  className="no-drag flex h-7 items-center gap-1.5 rounded-lg border border-[var(--tiffy-line)] bg-[var(--tiffy-bg)] px-2.5 text-[10.5px] font-medium text-[var(--tiffy-textSoft)] transition-colors duration-150 hover:border-[var(--tiffy-accent)]/45 hover:text-[var(--tiffy-text)] disabled:pointer-events-none disabled:opacity-50"
                >
                  {checkingUpdates ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                  {checkingUpdates ? 'Buscando...' : 'Buscar actualizaciones'}
                </button>
              )}
            </div>
            {updateCheckMessage && (
              <p className="text-[9.5px] text-[var(--tiffy-textMuted)]">{updateCheckMessage}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
