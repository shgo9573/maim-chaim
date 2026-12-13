// ערכת הצבעים של אוצריא — בנויה בדיוק כמו ColorScheme.fromSeed של Flutter
// (Material 3 HCT, tonalSpot; monochrome לזרעים נייטרליים) עם הווריאנטים
// לבן/פרגמנט והמשטחים של AppSurfaceColors (app_theme_data.dart + app_surface_colors.dart).
import {
  argbFromHex,
  hexFromArgb,
  Hct,
  SchemeTonalSpot,
  SchemeMonochrome,
} from '@material/material-color-utilities';

export function isValidHex(v: string): boolean {
  return /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim());
}

export type ThemeName = 'light' | 'sepia' | 'dark';

function normSeed(seed: string): string {
  const h = seed.replace('#', '').trim();
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  return '#' + full.toUpperCase();
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(normSeed(hex).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h * 360, s * 100, l * 100];
}

/** ערבוב אלפא (Color.alphaBlend של Flutter) */
function alphaBlend(fgHex: string, bgHex: string, alpha: number): string {
  const [fr, fgc, fb] = hexToRgb(fgHex);
  const [br, bgc, bb] = hexToRgb(bgHex);
  const r = Math.round(fr * alpha + br * (1 - alpha));
  const g = Math.round(fgc * alpha + bgc * (1 - alpha));
  const b = Math.round(fb * alpha + bb * (1 - alpha));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase();
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// ── וריאנטי משטחים (AppThemeVariant) — ערכי _lightSurfaces מהמקור ──
const WHITE_SURFACES = ['#FFFFFF', '#FFFFFF', '#FEFEFE', '#FDFDFD', '#FCFCFC', '#F5F5F5'];
const PARCHMENT_SURFACES = ['#F5EDDC', '#FAF5EA', '#F2E8D5', '#EEE3CD', '#E9DDC5', '#E3D6BC'];
const WHITE_SELECTED_FILL = '#E0E0E0';
const PARCHMENT_SELECTED_FILL = '#D8C6A3';
const DARK_SCAFFOLD = '#242424';

/**
 * CSS custom properties לזרע ולמצב — מדויק לפי המקור.
 * `brightness` מזיז בהירות (פיצ'ר מקומי; 0 = מדויק לחלוטין).
 */
export function paletteFor(seed: string, theme: ThemeName, brightness = 0): Record<string, string> {
  const seedNorm = normSeed(seed);
  const dark = theme === 'dark';
  // זרע נייטרלי (רוויה < 0.1) מקבל monochrome, אחרת tonalSpot (createColorScheme)
  const [, sat] = rgbToHsl(...hexToRgb(seedNorm));
  const scheme = sat < 0.1
    ? new SchemeMonochrome(Hct.fromInt(argbFromHex(seedNorm)), dark, 0)
    : new SchemeTonalSpot(Hct.fromInt(argbFromHex(seedNorm)), dark, 0);

  const role = (k: string) => hexFromArgb(scheme[k as keyof typeof scheme] as number);
  const surface = role('surface');
  const onSurface = role('onSurface');

  // וריאנטים — רק בבהיר (AppThemeVariant.ofSeed)
  const isWhite = seedNorm === '#FFFFFF';
  const isParchment = seedNorm === '#D7CCC8' || theme === 'sepia';
  let surfaces = [
    surface,
    role('surfaceContainerLowest'),
    role('surfaceContainerLow'),
    role('surfaceContainer'),
    role('surfaceContainerHigh'),
    role('surfaceContainerHighest'),
  ];
  let secContainer = role('secondaryContainer');
  if (!dark && isWhite) {
    surfaces = [...WHITE_SURFACES];
    secContainer = WHITE_SELECTED_FILL;
  } else if (!dark && isParchment) {
    surfaces = [...PARCHMENT_SURFACES];
    secContainer = PARCHMENT_SELECTED_FILL;
  }
  const [srf, scrLowest, scrLow, scr, scrHigh, scrHighest] = surfaces;

  // משטחים (AppSurfaceColors.fromScheme)
  const panelBg = dark ? scrLow : alphaBlend(scrHighest, srf, 0.475);
  const readerBg = dark ? DARK_SCAFFOLD : srf;
  const card = dark ? scr : srf;
  const regionBorder = isWhite && !dark ? alphaBlend(onSurface, srf, 0.42) : null;

  const p: Record<string, string> = {
    '--c-surface': srf,
    '--c-surface-1': scrLow,
    '--c-surface-2': scr,
    '--c-surface-3': scrHigh,
    '--c-surface-4': scrHighest,
    '--c-panel': panelBg,
    '--c-reader-bg': readerBg,
    '--c-topbar': scrHigh,
    '--c-card': card,
    '--c-row-divider': panelBg,
    '--c-bar-selected': rgba(onSurface, 0.12),
    '--c-hover': rgba(onSurface, 0.08),
    '--c-focused': rgba(role('primary'), 0.08),
    '--c-scrim-dialog': 'rgba(0, 0, 0, 0.13)',
    '--c-on-surface': onSurface,
    '--c-on-variant': role('onSurfaceVariant'),
    '--c-primary': role('primary'),
    '--c-on-primary': role('onPrimary'),
    '--c-primary-container': role('primaryContainer'),
    '--c-on-primary-container': role('onPrimaryContainer'),
    '--c-sec-container': secContainer,
    '--c-on-sec-container': role('onSecondaryContainer'),
    '--c-secondary': role('secondary'),
    '--c-on-secondary': role('onSecondary'),
    '--c-outline': role('outline'),
    '--c-outline-variant': role('outlineVariant'),
    '--c-error': role('error'),
    'color-scheme': dark ? 'dark' : 'light',
  };
  if (regionBorder) p['--c-region-border'] = regionBorder;

  // הזזת בהירות (ברירת מחדל 0 = מדויק)
  if (brightness) {
    const bgShift = (brightness / 100) * 12;
    const fgShift = (brightness / 100) * -6;
    const shift = (hex: string, d: number): string => {
      const [r, g, b] = hexToRgb(hex);
      const [h, s, l] = rgbToHsl(r, g, b);
      const l2 = Math.max(0, Math.min(100, l + d));
      const c = (v: number) => Math.round(v);
      // HSL→RGB
      const hh = h / 360, ss = s / 100;
      const k = (n: number) => (n + hh * 12) % 12;
      const a = ss * Math.min(l2, 100 - l2) / 100;
      const f = (n: number) => l2 / 100 - a * Math.max(-1, Math.min(Math.min(k(n) - 3, 9 - k(n)), 1));
      return '#' + ((1 << 24) + (c(f(0) * 255) << 16) + (c(f(8) * 255) << 8) + c(f(4) * 255)).toString(16).slice(1).padStart(7, '0').slice(0, 6).toUpperCase();
    };
    const surfaceKeys = ['--c-surface', '--c-surface-1', '--c-surface-2', '--c-surface-3', '--c-surface-4', '--c-panel', '--c-topbar', '--c-card', '--c-row-divider', '--c-reader-bg'];
    const textKeys = ['--c-on-surface', '--c-on-variant'];
    for (const k of surfaceKeys) if (p[k] && !p[k].startsWith('rgba')) p[k] = shift(p[k], bgShift);
    for (const k of textKeys) if (p[k]) p[k] = shift(p[k], fgShift);
  }
  return p;
}

const DEFAULT_SEEDS: Record<ThemeName, string> = { light: '#2C1B02', sepia: '#D7CCC8', dark: '#2C1B02' };

const ALL_KEYS = ['--c-surface', '--c-surface-1', '--c-surface-2', '--c-surface-3', '--c-surface-4', '--c-panel', '--c-reader-bg', '--c-topbar', '--c-card', '--c-row-divider', '--c-bar-selected', '--c-hover', '--c-focused', '--c-scrim-dialog', '--c-on-surface', '--c-on-variant', '--c-primary', '--c-on-primary', '--c-primary-container', '--c-on-primary-container', '--c-sec-container', '--c-on-sec-container', '--c-secondary', '--c-on-secondary', '--c-outline', '--c-outline-variant', '--c-error', '--c-region-border'];

export function applyTheme(theme: ThemeName, seed?: string, brightness = 0) {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme === 'sepia' ? 'sepia' : theme);
  const custom = seed && isValidHex(seed);
  if (!custom && !brightness) {
    for (const k of ALL_KEYS) root.style.removeProperty(k);
    return;
  }
  const base = custom ? (seed!.startsWith('#') ? seed! : '#' + seed!) : DEFAULT_SEEDS[theme];
  const p = paletteFor(base, theme, brightness);
  for (const [k, v] of Object.entries(p)) root.style.setProperty(k, v);
  if (!('regionBorder' in p)) root.style.removeProperty('--c-region-border');
}

