import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ReadingCardPayload } from '../../../utils/reading-card-export.utils';
import { ReadingCardPreviewModalComponent } from './reading-card-preview-modal';

describe('ReadingCardPreviewModalComponent', () => {
  let fixture: ComponentFixture<ReadingCardPreviewModalComponent>;

  const samplePayload: ReadingCardPayload = {
    title: 'Tarjeta de lectura',
    periodLabel: '2026',
    completedBooks: 24,
    pagesRead: 8420,
    activeDays: 142,
    longestStreak: 19,
    topGenre: 'Fantasía',
    topAuthor: 'Brandon Sanderson',
    accentColor: '#8b5e3c',
    locale: 'es-ES',
    labels: {
      booksRead: 'Libros leídos',
      pagesRead: 'Páginas leídas',
      activeDays: 'Días con lectura',
      streak: 'Mejor racha',
      topGenre: 'Género principal',
      topAuthor: 'Autores más leídos',
    },
  };

  const mockCtx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    globalAlpha: 1,
    fillRect: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  } as unknown as CanvasRenderingContext2D;

  beforeEach(async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) =>
      cb(new Blob(['png'], { type: 'image/png' }))
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview-card');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    await TestBed.configureTestingModule({
      imports: [ReadingCardPreviewModalComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ReadingCardPreviewModalComponent);
    fixture.componentRef.setInput('payload', samplePayload);
    fixture.componentRef.setInput('initialStyle', 'editorial-dark');
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('initializes with the provided initialStyle and renders all 4 style options', () => {
    const el = fixture.nativeElement as HTMLElement;
    const darkRadio = el.querySelector(
      '[data-testid="reading-card-style-editorial-dark"]'
    ) as HTMLButtonElement;
    expect(darkRadio.getAttribute('aria-checked')).toBe('true');

    expect(el.querySelector('[data-testid="reading-card-style-editorial-light"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="reading-card-style-warm-parchment"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="reading-card-style-accent-bold"]')).not.toBeNull();
  });

  it('updates selected style and triggers PNG download with the chosen styleId', async () => {
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const createdAnchors: HTMLAnchorElement[] = [];
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName.toLowerCase() === 'a') {
        createdAnchors.push(el as HTMLAnchorElement);
      }
      return el;
    });

    const el = fixture.nativeElement as HTMLElement;
    const parchmentBtn = el.querySelector(
      '[data-testid="reading-card-style-warm-parchment"]'
    ) as HTMLButtonElement;
    parchmentBtn.click();
    fixture.detectChanges();

    expect(parchmentBtn.getAttribute('aria-checked')).toBe('true');

    const downloadBtn = el.querySelector(
      '[data-testid="reading-card-download-btn"]'
    ) as HTMLButtonElement;
    downloadBtn.click();
    await fixture.whenStable();

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(createdAnchors.at(-1)?.download).toBe('pawlum-stats-2026-warm-parchment.png');
  });

  it('emits closed when close button is clicked', () => {
    vi.useFakeTimers();
    try {
      let closedCount = 0;
      fixture.componentInstance.closed.subscribe(() => {
        closedCount += 1;
      });

      const el = fixture.nativeElement as HTMLElement;
      const closeBtn = el.querySelector('[data-testid="reading-card-close"]') as HTMLButtonElement;
      closeBtn.click();
      expect(closedCount).toBe(0);

      vi.advanceTimersByTime(180);
      expect(closedCount).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('copies formatted summary text and shows inline confirmation badge', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    });

    try {
      const localFixture = TestBed.createComponent(ReadingCardPreviewModalComponent);
      localFixture.componentRef.setInput('payload', samplePayload);
      localFixture.detectChanges();

      const el = localFixture.nativeElement as HTMLElement;
      const copySummaryBtn = el.querySelector(
        '[data-testid="reading-card-copy-summary-btn"]'
      ) as HTMLButtonElement;
      expect(copySummaryBtn).not.toBeNull();

      copySummaryBtn.click();
      await localFixture.whenStable();
      localFixture.detectChanges();

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(writeTextMock.mock.calls[0][0]).toContain('Tarjeta de lectura · 2026');
      expect(el.querySelector('[data-testid="reading-card-feedback"]')?.textContent).toContain(
        'Copiado'
      );
      localFixture.destroy();
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        configurable: true,
        writable: true,
      });
    }
  });

  it('exposes native Share button when Web Share files are supported and reports shared feedback', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const canShareMock = vi.fn().mockReturnValue(true);
    const originalShare = navigator.share;
    const originalCanShare = navigator.canShare;

    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: canShareMock,
      configurable: true,
      writable: true,
    });

    try {
      const localFixture = TestBed.createComponent(ReadingCardPreviewModalComponent);
      localFixture.componentRef.setInput('payload', samplePayload);
      localFixture.detectChanges();

      const el = localFixture.nativeElement as HTMLElement;
      const shareBtn = el.querySelector(
        '[data-testid="reading-card-share-btn"]'
      ) as HTMLButtonElement;
      expect(shareBtn).not.toBeNull();

      shareBtn.click();
      await localFixture.whenStable();
      localFixture.detectChanges();

      expect(shareMock).toHaveBeenCalledTimes(1);
      expect(el.querySelector('[data-testid="reading-card-feedback"]')?.textContent).toContain(
        'Compartido'
      );
      localFixture.destroy();
    } finally {
      Object.defineProperty(navigator, 'share', {
        value: originalShare,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(navigator, 'canShare', {
        value: originalCanShare,
        configurable: true,
        writable: true,
      });
    }
  });
});
