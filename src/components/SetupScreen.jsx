import { Database, KeyRound, Power, RefreshCw, ShieldCheck } from 'lucide-react';
import CarrierMark from './CarrierMark';
import Logo from './Logo';

function Step({ number, title, children }) {
  return (
    <li className="flex gap-2.5">
      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-[var(--tiffy-line)] text-[10px] font-medium text-[var(--tiffy-textMuted)]">
        {number}
      </span>
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-[var(--tiffy-text)]">{title}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--tiffy-textMuted)]">{children}</p>
      </div>
    </li>
  );
}

export default function SetupScreen({ missingKeys, initError, desktop }) {
  return (
    <section className="flex h-full min-h-0 flex-col">
      <header className="window-drag flex h-11 shrink-0 items-center gap-2 border-b border-[var(--tiffy-line)] px-3">
        <Logo className="size-6" iconSize={17} />
        <span className="text-[12.5px] font-medium tracking-tight text-[var(--tiffy-text)]">tiffy</span>
        <span className="rounded border border-[var(--tiffy-line)] px-1.5 py-0.5 text-[9.5px] text-[var(--tiffy-textMuted)]">
          sin configurar
        </span>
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
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] text-[var(--tiffy-textMuted)]">
            <Database size={12} strokeWidth={1.5} />
            Falta un paso
          </div>
          <h1 className="text-[19px] font-medium leading-tight tracking-[-0.01em] text-[var(--tiffy-text)]">
            Conecta Firebase
          </h1>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--tiffy-textMuted)]">
            Tiffy guarda las notas e imágenes en Realtime Database. Añade las credenciales y vuelve a abrir la app.
          </p>
          <CarrierMark className="mt-4" tone="idle" />
        </div>

        {initError && (
          <div className="mt-4 rounded-[10px] border border-rose-400/30 bg-rose-500/[0.06] p-3">
            <p className="text-[11px] font-medium text-rose-300">No se pudo iniciar Firebase</p>
            <p className="mt-1 break-words text-[10.5px] leading-relaxed text-rose-300/80">{initError.message}</p>
          </div>
        )}

        {missingKeys.length > 0 && (
          <div className="mt-4 rounded-[10px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] p-3">
            <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--tiffy-textMuted)]">
              <KeyRound size={11} strokeWidth={1.5} />
              Variables pendientes
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {missingKeys.map((key) => (
                <code
                  key={key}
                  className="rounded border border-[var(--tiffy-line)] bg-[var(--tiffy-bg)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--tiffy-textSoft)]"
                >
                  {key}
                </code>
              ))}
            </div>
          </div>
        )}

        <ol className="mt-4 space-y-3">
          <Step number="1" title="Copia el archivo de ejemplo">
            Duplica <code className="font-mono text-[10.5px] text-[var(--tiffy-textSoft)]">.env.example</code> y renómbralo a{' '}
            <code className="font-mono text-[10.5px] text-[var(--tiffy-textSoft)]">.env.local</code>.
          </Step>
          <Step number="2" title="Rellena tus credenciales">
            Firebase Console → Configuración del proyecto → Tus apps. Copia los cinco valores del SDK web.
          </Step>
          <Step number="3" title="Opcional: clave de IA">
            NVIDIA NIM, Groq o Google AI Studio. También puedes pegarla desde la pestaña IA.
          </Step>
          <Step number="4" title="Reinicia la app">
            En desarrollo, vuelve a ejecutar <code className="font-mono text-[10.5px] text-[var(--tiffy-textSoft)]">npm run dev</code>.
            En producción, recompila con <code className="font-mono text-[10.5px] text-[var(--tiffy-textSoft)]">npm run build</code>.
          </Step>
        </ol>

        <pre className="mt-3 overflow-x-auto rounded-[10px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bg)] p-2.5 font-mono text-[10px] leading-relaxed text-[var(--tiffy-textSoft)]">
          <code>{'Copy-Item .env.example .env.local\nnpm run dev'}</code>
        </pre>

        <div className="mt-3 flex items-start gap-2 rounded-[10px] border border-[var(--tiffy-line)] p-2.5">
          <ShieldCheck size={12} strokeWidth={1.5} className="mt-0.5 shrink-0 text-[var(--tiffy-textMuted)]" />
          <p className="text-[10.5px] leading-relaxed text-[var(--tiffy-textMuted)]">
            Publica también las reglas de{' '}
            <code className="font-mono text-[10.5px] text-[var(--tiffy-textSoft)]">database.rules.json</code> en Firebase para
            habilitar las salas.
          </p>
        </div>
      </div>

      <footer className="flex shrink-0 items-center justify-center gap-1.5 border-t border-[var(--tiffy-line)] px-3 py-2.5 text-[10px] text-[var(--tiffy-textMuted)]">
        <RefreshCw size={9} strokeWidth={1.5} />
        <span>Los cambios de .env.local requieren reiniciar Vite</span>
      </footer>
    </section>
  );
}
