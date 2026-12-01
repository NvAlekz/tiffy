import { useCallback, useEffect, useRef, useState } from 'react';
import { debugLog } from '../utils/debugLog';

const GITHUB_OWNER = 'NvAlekz';
const GITHUB_REPO = 'tiffy';
export const GITHUB_RELEASES_LATEST_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
export const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

function stripLeadingV(value) {
  return String(value ?? '').trim().replace(/^[vV]/, '');
}

function parseNumericVersion(version) {
  const normalized = stripLeadingV(version);
  if (!normalized || !/^\d+(?:\.\d+)*$/.test(normalized)) return null;
  return normalized.split('.').map((part) => Number.parseInt(part, 10));
}

export function isNewerVersion(remoteTag, localVersion) {
  const remoteParts = parseNumericVersion(remoteTag);
  const localParts = parseNumericVersion(localVersion);
  if (!remoteParts || !localParts) return false;

  const length = Math.max(remoteParts.length, localParts.length);
  for (let i = 0; i < length; i += 1) {
    const remotePart = remoteParts[i] ?? 0;
    const localPart = localParts[i] ?? 0;
    if (remotePart > localPart) return true;
    if (remotePart < localPart) return false;
  }
  return false;
}

function isValidDownloadUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function findExeAsset(assets) {
  if (!Array.isArray(assets)) return null;
  return (
    assets.find((asset) => {
      if (!asset || typeof asset !== 'object') return false;
      if (!isValidDownloadUrl(asset.browser_download_url)) return false;
      if (typeof asset.name === 'string') {
        return asset.name.toLowerCase().endsWith('.exe');
      }
      return asset.browser_download_url.split('?')[0].toLowerCase().endsWith('.exe');
    }) || null
  );
}

/**
 * Fetches the latest GitHub Release and returns update metadata only when
 * the release is published, contains an .exe asset, and is strictly newer
 * than the local app version.
 */
export async function checkLatestGitHubRelease(desktop, { signal } = {}) {
  try {
    const getVersion = desktop?.getVersion;
    if (typeof getVersion !== 'function') return null;

    const res = await fetch(GITHUB_RELEASES_LATEST_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal,
    });

    if (!res || !res.ok) return null;

    const data = await res.json();
    if (!data || typeof data !== 'object') return null;
    if (data.draft === true || data.prerelease === true) return null;

    const exeAsset = findExeAsset(data.assets);
    if (!exeAsset) return null;

    const remoteVersion = stripLeadingV(data.tag_name);
    const localVersion = await getVersion();
    if (!isNewerVersion(remoteVersion, localVersion)) return null;

    return {
      version: remoteVersion,
      notes: typeof data.body === 'string' ? data.body : '',
      downloadUrl: exeAsset.browser_download_url,
    };
  } catch {
    return null;
  }
}

function resolveDesktopBridge(desktop) {
  return desktop ?? (typeof window !== 'undefined' ? window.tiffy : undefined);
}

export function useUpdateChecker(desktop) {
  const [release, setRelease] = useState(null);
  const [checking, setChecking] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const desktopRef = useRef(desktop);
  desktopRef.current = desktop;

  const mountedRef = useRef(true);
  const abortRef = useRef(null);
  const requestIdRef = useRef(0);
  const dismissedVersionRef = useRef(null);
  const lastLoggedVersionRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const runCheck = useCallback(async ({ manual = false } = {}) => {
    const currentDesktop = resolveDesktopBridge(desktopRef.current);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = ++requestIdRef.current;

    if (manual) {
      dismissedVersionRef.current = null;
      if (mountedRef.current) setDismissed(false);
    }

    if (mountedRef.current) setChecking(true);

    try {
      const found = await checkLatestGitHubRelease(currentDesktop, {
        signal: controller.signal,
      });

      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return null;
      }

      if (!found) {
        lastLoggedVersionRef.current = null;
        setRelease(null);
        return null;
      }

      if (lastLoggedVersionRef.current !== found.version) {
        lastLoggedVersionRef.current = found.version;
        debugLog.info('[useUpdateChecker] Actualización disponible en GitHub Releases', {
          version: found.version,
        });
      }

      setRelease(found);
      if (manual || dismissedVersionRef.current !== found.version) {
        setDismissed(false);
      }

      return found;
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setChecking(false);
      }
    }
  }, []);

  const checkNow = useCallback(() => runCheck({ manual: true }), [runCheck]);

  const dismiss = useCallback(() => {
    if (release?.version) {
      dismissedVersionRef.current = release.version;
    }
    setDismissed(true);
  }, [release?.version]);

  const installUpdate = useCallback(async () => {
    const currentDesktop = resolveDesktopBridge(desktopRef.current);
    if (!release?.downloadUrl || typeof currentDesktop?.installUpdate !== 'function') {
      return { success: false, error: 'Instalador no disponible' };
    }
    return currentDesktop.installUpdate(release.downloadUrl);
  }, [release?.downloadUrl]);

  const hasDesktopGetVersion = Boolean(resolveDesktopBridge(desktop)?.getVersion);

  useEffect(() => {
    if (!hasDesktopGetVersion) return undefined;

    void runCheck({ manual: false });
    const intervalId = setInterval(() => {
      void runCheck({ manual: false });
    }, UPDATE_CHECK_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
      abortRef.current?.abort();
    };
  }, [hasDesktopGetVersion, runCheck]);

  return {
    updateAvailable: Boolean(release),
    version: release?.version ?? null,
    notes: release?.notes ?? '',
    downloadUrl: release?.downloadUrl ?? null,
    checkNow,
    checking,
    dismissed,
    dismiss,
    installUpdate,
  };
}
