import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, X } from 'lucide-react';
import { placeReaderLinkPreview } from '../utils/readerLinkPreview';

type PreviewStatus = 'loading' | 'ready' | 'error';

export default function ReaderInlineLinkPreview({
  anchor,
  title,
  subtitle,
  reference,
  canOpen = true,
  status,
  preview,
  previewHtml,
  onPreviewAnchorClick,
  onKeepOpen,
  onScheduleHide,
  onPinnedChange,
  onClose,
  onOpen,
  onOpenInBackground,
}: {
  anchor: HTMLAnchorElement;
  title: string;
  subtitle: string;
  reference: string;
  canOpen?: boolean;
  status: PreviewStatus;
  preview: string;
  previewHtml?: string;
  onPreviewAnchorClick?: (href: string) => void;
  onKeepOpen: () => void;
  onScheduleHide: () => void;
  onPinnedChange: (pinned: boolean) => void;
  onClose: () => void;
  onOpen: () => void;
  onOpenInBackground: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<ReturnType<typeof placeReaderLinkPreview> | null>(null);

  useLayoutEffect(() => {
    const updatePosition = () => {
      if (!anchor.isConnected) {
        onClose();
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const direction = window.getComputedStyle(anchor).direction === 'ltr' ? 'ltr' : 'rtl';
      setPosition(placeReaderLinkPreview(
        { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
        { width: window.innerWidth, height: window.innerHeight },
        direction,
        340,
        260,
      ));
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [anchor, onClose]);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (anchor.contains(target) || panelRef.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener('pointerdown', closeOutside, true);
    return () => document.removeEventListener('pointerdown', closeOutside, true);
  }, [anchor, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={panelRef}
      role="region"
      aria-label={'תצוגה מקדימה: ' + title}
      aria-live="polite"
      dir="rtl"
      data-reader-inline-link-preview="true"
      style={{
        position: 'fixed',
        left: position?.left ?? 8,
        top: position?.top ?? 8,
        width: position?.width ?? 340,
        maxHeight: position?.maxHeight ?? 260,
        zIndex: 13010,
      }}
      className="overflow-hidden rounded-lg border border-outline-variant bg-surface-1 p-3 text-on-surface shadow-lg"
      onPointerEnter={onKeepOpen}
      onPointerLeave={onScheduleHide}
      onFocusCapture={onKeepOpen}
      onBlurCapture={onScheduleHide}
      onPointerDown={(event) => {
        const target = event.target;
        if (!(target instanceof Element) || !target.closest('button')) onPinnedChange(true);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <header className="flex items-start justify-between gap-3 border-b border-outline-variant pb-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{title}</div>
          <div className="mt-0.5 text-xs text-on-variant">
            {subtitle}{reference ? ' · ' + reference : ''}
          </div>
        </div>
        <button
          type="button"
          className="rounded-lg p-1 text-on-variant hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          onClick={onClose}
          aria-label="סגור תצוגה מקדימה"
        >
          <X size={15} />
        </button>
      </header>
      <div className="mt-2 max-h-36 min-h-10 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed">
        {status === 'loading'
          ? 'טוען תצוגה מקדימה…'
          : status === 'error'
            ? 'לא ניתן לטעון תצוגה מקדימה'
            : previewHtml !== undefined
              ? (
                  <div
                    data-reader-inline-preview-html="true"
                    onClick={(event) => {
                      const target = event.target instanceof Element ? event.target : null;
                      const anchor = target?.closest<HTMLAnchorElement>('a[href]');
                      const href = anchor?.getAttribute('href') || '';
                      if (!anchor || !event.currentTarget.contains(anchor) || !href.startsWith('otzaria://anchor')) return;
                      event.preventDefault();
                      event.stopPropagation();
                      onPreviewAnchorClick?.(href);
                    }}
                    onAuxClick={(event) => {
                      if (event.button !== 1) return;
                      const target = event.target instanceof Element ? event.target : null;
                      const anchor = target?.closest<HTMLAnchorElement>('a[href]');
                      const href = anchor?.getAttribute('href') || '';
                      if (!anchor || !event.currentTarget.contains(anchor) || !href.startsWith('otzaria://anchor')) return;
                      event.preventDefault();
                      event.stopPropagation();
                    }}
                    dangerouslySetInnerHTML={{ __html: previewHtml }}
                  />
                )
              : preview || 'אין תוכן לתצוגה מקדימה'}
      </div>
      {canOpen && (
        <div className="mt-2 flex items-center justify-start gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-primary hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onClick={() => {
              onClose();
              onOpen();
            }}
          >
            פתח
            <ArrowUpRight size={13} />
          </button>
          <button
            type="button"
            className="rounded-lg px-2 py-1 text-xs text-on-variant hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onClick={() => {
              onClose();
              onOpenInBackground();
            }}
          >
            פתח ברקע
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}
