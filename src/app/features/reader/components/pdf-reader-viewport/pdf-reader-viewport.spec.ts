import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EbookReaderTheme } from '@core/models/app-preferences.model';
import { PdfZoomMode, ReaderLocationState, ReaderTocItem } from '../../models/reader.model';
import { PdfReaderViewportComponent } from './pdf-reader-viewport';

const mockRender = vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() }));
const mockTextLayerRender = vi.fn().mockResolvedValue(undefined);
const mockTextLayerCancel = vi.fn();
const mockDestroy = vi.fn().mockResolvedValue(undefined);
const mockGetTextContent = vi.fn().mockResolvedValue({
  items: [{ str: 'Sample PDF searchable paragraph' }],
});

const mockPdfProxy = {
  numPages: 3,
  getPage: vi.fn().mockImplementation(async (pageNum: number) => ({
    pageNumber: pageNum,
    getViewport: ({ scale }: { scale: number }) => ({
      width: 600 * scale,
      height: 800 * scale,
      scale,
    }),
    render: mockRender,
    getTextContent: mockGetTextContent,
  })),
  getOutline: vi.fn().mockResolvedValue([
    { title: 'Chapter One', dest: [0] },
    { title: 'Chapter Two', dest: [2] },
  ]),
  getDestination: vi.fn().mockResolvedValue([0]),
  getPageIndex: vi.fn().mockResolvedValue(0),
};

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(() => ({
    promise: Promise.resolve(mockPdfProxy),
    destroy: mockDestroy,
  })),
  TextLayer: class {
    render = mockTextLayerRender;
    cancel = mockTextLayerCancel;
  },
}));

@Component({
  standalone: true,
  imports: [PdfReaderViewportComponent],
  template: `
    <app-pdf-reader-viewport
      [file]="file()"
      [initialLocation]="initialLocation()"
      [zoomMode]="zoomMode()"
      [customZoom]="customZoom()"
      [readerTheme]="theme()"
      (locationChanged)="locations.push($event)"
      (tocLoaded)="toc = $event"
      (readyChanged)="readyStates.push($event)"
      (centerTapped)="centerTaps = centerTaps + 1"
    />
  `,
})
class HostComponent {
  readonly file = signal<Blob | null>(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
  readonly initialLocation = signal<string | null>(null);
  readonly zoomMode = signal<PdfZoomMode>('fit-width');
  readonly customZoom = signal<number>(1);
  readonly theme = signal<EbookReaderTheme>('paper');
  readonly locations: ReaderLocationState[] = [];
  toc: ReaderTocItem[] = [];
  readonly readyStates: boolean[] = [];
  centerTaps = 0;
}

describe('PdfReaderViewportComponent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads PDF lazily, emits initial location & outline, navigates pages, and cleans up loadingTask on destroy', async () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    await vi.waitFor(() => {
      expect(fixture.componentInstance.toc).toHaveLength(2);
    });

    expect(fixture.componentInstance.locations[0].cfi).toBe('pdf-page:1');
    expect(fixture.componentInstance.toc[1]).toEqual({ label: 'Chapter Two', href: 'pdf-page:3' });

    const viewport = fixture.debugElement.children[0]
      .componentInstance as PdfReaderViewportComponent;
    await viewport.next();
    expect(viewport.currentPage()).toBe(2);
    expect(fixture.componentInstance.locations.at(-1)?.cfi).toBe('pdf-page:2');
    expect(fixture.componentInstance.locations.at(-1)?.fraction).toBe(0.5);

    await viewport.goTo('pdf-page:3');
    expect(viewport.currentPage()).toBe(3);

    const matches = [];
    for await (const batch of viewport.searchStream('searchable')) {
      matches.push(...batch);
    }
    expect(matches.length).toBeGreaterThan(0);

    fixture.destroy();
    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });

  it('applies reading theme filter and respects initial pdf-page CFI deep-link', async () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.initialLocation.set('pdf-page:2');
    fixture.componentInstance.theme.set('midnight');
    fixture.detectChanges();

    await vi.waitFor(() => {
      expect(fixture.componentInstance.locations.length).toBeGreaterThan(0);
    });

    expect(fixture.componentInstance.locations[0].cfi).toBe('pdf-page:2');
    const canvas = fixture.nativeElement.querySelector(
      '[data-testid="pdf-reader-canvas"]'
    ) as HTMLCanvasElement;
    expect(canvas.style.filter).toContain('invert(0.96)');
  });
});
