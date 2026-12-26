import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AppPreferencesService } from '../../../../core/services/app-preferences.service';
import { PdfZoomMode, ReaderColumnSpread } from '../../models/reader.model';
import { ReaderAppearancePanelComponent } from './reader-appearance-panel';

@Component({
  standalone: true,
  imports: [ReaderAppearancePanelComponent],
  template: `
    <app-reader-appearance-panel
      [isOpen]="isOpen()"
      [maxColumnCount]="columns()"
      [isPdfMode]="isPdfMode()"
      [pdfZoomMode]="pdfZoomMode()"
      [pdfZoomScale]="pdfZoomScale()"
      (maxColumnCountChange)="columns.set($event)"
      (pdfZoomModeChange)="pdfZoomMode.set($event)"
      (pdfZoomStep)="pdfZoomScale.set(pdfZoomScale() + $event)"
      (pdfZoomReset)="pdfZoomResetCount = pdfZoomResetCount + 1"
      (closeRequested)="closedCount = closedCount + 1"
    />
  `,
})
class HostComponent {
  readonly isOpen = signal(true);
  readonly columns = signal<ReaderColumnSpread>(2);
  readonly isPdfMode = signal(false);
  readonly pdfZoomMode = signal<PdfZoomMode>('fit-width');
  readonly pdfZoomScale = signal(1);
  pdfZoomResetCount = 0;
  closedCount = 0;
}

describe('ReaderAppearancePanelComponent', () => {
  it('renders all 5 themes, updates AppPreferencesService live, and resets to defaults', () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    const prefs = TestBed.inject(AppPreferencesService);
    prefs.resetReaderPreferences();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="reader-theme-auto"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="reader-theme-paper"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="reader-theme-sepia"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="reader-theme-night"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="reader-theme-midnight"]')).not.toBeNull();

    (root.querySelector('[data-testid="reader-theme-sepia"]') as HTMLButtonElement).click();
    (root.querySelector('[data-testid="reader-font-dyslexic"]') as HTMLButtonElement).click();
    (root.querySelector('[data-testid="reader-font-increase"]') as HTMLButtonElement).click();
    (root.querySelector('[data-testid="reader-margin-wide"]') as HTMLButtonElement).click();
    (root.querySelector('[data-testid="reader-align-left"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(prefs.readerPreferences().theme).toBe('sepia');
    expect(prefs.readerPreferences().fontFamily).toBe('dyslexic');
    expect(prefs.readerPreferences().fontSizePx).toBe(19);
    expect(prefs.readerPreferences().marginPx).toBe(68);
    expect(prefs.readerPreferences().textAlign).toBe('left');

    (root.querySelector('[data-testid="reader-appearance-reset"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(prefs.readerPreferences().theme).toBe('paper');
    expect(prefs.readerPreferences().fontFamily).toBe('serif');
    expect(prefs.readerPreferences().fontSizePx).toBe(18);
  });

  it('switches layout mode and desktop spread columns', () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    const prefs = TestBed.inject(AppPreferencesService);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    (root.querySelector('[data-testid="reader-columns-1"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.columns()).toBe(1);

    (root.querySelector('[data-testid="reader-layout-scrolled"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(prefs.readerPreferences().layout).toBe('scrolled');
  });

  it('toggles autoHideHud preference and resets it back to true', () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    const prefs = TestBed.inject(AppPreferencesService);
    prefs.resetReaderPreferences();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const toggleBtn = root.querySelector(
      '[data-testid="reader-auto-hide-hud-toggle"]'
    ) as HTMLButtonElement;
    expect(toggleBtn).not.toBeNull();
    expect(prefs.readerPreferences().autoHideHud).toBe(true);

    toggleBtn.click();
    fixture.detectChanges();
    expect(prefs.readerPreferences().autoHideHud).toBe(false);
    expect(toggleBtn.getAttribute('aria-checked')).toBe('false');

    (root.querySelector('[data-testid="reader-appearance-reset"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(prefs.readerPreferences().autoHideHud).toBe(true);
  });

  it('shows PDF zoom presets and hides reflowable typography controls when isPdfMode is true', () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.isPdfMode.set(true);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="reader-pdf-zoom-section"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="reader-font-serif"]')).toBeNull();
    expect(root.querySelector('[data-testid="reader-theme-sepia"]')).not.toBeNull();

    (root.querySelector('[data-testid="reader-pdf-zoom-fit-page"]') as HTMLButtonElement).click();
    expect(fixture.componentInstance.pdfZoomMode()).toBe('fit-page');

    (root.querySelector('[data-testid="reader-pdf-zoom-increase"]') as HTMLButtonElement).click();
    expect(fixture.componentInstance.pdfZoomScale()).toBe(1.25);

    (root.querySelector('[data-testid="reader-pdf-zoom-value"]') as HTMLButtonElement).click();
    expect(fixture.componentInstance.pdfZoomResetCount).toBe(1);
  });
});
