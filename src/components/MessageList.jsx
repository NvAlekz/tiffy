import { useEffect, useRef, useState } from 'react';
import { ArrowDown, Check, Copy, Download, MessageSquare } from 'lucide-react';
import { cn, formatClock, formatDayLabel, isSameDay } from '../lib/utils';
import MathText from './MathText';
import CarrierMark from './CarrierMark';

function DayDivider({ timestamp }) {
  return (
    <div className="my-2 flex items-center gap-2">
      <div className="h-px flex-1 bg-[var(--tiffy-line)]" />
      <span className="text-[10px] font-medium text-[var(--tiffy-textMuted)]">{formatDayLabel(timestamp)}</span>
      <div className="h-px flex-1 bg-[var(--tiffy-line)]" />
    </div>
  );
}

function MessageMeta({ time, copied, onCopy }) {
  return (
    <div className="mt-1 flex h-4 items-center justify-end gap-1.5 text-[10px] leading-none text-[var(--tiffy-textMuted)]">
      <span className="tabular-nums">{time}</span>
      {onCopy ? (
        <button
          type="button"
          onClick={onCopy}
          title={copied ? 'Copiado' : 'Copiar mensaje'}
          aria-label="Copiar mensaje"
          className={cn(
            'grid size-4 place-items-center rounded opacity-0 transition-opacity duration-150',
            'group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none',
            'hover:text-[var(--tiffy-text)]',
          )}
        >
          {copied ? <Check size={11} strokeWidth={2} /> : <Copy size={11} strokeWidth={1.5} />}
        </button>
      ) : null}
    </div>
  );
}

function MessageBubble({ message, own, showAlias, lastInGroup, onCopy, onOpenImage, onDownloadImage, onMediaLoad }) {
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef(null);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  const hasImage =
    message.type === 'image' &&
    typeof message.image?.dataUrl === 'string' &&
    message.image.dataUrl.startsWith('data:image/');
  const text = message.type === 'text' ? String(message.text ?? '') : '';

  if (!hasImage && !text) return null;

  async function handleCopy() {
    if (!text) return;
    const success = await onCopy(text);
    if (!success) return;

    setCopied(true);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 1400);
  }

  const surface = own
    ? 'border-[var(--tiffy-line)] bg-[var(--tiffy-surface)]'
    : 'border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)]';

  return (
    <div className={cn('group flex w-full', own ? 'justify-end' : 'justify-start')}>
      <div className={cn('flex max-w-[84%] flex-col', own ? 'items-end' : 'items-start')}>
        {showAlias && !own ? (
          <span className="mb-1 max-w-full truncate px-1 text-[11px] font-medium text-[var(--tiffy-textSoft)]">
            {message.alias || 'Anónimo'}
          </span>
        ) : null}

        {hasImage ? (
          <div
            className={cn(
              'group/image relative max-w-full overflow-hidden rounded-[12px] border',
              'transition-colors duration-150 hover:border-[var(--tiffy-textMuted)]/40',
              surface,
            )}
          >
            <button type="button" onClick={() => onOpenImage(message.image)} title="Abrir imagen" className="block max-w-full">
              <img
                src={message.image.dataUrl}
                alt={`Imagen enviada por ${message.alias || 'un usuario'}`}
                width={message.image.width || undefined}
                height={message.image.height || undefined}
                className="max-h-60 w-auto max-w-full object-cover"
                draggable={false}
                onLoad={onMediaLoad}
              />
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onDownloadImage?.(message.image.dataUrl);
              }}
              title="Descargar imagen"
              aria-label="Descargar imagen"
              className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-md bg-[var(--tiffy-bg)]/90 text-[var(--tiffy-textSoft)] opacity-0 transition-opacity duration-150 hover:text-[var(--tiffy-text)] group-hover/image:opacity-100 focus-visible:opacity-100"
            >
              <Download size={12} strokeWidth={1.5} />
            </button>
            <span className="pointer-events-none absolute bottom-1.5 right-1.5 rounded px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--tiffy-text)] bg-[var(--tiffy-bg)]/80">
              {formatClock(message.createdAt)}
            </span>
          </div>
        ) : (
          <div
            className={cn(
              'rounded-[12px] border px-3 py-2 text-[13px] leading-[1.55] text-[var(--tiffy-text)]',
              surface,
            )}
          >
            <MathText text={text} />
            {lastInGroup ? (
              <MessageMeta time={formatClock(message.createdAt)} copied={copied} onCopy={handleCopy} />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="flex flex-1 flex-col justify-end gap-3 py-2" aria-hidden="true">
      <div className="tiffy-scan ml-auto w-[58%] space-y-2 rounded-[12px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] p-3">
        <div className="tiffy-wire h-[6px] w-full opacity-80" />
        <div className="tiffy-wire h-[6px] w-3/4 opacity-80" />
      </div>
      <div className="tiffy-scan w-[46%] space-y-2 rounded-[12px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] p-3">
        <div className="tiffy-wire h-[6px] w-4/5 opacity-80" />
      </div>
      <div className="tiffy-scan ml-auto w-[64%] space-y-2 rounded-[12px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] p-3">
        <div className="tiffy-wire h-[6px] w-full opacity-80" />
        <div className="tiffy-wire h-[6px] w-2/3 opacity-80" />
      </div>
    </div>
  );
}

function EmptyState({ room }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex w-16 flex-col items-center gap-2">
        <MessageSquare size={16} strokeWidth={1.5} className="text-[var(--tiffy-textMuted)]" />
        <CarrierMark />
      </div>
      <p className="text-[13px] font-medium text-[var(--tiffy-text)]">Sala #{room}</p>
      <p className="mt-1 max-w-[240px] text-[11.5px] leading-relaxed text-[var(--tiffy-textMuted)]">
        Nadie ha escrito todavía. Escribe una nota o pega una imagen; solo la otra persona de la sala la verá.
      </p>
    </div>
  );
}

