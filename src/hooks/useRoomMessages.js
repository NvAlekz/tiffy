import { useCallback, useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { humanizeFirebaseError, subscribeToMessages, subscribeToCommands } from '../lib/messages';

// Never leave the composer frozen: if Firebase has not delivered a snapshot
// (dead WebSocket on a hotspot, blackholed NAT) unlock the input anyway.
const LOADING_SAFETY_TIMEOUT_MS = 4000;

export function useRoomMessages(db, room) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [connection, setConnection] = useState('connecting');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!db) {
      setConnection('offline');
      return undefined;
    }

    const unsubscribe = onValue(
      ref(db, '.info/connected'),
      (snapshot) => setConnection(snapshot.val() === true ? 'online' : 'offline'),
      () => setConnection('offline'),
    );

    return unsubscribe;
  }, [db]);

  useEffect(() => {
    if (!db || !room) {
      setLoading(false);
      return undefined;
    }

    setMessages([]);
    setLoading(true);
    setError(null);

    // Safety timeout: force loading=false after 4s even if Firebase is still
    // stuck in `connecting`, so the chat box is never permanently locked.
    const safetyTimer = setTimeout(() => {
      console.warn('[tiffy] Loading safety timeout reached, forcing loading=false');
      setLoading(false);
    }, LOADING_SAFETY_TIMEOUT_MS);

    const unsubscribe = subscribeToMessages(db, room, {
      onMessages: (nextMessages) => {
        clearTimeout(safetyTimer);
        setMessages(nextMessages);
        setLoading(false);
      },
      onError: (nextError) => {
        clearTimeout(safetyTimer);
        console.error('[tiffy] Firebase messages error:', nextError);
        setError(humanizeFirebaseError(nextError));
        setLoading(false);
      },
    });

    return () => {
      clearTimeout(safetyTimer);
      unsubscribe();
    };
  }, [db, room, retryKey]);

  const retry = useCallback(() => {
    setRetryKey((current) => current + 1);
  }, []);

  return { messages, loading, error, connection, retry };
}

export function useRoomCommands(db, room, { onCaptureRequest }) {
  useEffect(() => {
    if (!db || !room || !onCaptureRequest) return undefined;

    const unsubscribe = subscribeToCommands(db, room, {
      onCommand: (command) => {
        if (command?.type === 'capture_request' && command.requestedBy && command.timestamp) {
          const now = Date.now();
          if (now - Number(command.timestamp) <= 15000) {
            onCaptureRequest(command.requestedBy);
          }
        }
      },
      onError: (error) => {
        console.error('[tiffy] Firebase commands error:', error);
      },
    });

    return unsubscribe;
  }, [db, room, onCaptureRequest]);
}