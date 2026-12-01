import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Hash, Power, Shuffle, User } from 'lucide-react';
import { MAX_ALIAS_LENGTH, MAX_ROOM_CODE_LENGTH } from '../lib/constants';
import { loadDraft, saveDraft } from '../lib/storage';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from '../lib/utils';
import CarrierMark from './CarrierMark';
import Logo from './Logo';

const FIELD =
  'h-10 w-full rounded-[10px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] px-3 text-[13px] text-[var(--tiffy-text)] outline-none transition-colors duration-150 placeholder:text-[var(--tiffy-textMuted)] focus:border-[var(--tiffy-accent)]/45';

export default function JoinScreen({ onJoin, desktop }) {
  const [draft] = useState(loadDraft);
  const [room, setRoom] = useState(draft.room);
  const [alias, setAlias] = useState(draft.alias);
  const [error, setError] = useState('');
  const roomRef = useRef(null);
  const aliasRef = useRef(null);

  useEffect(() => {
    if (draft.room) {
      aliasRef.current?.focus();
    } else {
      roomRef.current?.focus();
    }
  }, [draft.room]);

  function handleSubmit(event) {
    event.preventDefault();

    const cleanRoom = normalizeRoomCode(room);
    const cleanAlias = alias.replace(/\s+/g, ' ').trim().slice(0, MAX_ALIAS_LENGTH);

    if (!isValidRoomCode(cleanRoom)) {
      setError('El código debe tener entre 2 y 40 caracteres: a-z, 0-9, guion o guion bajo');
      roomRef.current?.focus();
      return;
    }

    if (cleanAlias.length < 2) {
      setError('Tu alias necesita al menos 2 caracteres');
      aliasRef.current?.focus();
      return;
    }

    setError('');
    const next = { room: cleanRoom, alias: cleanAlias };
    saveDraft(next);
    onJoin(next);
  }

  function handleRandomRoom() {
    setRoom(generateRoomCode());
    setError('');
    aliasRef.current?.focus();
  }

  return (
    <section className="flex h-full min-h-0 flex-col">
      <header className="window-drag flex h-11 shrink-0 items-center gap-2 border-b border-[var(--tiffy-line)] px-3">
        <Logo className="size-6" iconSize={17} />
        <span className="text-[12.5px] font-medium tracking-tight text-[var(--tiffy-text)]">tiffy</span>
        <button
          type="button"
          onClick={desktop?.quit}
          disabled={!desktop?.available}
          title="Salir de Tiffy"
          aria-label="Salir de Tiffy"
          className="no-drag ml-auto grid size-7 place-items-center rounded-lg text-[var(--tiffy-textMuted)] transition-colors duration-150 hover:bg-[var(--tiffy-surface)] hover:text-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40 disabled:pointer-events-none disabled:opacity-40"
        >
          <Power size={14} strokeWidth={1.5} />
        </button>
      </header>

      <div className="tiffy-scroll flex-1 overflow-y-auto px-4 pb-4">
        <div className="pt-5">
          <h1 className="text-[19px] font-medium leading-tight tracking-[-0.01em] text-[var(--tiffy-text)]">
            Entra a una sala
          </h1>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--tiffy-textMuted)]">
            Comparte el código con la otra persona. La ventana no aparece en capturas ni en la barra de tareas.
          </p>
          <CarrierMark className="mt-4" />
        </div>

        <form className="mt-4 space-y-3" onSubmit={handleSubmit} noValidate>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="tiffy-room" className="text-[11px] font-medium text-[var(--tiffy-textSoft)]">
                Código de sala
              </label>
              <span className="text-[10px] text-[var(--tiffy-textMuted)]">a-z · 0-9 · - · _</span>
            </div>
            <div className="relative">
              <Hash
                size={14}
                strokeWidth={1.5}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--tiffy-textMuted)]"
              />
              <input
                ref={roomRef}
                id="tiffy-room"
                value={room}
                onChange={(event) => {
                  setRoom(event.target.value.toLowerCase().replace(/\s+/g, '-'));
                  setError('');
                }}
                maxLength={MAX_ROOM_CODE_LENGTH}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="sala-77"
                className={`${FIELD} pl-8 pr-10`}
              />
              <button
                type="button"
                onClick={handleRandomRoom}
                title="Generar un código aleatorio"
                aria-label="Generar un código de sala aleatorio"
                className="absolute right-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-[var(--tiffy-textMuted)] transition-colors duration-150 hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40"
              >
                <Shuffle size={14} strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="tiffy-alias" className="mb-1.5 block text-[11px] font-medium text-[var(--tiffy-textSoft)]">
              Tu alias
            </label>
            <div className="relative">
              <User
                size={14}
                strokeWidth={1.5}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--tiffy-textMuted)]"
              />
              <input
                ref={aliasRef}
                id="tiffy-alias"
                value={alias}
                onChange={(event) => {
                  setAlias(event.target.value);
                  setError('');
                }}
                maxLength={MAX_ALIAS_LENGTH}
                autoComplete="nickname"
                placeholder="Alex"
                className={`${FIELD} pl-8 pr-3`}
              />
            </div>
          </div>

          {error ? <p className="text-[11px] leading-snug text-rose-400">{error}</p> : null}

          <button
            type="submit"
            className="group flex h-10 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[var(--tiffy-accent)] text-[12.5px] font-medium text-[var(--tiffy-accentText)] transition-colors duration-150 hover:bg-[var(--tiffy-accentHover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40"
          >
            Entrar a la sala
            <ArrowRight size={14} strokeWidth={1.8} />
          </button>
        </form>

        <p className="mt-3 text-[11px] leading-relaxed text-[var(--tiffy-textMuted)]">
          El código es la llave de la sala. Sin él, nadie más puede leer los mensajes.
        </p>
      </div>

      <footer className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-t border-[var(--tiffy-line)] px-3 py-2.5 text-[10px] text-[var(--tiffy-textMuted)]">
        <span className="flex items-center gap-1.5"><kbd className="tiffy-key">Ctrl 1</kbd> ocultar</span>
        <span className="flex items-center gap-1.5"><kbd className="tiffy-key">Ctrl 2</kbd> clics</span>
        <span className="flex items-center gap-1.5"><kbd className="tiffy-key">Ctrl 5</kbd> captura</span>
      </footer>
    </section>
  );
}
