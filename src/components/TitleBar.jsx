import { useEffect, useRef, useState } from 'react';
import {
  Bug,
  Check,
  EyeOff,
  Ghost,
  Image as ImageIcon,
  LogOut,
  MoreHorizontal,
  Power,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useTheme } from './ThemeProvider';
import Logo from './Logo';

const STATUS = {
  online: { label: 'En línea', tone: 'live' },
  connecting: { label: 'Conectando', tone: 'idle' },
  offline: { label: 'Sin conexión', tone: 'warn' },
  error: { label: 'Error de conexión', tone: 'error' },
};

const TONE_DOT = {
  live: 'bg-[var(--tiffy-accent)]',
  idle: 'bg-amber-400 animate-pulse',
  warn: 'bg-amber-400 animate-pulse',
  error: 'bg-rose-400',
};

function keyLabel(accelerator) {
  return String(accelerator || '')
    .replace(/CommandOrControl|CmdOrCtrl/gi, 'Ctrl')
    .replace(/\+/g, ' ');
}

function MenuRow({ icon: Icon, label, hint, onClick, disabled, danger, active }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'no-drag flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-left text-[12px] transition-colors duration-150',
        'text-[var(--tiffy-textSoft)] hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40',
        'disabled:pointer-events-none disabled:opacity-40',
        danger && 'text-rose-400 hover:bg-rose-500/10 hover:text-rose-300',
        active && 'text-[var(--tiffy-accent)]',
      )}
    >
      <Icon size={14} strokeWidth={1.5} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint ? <kbd className="tiffy-key shrink-0">{hint}</kbd> : null}
    </button>
  );
}

function MenuDivider() {
  return <div className="my-1 h-px bg-[var(--tiffy-line)]" />;
}

