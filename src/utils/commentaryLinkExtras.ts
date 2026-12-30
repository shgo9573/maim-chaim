import type { CommentaryLink } from '../types/otzaria.js';

/**
 * שורת קישור מועשרת (מבנית — כל השדות אופציונליים). מקביל ל-EnrichedLinkRow
 * שב-seforimDatabase: עוגני-מילה (link_anchor), עדות בסיס (declaredBase)
 * וקצה-טווח (link_range). מסד בלי הטבלאות ממשיך להחזיר את הצורה הבסיסית.
 */
export interface CommentaryLinkMenuExtrasRow {
  anchorStart?: number;
  anchorEnd?: number;
  anchorLabel?: string;
  anchorSpans?: CommentaryLink['anchorSpans'];
  linkedAnchorStart?: number;
  linkedAnchorEnd?: number;
  declaredBase?: boolean;
  rangeEndHeRef?: string;
  rangeEndLineIndex?: number;
}

/**
 * השדות הנוספים שמצטרפים ל-CommentaryLink מעבר לבסיס
 * (מקביל ל-linkMenuExtras שקיבלו כבר references ו-sources).
 */
export type CommentaryLinkMenuExtras = Partial<
  Pick<
    CommentaryLink,
    | 'anchorStart'
    | 'anchorEnd'
    | 'anchorLabel'
    | 'anchorSpans'
    | 'linkedAnchorStart'
    | 'linkedAnchorEnd'
    | 'declaredBase'
    | 'heRefEnd'
    | 'lineEnd'
  >
>;

/**
 * בונה את המטא-נתונים הנוספים של קישור מהשורה המועשרת. הלוגיקה זהה
 * ל-linkMenuExtras שהיה קודם ב-seforimDatabase — הוצאה לכאן כדי שתהיה
 * טהורה וניתנת לבדיקה, וכדי ש-toApiLink של המפרשים ישתמש באותו חוזה
 * בדיוק כמו references ו-sources (פער מתועד מ-26.12).
 */
export function buildCommentaryLinkMenuExtras(row: CommentaryLinkMenuExtrasRow): CommentaryLinkMenuExtras {
  return {
    ...(row.anchorStart != null ? { anchorStart: row.anchorStart } : {}),
    ...(row.anchorEnd != null ? { anchorEnd: row.anchorEnd } : {}),
    ...(row.anchorLabel ? { anchorLabel: row.anchorLabel } : {}),
    ...(row.anchorSpans?.length ? { anchorSpans: row.anchorSpans } : {}),
    ...(row.linkedAnchorStart != null ? { linkedAnchorStart: row.linkedAnchorStart } : {}),
    ...(row.linkedAnchorEnd != null ? { linkedAnchorEnd: row.linkedAnchorEnd } : {}),
    ...(row.declaredBase != null ? { declaredBase: row.declaredBase } : {}),
    ...(row.rangeEndHeRef ? { heRefEnd: row.rangeEndHeRef } : {}),
    ...(row.rangeEndLineIndex != null ? { lineEnd: row.rangeEndLineIndex } : {}),
  };
}