// ── צבעי הבסיס הרשמיים (AppSeedColors) ──
export const APP_SEED_COLORS: { hex: string; name: string; swatch?: string }[] = [
  { hex: '#F44336', name: 'אדום' },
  { hex: '#FF9800', name: 'כתום' },
  { hex: '#FFC107', name: 'ענבר' },
  { hex: '#4CAF50', name: 'ירוק' },
  { hex: '#009688', name: 'טורקיז' },
  { hex: '#2196F3', name: 'כחול' },
  { hex: '#607D8B', name: 'אפור גרפיט' },
  { hex: '#001A33', name: 'כחול כהה' },
  { hex: '#9C27B0', name: 'סגול' },
  { hex: '#795548', name: 'חום' },
  { hex: '#D7CCC8', name: "פרגמנט / בז'", swatch: '#DCC7A1' },
  { hex: '#FFFFFF', name: 'לבן' },
  { hex: '#9E9E9E', name: 'אפור' },
  { hex: '#2C1B02', name: 'חום זהבהב', swatch: '#805610' },
];

/** השם העברי של זרע, או null */
export function seedName(color: string): string | null {
  const n = normSeed(color);
  return APP_SEED_COLORS.find((c) => normSeed(c.hex) === n)?.name ?? null;
}

/** צבע העיגול בבורר: הזרע עצמו, חוץ מזרעים שאינם נראים כמו הערכה שנוצרת מהם (swatchOf) */
export function swatchOf(seed: string): string {
  const n = normSeed(seed);
  const entry = APP_SEED_COLORS.find((c) => normSeed(c.hex) === n);
  return entry?.swatch ?? n;
}

export const DEFAULT_SEED = '#2C1B02';

/** תאימות לאחור: הצבעים המוכנים הרשמיים (AppSeedColors.options) */
export const PRESET_COLORS = APP_SEED_COLORS.map(({ hex, name }) => ({ hex, name }));