export default function TitleBar({
  room,
  status,
  desktop,
  hasMessages,
  clearing,
  onClear,
  onLeave,
  activeTab,
  onTabChange,
  onOpenSettings,
  onCaptureAskAI,
  shortcuts,
  onOpenDebug,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);

  const meta = STATUS[status] ?? STATUS.connecting;
  const percent = Math.round((desktop?.opacity ?? 1) * 100);
  const bridgeReady = Boolean(desktop?.available);
  const { theme, setTheme, themes } = useTheme();

  useEffect(() => {
    if (!menuOpen) return undefined;

    function onPointerDown(event) {
      if (menuRef.current?.contains(event.target) || triggerRef.current?.contains(event.target)) return;
      setMenuOpen(false);
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') setMenuOpen(false);
    }

    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  function choose(action) {
    setMenuOpen(false);
    action?.();
  }

  return (
    <header className="window-drag relative z-30 flex h-11 shrink-0 items-center gap-2 border-b border-[var(--tiffy-line)] bg-[var(--tiffy-bg)] px-3">
      <Logo className="size-6" iconSize={17} />

      <div className="min-w-0 flex-1 select-none">
        <p className="truncate text-[12.5px] font-medium leading-tight text-[var(--tiffy-text)]" title={`Sala #${room}`}>
          #{room}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[10px] leading-none text-[var(--tiffy-textMuted)]">
          <span className={cn('size-1.5 shrink-0 rounded-full', TONE_DOT[meta.tone])} />
          <span className="truncate">{meta.label}</span>
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Vista"
        className="no-drag flex shrink-0 items-center gap-0.5 rounded-lg border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] p-0.5"
      >
        {[
          { id: 'friend', label: 'Sala' },
          { id: 'ai', label: 'IA' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => onTabChange(tab.id)}
            className={cn(
              'no-drag h-6 rounded-md px-2 text-[11px] font-medium transition-colors duration-150',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40',
              activeTab === tab.id
                ? 'bg-[var(--tiffy-surfaceHover)] text-[var(--tiffy-text)]'
                : 'text-[var(--tiffy-textMuted)] hover:text-[var(--tiffy-text)]',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        title={`Capturar pantalla para la IA · ${shortcuts?.captureAskAI || ''}`}
        aria-label="Capturar pantalla para la IA"
        onClick={onCaptureAskAI}
        disabled={!bridgeReady}
        className="no-drag grid size-7 shrink-0 place-items-center rounded-lg text-[var(--tiffy-textMuted)] transition-colors duration-150 hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40 disabled:pointer-events-none disabled:opacity-40"
      >
        <ImageIcon size={15} strokeWidth={1.5} />
      </button>

      <div className="relative shrink-0">
        <button
          ref={triggerRef}
          type="button"
          title="Más opciones"
          aria-label="Más opciones"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
          className={cn(
            'no-drag grid size-7 place-items-center rounded-lg transition-colors duration-150',
            'hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40',
            menuOpen ? 'bg-[var(--tiffy-surface)] text-[var(--tiffy-text)]' : 'text-[var(--tiffy-textMuted)]',
          )}
        >
          <MoreHorizontal size={16} strokeWidth={1.5} />
        </button>

        {menuOpen && (
          <div
            ref={menuRef}
            role="menu"
            className="no-drag tiffy-enter absolute right-0 top-[calc(100%+6px)] z-50 max-h-[420px] w-[216px] overflow-y-auto rounded-xl border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] p-1.5 shadow-xl shadow-black/40"
          >
            <MenuRow
              icon={Ghost}
              label="Modo fantasma"
              hint={keyLabel(shortcuts?.toggleGhost)}
              active={desktop?.ghostMode}
              disabled={!bridgeReady}
              onClick={() => choose(desktop?.toggleGhostMode)}
            />
            <MenuRow
              icon={EyeOff}
              label={`Opacidad ${percent}%`}
              hint={keyLabel(shortcuts?.cycleOpacity)}
              disabled={!bridgeReady}
              onClick={() => choose(desktop?.cycleOpacity)}
            />
            <MenuRow
              icon={EyeOff}
              label="Ocultar ventana"
              hint={keyLabel(shortcuts?.toggleWindow)}
              disabled={!bridgeReady}
              onClick={() => choose(desktop?.hideWindow)}
            />

            <MenuDivider />

            <div className="px-2 pb-1 pt-0.5">
              <p className="mb-2 text-[10px] text-[var(--tiffy-textMuted)]">Tema</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(themes).map(([key, palette]) => {
                  const isActive = theme === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isActive}
                      title={palette.name}
                      aria-label={palette.name}
                      onClick={() => setTheme(key)}
                      className={cn(
                        'no-drag grid size-5 place-items-center rounded-full border transition-colors duration-150',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40',
                        isActive
                          ? 'border-[var(--tiffy-text)]'
                          : 'border-transparent hover:border-[var(--tiffy-textMuted)]',
                      )}
                      style={{ backgroundColor: palette.accent }}
                    >
                      {isActive ? <Check size={10} strokeWidth={3} className="text-[var(--tiffy-accentText)]" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>

            <MenuDivider />

            <MenuRow
              icon={Trash2}
              label="Limpiar sala"
              disabled={!hasMessages || clearing}
              onClick={() => choose(onClear)}
            />
            <MenuRow icon={LogOut} label="Cambiar de sala" onClick={() => choose(onLeave)} />

            <MenuDivider />

            <MenuRow icon={Bug} label="Consola" onClick={() => choose(onOpenDebug)} />
            <MenuRow icon={Settings} label="Ajustes" onClick={() => choose(onOpenSettings)} />
            <MenuRow
              icon={Power}
              label="Salir de Tiffy"
              danger
              disabled={!bridgeReady}
              onClick={() => choose(desktop?.quit)}
            />

            <div className="mt-1 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[10px] text-[var(--tiffy-textMuted)]">
              <ShieldCheck size={12} strokeWidth={1.5} className="shrink-0" />
              <span>Excluida de capturas</span>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
