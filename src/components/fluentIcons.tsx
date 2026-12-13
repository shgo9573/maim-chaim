// ב12 — משפחת אייקונים אחידה: Fluent UI System Icons (הסט של האוצריא הרשמית) מאחורי
// ממשק זהה ל-lucide (size/className/style/fill) ובתוספת filled למצב נבחר (ב9/ג2).
// גודל ברירת מחדל 20 (MD). העוטפים מציירים SVG עם currentColor כמו lucide.
import { createElement } from 'react';
import type { CSSProperties, FC } from 'react';
import type { SVGProps } from 'react';
import {
  HeartPulse20Regular,
  HeartPulse20Filled,
  ErrorCircle20Regular,
  ErrorCircle20Filled,
  Warning20Regular,
  Warning20Filled,
  TextDensity20Regular,
  TextDensity20Filled,
  Archive20Regular,
  Archive20Filled,
  ArrowDown20Regular,
  ArrowDown20Filled,
  ArrowLeft20Regular,
  ArrowLeft20Filled,
  ArrowSwap20Regular,
  ArrowSwap20Filled,
  ArrowRight20Regular,
  ArrowRight20Filled,
  ArrowUp20Regular,
  ArrowUp20Filled,
  ArrowSort20Regular,
  ArrowSort20Filled,
  ArrowUpRight20Regular,
  ArrowUpRight20Filled,
  Trophy20Regular,
  Trophy20Filled,
  ChartMultiple20Regular,
  ChartMultiple20Filled,
  Alert20Regular,
  Alert20Filled,
  TextBold20Regular,
  TextBold20Filled,
  Book20Regular,
  Book20Filled,
  BookOpen20Regular,
  BookOpen20Filled,
  BookLetter20Regular,
  BookLetter20Filled,
  Bookmark20Regular,
  Bookmark20Filled,
  Box20Regular,
  Box20Filled,
  Calculator20Regular,
  Calculator20Filled,
  CalendarRtl20Regular,
  CalendarRtl20Filled,
  CalendarCheckmark20Regular,
  CalendarCheckmark20Filled,
  CalendarAdd20Regular,
  CalendarAdd20Filled,
  Checkmark20Regular,
  Checkmark20Filled,
  CheckmarkCircle20Regular,
  CheckmarkCircle20Filled,
  ChevronDown20Regular,
  ChevronDown20Filled,
  ChevronLeft20Regular,
  ChevronLeft20Filled,
  ChevronRight20Regular,
  ChevronRight20Filled,
  ChevronUp20Regular,
  ChevronUp20Filled,
  ChevronDownUp20Regular,
  ChevronDownUp20Filled,
  ChevronUpDown20Regular,
  ChevronUpDown20Filled,
  ClipboardPaste20Regular,
  ClipboardPaste20Filled,
  Clock20Regular,
  Clock20Filled,
  CodeText20Regular,
  CodeText20Filled,
  Navigation20Regular,
  Navigation20Filled,
  Copy20Regular,
  Copy20Filled,
  ArrowHookDownLeft20Regular,
  ArrowHookDownLeft20Filled,
  Database20Regular,
  Database20Filled,
  ArrowDownload20Regular,
  ArrowDownload20Filled,
  Edit20Regular,
  Edit20Filled,
  Eraser20Regular,
  Eraser20Filled,
  ArrowExport20Regular,
  ArrowExport20Filled,
  Eye20Regular,
  Eye20Filled,
  EyeOff20Regular,
  EyeOff20Filled,
  Document20Regular,
  Document20Filled,
  DocumentAdd20Regular,
  DocumentAdd20Filled,
  DocumentSearch20Regular,
  DocumentSearch20Filled,
  DocumentText20Regular,
  DocumentText20Filled,
  Filter20Regular,
  Filter20Filled,
  Folder20Regular,
  Folder20Filled,
  FolderOpen20Regular,
  FolderOpen20Filled,
  Flowchart20Regular,
  Flowchart20Filled,
  NumberSymbol20Regular,
  NumberSymbol20Filled,
  Highlight20Regular,
  Highlight20Filled,
  History20Regular,
  History20Filled,
  Home20Regular,
  Home20Filled,
  Info20Regular,
  Info20Filled,
  Keyboard20Regular,
  Keyboard20Filled,
  Translate20Regular,
  Translate20Filled,
  LayerDiagonal20Regular,
  LayerDiagonal20Filled,
  Grid20Regular,
  Grid20Filled,
  TextBulletList20Regular,
  TextBulletList20Filled,
  AppsList20Regular,
  AppsList20Filled,
  Library20Regular,
  Library20Filled,
  Lightbulb20Regular,
  Lightbulb20Filled,
  Link20Regular,
  Link20Filled,
  TaskListLtr20Regular,
  TaskListLtr20Filled,
  SignOut20Regular,
  SignOut20Filled,
  Mail20Regular,
  Mail20Filled,
  MapPin20Regular,
  MapPin20Filled,
  ArrowMaximize20Regular,
  ArrowMaximize20Filled,
  LineHorizontal320Regular,
  LineHorizontal320Filled,
  Comment20Regular,
  Comment20Filled,
  CommentNote20Regular,
  CommentNote20Filled,
  ArrowMinimize20Regular,
  ArrowMinimize20Filled,
  Subtract20Regular,
  Subtract20Filled,
  PhoneLaptop20Regular,
  PhoneLaptop20Filled,
  WeatherMoon20Regular,
  WeatherMoon20Filled,
  MoreHorizontal20Regular,
  MoreHorizontal20Filled,
  MoreVertical20Regular,
  MoreVertical20Filled,
  Cursor20Regular,
  Cursor20Filled,
  ArrowAutofitWidth20Regular,
  ArrowAutofitWidth20Filled,
  ArrowAutofitHeight20Regular,
  ArrowAutofitHeight20Filled,
  PaintBrush20Regular,
  PaintBrush20Filled,
  Color20Regular,
  Color20Filled,
  PanelBottom20Regular,
  PanelBottom20Filled,
  PanelLeft20Regular,
  PanelLeft20Filled,
  PanelRight20Regular,
  PanelRight20Filled,
  TabDesktopArrowLeft20Regular,
  TabDesktopArrowLeft20Filled,
  SlideLayout20Regular,
  SlideLayout20Filled,
  Pen20Regular,
  Pen20Filled,
  Pin20Regular,
  Pin20Filled,
  Add20Regular,
  Add20Filled,
  Print20Regular,
  Print20Filled,
  ArrowSync20Regular,
  ArrowSync20Filled,
  ArrowCounterclockwise20Regular,
  ArrowCounterclockwise20Filled,
  ArrowClockwise20Regular,
  ArrowClockwise20Filled,
  Ruler20Regular,
  Ruler20Filled,
  Save20Regular,
  Save20Filled,
  Gauge20Regular,
  Gauge20Filled,
  Cut20Regular,
  Cut20Filled,
  Search20Regular,
  Search20Filled,
  Server20Regular,
  Server20Filled,
  Settings20Regular,
  Settings20Filled,
  Share20Regular,
  Share20Filled,
  ShieldCheckmark20Regular,
  ShieldCheckmark20Filled,
  Options20Regular,
  Options20Filled,
  Sparkle20Regular,
  Sparkle20Filled,
  Square20Regular,
  Square20Filled,
  Note20Regular,
  Note20Filled,
  WeatherSunny20Regular,
  WeatherSunny20Filled,
  TextQuote20Regular,
  TextQuote20Filled,
  Delete20Regular,
  Delete20Filled,
  TextFont20Regular,
  TextFont20Filled,
  ArrowUndo20Regular,
  ArrowUndo20Filled,
  ArrowUpload20Regular,
  ArrowUpload20Filled,
  Person20Regular,
  Person20Filled,
  People20Regular,
  People20Filled,
  Wifi320Regular,
  Wifi320Filled,
  Wrench20Regular,
  Wrench20Filled,
  Dismiss20Regular,
  Dismiss20Filled,
  ZoomIn20Regular,
  ZoomIn20Filled,
  ZoomOut20Regular,
  ZoomOut20Filled,
} from '@fluentui/react-icons';

