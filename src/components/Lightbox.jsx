import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { cn, dataUrlToBlob } from '../lib/utils';

const CONTROL =
  'grid size-7 place-items-center rounded-md text-[var(--tiffy-textSoft)] transition-colors duration-150 hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40 disabled:pointer-events-none disabled:opacity-40';

export default function Lightbox({ image, onClose, onCopy, onDownloadImage }) {
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [copied, setCopied] = useState(false);
  const imgRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose();
      if (event.key === '+' || event.key === '=') zoomIn();
      if (event.key === '-') zoomOut();
      if (event.key === '0') resetZoom();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  }, [image]);

  function zoomIn() {
    setScale((s) => Math.min(5, s + 0.25));
  }

  function zoomOut() {
    setScale((s) => Math.max(0.5, s - 0.25));
  }

  function resetZoom() {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  }

  function handleWheel(event) {
    event.preventDefault();
    if (event.deltaY < 0) zoomIn();
    else zoomOut();
  }

  function handleMouseDown(event) {
    if (scale <= 1) return;
    event.preventDefault();
    setDragging(true);
    setDragStart({ x: event.clientX - position.x, y: event.clientY - position.y });
  }

  useEffect(() => {
    function handleMouseMove(event) {
      if (!dragging) return;
      setPosition({
        x: event.clientX - dragStart.x,
        y: event.clientY - dragStart.y,
      });
    }
    function handleMouseUp() {
      setDragging(false);
    }
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [dragging, dragStart]);

  async function handleCopy() {
    if (!image?.dataUrl) return;
    try {
      const blob = dataUrlToBlob(image.dataUrl);
      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      onCopy?.(true);
    } catch {
      onCopy?.(false);
    }
  }

  if (!image) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/88"
      onClick={onClose}
      onWheel={handleWheel}
    >
      <div ref={containerRef} className="relative max-h-[90vh] max-w-[90vw]" onClick={(event) => event.stopPropagation()}>
        <img
          ref={imgRef}
          src={image.dataUrl}
          alt={`Imagen enviada por ${image.alias || 'un usuario'}`}
          style={{
            transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
            transformOrigin: 'center center',
            maxWidth: '90vw',
            maxHeight: '82vh',
            cursor: scale > 1 ? 'grab' : 'zoom-in',
          }}
          onMouseDown={handleMouseDown}
          onWheel={handleWheel}
          className="block rounded-lg"
        />

        <div
          className="tiffy-enter absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-[var(--tiffy-line)] bg-[var(--tiffy-bg)]/92 p-1"
          onClick={(event) => event.stopPropagation()}
        >
          <button type="button" onClick={zoomOut} disabled={scale <= 0.5} title="Alejar (-)" className={CONTROL}>
            <Minus size={14} strokeWidth={1.5} />
          </button>
          <span className="w-11 text-center text-[10px] tabular-nums text-[var(--tiffy-textMuted)]">
            {Math.round(scale * 100)}%
          </span>
          <button type="button" onClick={zoomIn} disabled={scale >= 5} title="Acercar (+)" className={CONTROL}>
            <Plus size={14} strokeWidth={1.5} />
          </button>
          <button type="button" onClick={resetZoom} title="Restablecer (0)" className={CONTROL}>
            <RotateCcw size={12} strokeWidth={1.5} />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[var(--tiffy-line)]" />
          <button
            type="button"
            onClick={handleCopy}
            title={copied ? 'Copiada' : 'Copiar imagen'}
            className={cn(CONTROL, copied && 'text-[var(--tiffy-accent)]')}
          >
            {copied ? <Check size={13} strokeWidth={2} /> : <Copy size={13} strokeWidth={1.5} />}
          </button>
          <button
            type="button"
            onClick={() => onDownloadImage?.(image.dataUrl)}
            title="Descargar"
            className={CONTROL}
          >
            <Download size={13} strokeWidth={1.5} />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[var(--tiffy-line)]" />
          <button type="button" onClick={onClose} title="Cerrar (Esc)" className={CONTROL}>
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );
}
