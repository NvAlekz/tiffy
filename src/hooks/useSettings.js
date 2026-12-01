import { useCallback, useEffect, useState } from 'react';
import { loadSettings, saveSettings, loadDismissedUpdate, saveDismissedUpdate } from '../lib/storage';

const DEFAULT_SETTINGS = {
  theme: 'obsidian',
  shareScreenWithAI: true,
  geminiApiKey: '',
  adminPin: '1234',
};

export function useSettings() {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [dismissedUpdate, setDismissedUpdate] = useState(null);

  useEffect(() => {
    const stored = loadSettings();
    setSettings((prev) => ({ ...prev, ...stored }));
    const dismissed = loadDismissedUpdate();
    if (dismissed) setDismissedUpdate(dismissed);
  }, []);

  const updateSetting = useCallback((key, value) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      saveSettings(next);
      return next;
    });
  }, []);

  const updateGeminiKey = useCallback((key) => {
    updateSetting('geminiApiKey', key);
  }, [updateSetting]);

  const dismissUpdate = useCallback((version) => {
    setDismissedUpdate(version);
    saveDismissedUpdate(version);
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    saveSettings(DEFAULT_SETTINGS);
  }, []);

  return { settings, updateSetting, updateGeminiKey, dismissUpdate, resetSettings, dismissedUpdate };
}