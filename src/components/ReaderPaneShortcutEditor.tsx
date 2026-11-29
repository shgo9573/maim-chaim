import { useEffect, useRef, useState } from 'react';
import {
  formatReaderPaneShortcut,
  getReaderPaneShortcutFromEvent,
  isReaderPaneShortcutConflict,
} from '../utils/readerPaneShortcuts';

interface ReaderPaneShortcutEditorProps {
  actionLabel: string;
  currentValue: string;
  defaultValue: string;
  otherShortcut: string;
  onSave: (value: string) => void;
  onClose: () => void;
}

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta']);

export default function ReaderPaneShortcutEditor({
  actionLabel,
  currentValue,
  defaultValue,
  otherShortcut,
  onSave,
  onClose,
}: ReaderPaneShortcutEditorProps) {
  const [recording, setRecording] = useState(false);
  const [candidate, setCandidate] = useState<string | null>(null);
  const [error, setError] = useState('');
  const recordButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    recordButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (recording) {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          setRecording(false);
          setError('ההקלטה בוטלה');
          return;
        }

        const shortcut = getReaderPaneShortcutFromEvent(event);
        if (!shortcut) {
          if (!MODIFIER_KEYS.has(event.key)) {
            event.preventDefault();
            event.stopPropagation();
            setError('יש לבחור צירוף הכולל Ctrl/⌘ או Alt ומקש נוסף');
          }
          return;
        }

        event.preventDefault();
        event.stopPropagation();
        setCandidate(shortcut);
        setRecording(false);
        setError(
          isReaderPaneShortcutConflict(shortcut, otherShortcut)
            ? 'הקיצור הזה כבר משויך לחלונית האחרת'
            : '',
        );
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [recording, otherShortcut, onClose]);

  const candidateConflicts = candidate !== null &&
    isReaderPaneShortcutConflict(candidate, otherShortcut);
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reader-pane-shortcut-title"
        className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface p-5 shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="reader-pane-shortcut-title" className="text-base font-bold text-on-surface">
          הגדרת קיצור מקשים
        </h2>
        <p className="mt-1 text-sm text-on-variant">{actionLabel}</p>

        <div className="mt-4 rounded-xl border border-outline-variant bg-surface-1 p-4 text-center">
          <p className="text-xs text-on-variant">
            {recording ? 'ממתין לצירוף מקשים…' : candidate ? 'הקיצור שנקלט' : 'הקיצור הנוכחי'}
          </p>
          <kbd className="mt-2 inline-flex min-h-10 items-center rounded-lg bg-surface-2 px-4 py-2 text-base font-semibold" dir="ltr" aria-live="polite">
            {recording
              ? 'לחץ על צירוף מקשים'
              : formatReaderPaneShortcut(candidate ?? currentValue, isMac)}
          </kbd>
        </div>

        {error && <p role="alert" className="mt-3 text-sm text-error">{error}</p>}
        {candidateConflicts && !error && (
          <p role="alert" className="mt-3 text-sm text-error">הקיצור כבר משויך לחלונית האחרת</p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            ref={recordButtonRef}
            type="button"
            onClick={() => {
              setCandidate(null);
              setError('');
              setRecording(true);
            }}
            className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-on-primary"
          >
            התחל הקלטה
          </button>
          <button
            type="button"
            onClick={() => onSave(defaultValue)}
            className="rounded-full border border-outline px-4 py-2 text-sm text-on-surface hover:bg-surface-2"
          >
            ברירת מחדל
          </button>
          <button
            type="button"
            onClick={() => onSave('')}
            className="rounded-full border border-outline px-4 py-2 text-sm text-on-surface hover:bg-surface-2"
          >
            ללא קיצור
          </button>
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-outline-variant pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-sm text-on-variant hover:bg-surface-2"
          >
            ביטול
          </button>
          <button
            type="button"
            disabled={!candidate || candidateConflicts}
            onClick={() => candidate && !candidateConflicts && onSave(candidate)}
            className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            שמור קיצור
          </button>
        </div>
      </section>
    </div>
  );
}
