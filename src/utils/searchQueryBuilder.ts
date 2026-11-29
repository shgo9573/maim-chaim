// פורט מדויק של לוגיקת בניית שאילתות החיפוש של אוצריא (lib/search/search_query_builder.dart
// + lib/search/utils/regex_patterns.dart) — אפשרויות פר-מילה, מילים חלופיות ומרווחים מותאמים.
// מפתחות האפשרויות בעברית במכוון — זהים למקור.

export const SEARCH_OPTION_KEYS = ['קידומות', 'סיומות', 'קידומות דקדוקיות', 'סיומות דקדוקיות', 'כתיב מלא/חסר', 'חלק ממילה'] as const;
export type SearchOptionKey = (typeof SEARCH_OPTION_KEYS)[number];
// האפשרויות שמופיעות אחרי המילה (קיצורים לתצוגה — זהים למקור)
export const OPTION_ABBREVIATIONS: Record<string, string> = {
  'קידומות': 'ק',
  'סיומות': 'ס',
  'קידומות דקדוקיות': 'קד',
  'סיומות דקדוקיות': 'סד',
  'כתיב מלא/חסר': 'מח',
  'חלק ממילה': 'ש',
};
export const SUFFIX_OPTION_KEYS = new Set<string>(['סיומות', 'סיומות דקדוקיות']);

export type WordOptions = Partial<Record<SearchOptionKey, boolean>>;
// מפתח: `${word}_${index}` — זהה למקור
export type SearchOptionsMap = Record<string, WordOptions>;
export type AlternativeWordsMap = Record<number, string[]>;
export type CustomSpacingMap = Record<string, string>;

function escapeRegExp(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** וריאציות כתיב מלא/חסר — 2^n על האותיות י, ו, ' , " */
export function generateFullPartialSpellingVariations(word: string): string[] {
  if (!word) return [word];
  const variations = new Set<string>();
  const chars = word.split('');
  const optionalIndices: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    if (['י', 'ו', "'", '"'].includes(chars[i])) optionalIndices.push(i);
  }
  const numCombinations = 1 << optionalIndices.length;
  for (let i = 0; i < numCombinations; i++) {
    let variant = '';
    let originalCharIndex = 0;
    for (let optionalCharIndex = 0; optionalCharIndex < optionalIndices.length; optionalCharIndex++) {
      const nextOptional = optionalIndices[optionalCharIndex];
      variant += word.substring(originalCharIndex, nextOptional);
      if ((i & (1 << optionalCharIndex)) !== 0) variant += chars[nextOptional];
      originalCharIndex = nextOptional + 1;
    }
    variant += word.substring(originalCharIndex);
    variations.add(variant);
  }
  return Array.from(variations);
}

/** קידומות דקדוקיות: (ו|מ|דא|א|כש|כ|ב|ש|ל|ה|ד)?(כ|ב|ש|ל|ה|ד)?(ה)?מילה */
function createPrefixPattern(word: string): string {
  if (!word) return word;
  return '(ו|מ|דא|א|כש|כ|ב|ש|ל|ה|ד)?(כ|ב|ש|ל|ה|ד)?(ה)?' + escapeRegExp(word);
}

/** סיומות דקדוקיות: מילה + (ותי|...|ות)? */
function createSuffixPattern(word: string): string {
  if (!word) return word;
  const suffixPattern = '(ותי|ותיך|ותיו|ותיה|ותינו|ותיכם|ותיכן|ותיהם|ותיהן|יי|יך|יו|יה|ינו|יכם|יכן|יהם|יהן|י|ך|ו|ה|נו|כם|כן|ם|ן|ים|ות)?';
  return escapeRegExp(word) + suffixPattern;
}

