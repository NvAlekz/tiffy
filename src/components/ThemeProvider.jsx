import { createContext, useContext, useEffect, useState } from 'react';

/**
 * One neutral ramp per theme plus one accent. Chrome never carries hue:
 * bg / bgSecondary / bgTertiary / line / surface are neutral, text has three
 * roles, and the accent appears only on the primary action, the selection
 * and the link mark.
 */
const THEMES = {
  obsidian: {
    name: 'Obsidian',
    scheme: 'dark',
    bg: '#0c0d10',
    bgSecondary: '#111318',
    bgTertiary: '#171a20',
    border: '#1e222a',
    line: 'rgba(255, 255, 255, 0.08)',
    surface: 'rgba(255, 255, 255, 0.05)',
    surfaceHover: 'rgba(255, 255, 255, 0.08)',
    accent: '#52d6ac',
    accentHover: '#3ec199',
    accentText: '#05130f',
    text: '#e7eaee',
    textSoft: '#b6bec8',
    textMuted: '#7d858f',
    glass: '#0c0d10',
    glassBorder: 'rgba(255, 255, 255, 0.08)',
  },
  emerald: {
    name: 'Emerald',
    scheme: 'dark',
    bg: '#0a0f0c',
    bgSecondary: '#0f1511',
    bgTertiary: '#141b16',
    border: '#1c2620',
    line: 'rgba(255, 255, 255, 0.08)',
    surface: 'rgba(255, 255, 255, 0.05)',
    surfaceHover: 'rgba(255, 255, 255, 0.08)',
    accent: '#46c98c',
    accentHover: '#37b47b',
    accentText: '#04120b',
    text: '#e6ece8',
    textSoft: '#b4c0b9',
    textMuted: '#7c8983',
    glass: '#0a0f0c',
    glassBorder: 'rgba(255, 255, 255, 0.08)',
  },
  cybernetic: {
    name: 'Cybernetic',
    scheme: 'dark',
    bg: '#0a0c12',
    bgSecondary: '#0e1219',
    bgTertiary: '#131822',
    border: '#1b2230',
    line: 'rgba(255, 255, 255, 0.09)',
    surface: 'rgba(255, 255, 255, 0.05)',
    surfaceHover: 'rgba(255, 255, 255, 0.08)',
    accent: '#4cc0dd',
    accentHover: '#3aabc7',
    accentText: '#04121a',
    text: '#e5eaf3',
    textSoft: '#b2bccb',
    textMuted: '#79838f',
    glass: '#0a0c12',
    glassBorder: 'rgba(255, 255, 255, 0.09)',
  },
  crimson: {
    name: 'Crimson',
    scheme: 'dark',
    bg: '#0f0a0c',
    bgSecondary: '#150e11',
    bgTertiary: '#1b1216',
    border: '#2a1a20',
    line: 'rgba(255, 255, 255, 0.08)',
    surface: 'rgba(255, 255, 255, 0.05)',
    surfaceHover: 'rgba(255, 255, 255, 0.08)',
    accent: '#e56a7f',
    accentHover: '#d2546a',
    accentText: '#17060a',
    text: '#efe7e9',
    textSoft: '#c4b3b8',
    textMuted: '#8c7a80',
    glass: '#0f0a0c',
    glassBorder: 'rgba(255, 255, 255, 0.08)',
  },
  amber: {
    name: 'Amber',
    scheme: 'dark',
    bg: '#0f0d09',
    bgSecondary: '#15120d',
    bgTertiary: '#1b1711',
    border: '#2a241a',
    line: 'rgba(255, 255, 255, 0.08)',
    surface: 'rgba(255, 255, 255, 0.05)',
    surfaceHover: 'rgba(255, 255, 255, 0.08)',
    accent: '#dcae59',
    accentHover: '#c99a46',
    accentText: '#150f04',
    text: '#efeae0',
    textSoft: '#c3b8a4',
    textMuted: '#8b8271',
    glass: '#0f0d09',
    glassBorder: 'rgba(255, 255, 255, 0.08)',
  },
  'camo-black': {
    name: 'Negro puro',
    scheme: 'dark',
    bg: '#000000',
    bgSecondary: '#070707',
    bgTertiary: '#0d0d0d',
    border: '#1a1a1a',
    line: 'rgba(255, 255, 255, 0.08)',
    surface: 'rgba(255, 255, 255, 0.05)',
    surfaceHover: 'rgba(255, 255, 255, 0.09)',
    accent: '#d4d4d4',
    accentHover: '#e8e8e8',
    accentText: '#0a0a0a',
    text: '#e8e8e8',
    textSoft: '#b8b8b8',
    textMuted: '#7d7d7d',
    glass: '#000000',
    glassBorder: 'rgba(255, 255, 255, 0.08)',
  },
  'camo-white': {
    name: 'Blanco papel',
    scheme: 'light',
    bg: '#ffffff',
    bgSecondary: '#f7f7f5',
    bgTertiary: '#eeeee9',
    border: '#e3e3dd',
    line: 'rgba(0, 0, 0, 0.09)',
    surface: 'rgba(0, 0, 0, 0.035)',
    surfaceHover: 'rgba(0, 0, 0, 0.06)',
    accent: '#2563c9',
    accentHover: '#1d4fa3',
    accentText: '#ffffff',
    text: '#17181a',
    textSoft: '#4a4d52',
    textMuted: '#6a7077',
    glass: '#ffffff',
    glassBorder: 'rgba(0, 0, 0, 0.09)',
  },
  'camo-notion': {
    name: 'Gris estudio',
    scheme: 'light',
    bg: '#f7f6f3',
    bgSecondary: '#efeee9',
    bgTertiary: '#e6e4dd',
    border: '#dedbd2',
    line: 'rgba(0, 0, 0, 0.10)',
    surface: 'rgba(0, 0, 0, 0.04)',
    surfaceHover: 'rgba(0, 0, 0, 0.065)',
    accent: '#37352f',
    accentHover: '#1f1e1b',
    accentText: '#ffffff',
    text: '#2f2d28',
    textSoft: '#57544c',
    textMuted: '#6f6c63',
    glass: '#f7f6f3',
    glassBorder: 'rgba(0, 0, 0, 0.10)',
  },
  'camo-lms': {
    name: 'Azul portal',
    scheme: 'light',
    bg: '#f2f5f9',
    bgSecondary: '#e9eef5',
    bgTertiary: '#dde5ee',
    border: '#d3dce7',
    line: 'rgba(0, 0, 0, 0.10)',
    surface: 'rgba(0, 0, 0, 0.04)',
    surfaceHover: 'rgba(0, 0, 0, 0.065)',
    accent: '#1f6fa8',
    accentHover: '#175a8a',
    accentText: '#ffffff',
    text: '#14212e',
    textSoft: '#4a5a6b',
    textMuted: '#6b7885',
    glass: '#f2f5f9',
    glassBorder: 'rgba(0, 0, 0, 0.10)',
  },
};

const ThemeContext = createContext(null);

function applyThemeToDocument(themeKey) {
  const activeKey = THEMES[themeKey] ? themeKey : 'obsidian';
  const palette = THEMES[activeKey];

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-theme', activeKey);
    root.style.colorScheme = palette.scheme;
    Object.entries(palette).forEach(([key, value]) => {
      if (key !== 'name' && key !== 'scheme') {
        root.style.setProperty(`--tiffy-${key}`, value);
      }
    });
  }

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('tiffy-theme', activeKey);
  }

  return activeKey;
}

export function ThemeProvider({ children, initialTheme = 'obsidian' }) {
  const [theme, setThemeState] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('tiffy-theme');
      if (saved && THEMES[saved]) return saved;
    }
    return THEMES[initialTheme] ? initialTheme : 'obsidian';
  });

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = (nextTheme) => {
    setThemeState(applyThemeToDocument(nextTheme));
  };

  const activeTheme = THEMES[theme] ? theme : 'obsidian';

  return (
    <ThemeContext.Provider value={{ theme: activeTheme, setTheme, themes: THEMES }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
