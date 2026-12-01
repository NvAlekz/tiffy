import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadShortcuts, saveShortcuts, DEFAULT_SHORTCUTS } from '../lib/storage';

export function useShortcuts(desktop) {
  const [shortcuts, setShortcuts] = useState(() => {
    const stored = loadShortcuts();
    if (stored && typeof stored === 'object') {
      const merged = { ...DEFAULT_SHORTCUTS };
      Object.entries(stored).forEach(([key, value]) => {
        if (DEFAULT_SHORTCUTS[key] && typeof value === 'string' && value.trim()) {
          merged[key] = value.trim();
        }
      });
      return merged;
    }
    return { ...DEFAULT_SHORTCUTS };
  });

  // Sanitize shortcuts on every render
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

  const updateShortcut = useCallback(async (name, accelerator, updateShortcutsFn) => {
    const normalized = accelerator.trim();
    if (!normalized) return false;

    const newShortcuts = { ...shortcuts, [name]: normalized };
    setShortcuts(newShortcuts);
    saveShortcuts(newShortcuts);

    if (updateShortcutsFn) {
      const result = await updateShortcutsFn(newShortcuts);
      return Boolean(result?.ok ?? result?.success);
    }
    return true;
  }, [shortcuts]);

  const resetToDefaults = useCallback(async (updateShortcutsFn) => {
    setShortcuts({ ...DEFAULT_SHORTCUTS });
    saveShortcuts({ ...DEFAULT_SHORTCUTS });
    if (updateShortcutsFn) {
      await updateShortcutsFn({ ...DEFAULT_SHORTCUTS });
    }
  }, []);

  return {
    shortcuts: sanitizedShortcuts,
    updateShortcut,
    resetToDefaults,
    defaults: DEFAULT_SHORTCUTS,
  };
}
