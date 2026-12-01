import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const bridge = typeof window !== 'undefined' ? window.tiffy : undefined;

const initialState = {
  ghostMode: false,
  opacity: 1,
  visible: true,
  contentProtected: false,
  ready: false,
  available: Boolean(bridge),
  version: '1.0.0',
};

export function useDesktopBridge() {
  const [state, setState] = useState(initialState);

  // Stable callbacks using refs
  const callbacksRef = useRef({
    toggleGhostMode: async () => {
      if (!bridge) return;
      try {
        const next = await bridge.toggleGhostMode();
        if (next) setState((prev) => ({ ...prev, ...next, ready: true, available: true }));
      } catch {
        // Ignore IPC errors.
      }
    },
    cycleOpacity: async () => {
      if (!bridge) return;
      try {
        const next = await bridge.cycleOpacity();
        if (next) setState((prev) => ({ ...prev, ...next, ready: true, available: true }));
      } catch {
        // Ignore.
      }
    },
    hideWindow: async () => {
      if (!bridge) return;
      try {
        const next = await bridge.hideWindow();
        if (next) setState((prev) => ({ ...prev, ...next, ready: true, available: true }));
      } catch {
        // Ignore.
      }
    },
    setOpacity: async (opacity) => {
      if (!bridge) return;
      try {
        const next = await bridge.setOpacity(opacity);
        if (next) setState((prev) => ({ ...prev, ...next, ready: true, available: true }));
      } catch {
        // Ignore.
      }
    },
    setTheme: async (theme) => {
      if (!bridge) return;
      try {
        await bridge.setTheme(theme);
      } catch {
        // Ignore.
      }
    },
    captureScreen: async () => {
      if (!bridge) return null;
      try {
        return await bridge.captureScreen();
      } catch {
        return null;
      }
    },
    proxyFetch: async ({ url, method = 'POST', headers, body }) => {
      if (bridge?.proxyFetch) {
        return bridge.proxyFetch({ url, method, headers, body });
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
    },
    copyText: async (text) => {
      if (!text) return false;
      if (bridge?.copyText) {
        try {
          return Boolean(await bridge.copyText(text));
        } catch {
          return false;
        }
      }
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    },
    copyImage: async (dataUrl) => {
      if (!dataUrl || !bridge?.copyImage) return false;
      try {
        return Boolean(await bridge.copyImage(dataUrl));
      } catch {
        return false;
      }
    },
    getVersion: async () => {
      if (!bridge) return '1.0.0';
      try {
        return await bridge.getVersion();
      } catch {
        return '1.0.0';
      }
    },
    updateShortcuts: async (shortcuts) => {
      if (!bridge) return { ok: false, failed: [] };
      try {
        return await bridge.updateShortcuts(shortcuts);
      } catch {
        return { ok: false, failed: [] };
      }
    },
    pauseShortcuts: async () => {
      if (!bridge?.pauseShortcuts) return { ok: false };
      try {
        return await bridge.pauseShortcuts();
      } catch {
        return { ok: false };
      }
    },
    resumeShortcuts: async () => {
      if (!bridge?.resumeShortcuts) return { ok: false, failed: [] };
      try {
        return await bridge.resumeShortcuts();
      } catch {
        return { ok: false, failed: [] };
      }
    },
    getShortcuts: async () => {
      if (!bridge) return { shortcuts: {}, defaults: {} };
      try {
        return await bridge.getShortcuts();
      } catch {
        return { shortcuts: {}, defaults: {} };
      }
    },
    installUpdate: async (downloadUrl) => {
      if (!bridge) return { success: false };
      try {
        return await bridge.installUpdate(downloadUrl);
      } catch {
        return { success: false };
      }
    },
    quit: () => {
      bridge?.quit();
    },
    onShortcutCaptureAskAI: (callback) => {
      if (!bridge) return () => {};
      return bridge.onShortcutCaptureAskAI(callback);
    },
    onShortcutCaptureSelf: (callback) => {
      if (!bridge) return () => {};
      return bridge.onShortcutCaptureSelf(callback);
    },
    onShortcutCaptureRemote: (callback) => {
      if (!bridge) return () => {};
      return bridge.onShortcutCaptureRemote(callback);
    },
    onDebugLog: (callback) => {
      if (!bridge) return () => {};
      return bridge.onDebugLog(callback);
    },
    onShortcutCaptureSelfResult: (callback) => {
      if (!bridge) return () => {};
      return bridge.onShortcutCaptureSelfResult(callback);
    },
    onShortcutCaptureRemoteTrigger: (callback) => {
      if (!bridge) return () => {};
      return bridge.onShortcutCaptureRemoteTrigger(callback);
    },
    notifyModalOpen: () => {
      bridge?.notifyModalOpen?.();
    },
    notifyModalClose: () => {
      bridge?.notifyModalClose?.();
    },
  });

  useEffect(() => {
    if (!bridge) return undefined;

    let active = true;

    bridge
      .getState()
      .then((next) => {
        if (!active || !next) return;
        setState((previous) => ({ ...previous, ...next, ready: true, available: true }));
      })
      .catch(() => {
        if (active) setState((previous) => ({ ...previous, ready: true }));
      });

    const offGhost = bridge.onGhostModeChange((ghostMode) => {
      setState((previous) => ({ ...previous, ghostMode: Boolean(ghostMode) }));
    });

    const offOpacity = bridge.onOpacityChange((opacity) => {
      setState((previous) => ({ ...previous, opacity: Number(opacity) || 1 }));
    });

    const offTheme = bridge.onThemeChange((theme) => {
      setState((previous) => ({ ...previous, theme }));
    });

    const offUpdateProgress = bridge.onUpdateProgress((progress) => {
      setState((previous) => ({ ...previous, updateProgress: progress }));
    });

    return () => {
      active = false;
      offGhost();
      offOpacity();
      offTheme();
      offUpdateProgress();
    };
  }, []);

  // Return stable memoized object to maintain hook call order
  const api = useMemo(
    () => ({
      ...state,
      ...callbacksRef.current,
    }),
    [state],
  );

  return api;
}
