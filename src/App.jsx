import { useCallback, useEffect, useRef, useState } from 'react';
import { ref, push, onValue, remove } from 'firebase/database';
import { ThemeProvider, useTheme } from './components/ThemeProvider';
import FriendChat from './components/FriendChat';
import AIChat from './components/AIChat';
import DebugConsole from './components/DebugConsole';
import ErrorBoundary from './components/ErrorBoundary';
import GhostBanner from './components/GhostBanner';
import JoinScreen from './components/JoinScreen';
import SettingsModal from './components/SettingsModal';
import SetupScreen from './components/SetupScreen';
import TitleBar from './components/TitleBar';
import { useDesktopBridge } from './hooks/useDesktopBridge';
import { useSettings } from './hooks/useSettings';
import { useShortcuts } from './hooks/useShortcuts';
import { useUpdateChecker } from './hooks/useUpdateChecker';
import { useRoomMessages } from './hooks/useRoomMessages';
import { db, initError, isFirebaseConfigured, missingConfigKeys } from './lib/firebase';
import { clearSession, getOrCreateUserId, loadSession, saveDraft, saveSession } from './lib/storage';
import { debugLog } from './utils/debugLog';
import { sendImageMessage } from './lib/messages';
import { prepareImage } from './lib/images';

if (typeof window !== 'undefined') window.debugLog = debugLog;

function dataUrlToFile(dataUrl, filename = 'capture.jpg') {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mime });
}

