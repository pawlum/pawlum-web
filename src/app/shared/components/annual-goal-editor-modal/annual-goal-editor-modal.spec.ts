import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AnnualGoalEditorModalComponent, parseGoalInteger } from './annual-goal-editor-modal';

describe('AnnualGoalEditorModalComponent', () => {
  let fixture: ComponentFixture<AnnualGoalEditorModalComponent>;
  let component: AnnualGoalEditorModalComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnnualGoalEditorModalComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AnnualGoalEditorModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('goals', { year: 2026, targetBooks: 24, targetPages: 7500 });
    fixture.detectChanges();
  });

  it('parses integer strings with locale grouping separators', () => {
    expect(parseGoalInteger('12.000')).toBe(12000);
    expect(parseGoalInteger('12,000')).toBe(12000);
    expect(parseGoalInteger(' 15 000 ')).toBe(15000);
    expect(parseGoalInteger('')).toBeNull();
    expect(parseGoalInteger('abc')).toBeNull();
  });

  it('validates bounds and disables Save when inputs are out of range', () => {
    const root = fixture.nativeElement as HTMLElement;
    const booksInput = root.querySelector('#goal-books-input') as HTMLInputElement;
    const pagesInput = root.querySelector('#goal-pages-input') as HTMLInputElement;
    const saveButton = root.querySelectorAll('[role="dialog"] button')[2] as HTMLButtonElement;

    expect(saveButton.disabled).toBe(false);

    booksInput.value = '0';
    booksInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(saveButton.disabled).toBe(true);
    expect(booksInput.getAttribute('aria-invalid')).toBe('true');

    booksInput.value = '30';
    booksInput.dispatchEvent(new Event('input'));
    pagesInput.value = '5';
    pagesInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(saveButton.disabled).toBe(true);
    expect(pagesInput.getAttribute('aria-invalid')).toBe('true');

    pagesInput.value = '12.000';
    pagesInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(saveButton.disabled).toBe(false);
  });

  it('emits saved payload with parsed values on Save click', () => {
    const savedSpy = vi.fn();
    component.saved.subscribe(savedSpy);

    const root = fixture.nativeElement as HTMLElement;
    const booksInput = root.querySelector('#goal-books-input') as HTMLInputElement;
    const pagesInput = root.querySelector('#goal-pages-input') as HTMLInputElement;
    const saveButton = root.querySelectorAll('[role="dialog"] button')[2] as HTMLButtonElement;

    booksInput.value = '35';
    booksInput.dispatchEvent(new Event('input'));
    pagesInput.value = '10,500';
    pagesInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    saveButton.click();
    expect(savedSpy).toHaveBeenCalledWith({
      year: 2026,
      targetBooks: 35,
      targetPages: 10500,
    });
  });

  it('emits cancelled on Cancel click and Escape key', () => {
    vi.useFakeTimers();
    try {
      const cancelSpy = vi.fn();
      component.cancelled.subscribe(cancelSpy);

      const root = fixture.nativeElement as HTMLElement;
      const cancelButton = root.querySelectorAll('[role="dialog"] button')[1] as HTMLButtonElement;
      cancelButton.click();
      vi.advanceTimersByTime(180);
      expect(cancelSpy).toHaveBeenCalledTimes(1);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      vi.advanceTimersByTime(180);
      expect(cancelSpy).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
