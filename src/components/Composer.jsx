import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Send } from 'lucide-react';
import { MAX_MESSAGE_LENGTH } from '../lib/constants';
import { cn } from '../lib/utils';
import { extractCleanMathPaste } from '../lib/cleanPaste';

export default function Composer({ onSendText, onSendImage, uploading }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = '0px';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 112)}px`;
  }, [text]);

  async function submit() {
    const value = text.trim();
    if (!value || sending) return;

    setSending(true);
    setText('');

    try {
      await onSendText(value);
    } catch {
      setText((current) => current || value);
    } finally {
      setSending(false);
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  }

  function handlePaste(event) {
    const clean = extractCleanMathPaste(event);
    if (clean !== null) {
      const textarea = event.target;
      setText(textarea.value);
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) onSendImage(file);
  }

  const busy = sending || uploading;

  return (
    <div className="shrink-0 border-t border-[var(--tiffy-line)] bg-[var(--tiffy-bg)] px-3 pb-2.5 pt-2">
      <div
        className={cn(
          'flex items-end gap-1 rounded-[10px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] px-1 py-1',
          'transition-colors duration-150 focus-within:border-[var(--tiffy-accent)]/45',
        )}
      >
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy}
          title="Adjuntar imagen"
          aria-label="Adjuntar imagen"
          className="mb-0.5 grid size-7 shrink-0 place-items-center rounded-lg text-[var(--tiffy-textMuted)] transition-colors duration-150 hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40 disabled:pointer-events-none disabled:opacity-40"
        >
          {uploading ? (
            <Loader2 size={15} strokeWidth={1.5} className="animate-spin text-[var(--tiffy-accent)]" />
          ) : (
            <ImagePlus size={15} strokeWidth={1.5} />
          )}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          className="hidden"
          onChange={handleFileChange}
        />

        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          autoFocus
          maxLength={MAX_MESSAGE_LENGTH}
          disabled={sending}
          placeholder="Escribe una nota"
          aria-label="Escribe un mensaje"
          className="tiffy-scroll max-h-28 min-h-7 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-[13px] leading-[1.5] text-[var(--tiffy-text)] outline-none placeholder:text-[var(--tiffy-textMuted)] disabled:opacity-50"
        />

        <button
          type="button"
          onClick={submit}
          disabled={!text.trim() || busy}
          title="Enviar mensaje"
          aria-label="Enviar mensaje"
          className={cn(
            'mb-0.5 grid size-7 shrink-0 place-items-center rounded-lg transition-colors duration-150',
            'bg-[var(--tiffy-accent)] text-[var(--tiffy-accentText)] hover:bg-[var(--tiffy-accentHover)]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40',
            'disabled:pointer-events-none disabled:bg-[var(--tiffy-surface)] disabled:text-[var(--tiffy-textMuted)]',
          )}
        >
          {sending ? <Loader2 size={14} strokeWidth={1.5} className="animate-spin" /> : <Send size={13} strokeWidth={1.8} />}
        </button>
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5 text-[10px] text-[var(--tiffy-textMuted)]">
        <span>{uploading ? 'Preparando imagen' : 'Enter envía · Shift+Enter salto'}</span>
        {text.length >= 3600 ? (
          <span className={cn('tabular-nums', text.length >= MAX_MESSAGE_LENGTH && 'text-amber-400')}>
            {text.length}/{MAX_MESSAGE_LENGTH}
          </span>
        ) : null}
      </div>
    </div>
  );
}