function AppContent() {
  const desktop = useDesktopBridge();
  const { settings, updateSetting, updateGeminiKey } = useSettings();
  const { shortcuts, updateShortcut, resetShortcuts, defaults } = useShortcuts(desktop);
  const [session, setSession] = useState(loadSession);
  const [activeTab, setActiveTab] = useState('friend');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const [version, setVersion] = useState('1.0.2');
  const [remoteToast, setRemoteToast] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [updateError, setUpdateError] = useState(null);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const processedCmdsRef = useRef(new Set());

  const showRemoteToast = useCallback((message, tone = 'info') => {
    setRemoteToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!remoteToast) return undefined;
    const timer = setTimeout(() => setRemoteToast(null), 2500);
    return () => clearTimeout(timer);
  }, [remoteToast]);

  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    const root = document.getElementById('root');
    if (root) root.style.background = 'transparent';
  }, []);

  useEffect(() => {
    desktop?.getVersion?.().then((v) => {
      if (v) setVersion(v);
    });
  }, [desktop]);

  const {
    updateAvailable,
    version: updateVersion,
    notes: updateNotes,
    downloadUrl: updateDownloadUrl,
    checkNow,
    checking: checkingUpdate,
    dismissed: updateDismissed,
    dismiss: dismissUpdate,
  } = useUpdateChecker(desktop);

  const showUpdateModal = Boolean(updateAvailable && updateDownloadUrl && !updateDismissed);

  useEffect(() => {
    if (showUpdateModal) {
      setUpdateError(null);
    }
  }, [showUpdateModal, updateVersion]);

  useEffect(() => {
    if (!desktop) return undefined;

    const offSelfCapture = desktop.onShortcutCaptureSelf?.(async () => {
      const current = sessionRef.current;
      debugLog.shortcut('captureSelfToChat triggered', { room: current?.room });
      if (!current?.room || !current?.alias || !db) {
        debugLog.warn('captureSelfToChat: sin sala activa');
        return;
      }
      try {
        const dataUrl = await desktop.captureScreen();
        if (!dataUrl) return;
        const file = dataUrlToFile(dataUrl, 'self-capture.jpg');
        const compressed = await prepareImage(file);
        await sendImageMessage({
          db,
          room: current.room,
          alias: current.alias,
          senderId: getOrCreateUserId(),
          image: compressed,
        });
        debugLog.info('Captura propia enviada al chat', { room: current.room });
      } catch (err) {
        debugLog.error('Error en captureSelfToChat', err);
      }
    });

    const offRemoteCapture = desktop.onShortcutCaptureRemote?.(() => {
      const current = sessionRef.current;
      debugLog.shortcut('captureRemoteToChat triggered', { room: current?.room });
      if (!current?.room || !current?.alias || !db) {
        debugLog.warn('captureRemoteToChat: sin sala activa');
        return;
      }
      showRemoteToast('Solicitando captura al amigo...', 'info');
      const commandsRef = ref(db, `rooms/${current.room}/commands`);
      push(commandsRef, {
        type: 'capture_request',
        requestedBy: current.alias,
        timestamp: Date.now(),
      }).catch((err) => debugLog.error('Error enviando capture_request', err));
    });

    const offCaptureAskAI = desktop.onShortcutCaptureAskAI?.(() => {
      debugLog.shortcut('captureAskAI triggered');
      setActiveTab('ai');
    });

    return () => {
      offSelfCapture?.();
      offRemoteCapture?.();
      offCaptureAskAI?.();
    };
  }, [desktop, showRemoteToast]);

  useEffect(() => {
    if (!db || !session?.room || !session?.alias || !desktop?.captureScreen) return undefined;

    const commandsRef = ref(db, `rooms/${session.room}/commands`);
    const unsubscribe = onValue(commandsRef, async (snapshot) => {
      const val = snapshot.val();
      if (!val) return;

      const entries = Object.entries(val);
      for (const [cmdId, cmd] of entries) {
        if (
          cmd?.type === 'capture_request' &&
          cmd.requestedBy !== session.alias &&
          Date.now() - (cmd.timestamp || 0) < 15000 &&
          !processedCmdsRef.current.has(cmdId)
        ) {
          processedCmdsRef.current.add(cmdId);
          const cmdRef = ref(db, `rooms/${session.room}/commands/${cmdId}`);
          await remove(cmdRef).catch(() => {});
          try {
            const dataUrl = await desktop.captureScreen();
            if (!dataUrl) continue;
            const file = dataUrlToFile(dataUrl, 'remote-capture.jpg');
            const compressed = await prepareImage(file);
            await sendImageMessage({
              db,
              room: session.room,
              alias: session.alias,
              senderId: getOrCreateUserId(),
              image: compressed,
            });
            showRemoteToast('Captura remota enviada', 'success');
            debugLog.firebase('Captura remota enviada al amigo', { requestedBy: cmd.requestedBy });
          } catch (err) {
            debugLog.error('Error respondiendo capture_request', err);
          }
        }
      }
    });

    return () => unsubscribe();
  }, [session?.room, session?.alias, desktop, showRemoteToast]);

  const { theme } = useTheme() || {};
  const configReady = isFirebaseConfigured && Boolean(db);
  const { messages = [], error, connection } = useRoomMessages(db, session?.room);
  const currentStatus = error ? 'error' : connection;
  const isGhostActive = Boolean(desktop?.ghostMode);

  function handleJoin(nextSession) {
    saveSession(nextSession);
    saveDraft(nextSession);
    setSession(nextSession);
  }

  function handleLeave() {
    clearSession();
    setSession(null);
  }

  async function handleClear() {
    if (!db || !session?.room || clearing) return;

    setClearing(true);
    try {
      await remove(ref(db, `rooms/${session.room}/messages`));
      showRemoteToast('Chat borrado', 'success');
    } catch (err) {
      debugLog.error('Error borrando chat', err);
    } finally {
      setClearing(false);
    }
  }

  function handleBackToFriend() {
    setActiveTab('friend');
  }

  function handleOpenSettings() {
    setSettingsOpen(true);
  }

  function handleCloseSettings() {
    setSettingsOpen(false);
  }

  function handleCaptureAskAI() {
    setActiveTab('ai');
    if (desktop?.captureScreen) {
      desktop.captureScreen().then(() => {});
    }
  }

  function handleOpenDebug() {
    setDebugOpen(true);
  }

  function handleCloseDebug() {
    setDebugOpen(false);
  }

  async function handleInstallUpdate() {
    if (!desktop?.installUpdate || !updateDownloadUrl || installingUpdate) return;
    setInstallingUpdate(true);
    setUpdateError(null);
    try {
      const result = await desktop.installUpdate(updateDownloadUrl);
      if (result?.success === false) {
        setUpdateError(result.error || 'Error desconocido al instalar la actualización');
      }
    } catch (err) {
      setUpdateError(err?.message || 'Error desconocido al instalar la actualización');
    } finally {
      setInstallingUpdate(false);
    }
  }

  return (
    <main className="box-border h-screen w-screen overflow-hidden rounded-xl border border-[var(--tiffy-line)] bg-[var(--tiffy-bg)] text-[var(--tiffy-text)]">
      <div className="relative z-10 flex h-full min-h-0 flex-col">
        {!configReady ? (
          <SetupScreen
            missingKeys={missingConfigKeys}
            initError={initError}
            desktop={desktop}
          />
        ) : session ? (
          <>
            <TitleBar
              room={session.room}
              status={currentStatus}
              desktop={desktop}
              hasMessages={messages.length > 0}
              clearing={clearing}
              onClear={handleClear}
              onLeave={handleLeave}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              onOpenSettings={handleOpenSettings}
              onCaptureAskAI={handleCaptureAskAI}
              onOpenDebug={handleOpenDebug}
              shortcuts={shortcuts}
            />
            {activeTab === 'friend' ? (
              <FriendChat
                session={session}
                onLeave={handleLeave}
                desktop={desktop}
              />
            ) : (
              <AIChat
                desktop={desktop}
                settings={settings}
                updateSetting={updateSetting}
                geminiApiKey={settings.geminiApiKey}
                onBack={handleBackToFriend}
              />
            )}
            <GhostBanner active={isGhostActive} />
          </>
        ) : (
          <JoinScreen onJoin={handleJoin} desktop={desktop} />
        )}
      </div>

      <SettingsModal
        open={settingsOpen}
        onClose={handleCloseSettings}
        desktop={desktop}
        settings={settings}
        updateSetting={updateSetting}
        updateGeminiKey={updateGeminiKey}
        shortcuts={shortcuts}
        updateShortcut={updateShortcut}
        resetShortcuts={resetShortcuts}
        defaults={defaults}
        version={version}
        onCheckUpdates={checkNow}
        checkingUpdates={checkingUpdate}
      />

      <DebugConsole
        open={debugOpen}
        onClose={handleCloseDebug}
        desktop={desktop}
        shortcuts={shortcuts}
        theme={theme || settings.theme}
      />

      {remoteToast && (
        <div
          key={remoteToast.id}
          onClick={() => setRemoteToast(null)}
          className="tiffy-enter fixed bottom-[84px] left-1/2 z-[90] -translate-x-1/2 cursor-pointer"
        >
          <div
            className="flex h-7 items-center gap-2 rounded-lg border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] px-2.5 text-[11px] font-medium text-[var(--tiffy-text)] shadow-lg shadow-black/30"
          >
            <span
              className={`size-1.5 rounded-full ${
                remoteToast.tone === 'success' ? 'bg-[var(--tiffy-accent)]' : 'bg-[var(--tiffy-textMuted)]'
              }`}
            />
            <span className="whitespace-nowrap">{remoteToast.message}</span>
          </div>
        </div>
      )}

      {showUpdateModal && (
        <div className="fixed bottom-3 left-3 right-3 z-[95]">
          <div className="tiffy-enter rounded-[14px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] p-3.5 shadow-xl shadow-black/40">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-medium text-[var(--tiffy-text)]">
                  Nueva actualización disponible
                </p>
                <p className="mt-1 text-[11px] text-[var(--tiffy-accent)]">v{updateVersion}</p>
                {updateNotes && (
                  <p className="mt-2 max-h-28 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-[var(--tiffy-textMuted)]">
                    {updateNotes}
                  </p>
                )}
                {installingUpdate && (
                  <div className="mt-2.5 space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--tiffy-border)]">
                      <div
                        className="h-full rounded-full bg-[var(--tiffy-accent)] transition-all duration-150"
                        style={{ width: `${Math.min(100, Math.max(0, Number(desktop?.updateProgress) || 0))}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-[var(--tiffy-textMuted)]">
                      Descargando actualización{typeof desktop?.updateProgress === 'number' ? ` (${desktop.updateProgress}%)` : '...'}
                    </p>
                  </div>
                )}
                {updateError && (
                  <p className="mt-2 text-[10px] leading-relaxed text-red-300">
                    Error: {updateError}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={dismissUpdate}
                disabled={installingUpdate}
                className="shrink-0 grid size-6 place-items-center rounded-lg text-[var(--tiffy-textMuted)] hover:text-[var(--tiffy-text)] hover:bg-[var(--tiffy-border)] disabled:pointer-events-none disabled:opacity-40"
              >
                <span className="text-[14px]">×</span>
              </button>
            </div>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={dismissUpdate}
                disabled={installingUpdate}
                className="h-8 rounded-lg px-3 text-[11.5px] font-medium text-[var(--tiffy-textSoft)] transition-colors duration-150 hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)] disabled:pointer-events-none disabled:opacity-40"
              >
                Luego
              </button>
              <button
                type="button"
                onClick={handleInstallUpdate}
                disabled={installingUpdate || !updateDownloadUrl}
                className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[var(--tiffy-accent)] px-3 text-[11.5px] font-medium text-[var(--tiffy-accentText)] transition-colors duration-150 hover:bg-[var(--tiffy-accentHover)] disabled:pointer-events-none disabled:opacity-50"
              >
                {installingUpdate ? 'Descargando...' : 'Actualizar ahora'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider initialTheme="obsidian">
        <AppContent />
      </ThemeProvider>
    </ErrorBoundary>
  );
}
