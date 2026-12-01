import { useCallback, useEffect, useRef, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { semverCompare } from '../lib/utils';
import { debugLog } from '../utils/debugLog';

export function useUpdateChecker(db, currentVersion, dismissedVersion) {
  const [updateInfo, setUpdateInfo] = useState(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const permDeniedWarnedRef = useRef(false);

  useEffect(() => {
    if (!db) return undefined;

    const unsubscribe = onValue(
      ref(db, 'system/update'),
      (snapshot) => {
        const data = snapshot.val();
        if (!data || typeof data !== 'object') {
          setUpdateInfo(null);
          return;
        }

        const remoteVersion = data.version;
        if (!remoteVersion || semverCompare(remoteVersion, currentVersion) <= 0) {
          setUpdateInfo(null);
          return;
        }

        if (dismissedVersion && semverCompare(remoteVersion, dismissedVersion) <= 0) {
          setUpdateInfo(null);
          return;
        }

        setUpdateInfo({
          version: remoteVersion,
          changelog: data.changelog || '',
          downloadUrl: data.downloadUrl || '',
          updatedAt: data.updatedAt || Date.now(),
        });
      },
      (error) => {
        // Silently ignore permission_denied — Firebase rules may restrict /system.
        const isPermDenied =
          error?.code === 'PERMISSION_DENIED' ||
          (error?.message || '').toLowerCase().includes('permission_denied');
        if (isPermDenied) {
          if (!permDeniedWarnedRef.current) {
            permDeniedWarnedRef.current = true;
            debugLog.warn('[useUpdateChecker] /system/update permission denied — update checks disabled.');
          }
          return;
        }
        debugLog.error('[useUpdateChecker] Update check error', error);
      },
    );

    return unsubscribe;
  }, [db, currentVersion, dismissedVersion]);

  useEffect(() => {
    if (updateInfo && !showUpdateModal) {
      setShowUpdateModal(true);
    }
  }, [updateInfo, showUpdateModal]);

  const dismiss = useCallback(() => {
    setShowUpdateModal(false);
    setUpdateInfo(null);
  }, []);

  const accept = useCallback(() => {
    setShowUpdateModal(false);
  }, []);

  return { updateInfo, showUpdateModal, dismiss, accept };
}