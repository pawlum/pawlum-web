import type {
  FoliateLoadDetail,
  FoliateRelocateDetail,
  FoliateViewElement,
} from 'foliate-js/view.js';
import type { ReaderLocationState, ReaderTocItem } from '../models/reader.model';
import { attachEbookSanitizer } from './foliate-sanitizer.utils';
import {
  buildLocationStateFromRelocate,
  detectReflowableTextFormat,
  mapFoliateTocItems,
  normalizeEbookFile,
} from './foliate-view-helpers.utils';

export interface MountFoliateBookParams {
  rawFile: File | Blob;
  name: string;
  hostEl: HTMLElement;
  seq: number;
  isCurrentSeq: (seq: number) => boolean;
  comicZoom: () => string;
  initialLocation: () => string | null;
  initialFraction: () => number | null;
  onViewCreated: (
    view: FoliateViewElement,
    onRelocate: (event: Event) => void,
    onLoad: (event: Event) => void
  ) => void;
  onLocationUpdated: (state: ReaderLocationState, emitChanged: boolean, reason?: string) => void;
  onDocLoaded: (doc: Document, index?: number) => void;
  onFixedLayoutDetected: (fixed: boolean) => void;
  onTocLoaded: (toc: ReaderTocItem[]) => void;
  onStaleTeardown: () => void;
}

export async function mountFoliateBook(p: MountFoliateBookParams): Promise<boolean> {
  const { makeBook } = await import('foliate-js/view.js');
  if (!p.isCurrentSeq(p.seq)) {
    return false;
  }

  let normalizedFile = normalizeEbookFile(p.rawFile, p.name);
  const reflowableFormat = detectReflowableTextFormat(normalizedFile.name, normalizedFile.type);
  if (reflowableFormat) {
    const { adaptReflowableDocumentToEpubFile } =
      await import('./reflowable-document-adapter.utils');
    if (!p.isCurrentSeq(p.seq)) {
      return false;
    }
    normalizedFile = await adaptReflowableDocumentToEpubFile(
      normalizedFile,
      normalizedFile.name,
      reflowableFormat
    );
    if (!p.isCurrentSeq(p.seq)) {
      return false;
    }
  }
  const view = document.createElement('foliate-view') as FoliateViewElement;
  view.style.display = 'block';
  view.style.width = '100%';
  view.style.height = '100%';

  let isBootstrapping = true;
  let lastBootstrapLocation: ReaderLocationState | null = null;

  const onRelocate = (event: Event): void => {
    const detail = (event as CustomEvent<FoliateRelocateDetail>).detail;
    if (!detail) {
      return;
    }
    const nextState = buildLocationStateFromRelocate(detail);
    if (isBootstrapping) {
      lastBootstrapLocation = nextState;
      p.onLocationUpdated(nextState, false);
      return;
    }
    p.onLocationUpdated(nextState, true, detail.reason);
  };

  const onLoad = (event: Event): void => {
    const detail = (event as CustomEvent<FoliateLoadDetail>).detail;
    if (detail?.doc) {
      p.onDocLoaded(detail.doc, typeof detail.index === 'number' ? detail.index : undefined);
    }
  };

  view.addEventListener('relocate', onRelocate);
  view.addEventListener('load', onLoad);
  p.hostEl.replaceChildren(view);
  p.onViewCreated(view, onRelocate, onLoad);

  const book = typeof makeBook === 'function' ? await makeBook(normalizedFile) : null;
  if (!p.isCurrentSeq(p.seq)) {
    book?.destroy?.();
    return false;
  }
  if (book) {
    attachEbookSanitizer(book);
    await view.open(book);
  } else {
    await view.open(normalizedFile);
  }
  if (!p.isCurrentSeq(p.seq)) {
    p.onStaleTeardown();
    return false;
  }

  const fixed = Boolean(view.isFixedLayout);
  p.onFixedLayoutDetected(fixed);
  if (fixed && view.renderer) {
    view.renderer.setAttribute('zoom', p.comicZoom());
  }

  p.onTocLoaded(mapFoliateTocItems(view.book?.toc ?? []));

  const startLocation = p.initialLocation();
  const startFraction = p.initialFraction();
  await view.init({
    ...(startLocation ? { lastLocation: startLocation } : { showTextStart: true }),
  });

  if (!p.isCurrentSeq(p.seq)) {
    p.onStaleTeardown();
    return false;
  }

  if (
    !startLocation &&
    typeof startFraction === 'number' &&
    Number.isFinite(startFraction) &&
    startFraction > 0 &&
    typeof view.goToFraction === 'function'
  ) {
    await view.goToFraction(Math.max(0, Math.min(1, startFraction)));
    if (!p.isCurrentSeq(p.seq)) {
      p.onStaleTeardown();
      return false;
    }
  }

  isBootstrapping = false;
  if (lastBootstrapLocation) {
    p.onLocationUpdated(lastBootstrapLocation, true, 'anchor');
  }
  return true;
}