export interface LucideProps {
  size?: number;
  className?: string;
  style?: CSSProperties;
  filled?: boolean;
  strokeWidth?: number;
  fill?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}

export type LucideIcon = FC<LucideProps>;

type Glyph = FC<Pick<SVGProps<SVGSVGElement>, 'className' | 'style' | 'fill'>>;

function make(Reg: Glyph, Fil?: Glyph): LucideIcon {
  const Icon: LucideIcon = ({ size = 20, className, style, fill, filled }) =>
    createElement(filled && Fil ? Fil : Reg, {
      className,
      fill,
      style: { width: size, height: size, ...style },
    });
  return Icon;
}

export const Activity = make(HeartPulse20Regular, HeartPulse20Filled);
export const AlertCircle = make(ErrorCircle20Regular, ErrorCircle20Filled);
export const AlertTriangle = make(Warning20Regular, Warning20Filled);
export const AlignJustify = make(TextDensity20Regular, TextDensity20Filled);
export const Archive = make(Archive20Regular, Archive20Filled);
export const ArrowDown = make(ArrowDown20Regular, ArrowDown20Filled);
export const ArrowLeft = make(ArrowLeft20Regular, ArrowLeft20Filled);
export const ArrowLeftRight = make(ArrowSwap20Regular, ArrowSwap20Filled);
export const ArrowRight = make(ArrowRight20Regular, ArrowRight20Filled);
export const ArrowUp = make(ArrowUp20Regular, ArrowUp20Filled);
export const ArrowUpDown = make(ArrowSort20Regular, ArrowSort20Filled);
export const ArrowUpRight = make(ArrowUpRight20Regular, ArrowUpRight20Filled);
export const Award = make(Trophy20Regular, Trophy20Filled);
export const BarChart3 = make(ChartMultiple20Regular, ChartMultiple20Filled);
export const Bell = make(Alert20Regular, Alert20Filled);
export const Bold = make(TextBold20Regular, TextBold20Filled);
export const Book = make(Book20Regular, Book20Filled);
export const BookMarked = make(Book20Regular, Book20Filled);
export const BookOpen = make(BookOpen20Regular, BookOpen20Filled);
export const BookOpenText = make(BookLetter20Regular, BookLetter20Filled);
export const BookText = make(Book20Regular, Book20Filled);
export const Bookmark = make(Bookmark20Regular, Bookmark20Filled);
export const Box = make(Box20Regular, Box20Filled);
export const Calculator = make(Calculator20Regular, Calculator20Filled);
export const Calendar = make(CalendarRtl20Regular, CalendarRtl20Filled);
export const CalendarCheck = make(CalendarCheckmark20Regular, CalendarCheckmark20Filled);
export const CalendarDays = make(CalendarRtl20Regular, CalendarRtl20Filled);
export const CalendarPlus = make(CalendarAdd20Regular, CalendarAdd20Filled);
export const Check = make(Checkmark20Regular, Checkmark20Filled);
export const CheckCircle2 = make(CheckmarkCircle20Regular, CheckmarkCircle20Filled);
export const ChevronDown = make(ChevronDown20Regular, ChevronDown20Filled);
export const ChevronLeft = make(ChevronLeft20Regular, ChevronLeft20Filled);
export const ChevronRight = make(ChevronRight20Regular, ChevronRight20Filled);
export const ChevronUp = make(ChevronUp20Regular, ChevronUp20Filled);
export const ChevronsDown = make(ChevronDown20Regular, ChevronDown20Filled);
export const ChevronsDownUp = make(ChevronDownUp20Regular, ChevronDownUp20Filled);
export const ChevronsLeft = make(ChevronLeft20Regular, ChevronLeft20Filled);
export const ChevronsRight = make(ChevronRight20Regular, ChevronRight20Filled);
export const ChevronsUp = make(ChevronUp20Regular, ChevronUp20Filled);
export const ChevronsUpDown = make(ChevronUpDown20Regular, ChevronUpDown20Filled);
export const ClipboardPaste = make(ClipboardPaste20Regular, ClipboardPaste20Filled);
export const Clock = make(Clock20Regular, Clock20Filled);
export const Clock3 = make(Clock20Regular, Clock20Filled);
export const Code2 = make(CodeText20Regular, CodeText20Filled);
export const Compass = make(Navigation20Regular, Navigation20Filled);
export const Copy = make(Copy20Regular, Copy20Filled);
export const CornerDownLeft = make(ArrowHookDownLeft20Regular, ArrowHookDownLeft20Filled);
export const DatabaseBackup = make(Database20Regular, Database20Filled);
export const Download = make(ArrowDownload20Regular, ArrowDownload20Filled);
export const Edit2 = make(Edit20Regular, Edit20Filled);
export const Eraser = make(Eraser20Regular, Eraser20Filled);
export const ExternalLink = make(ArrowExport20Regular, ArrowExport20Filled);
export const Eye = make(Eye20Regular, Eye20Filled);
export const EyeOff = make(EyeOff20Regular, EyeOff20Filled);
export const FileJson = make(Document20Regular, Document20Filled);
export const FilePlus2 = make(DocumentAdd20Regular, DocumentAdd20Filled);
export const FileSearch = make(DocumentSearch20Regular, DocumentSearch20Filled);
export const FileText = make(DocumentText20Regular, DocumentText20Filled);
export const Filter = make(Filter20Regular, Filter20Filled);
export const Folder = make(Folder20Regular, Folder20Filled);
export const FolderOpen = make(FolderOpen20Regular, FolderOpen20Filled);
export const FolderTree = make(Flowchart20Regular, Flowchart20Filled);
export const Hash = make(NumberSymbol20Regular, NumberSymbol20Filled);
export const Highlighter = make(Highlight20Regular, Highlight20Filled);
export const History = make(History20Regular, History20Filled);
export const Home = make(Home20Regular, Home20Filled);
export const House = make(Home20Regular, Home20Filled);
export const Info = make(Info20Regular, Info20Filled);
export const Keyboard = make(Keyboard20Regular, Keyboard20Filled);
export const Languages = make(Translate20Regular, Translate20Filled);
export const Layers = make(LayerDiagonal20Regular, LayerDiagonal20Filled);
export const LayoutGrid = make(Grid20Regular, Grid20Filled);
export const LayoutList = make(TextBulletList20Regular, TextBulletList20Filled);
export const Library = make(Library20Regular, Library20Filled);
export const Lightbulb = make(Lightbulb20Regular, Lightbulb20Filled);
export const Link2 = make(Link20Regular, Link20Filled);
export const List = make(TextBulletList20Regular, TextBulletList20Filled);
export const AppsList = make(AppsList20Regular, AppsList20Filled);
export const ListChecks = make(TaskListLtr20Regular, TaskListLtr20Filled);
export const ListTree = make(Flowchart20Regular, Flowchart20Filled);
export const LogOut = make(SignOut20Regular, SignOut20Filled);
export const Mail = make(Mail20Regular, Mail20Filled);
export const MapPin = make(MapPin20Regular, MapPin20Filled);
export const Maximize2 = make(ArrowMaximize20Regular, ArrowMaximize20Filled);
export const Menu = make(LineHorizontal320Regular, LineHorizontal320Filled);
export const MessageSquare = make(Comment20Regular, Comment20Filled);
export const MessageSquareText = make(CommentNote20Regular, CommentNote20Filled);
export const Minimize2 = make(ArrowMinimize20Regular, ArrowMinimize20Filled);
export const Minus = make(Subtract20Regular, Subtract20Filled);
export const MonitorSmartphone = make(PhoneLaptop20Regular, PhoneLaptop20Filled);
export const Moon = make(WeatherMoon20Regular, WeatherMoon20Filled);
export const MoreHorizontal = make(MoreHorizontal20Regular, MoreHorizontal20Filled);
export const MoreVertical = make(MoreVertical20Regular, MoreVertical20Filled);
export const MousePointerClick = make(Cursor20Regular, Cursor20Filled);
export const MoveHorizontal = make(ArrowAutofitWidth20Regular, ArrowAutofitWidth20Filled);
export const MoveVertical = make(ArrowAutofitHeight20Regular, ArrowAutofitHeight20Filled);
export const Navigation = make(Navigation20Regular, Navigation20Filled);
export const Paintbrush = make(PaintBrush20Regular, PaintBrush20Filled);
export const Palette = make(Color20Regular, Color20Filled);
export const PanelBottom = make(PanelBottom20Regular, PanelBottom20Filled);
export const PanelLeft = make(PanelLeft20Regular, PanelLeft20Filled);
export const PanelRight = make(PanelRight20Regular, PanelRight20Filled);
export const PanelRightClose = make(PanelRight20Regular, PanelRight20Filled);
export const PanelRightOpen = make(TabDesktopArrowLeft20Regular, TabDesktopArrowLeft20Filled);
export const PanelsTopLeft = make(SlideLayout20Regular, SlideLayout20Filled);
export const PenLine = make(Pen20Regular, Pen20Filled);
export const Pencil = make(Edit20Regular, Edit20Filled);
export const Pin = make(Pin20Regular, Pin20Filled);
export const Plus = make(Add20Regular, Add20Filled);
export const Printer = make(Print20Regular, Print20Filled);
export const RefreshCw = make(ArrowSync20Regular, ArrowSync20Filled);
export const RotateCcw = make(ArrowCounterclockwise20Regular, ArrowCounterclockwise20Filled);
export const RotateCw = make(ArrowClockwise20Regular, ArrowClockwise20Filled);
export const Ruler = make(Ruler20Regular, Ruler20Filled);
export const Save = make(Save20Regular, Save20Filled);
export const Scale = make(Gauge20Regular, Gauge20Filled);
export const Scissors = make(Cut20Regular, Cut20Filled);
export const ScrollText = make(TextDensity20Regular, TextDensity20Filled);
export const Search = make(Search20Regular, Search20Filled);
export const Server = make(Server20Regular, Server20Filled);
export const Settings = make(Settings20Regular, Settings20Filled);
export const Settings2 = make(Settings20Regular, Settings20Filled);
export const Share2 = make(Share20Regular, Share20Filled);
export const ShieldCheck = make(ShieldCheckmark20Regular, ShieldCheckmark20Filled);
export const Sliders = make(Options20Regular, Options20Filled);
export const SlidersHorizontal = make(Options20Regular, Options20Filled);
export const Sparkles = make(Sparkle20Regular, Sparkle20Filled);
export const Square = make(Square20Regular, Square20Filled);
export const SquarePlus = make(DocumentAdd20Regular, DocumentAdd20Filled);
export const StickyNote = make(Note20Regular, Note20Filled);
export const Sun = make(WeatherSunny20Regular, WeatherSunny20Filled);
export const SunMedium = make(WeatherSunny20Regular, WeatherSunny20Filled);
export const TextQuote = make(TextQuote20Regular, TextQuote20Filled);
export const TextSearch = make(Search20Regular, Search20Filled);
export const Trash2 = make(Delete20Regular, Delete20Filled);
export const TrendingUp = make(ArrowUpRight20Regular, ArrowUpRight20Filled);
export const Type = make(TextFont20Regular, TextFont20Filled);
export const Undo2 = make(ArrowUndo20Regular, ArrowUndo20Filled);
export const Upload = make(ArrowUpload20Regular, ArrowUpload20Filled);
export const User = make(Person20Regular, Person20Filled);
export const UserRound = make(Person20Regular, Person20Filled);
export const Users = make(People20Regular, People20Filled);
export const UsersRound = make(People20Regular, People20Filled);
export const Wifi = make(Wifi320Regular, Wifi320Filled);
export const Wrench = make(Wrench20Regular, Wrench20Filled);
export const X = make(Dismiss20Regular, Dismiss20Filled);
export const ZoomIn = make(ZoomIn20Regular, ZoomIn20Filled);
export const ZoomOut = make(ZoomOut20Regular, ZoomOut20Filled);
