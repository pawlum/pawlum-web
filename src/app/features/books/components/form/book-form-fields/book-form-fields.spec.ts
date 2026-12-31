import { Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { ExistingSeriesOption, SeriesService } from '@domain/series/services/series.service';
import { createBookFormGroup } from '../../../utils/book-form.utils';
import { BookFormFieldsComponent } from './book-form-fields';

@Component({
  standalone: true,
  imports: [BookFormFieldsComponent],
  template: `
    <app-book-form-fields
      [form]="form"
      [mode]="mode()"
      [idPrefix]="idPrefix()"
      [(selectedGenres)]="genres"
      [(selectedTranslators)]="translators"
      (scanRequested)="onScan()"
    >
      <div bookFormBeforeNotes data-testid="projected-before-notes">Projected Slot</div>
    </app-book-form-fields>
  `,
})
class TestHostComponent {
  private readonly fb = new FormBuilder();
  readonly form = createBookFormGroup(this.fb, { initialTotalPages: 250 });
  readonly mode = signal<'create' | 'edit'>('create');
  readonly idPrefix = signal<'create' | 'edit'>('create');
  readonly genres = signal<string[]>([]);
  readonly translators = signal<string[]>([]);
  readonly onScan = vi.fn();
  readonly fields = viewChild.required(BookFormFieldsComponent);
}

describe('BookFormFieldsComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let host: TestHostComponent;

  const seriesOptionsSignal = signal<ExistingSeriesOption[]>([
    {
      id: 'series-1',
      name: 'Cosmere',
      normalizedKey: 'cosmere',
      count: 2,
      nextVolumeNumber: 3,
    },
  ]);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [
        {
          provide: SeriesService,
          useValue: {
            existingSeriesOptions: seriesOptionsSignal.asReadonly(),
          },
        },
      ],
    }).compileComponents();

    const i18n = TestBed.inject(I18nService);
    await i18n.setLocale('en');

    fixture = TestBed.createComponent(TestHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render all form controls with idPrefix-scoped id and explicit name attributes', () => {
    const el = fixture.nativeElement as HTMLElement;
    const controls = Array.from(el.querySelectorAll('input, select, textarea'));
    expect(controls.length).toBeGreaterThan(0);

    for (const ctrl of controls) {
      const id = ctrl.getAttribute('id')?.trim();
      const name = ctrl.getAttribute('name')?.trim();
      expect(id || name).toBeTruthy();
    }

    const notes = el.querySelector<HTMLTextAreaElement>('textarea[formControlName="notes"]');
    expect(notes?.getAttribute('id')).toBe('create-book-notes');
    expect(notes?.getAttribute('name')).toBe('notes');
  });

  it('should project content into bookFormBeforeNotes slot', () => {
    const el = fixture.nativeElement as HTMLElement;
    const projected = el.querySelector('[data-testid="projected-before-notes"]');
    expect(projected?.textContent).toContain('Projected Slot');
  });

  it('should autofill currentPage and endDate when status changes to completed', () => {
    const el = fixture.nativeElement as HTMLElement;
    const statusTrigger = el.querySelector<HTMLButtonElement>('#create-book-status')!;
    statusTrigger.click();
    fixture.detectChanges();

    const completedOpt = el.querySelector<HTMLButtonElement>(
      '#create-book-status-listbox [role="option"][data-value="completed"]'
    )!;
    completedOpt.click();
    fixture.detectChanges();

    expect(host.form.controls.currentPage.value).toBe(250);
    expect(host.form.controls.endDate.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('should populate seriesName and nextVolumeNumber when clicking a quick-pick series chip', () => {
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[data-testid="book-form-tab-publishing"]')!.click();
    fixture.detectChanges();

    host.form.patchValue({ seriesEnabled: true });
    fixture.detectChanges();

    const chip = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Cosmere')
    );
    expect(chip).toBeTruthy();
    chip!.click();
    fixture.detectChanges();

    expect(host.form.controls.seriesName.value).toBe('Cosmere');
    expect(host.form.controls.seriesVolumeNumber.value).toBe(3);
  });

  it('should render symmetric 3-tab navigation and switch between About, Publishing, and Advanced panels', () => {
    const el = fixture.nativeElement as HTMLElement;
    const tablist = el.querySelector('[data-testid="book-form-tablist"]');
    expect(tablist?.className).toContain('grid-cols-3');

    const aboutPanel = el.querySelector<HTMLElement>('[data-testid="book-form-panel-about"]')!;
    const publishingPanel = el.querySelector<HTMLElement>(
      '[data-testid="book-form-panel-publishing"]'
    )!;
    const advancedPanel = el.querySelector<HTMLElement>(
      '[data-testid="book-form-panel-advanced"]'
    )!;

    expect(aboutPanel.hidden).toBe(false);
    expect(publishingPanel.hidden).toBe(true);
    expect(advancedPanel.hidden).toBe(true);

    el.querySelector<HTMLButtonElement>('[data-testid="book-form-tab-publishing"]')!.click();
    fixture.detectChanges();
    expect(aboutPanel.hidden).toBe(true);
    expect(publishingPanel.hidden).toBe(false);
    expect(advancedPanel.hidden).toBe(true);

    el.querySelector<HTMLButtonElement>('[data-testid="book-form-tab-advanced"]')!.click();
    fixture.detectChanges();
    expect(aboutPanel.hidden).toBe(true);
    expect(publishingPanel.hidden).toBe(true);
    expect(advancedPanel.hidden).toBe(false);
  });

  it('should show error dots on hidden invalid tabs and focusFirstInvalidTab()', () => {
    host.form.patchValue({
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 412,
      purchasePrice: -10,
    });
    host.form.controls.purchasePrice.markAsTouched();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="book-form-tab-error-advanced"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="book-form-tab-error-about"]')).toBeNull();

    const jumpedTab = host.fields().focusFirstInvalidTab();
    fixture.detectChanges();

    expect(jumpedTab).toBe('advanced');
    expect(el.querySelector<HTMLElement>('[data-testid="book-form-panel-advanced"]')!.hidden).toBe(
      false
    );
  });

  it('counts visible invalid fields on each tab', () => {
    host.form.patchValue({
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 412,
      purchasePrice: -1,
      purchaseCurrency: '12',
    });
    host.form.controls.purchasePrice.markAsTouched();
    host.form.controls.purchaseCurrency.markAsTouched();
    fixture.detectChanges();
    const badge = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-testid="book-form-tab-error-advanced"]'
    );
    expect(badge?.textContent?.trim()).toBe('2');
    expect(badge?.getAttribute('aria-label')).toContain('2');
  });

  it('forwards title and publication-year focus to the tab components', () => {
    const root = fixture.nativeElement as HTMLElement;
    const title = root.querySelector<HTMLInputElement>('#create-book-title')!;
    const year = root.querySelector<HTMLInputElement>('#create-book-publication-year')!;
    const titleFocus = vi.spyOn(title, 'focus');
    const yearFocus = vi.spyOn(year, 'focus');
    host.fields().focusTitle();
    expect(titleFocus).toHaveBeenCalledWith({ preventScroll: true });
    host.fields().focusAntiqueYearInput();
    expect(yearFocus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('should support translator chips and literary category selection', () => {
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[data-testid="book-form-tab-publishing"]')!.click();
    fixture.detectChanges();

    const translatorInput = el.querySelector<HTMLInputElement>('#create-book-translators')!;
    translatorInput.value = 'Ana Pérez';
    translatorInput.dispatchEvent(new Event('input'));
    translatorInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();

    expect(host.translators()).toEqual(['Ana Pérez']);

    el.querySelector<HTMLButtonElement>('[data-testid="book-form-tab-advanced"]')!.click();
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('[data-testid="literary-category-fiction"]')!.click();
    fixture.detectChanges();
    expect(host.form.controls.literaryCategory.value).toBe('fiction');
  });
});
