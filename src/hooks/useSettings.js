import { useCallback, useEffect, useState } from 'react';
import { loadSettings, saveSettings } from '../lib/storage';

const DEFAULT_SETTINGS = {
  theme: 'obsidian',
  shareScreenWithAI: true,
  geminiApiKey: '',
};

export function useSettings() {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  useEffect(() => {
    const stored = loadSettings();
    setSettings((prev) => ({ ...prev, ...stored }));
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

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    saveSettings(DEFAULT_SETTINGS);
  }, []);

  return { settings, updateSetting, updateGeminiKey, resetSettings };
}