export default function MessageList({ messages, loading, room, currentUserId, onCopy, onOpenImage, onDownloadImage }) {
  const scrollRef = useRef(null);
  const pinnedRef = useRef(true);
  const countRef = useRef(0);
  const [showJump, setShowJump] = useState(false);

  function scrollToBottom() {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
    pinnedRef.current = true;
    setShowJump(false);
  }

  useEffect(() => {
    if (messages.length === 0) {
      countRef.current = 0;
      return;
    }

    if (pinnedRef.current) {
      scrollToBottom();
    } else if (messages.length > countRef.current) {
      setShowJump(true);
    }

    countRef.current = messages.length;
  }, [messages]);

  function handleScroll() {
    const element = scrollRef.current;
    if (!element) return;

    const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
    const pinned = distance < 64;
    pinnedRef.current = pinned;

    if (pinned) setShowJump(false);
  }

  function handleMediaLoad() {
    if (pinnedRef.current) scrollToBottom();
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={scrollRef} onScroll={handleScroll} className="tiffy-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="flex min-h-full flex-col px-3 py-3">
          {loading ? (
            <LoadingSkeleton />
          ) : messages.length === 0 ? (
            <EmptyState room={room} />
          ) : (
            messages.map((message, index) => {
              const previous = messages[index - 1];
              const next = messages[index + 1];
              const own = message.senderId === currentUserId;
              const dayChanged = !previous || !isSameDay(previous.createdAt, message.createdAt);
              const sameAsPrevious = Boolean(previous) && previous.senderId === message.senderId && !dayChanged;
              const sameAsNext = Boolean(next) && next.senderId === message.senderId && isSameDay(next.createdAt, message.createdAt);

              return (
                <div
                  key={message.id}
                  className={cn('tiffy-settle', sameAsPrevious ? 'mt-1' : 'mt-3')}
                >
                  {dayChanged ? <DayDivider timestamp={message.createdAt} /> : null}
                  <MessageBubble
                    message={message}
                    own={own}
                    showAlias={!own && !sameAsPrevious}
                    lastInGroup={!sameAsNext}
                    onCopy={onCopy}
                    onOpenImage={onOpenImage}
                    onDownloadImage={onDownloadImage}
                    onMediaLoad={handleMediaLoad}
                  />
                </div>
              );
            })
          )}
        </div>
      </div>

      {showJump ? (
        <button
          type="button"
          onClick={scrollToBottom}
          className="tiffy-enter absolute bottom-2 left-1/2 z-20 flex h-7 -translate-x-1/2 items-center gap-1.5 rounded-lg border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] px-2.5 text-[10.5px] font-medium text-[var(--tiffy-textSoft)] shadow-lg shadow-black/30 transition-colors duration-150 hover:text-[var(--tiffy-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40"
        >
          <ArrowDown size={12} strokeWidth={1.5} />
          Ir al final
        </button>
      ) : null}
    </div>
  );
}