/** קידומות + סיומות דקדוקיות יחד */
function createFullMorphologicalPattern(word: string): string {
  if (!word) return word;
  let pattern = '(ו|מ|כ|ב|ש|ל|ה|ד)?(כ|ב|ש|ל|ה|ד)?(ה)?' + escapeRegExp(word);
  const suffixPattern = '(ותי|ותַי|ותיך|ותֶיךָ|ותַיִךְ|ותיו|ותָיו|ותיה|ותֶיהָ|ותינו|ותֵינוּ|ותיכם|ותֵיכם|ותיכן|ותֵיכן|ותיהם|ותֵיהם|ותיהן|ותֵיהן|יות|יי|יַי|יך|יךָ|יִךְ|יו|יה|יא|תא|יהָ|ינו|יכם|יכן|יהם|יהן|י|ך|ךָ|ךְ|ו|ה|הּ|נו|כם|כן|ם|ן|ים|ות)?';
  return pattern + suffixPattern;
}

/** קידומות רגילות (לא דקדוקיות) — לפי אורך המילה */
function createPrefixSearchPattern(word: string, maxPrefixLength = 3): string {
  void maxPrefixLength;
  if (!word) return word;
  if (word.length <= 1) return '.{1,5}' + escapeRegExp(word);
  if (word.length <= 2) return '.{1,4}' + escapeRegExp(word);
  if (word.length <= 3) return '.{1,3}' + escapeRegExp(word);
  return '.*' + escapeRegExp(word);
}

/** סיומות רגילות (לא דקדוקיות) — לפי אורך המילה */
function createSuffixSearchPattern(word: string, maxSuffixLength = 7): string {
  void maxSuffixLength;
  if (!word) return word;
  if (word.length <= 1) return escapeRegExp(word) + '.{1,7}';
  if (word.length <= 2) return escapeRegExp(word) + '.{1,6}';
  if (word.length <= 3) return escapeRegExp(word) + '.{1,5}';
  return escapeRegExp(word) + '.*';
}

/** חלק ממילה — המילה בכל מקום בתוך מילה אחרת */
function createPartialWordPattern(word: string): string {
  if (!word) return word;
  if (word.length <= 3) return '.{0,3}' + escapeRegExp(word) + '.{0,3}';
  return '.{0,2}' + escapeRegExp(word) + '.{0,2}';
}

/** כתיב מלא/חסר — כל הווריאציות, עיגון לטוקן כשאין אפשרויות אחרות */
function createFullPartialSpellingPattern(word: string, tokenAnchors = true): string {
  if (!word) return word;
  const variations = generateFullPartialSpellingVariations(word);
  const core = '(?:' + variations.map(escapeRegExp).join('|') + ')';
  return tokenAnchors ? '^' + core + '$' : core;
}

function createSpellingWithPrefixPattern(word: string): string {
  if (!word) return word;
  const variations = generateFullPartialSpellingVariations(word);
  const limited = variations.length > 10 ? variations.slice(0, 10) : variations;
  return '(' + limited.map(createPrefixPattern).join('|') + ')';
}

function createSpellingWithSuffixPattern(word: string): string {
  if (!word) return word;
  const variations = generateFullPartialSpellingVariations(word);
  const limited = variations.length > 10 ? variations.slice(0, 10) : variations;
  return '(' + limited.map(createSuffixPattern).join('|') + ')';
}

function createSpellingWithFullMorphologyPattern(word: string): string {
  if (!word) return word;
  const variations = generateFullPartialSpellingVariations(word);
  const limited = variations.length > 8 ? variations.slice(0, 8) : variations;
  return '(' + limited.map(createFullMorphologicalPattern).join('|') + ')';
}

