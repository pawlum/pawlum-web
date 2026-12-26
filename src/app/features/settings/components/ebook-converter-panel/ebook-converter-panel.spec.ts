import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UiStateService } from '@core/services/ui-state.service';
import {
  EbookConversionResult,
  MAX_CONVERTER_INPUT_BYTES,
} from '../../models/ebook-converter.model';
import { EbookConverterService } from '../../services/ebook-converter.service';
import { EbookConverterPanelComponent } from './ebook-converter-panel';

describe('EbookConverterPanelComponent', () => {
  let fixture: ComponentFixture<EbookConverterPanelComponent>;
  let convertMock: ReturnType<typeof vi.fn>;
  let toastMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    convertMock = vi.fn();
    toastMock = vi.fn();

    await TestBed.configureTestingModule({
      imports: [EbookConverterPanelComponent],
      providers: [
        { provide: EbookConverterService, useValue: { convert: convertMock } },
        { provide: UiStateService, useValue: { showToast: toastMock } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EbookConverterPanelComponent);
    fixture.detectChanges();
  });

  function selectFile(file: File): void {
    const input = fixture.nativeElement.querySelector(
      '#settings-converter-file-input'
    ) as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('renders dropzone with accessible file input id and name', () => {
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector<HTMLInputElement>('#settings-converter-file-input');
    expect(input).not.toBeNull();
    expect(input?.getAttribute('name')).toBe('converterSourceFile');
    expect(el.querySelector('[data-testid="converter-panel-dropzone"]')).not.toBeNull();
  });

  it('shows target formats for Markdown file, toggles PDF page size, and converts successfully', async () => {
    const converted: EbookConversionResult = {
      blob: new Blob(['hello'], { type: 'application/pdf' }),
      fileName: 'notes.pdf',
      mimeType: 'application/pdf',
      targetFormat: 'pdf',
      sizeBytes: 512,
      durationMs: 45,
    };
    convertMock.mockResolvedValue(converted);

    selectFile(new File(['# Hello'], 'notes.md', { type: 'text/markdown' }));
    const el = fixture.nativeElement as HTMLElement;

    expect(
      el.querySelector('[data-testid="converter-panel-source-badge"]')?.textContent?.trim()
    ).toBe('md');
    expect(el.querySelector('[data-testid="converter-panel-target-epub"]')).not.toBeNull();

    el.querySelector<HTMLButtonElement>('[data-testid="converter-panel-target-pdf"]')?.click();
    fixture.detectChanges();
    expect(el.querySelector('#converter-panel-pdf-size')).not.toBeNull();

    el.querySelector<HTMLButtonElement>('[data-testid="converter-panel-convert-btn"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(convertMock).toHaveBeenCalledOnce();
    expect(el.querySelector('[data-testid="converter-panel-result"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="converter-panel-download-btn"]')).not.toBeNull();
  });

  it('shows PDF exclusion notice when a PDF file is selected', () => {
    selectFile(new File(['%PDF-1.4'], 'book.pdf', { type: 'application/pdf' }));
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="converter-panel-pdf-notice"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="converter-panel-convert-btn"]')).toBeNull();
  });

  it('shows error for unsupported extension and oversized files', () => {
    selectFile(new File(['data'], 'archive.cbr', { type: 'application/octet-stream' }));
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="converter-panel-error"]')).not.toBeNull();

    const hugeFile = {
      name: 'huge.epub',
      type: 'application/epub+zip',
      size: MAX_CONVERTER_INPUT_BYTES + 1,
    } as File;
    selectFile(hugeFile);
    expect(el.querySelector('[data-testid="converter-panel-error"]')?.textContent).toContain(
      '100 MB'
    );
  });

  it('toggles DRM-free and PDF limitation note', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="converter-panel-limitations-note"]')).toBeNull();

    el.querySelector<HTMLButtonElement>(
      '[data-testid="converter-panel-limitations-toggle"]'
    )?.click();
    fixture.detectChanges();

    const note = el.querySelector('[data-testid="converter-panel-limitations-note"]');
    expect(note).not.toBeNull();
    expect(note?.textContent?.toLowerCase()).toContain('drm');
  });
});
