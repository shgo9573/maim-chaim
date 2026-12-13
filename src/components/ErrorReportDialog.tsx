import { useEffect, useRef, useState } from 'react';
import { AlertCircle } from './fluentIcons';
import {
  BOOK_ERROR_REPORT_DESCRIPTION_LIMIT,
  buildBookErrorReportMessage,
  truncateBookErrorReportQuote,
  validateBookErrorReportDescription,
  type BookErrorReportContext,
} from '../utils/errorReport';

/**
 * דיאלוג דיווח על טעות בספר — מקבילת Web ל-ErrorReportHelper.showErrorReportDialog
 * בתוכנת אוצריא. מציג את הקשר הדיווח הקפוא (ספר, מיקום, קטע מצוטט) כקריאה בלבד,
 * שדה תיאור חופשי למשתמש, ושליחה דרך נקודת המשוב הקיימת של האתר.
 */
export default function ErrorReportDialog({
  context,
  onSubmit,
  onClose,
}: {
  context: BookErrorReportContext | null;
  /** שולח את הודעת הדיווח המורכבת; ההורה אחראי ל-toast ולסגירה בהצלחה. */
  onSubmit: (message: string) => Promise<void>;
  onClose: () => void;
}) {
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!context) return;
    setDescription('');
    setBusy(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [context, onClose]);

  if (!context) return null;

  const quote = truncateBookErrorReportQuote(context.selectedText || '');
  const validation = validateBookErrorReportDescription(description);

  const submit = async () => {
    if (!validation.ok || busy) return;
    setBusy(true);
    try {
      await onSubmit(buildBookErrorReportMessage(context, validation.description));
    } finally {
      setBusy(false);
    }
  };

  const details: { label: string; value: string }[] = [
    { label: 'ספר', value: context.bookTitle.trim() || 'לא ידוע' },
    { label: 'מיקום', value: context.heRef?.trim() ? `${context.heRef.trim()} (שורה ${context.line})` : `שורה ${context.line}` },
    ...(quote ? [{ label: 'קטע מצוטט', value: quote }] : []),
  ];

  return (
    <div
      className="fixed inset-0 z-[12000] flex items-center justify-center bg-black/13 p-3 sm:p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-error-report-title"
        dir="rtl"
        className="flex max-h-[85dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface text-on-surface shadow-2xl"
      >
        <header className="flex shrink-0 items-start gap-3 border-b border-outline-variant px-4 py-3.5 sm:px-5">
          <div className="mt-0.5 rounded-lg bg-primary-container p-2 text-on-primary-container">
            <AlertCircle size={21} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="book-error-report-title" className="text-base font-semibold">
              דיווח על טעות בספר
            </h2>
            <p className="mt-1 text-sm text-on-variant">
              הדיווח יישלח עם פרטי המקום והקטע המוצגים למטה.
            </p>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <dl className="mb-4 space-y-2.5 rounded-lg border border-outline-variant bg-surface-1 p-3 text-sm">
            {details.map((detail) => (
              <div key={detail.label} className="grid grid-cols-[auto_1fr] gap-x-3">
                <dt className="shrink-0 font-medium text-on-variant">{detail.label}:</dt>
                <dd className="min-w-0 whitespace-pre-wrap break-words text-on-surface">{detail.value}</dd>
              </div>
            ))}
          </dl>
          <label htmlFor="book-error-report-description" className="mb-1.5 block text-sm font-medium">
            תיאור הטעות
          </label>
          <textarea
            ref={textareaRef}
            id="book-error-report-description"
            autoFocus
            value={description}
            onChange={(event) => setDescription(event.target.value.slice(0, BOOK_ERROR_REPORT_DESCRIPTION_LIMIT))}
            placeholder="תארו את הטעות שמצאתם בספר..."
            rows={6}
            maxLength={BOOK_ERROR_REPORT_DESCRIPTION_LIMIT}
            className="w-full resize-y rounded-lg border border-outline bg-surface p-3 text-sm leading-relaxed outline-none focus:border-primary"
          />
          <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-on-variant">
            <span>
              {description.length.toLocaleString('he-IL')} / {BOOK_ERROR_REPORT_DESCRIPTION_LIMIT.toLocaleString('he-IL')} תווים
            </span>
            {!validation.ok && description.length > 0 && <span className="text-error">{validation.error}</span>}
          </div>
        </div>
        <footer className="flex shrink-0 justify-start gap-2 border-t border-outline-variant px-4 py-3">
          <button
            type="button"
            onClick={submit}
            disabled={busy || !validation.ok}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? 'נשלח...' : 'שליחת הדיווח'}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg px-4 py-2 text-sm text-on-variant hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40"
          >
            ביטול
          </button>
        </footer>
      </section>
    </div>
  );
}