/** פונקציה שמחליטה איזה סוג חיפוש להשתמש בהתבסס על אפשרויות המשתמש — סדר עדיפויות זהה למקור */
export function createSearchPattern(
  word: string,
  {
    hasPrefix = false,
    hasSuffix = false,
    hasGrammaticalPrefixes = false,
    hasGrammaticalSuffixes = false,
    hasPartialWord = false,
    hasFullPartialSpelling = false,
  }: {
    hasPrefix?: boolean;
    hasSuffix?: boolean;
    hasGrammaticalPrefixes?: boolean;
    hasGrammaticalSuffixes?: boolean;
    hasPartialWord?: boolean;
    hasFullPartialSpelling?: boolean;
  } = {},
): string {
  if (!word) return word;

  // --- שילובים עם "כתיב מלא/חסר" ---
  if (hasFullPartialSpelling) {
    const hasMorphologyOrPartial = hasGrammaticalPrefixes || hasGrammaticalSuffixes || hasPrefix || hasSuffix || hasPartialWord;
    const variations = generateFullPartialSpellingVariations(word);

    if (hasPrefix && hasSuffix) {
      return '(' + variations.map(createPartialWordPattern).join('|') + ')';
    } else if (hasGrammaticalPrefixes && hasGrammaticalSuffixes) {
      return createSpellingWithFullMorphologyPattern(word);
    } else if (hasPrefix) {
      return '(' + variations.map(createPrefixSearchPattern).join('|') + ')';
    } else if (hasSuffix) {
      return '(' + variations.map(createSuffixSearchPattern).join('|') + ')';
    } else if (hasGrammaticalPrefixes) {
      return createSpellingWithPrefixPattern(word);
    } else if (hasGrammaticalSuffixes) {
      return createSpellingWithSuffixPattern(word);
    } else if (hasPartialWord) {
      return '(' + variations.map(createPartialWordPattern).join('|') + ')';
    } else {
      return createFullPartialSpellingPattern(word, !hasMorphologyOrPartial);
    }
  }

  // --- ללא "כתיב מלא/חסר" ---
  if (hasPrefix && hasSuffix) {
    return createPartialWordPattern(word);
  } else if (hasGrammaticalPrefixes && hasGrammaticalSuffixes) {
    return createFullMorphologicalPattern(word);
  } else if (hasPrefix) {
    return createPrefixSearchPattern(word);
  } else if (hasSuffix) {
    return createSuffixSearchPattern(word);
  } else if (hasGrammaticalPrefixes) {
    return createPrefixPattern(word);
  } else if (hasGrammaticalSuffixes) {
    return createSuffixPattern(word);
  } else if (hasPartialWord) {
    return createPartialWordPattern(word);
  }

  // ברירת מחדל — חיפוש מדויק
  return escapeRegExp(word);
}

export interface QueryParams {
  regexTerms: string[];
  effectiveSlop: number;
  maxExpansions: number;
}

/** בונה query מתקדם עם מילים חלופיות ואפשרויות חיפוש (buildAdvancedQuery) */
export function buildAdvancedQuery(
  words: string[],
  alternativeWords?: AlternativeWordsMap | null,
  searchOptions?: SearchOptionsMap | null,
): string[] {
  const regexTerms: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const wordKey = `${word}_${i}`;
    const wordOptions = searchOptions?.[wordKey] ?? {};
    const hasPrefix = wordOptions['קידומות'] === true;
    const hasSuffix = wordOptions['סיומות'] === true;
    const hasGrammaticalPrefixes = wordOptions['קידומות דקדוקיות'] === true;
    const hasGrammaticalSuffixes = wordOptions['סיומות דקדוקיות'] === true;
    const hasFullPartialSpelling = wordOptions['כתיב מלא/חסר'] === true;
    const hasPartialWord = wordOptions['חלק ממילה'] === true;
    const alternatives = alternativeWords?.[i];

    const allOptions = [word];
    if (alternatives && alternatives.length) allOptions.push(...alternatives);
    const validOptions = allOptions.filter((w) => w.trim() !== '');

    if (validOptions.length > 0) {
      const allVariations = new Set<string>();
      for (const option of validOptions) {
        const pattern = createSearchPattern(option, {
          hasPrefix,
          hasSuffix,
          hasGrammaticalPrefixes,
          hasGrammaticalSuffixes,
          hasPartialWord,
          hasFullPartialSpelling,
        });
        allVariations.add(pattern);
      }
      // הגבלה על מספר הוריאציות הכולל למילה אחת
      const limitedVariations = allVariations.size > 20 ? Array.from(allVariations).slice(0, 20) : Array.from(allVariations);
      const finalPattern = limitedVariations.length === 1 ? limitedVariations[0] : '(' + limitedVariations.join('|') + ')';
      regexTerms.push(finalPattern);
    } else {
      regexTerms.push(word);
    }
  }
  return regexTerms;
}

