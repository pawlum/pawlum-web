import { ComponentFixture, DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AnnualProgress, ReadingGoals } from '@domain/books/models/book.model';
import { AnnualGoalCardComponent, parseGoalInteger } from './annual-goal-card';

describe('AnnualGoalCardComponent', () => {
  let fixture: ComponentFixture<AnnualGoalCardComponent>;
  let component: AnnualGoalCardComponent;

  const sampleGoals: ReadingGoals = {
    year: 2026,
    targetBooks: 20,
    targetPages: 5000,
  };

  const sampleProgress: AnnualProgress = {
    year: 2026,
    completedBooks: 5,
    pagesRead: 1500,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnnualGoalCardComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
    }).compileComponents();

    fixture = TestBed.createComponent(AnnualGoalCardComponent);
    component = fixture.componentInstance;
  });

  it('should render annual goals progress and percentage bars', () => {
    fixture.componentRef.setInput('goals', sampleGoals);
    fixture.componentRef.setInput('annualProgress', sampleProgress);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('article')?.className).toContain('h-full');
    expect(root.textContent).toContain('Metas anuales (2026)');
    expect(root.textContent).toContain('5 / 20');
    expect(root.textContent).toContain('25%');
    expect(root.textContent).toContain('1500 / 5000');
    expect(root.textContent).toContain('30%');
    expect(root.textContent).toContain('15');
    expect(root.textContent).toContain('libros restantes');
    expect(root.textContent).toContain('3500');
    expect(root.textContent).toContain('págs. restantes');
  });

  it('should show completed badge when both books and pages goals are reached', () => {
    fixture.componentRef.setInput('goals', sampleGoals);
    fixture.componentRef.setInput('annualProgress', {
      year: 2026,
      completedBooks: 20,
      pagesRead: 5200,
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('¡Metas anuales completadas!');
    expect(root.textContent).not.toContain('libros restantes');
  });

  it('should open edit modal when clicking edit button and emit goalsUpdated on save', async () => {
    fixture.componentRef.setInput('goals', sampleGoals);
    fixture.componentRef.setInput('annualProgress', sampleProgress);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="dialog"]')).toBeNull();

    const editButton = root.querySelector('button[type="button"]') as HTMLButtonElement;
    editButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('[role="dialog"]')).not.toBeNull();

    const updateSpy = vi.fn();
    component.goalsUpdated.subscribe(updateSpy);

    const booksInput = root.querySelector('#goal-books-input') as HTMLInputElement;
    booksInput.value = '25';
    booksInput.dispatchEvent(new Event('input'));

    const pagesInput = root.querySelector('#goal-pages-input') as HTMLInputElement;
    pagesInput.value = '6000';
    pagesInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const saveButton = root.querySelectorAll('[role="dialog"] button')[2] as HTMLButtonElement;
    saveButton.click();
    fixture.detectChanges();

    expect(updateSpy).toHaveBeenCalledWith({
      year: 2026,
      targetBooks: 25,
      targetPages: 6000,
    });
    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });

  it('should dismiss edit modal on Escape key', async () => {
    fixture.componentRef.setInput('goals', sampleGoals);
    fixture.componentRef.setInput('annualProgress', sampleProgress);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const editButton = root.querySelector('button[type="button"]') as HTMLButtonElement;
    editButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('[role="dialog"]')).not.toBeNull();

    vi.useFakeTimers();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(root.querySelector('.sheet-backdrop--closing')).not.toBeNull();

    vi.advanceTimersByTime(180);
    fixture.detectChanges();

    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });

  it('should not reset pages input to 10 when cleared and should parse thousands separators cleanly', async () => {
    fixture.componentRef.setInput('goals', sampleGoals);
    fixture.componentRef.setInput('annualProgress', sampleProgress);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const editButton = root.querySelector('button[type="button"]') as HTMLButtonElement;
    editButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const updateSpy = vi.fn();
    component.goalsUpdated.subscribe(updateSpy);

    const pagesInput = root.querySelector('#goal-pages-input') as HTMLInputElement;
    const saveButton = root.querySelectorAll('[role="dialog"] button')[2] as HTMLButtonElement;

    // Regression: clearing the input mid-typing must keep it empty and disable Save instead of resetting to 10
    pagesInput.value = '';
    pagesInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(pagesInput.value).toBe('');
    expect(pagesInput.getAttribute('aria-invalid')).toBe('true');
    expect(saveButton.disabled).toBe(true);

    // Regression: entering locale-formatted thousands separators (5.000, 10,000, 12000) saves the full value
    for (const [raw, expected] of [
      ['5.000', 5000],
      ['10,000', 10000],
      ['12000', 12000],
    ] as const) {
      if (!root.querySelector('[role="dialog"]')) {
        (root.querySelector('button[type="button"]') as HTMLButtonElement).click();
        fixture.detectChanges();
      }
      const input = root.querySelector('#goal-pages-input') as HTMLInputElement;
      const save = root.querySelectorAll('[role="dialog"] button')[2] as HTMLButtonElement;
      input.value = raw;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(input.getAttribute('aria-invalid')).toBe('false');
      expect(save.disabled).toBe(false);
      save.click();
      fixture.detectChanges();
      expect(updateSpy).toHaveBeenLastCalledWith({
        year: 2026,
        targetBooks: 20,
        targetPages: expected,
      });
    }
  });

  it('should parse valid goal strings with parseGoalInteger and reject invalid values', () => {
    expect(parseGoalInteger('5.000')).toBe(5000);
    expect(parseGoalInteger('10,000')).toBe(10000);
    expect(parseGoalInteger(' 12 500 ')).toBe(12500);
    expect(parseGoalInteger('')).toBeNull();
    expect(parseGoalInteger('abc')).toBeNull();
    expect(parseGoalInteger('-50')).toBeNull();
  });
});
