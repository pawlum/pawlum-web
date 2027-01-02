declare module 'foliate-js/view.js' {
  export interface FoliateContributor {
    name?: string | Record<string, string>;
  }

  export interface FoliateSeriesEntry {
    name?: string | Record<string, string>;
    position?: number;
  }

  export interface FoliateAltIdentifier {
    value?: string;
    scheme?: string;
  }

  export interface FoliateMetadata {
    identifier?: string;
    title?: string | Record<string, string>;
    author?: string | FoliateContributor | Array<string | FoliateContributor>;
    publisher?: string | FoliateContributor;
    published?: string;
    language?: string | string[];
    description?: string;
    subject?: Array<string | FoliateContributor>;
    belongsTo?: {
      series?: FoliateSeriesEntry | FoliateSeriesEntry[] | null;
      collection?: FoliateSeriesEntry | FoliateSeriesEntry[] | null;
    };
    altIdentifier?: Array<string | FoliateAltIdentifier>;
  }

  export interface FoliateTocItem {
    label?: string;
    href?: string;
    subitems?: FoliateTocItem[];
  }

  export interface FoliateSection {
    id?: string | number;
    size?: number;
    load?: () => string | Promise<string>;
  }

  export interface FoliateBook {
    metadata?: FoliateMetadata;
    toc?: FoliateTocItem[] | null;
    pageList?: unknown[] | null;
    sections?: Array<FoliateSection | null> | null;
    rendition?: {
      layout?: string;
    };
    dir?: string;
    transformTarget?: EventTarget;
    getCover?: () => Promise<Blob | null>;
    destroy?: () => void;
  }

  export interface FoliateRelocateDetail {
    reason?: string;
    fraction?: number;
    section?: {
      current?: number;
      total?: number;
    };
    location?: {
      current?: number;
      next?: number;
      total?: number;
    };
    tocItem?: FoliateTocItem | null;
    pageItem?: {
      label?: string;
    } | null;
    cfi?: string;
  }

  export interface FoliateExcerpt {
    pre?: string;
    match?: string;
    post?: string;
  }

  export interface FoliateSearchYield {
    progress?: number;
    cfi?: string;
    excerpt?: string | FoliateExcerpt;
    label?: string;
    subitems?: Array<{ cfi: string; excerpt: string | FoliateExcerpt }>;
  }

  export interface FoliateLoadDetail {
    doc?: Document;
    index?: number;
  }

  export interface FoliateRenderer extends HTMLElement {
    setStyles?: (styles: string) => void;
    destroy?: () => void;
  }

  export interface FoliateViewElement extends HTMLElement {
    book?: FoliateBook;
    renderer?: FoliateRenderer;
    isFixedLayout: boolean;
    lastLocation?: FoliateRelocateDetail | null;
    open(book: File | Blob | FoliateBook | string): Promise<void>;
    close(): void;
    init(options: { lastLocation?: string | null; showTextStart?: boolean }): Promise<void>;
    prev(distance?: number): Promise<void>;
    next(distance?: number): Promise<void>;
    goLeft(): Promise<void>;
    goRight(): Promise<void>;
    goTo(target: string | number | { fraction: number }): Promise<unknown>;
    goToFraction(fraction: number): Promise<void>;
    getCFI?(index: number, range: Range): string;
    search(opts: {
      query: string;
      index?: number;
      wholeWords?: boolean;
      matchCase?: boolean;
    }): AsyncGenerator<FoliateSearchYield | 'done', void, unknown>;
    clearSearch(): void;
  }

  export function makeBook(file: File | Blob | string): Promise<FoliateBook>;
}

declare module 'foliate-js/vendor/zip.js' {
  export interface ZipEntry {
    filename: string;
    getData<T>(writer: T): Promise<T extends ZipTextWriter ? string : Blob>;
  }

  export class BlobReader {
    constructor(blob: Blob);
  }

  export class TextWriter {}

  export class BlobWriter {
    constructor(mimeType?: string);
  }

  export class ZipReader {
    constructor(reader: BlobReader);
    getEntries(): Promise<ZipEntry[]>;
    close?: () => Promise<void>;
  }

  export function configure(options: { useWebWorkers?: boolean }): void;
}