/** מחשב את המרווח המקסימלי מהמרווחים המותאמים אישית */
export function getMaxCustomSpacing(customSpacing: CustomSpacingMap, wordCount: number): number {
  let maxSpacing = 0;
  for (let i = 0; i < wordCount - 1; i++) {
    const spacingKey = `${i}-${i + 1}`;
    const value = customSpacing[spacingKey];
    if (value !== undefined && value !== '') {
      const spacingNum = parseInt(value, 10) || 0;
      if (maxSpacing < spacingNum) maxSpacing = spacingNum;
    }
  }
  return maxSpacing;
}

/** מחשב את maxExpansions בהתבסס על סוג החיפוש */
export function calculateMaxExpansions(
  fuzzy: boolean,
  termCount: number,
  { searchOptions, words }: { searchOptions?: SearchOptionsMap | null; words?: string[] | null } = {},
): number {
  let hasSuffixOrPrefix = false;
  let shortestWordLength = 10;
  if (searchOptions && words) {
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const wordKey = `${word}_${i}`;
      const wordOptions = searchOptions[wordKey] ?? {};
      if (
        wordOptions['סיומות'] === true ||
        wordOptions['קידומות'] === true ||
        wordOptions['קידומות דקדוקיות'] === true ||
        wordOptions['סיומות דקדוקיות'] === true ||
        wordOptions['חלק ממילה'] === true
      ) {
        hasSuffixOrPrefix = true;
        if (word.length < shortestWordLength) shortestWordLength = word.length;
      }
    }
  }
  if (fuzzy) {
    return 50;
  } else if (hasSuffixOrPrefix) {
    if (shortestWordLength <= 1) return 2000;
    if (shortestWordLength <= 2) return 3000;
    if (shortestWordLength <= 3) return 4000;
    return 5000;
  } else if (termCount > 1) {
    return 100;
  }
  return 10;
}

/** מכין את הפרמטרים לשאילתת חיפוש (prepareQueryParams) — זהה למקור */
export function prepareQueryParams(
  query: string,
  fuzzy: boolean,
  distance: number,
  customSpacing?: CustomSpacingMap | null,
  alternativeWords?: AlternativeWordsMap | null,
  searchOptions?: SearchOptionsMap | null,
): QueryParams {
  const words = query.trim().split(/\s+/).filter((w) => w);

  const hasCustomSpacing = !!customSpacing && Object.keys(customSpacing).length > 0;
  const hasAlternativeWords = !!alternativeWords && Object.keys(alternativeWords).length > 0;
  const hasSearchOptions =
    !!searchOptions &&
    Object.keys(searchOptions).length > 0 &&
    Object.values(searchOptions).some((wordOptions) => Object.values(wordOptions).some((isEnabled) => isEnabled === true));

  let regexTerms: string[];
  let effectiveSlop: number;

  if (hasAlternativeWords || hasSearchOptions) {
    regexTerms = buildAdvancedQuery(words, alternativeWords, searchOptions);
    effectiveSlop = hasCustomSpacing ? getMaxCustomSpacing(customSpacing, words.length) : fuzzy ? distance : 0;
  } else if (fuzzy) {
    regexTerms = words;
    effectiveSlop = distance;
  } else if (words.length === 1) {
    regexTerms = [query];
    effectiveSlop = 0;
  } else if (hasCustomSpacing) {
    regexTerms = words;
    effectiveSlop = getMaxCustomSpacing(customSpacing, words.length);
  } else {
    // חיפוש מדוייק של כמה מילים
    regexTerms = words;
    effectiveSlop = distance;
  }

  const maxExpansions = calculateMaxExpansions(fuzzy, regexTerms.length, { searchOptions, words });
  return { regexTerms, effectiveSlop, maxExpansions };
}

/** הצגת המונחים המפורמטים: קידומות לפני המילה, סיומות אחריה, 'או' בין חלופות, מרווח כתת-כתב */
export function toSubscript(number: string): string {
  const subscriptMap: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };
  return number.split('').map((char) => subscriptMap[char] ?? char).join('');
}
