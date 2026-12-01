import { MAX_ALIAS_LENGTH } from './constants';
import { isValidRoomCode, normalizeRoomCode } from './utils';

const SESSION_KEY = 'tiffy:session:v1';
const DRAFT_KEY = 'tiffy:draft:v1';
const USER_ID_KEY = 'tiffy:user-id:v1';
const SETTINGS_KEY = 'tiffy:settings:v1';
const SHORTCUTS_KEY = 'tiffy:shortcuts:v1';
const DISMISSED_UPDATE_KEY = 'tiffy:dismissed-update:v1';

export const DEFAULT_SHORTCUTS = {
  toggleWindow: 'CommandOrControl+1',
  toggleGhost: 'CommandOrControl+2',
  cycleOpacity: 'CommandOrControl+3',
  captureAskAI: 'CommandOrControl+4',
  captureSelfToChat: 'CommandOrControl+5',
  captureRemoteToChat: 'CommandOrControl+6',
};

function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage may be blocked; app continues without persistence.
  }
}

function remove(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore.
  }
}

function parseJson(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function cleanAlias(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_ALIAS_LENGTH);
}

export function loadSession() {
  const stored = parseJson(read(SESSION_KEY));
  if (!stored || typeof stored !== 'object') return null;

  const room = normalizeRoomCode(stored.room);
  const alias = cleanAlias(stored.alias);
  if (!isValidRoomCode(room) || alias.length < 2) return null;

  return { room, alias };
}

export function saveSession(session) {
  write(SESSION_KEY, JSON.stringify({ room: session.room, alias: session.alias }));
}

export function clearSession() {
  remove(SESSION_KEY);
}

export function loadDraft() {
  const stored = parseJson(read(DRAFT_KEY));
  if (!stored || typeof stored !== 'object') return { room: '', alias: '' };

  return {
    room: normalizeRoomCode(stored.room),
    alias: cleanAlias(stored.alias),
  };
}

export function saveDraft(draft) {
  write(DRAFT_KEY, JSON.stringify({ room: draft.room, alias: draft.alias }));
}

export function getOrCreateUserId() {
  const existing = read(USER_ID_KEY);
  if (existing) return existing;

  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  write(USER_ID_KEY, id);
  return id;
}

export function loadSettings() {
  const stored = parseJson(read(SETTINGS_KEY));
  if (!stored || typeof stored !== 'object') return {};
  return stored;
}

export function saveSettings(settings) {
  write(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadShortcuts() {
  const stored = parseJson(read(SHORTCUTS_KEY));
  if (!stored || typeof stored !== 'object') return {};
  return stored;
}

export function saveShortcuts(shortcuts) {
  write(SHORTCUTS_KEY, JSON.stringify(shortcuts));
}

export function loadDismissedUpdate() {
  const stored = parseJson(read(DISMISSED_UPDATE_KEY));
  if (!stored || typeof stored !== 'object') return null;
  return stored.version || null;
}

export function saveDismissedUpdate(version) {
  write(DISMISSED_UPDATE_KEY, JSON.stringify({ version, timestamp: Date.now() }));
}
