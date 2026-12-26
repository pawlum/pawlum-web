export interface ReaderTocItem {
  label: string;
  href: string;
  subitems?: ReaderTocItem[];
}

export interface ReaderLocationState {
  cfi?: string;
  fraction: number;
  chapterLabel?: string;
  chapterHref?: string;
  pageLabel?: string;
  sectionIndex?: number;
}

export interface ReaderSearchMatch {
  cfi: string;
  excerpt: string;
  chapterLabel?: string;
}

export type ReaderLayoutMode = 'paginated' | 'scrolled';

export type ReaderColumnSpread = 1 | 2;

export type ReaderDrawerTab = 'toc' | 'search' | 'bookmarks' | 'appearance';

export type ReaderErrorCode =
  'BOOK_NOT_FOUND' | 'FILE_MISSING' | 'DRM_PROTECTED' | 'UNSUPPORTED_FORMAT' | 'RENDER_FAILED';

export interface ReaderLoadError {
  code: ReaderErrorCode;
  message: string;
}

export type ComicZoomMode = 'fit-page' | 'fit-width';

export type PdfZoomMode = 'fit-width' | 'fit-page' | 'custom';

export interface ReaderViewportHandle {
  isReady: () => boolean;
  isFixedLayout: () => boolean;
  next: () => Promise<void>;
  prev: () => Promise<void>;
  goTo: (target: string) => Promise<void>;
  goToFraction: (fraction: number) => Promise<void>;
  searchStream: (query: string, signal?: AbortSignal) => AsyncIterable<ReaderSearchMatch[]>;
  clearSearch: () => void;
  clearSelection: () => void;
}

export interface ReaderStylePrefs {
  theme: 'light' | 'sepia' | 'dark' | 'oled';
  fontFamily: 'serif' | 'sans' | 'mono';
  fontSizePx: number;
  lineHeight: number;
  marginPx: number;
  layoutMode: ReaderLayoutMode;
  maxColumnCount?: ReaderColumnSpread;
  comicZoom: ComicZoomMode;
}

export interface ReaderViewportState {
  isReady: boolean;
  isFixedLayout: boolean;
  location: ReaderLocationState;
  toc: ReaderTocItem[];
  error: ReaderLoadError | null;
}

export interface ReaderSelectionAnchorRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ReaderTextSelection {
  text: string;
  cfi?: string;
  chapterLabel?: string;
  progressFraction?: number;
  anchorRect: ReaderSelectionAnchorRect;
}
