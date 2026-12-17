# כפתורים לא פעילים / פעילים חלקית שנוספו לאתר

קובץ זה מתעד כפתורים ואפשרויות שנוספו לאתר מיים חיים כדי לשקף את ממשק תוכנת אוצריא, אך אינם פעילים במלואם בגלל חוסר בנתונים או בתשתית בצד האתר. לכל כפתור: מה הוא אמור לעשות, מה עובד כבר, מה חסר ולמה, וקישור לקובץ המקור בריפו של אוצריא.

מוסכמה: המקור הוא מאגר `Otzaria/otzaria` בענף `dev`, לקריאה בלבד. הקישורים להלן מצביעים על הקבצים בענף זה.

---

## 1. כפתור מידע על קטגוריה (כרטיס קטגוריה ברשת) — פעיל חלקית

- **מיקום באתר:** כרטיס קטגוריה בתצוגת הרשת של עמוד הבית (מסך הספרייה) — 28×28 פיקסלים, רקע `surfaceContainerHighest` (#ede0d4), רדיוס 8, אייקון מידע 15px בצבע `onSurfaceVariant` (#4f4539). ערכים מדויקים מהמקור.
  - בכרטיס רגיל: מוטמע בשורה, בין הטקסט לתיבת התיקייה, במרווחים המדויקים של המקור (18px מהטקסט, 4px לתיקייה).
  - בכרטיס דחוס בתוצאות האיתור: אין מקבילה במקור לכרטיס דחוס, ולכן הכפתור ממוקם בפינת הכרטיס (החלטת עיצוב מקומית מהריצה המקבילה 881dbd2), באותם ערכי צבע.
- **מה הוא אמור לעשות (כמו בתוכנה):**
  1. ריחוף מציג Tooltip עם תיאור הקטגוריה (תיאור מורחב, ואם אין — תיאור קצר), הממתין 400 מ"ל, רוחב מרבי 320.
  2. לחיצה פותחת דיאלוג "אודות הקטגוריה" ברוחב 450 עם הסעיפים: שם הקטגוריה, תיאור קצר, תיאור מורחב.
- **מה פעיל כבר באתר:** הלחיצה פותחת את דיאלוג "אודות הקטגוריה" (`src/components/CategoryInfoDialog.tsx`) עם הסעיף "שם הקטגוריה" וכן סעיפי נתוני אתר שאין להם מקבילה במקור: נתיב, תיקיות משנה, ספרים.
- **מה לא פעיל ולמה:** ה-Tooltip עם התיאור והסעיפים "תיאור קצר" / "תיאור מורחב" אינם מוצגים, כי ה-API של האתר (`api.library`) מחזיר עבור קטגוריה רק `path`/`name`/`children`/`books` ואינו מחזיר `shortDescription`/`description`. ברגע שהשרת יחזיר תיאורים, אפשר לחבר אותם ל-`CategoryInfoDialog` בלי שינוי מבנה (הרכיב כבר מקבל `shortDescription`/`description` אופציונליים ומציג אותם כשהם לא ריקים).
- **התנהגות מקור רלוונטית:** בתוכנה הכפתור מוצג **רק כשקיים תיאור** (`categoryInfoText(category) != null`). באתר הוא מוצג תמיד בכרטיסי עיון, כדי שהמראה תהיה זהה גם בלי נתוני תיאור — זו חריגה מתועדת. בתוצאות האיתור במקור אין כפתורים על שורות קטגוריה; באתר הכפתור מוצג בכרטיס הדחוס (חריגה מתועדת שנייה, לנוחות הגישה למידע).
- **קבצי מקור:**
  - הכפתור עצמו: `lib/library/view/grid_items.dart` — מחלקת `CategoryGridItem` (בלוק ה-`Tooltip` וה-`Container` 28×28), [קישור](https://github.com/Otzaria/otzaria/blob/dev/lib/library/view/grid_items.dart).
  - הדיאלוג: `lib/library/view/category_details_dialog.dart` — `showCategoryDetailsDialog`, [קישור](https://github.com/Otzaria/otzaria/blob/dev/lib/library/view/category_details_dialog.dart).
  - מבנה סעיפי הפרטים: `lib/widgets/dialogs/details_info_section.dart` — `DetailsInfoSection`, [קישור](https://github.com/Otzaria/otzaria/blob/dev/lib/widgets/dialogs/details_info_section.dart).

---

## 2. פריטי תפריט "אפשרויות נוספות" של ספר (⋮) — לא הופעלו באתר

- **מיקום במקור:** כפתור ⋮ (28×28, אייקון `more_vertical` 15px בצבע `cs.secondary`) בכרטיס ספר ברשת ובשורת רשימה. באתר הכפתור קיים ופותח תפריט הקשר.
- **מה הוא אמור לעשות (כמו בתוכנה):** להציג שני פריטים, כל אחד רק כשהוא זמין:
  1. **"גרסאות"** — פותח את דיאלוג גרסאות הספר (`showBookVersionsDialog`), כשיש לספר יותר מגרסה אחת לפתיחה.
  2. **"מחק מהספרייה"** (מסומן כפעולה הרסנית) — דיאלוג אישור "למחוק את הספר?" ומחיקת ספר משתמש מסוג "עותק עצמאי" מהספרייה.
- **מה פעיל כבר באתר:** תפריט ה-⋮ מציג "בחירה/ביטול בחירה" ו"פתיחה כטקסט" — פעולות אתר.
- **מה לא פעיל ולמה:** "גרסאות" ו"מחק מהספרייה" אינם נוספים לתפריט האתר, כי באתר אין עדיין ספרי משתמש ואין נתוני גרסאות; במקור עצמו הפריטים מוסתרים כשאינם זמינים (`if (!canDelete && !showVersions) return SizedBox.shrink()`), ולכן גם בתוכנה, על ספרי הקטלוג הרשמי, הכפתור כלל אינו מופיע. המצב באתר (ספרי קטלוג בלבד) תואם בפועל להתנהגות המקור.
- **קבצי מקור:**
  - הכפתור והתפריט: `lib/library/view/grid_items.dart` — מחלקת `BookActionsMenuButton` והפונקציות `_canDeleteBookFromLibrary` / `_showDeleteBookDialog`, [קישור](https://github.com/Otzaria/otzaria/blob/dev/lib/library/view/grid_items.dart).
  - דיאלוג הגרסאות: `lib/library/view/book_versions_dialog.dart`, [קישור](https://github.com/Otzaria/otzaria/blob/dev/lib/library/view/book_versions_dialog.dart).

---

## 3. כפתור מידע על ספר בשורות רשימה — נוכחות חריגה לעומת המקור

- **מיקום באתר:** שורות רשימה (תצוגת רשימה ותוצאות איתור) — כפתור מידע וכפתור ⋮ בקצה השורה.
- **מה המקור עושה:** בשורות רשימה בתוכנה יש **רק** כפתור ⋮ (`BookActionsMenuButton`), שנעלם כשאין פעולות זמינות. אין כפתור מידע בשורות רשימה — מידע על ספר זמין שם רק דרך ה-Tooltip של הכרטיס או הרשת.
- **מה האתר עושה ולמה:** הכפתור הושאר באתר כי הוא נתיב הגישה היחיד לדיאלוג "מידע על הספר" מתצוגת רשימה, והסרתו הייתה שוברת פונקציונליות קיימת של האתר (המשימה אוסרת לשבור פעולות אתר). זוהי חריגה מתועדת מהמראה המדויק.
- **קובץ מקור להשוואה:** `lib/library/view/library_browser.dart` — `_buildBookListRow` (trailing = `BookActionsMenuButton` בלבד), [קישור](https://github.com/Otzaria/otzaria/blob/dev/lib/library/view/library_browser.dart).

---

## 4. Tooltip של כפתור המידע על ספר (כרטיס רשת) — פעיל חלקית

- **מה הוא אמור לעשות (כמו בתוכנה):** ריחוף על כפתור המידע מציג Tooltip עם תיאור הספר: `heDesc` מלא, ואם אין — `heShortDesc` (ממתין 400 מ"ל, רוחב מרבי 320, רקע `surfaceContainerHigh`).
- **מה פעיל כבר באתר:** Tooltip דפדפני (`title="מידע על הספר"`) בלבד.
- **מה לא פעיל ולמה:** ה-Tooltip המעוצב של המקור דורש רכיב Tooltip בסגנון אחיד (אותו סגנון כמו Tooltip של כותרות כרטיסים שכבר מיושם באתר לכותרות גולשות) ונתוני `heDesc`/`heShortDesc` — `heDesc` זמין ב-`BookItem` אך לא מועבר כרגע ל-Tooltip. נדרש רכיב Tooltip משותף לפני חיבור הנתונים, כדי שלא ייווצר Tooltip שונה בין כפתור לכפתור.
- **קובץ מקור:** `lib/library/view/grid_items.dart` — `_bookInfoTooltipText` וה-`Tooltip` בתוך `_BookGridActionColumn`, [קישור](https://github.com/Otzaria/otzaria/blob/dev/lib/library/view/grid_items.dart).

---

## 5. תג "ספר אישי / ממסד ספרים אישי" על אייקון ספר — לא רלוונטי עדיין

- **מה הוא אמור לעשות (כמו בתוכנה):** על אייקון ספר שאינו ספר קטלוג רשמי מוצגת תג עגול 14×14 בצבע `primary` עם מסגרת 1.5px בצבע הכרטיס, ובו אייקון 8px (משתמש/מסד נתונים), עם Tooltip "ספר אישי" או "ממסד ספרים אישי".
- **מה לא פעיל ולמה:** באתר אין עדיין ספרים אישיים או ספרי קטלוג חיצוני, ולכן התג לא ממומש. כשתיכנס תמיכה בספרים אישיים יש לממש גם את התג וגם את פריטי התפריט בסעיף 2.
- **קובץ מקור:** `lib/library/view/grid_items.dart` — `_BookGridMediaColumn` (בלוק ה-`!book.source.isOfficial`), [קישור](https://github.com/Otzaria/otzaria/blob/dev/lib/library/view/grid_items.dart).

---

## עדכון הקובץ

לכל ריצה שמוסיפה כפתור חדש לא פעיל או מפעילה כפתור קיים — לעדכן כאן רשומה: מה נוסף/הופעל, מה עדיין חסר ולמה, וקישור למקור. כשכפתור הופך לפעיל במלואו יש להעביר את רשומתו לסעיף "הופעל" עם ה-commit והבדיקות.

---

## 6. כפתור «פתח תיקייה» בחלונית התצוגה המקדימה של קטגוריה — הותאם למקור (17.12)

- **ערכים מדויקים מהמקור שהוחלו:** ActionButton.recommended = FilledButton של M3: גובה 40, ריפוד אופקי 16, רדיוס 8 (`AppTokens.roundedShape`), רקע `cs.primary`, כיתוב `cs.onPrimary` ב־labelLarge (14px, w500), אייקון 18px, פער אייקון–טקסט 8, ריחוף השהות onPrimary@8% (מומש ב־color-mix). מקור הכפתור: `lib/library/view/category_preview_panel.dart` (מוצג רק כשהתיקייה המוצגת אינה הפתוחה כעת — `onOpen != null`), עיצוב הכפתור: `lib/widgets/controls/action_buttons.dart`.
- **מה עוד הותאם באותו מסך (17.12):** אייקון התיקייה 32px בצבע onSecondaryContainer בלי קופסה; כותרת titleLarge (22px bold); נתיב האב ב־cs.secondary עם מפריד ', ' (כמו `categoryParentPath`); שורת מונים ב־onSurfaceVariant 16px מתחת לכותרת; רשימת תוכן כשורות פשוטות (ריפוד אנכי 4, אייקון 16 onSurfaceVariant, פער 10, מחבר באותה שורה); רוחב החלונית 35% (רשת) / 60% (רשימה), מינימום 280, מקסימום פחות 230 (calculateLibraryPreviewPaneWidths); התצוגה עוקבת אחרי ניווט כמו NavigateToCategory ומציגה את הספר הראשון מתוצאות האיתור כמו SearchBooks.
- **חריגות מתועדות (נשמרו בכוונה כדי לא לשבור פעולות אתר):** שורות התוכן באתר לחיצות (במקור לקריאה בלבד) — עם ריחוף onSurface@8% וגובה מגע 44 מתחת ל־lg; שורת «סגור תצוגה מקדימה» בתחתית (במקור הסגירה דרך כפתור המשבצת בלבד); הודעת «אין פריטים בתיקייה זו» (במקור רשימה ריקה בלבד).
- **קבצי מקור:** [category_preview_panel.dart](https://github.com/Otzaria/otzaria/blob/dev/lib/library/view/category_preview_panel.dart), [action_buttons.dart](https://github.com/Otzaria/otzaria/blob/dev/lib/widgets/controls/action_buttons.dart), [app_tokens.dart](https://github.com/Otzaria/otzaria/blob/dev/lib/theme/app_tokens.dart).

## 7. חלונית התצוגה המקדימה של ספר — פער מבני מול המקור (לתיעוד; לא מומש בריצה זו)

- **מה המקור עושה:** BookPreviewPanel מציג את תוכן הספר עצמו (טאב טקסט או מציג PDF למסכת בבלי) עם סרגל צף (_PreviewToolbar): הגדל/הקטן טקסט (SquareIconButton.toolbar 48, אייקון 20, שקוף על surfaceContainerHigh, רדיוס 8, elevation 2), החלפת פורמט טקסט/PDF למסכת בבלי, ופתיחה בעיון; פתיחה גם בלחיצה כפולה; מצב ריק: אייקון עמוד 64px ב־secondary@30% + טקסט 16px onSurfaceVariant («בחר ספר או תיקייה לתצוגה מקדימה»).
- **מה האתר עושה כיום:** חלונית תוכן־עניינים (רשת פרקים + מספר שורה + כפתור פתיחה) — עיצוב אתר ייחודי; אין סרגל צף ואין תצוגת תוכן הספר בתוך החלונית.
- **למה טרם מומש:** תצוגת תוכן הספר בתוך החלונית דורשת חיבור רכיב הקריאה להצגה מקוצרת (בלי כרטיסיות/פאנלים) — שינוי רחב שדורש ריצה ייעודית ובדיקות; לא בוצע בריצה זו כדי לא לסכן את יציבות הקורא.
- **קובץ מקור:** [book_preview_panel.dart](https://github.com/Otzaria/otzaria/blob/dev/lib/library/view/book_preview_panel.dart).
