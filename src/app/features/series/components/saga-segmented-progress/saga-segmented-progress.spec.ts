import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Book } from '@domain/books/models/book.model';
import { SagaVolumeSlot } from '@domain/series/models/series.model';
import {
  MAX_VISIBLE_SAGA_SEGMENTS,
  SagaSegmentedProgressComponent,
} from './saga-segmented-progress';

function makeBook(overrides: Partial<Book> & { id: string }): Book {
  return {
    title: `Book ${overrides.id}`,
    author: 'Author',
    status: 'pending',
    totalPages: 300,
    currentPage: 0,
    format: 'physical',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('SagaSegmentedProgressComponent', () => {
  let fixture: ComponentFixture<SagaSegmentedProgressComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SagaSegmentedProgressComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SagaSegmentedProgressComponent);
  });

  it('renders proportional segments for completed, reading, pending, and missing slots', () => {
    const slots: SagaVolumeSlot[] = [
      {
        volumeNumber: 1,
        kind: 'owned',
        book: makeBook({ id: 'b1', status: 'completed', currentPage: 300, totalPages: 300 }),
      },
      {
        volumeNumber: 2,
        kind: 'owned',
        book: makeBook({ id: 'b2', status: 'reading', currentPage: 150, totalPages: 300 }),
      },
      {
        volumeNumber: 3,
        kind: 'missing',
      },
      {
        volumeNumber: 4,
        kind: 'owned',
        book: makeBook({ id: 'b4', status: 'pending', currentPage: 0, totalPages: 300 }),
      },
    ];

    fixture.componentRef.setInput('slots', slots);
    fixture.componentRef.setInput('progressPercent', 38);
    fixture.componentRef.setInput('isFeline', false);
    fixture.componentRef.setInput('ariaLabel', 'Saga progress: 38%');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const progressBar = root.querySelector('[role="progressbar"]');
    expect(progressBar?.getAttribute('aria-valuemin')).toBe('0');
    expect(progressBar?.getAttribute('aria-valuemax')).toBe('100');
    expect(progressBar?.getAttribute('aria-valuenow')).toBe('38');
    expect(progressBar?.getAttribute('aria-label')).toBe('Saga progress: 38%');

    const segments = root.querySelectorAll('[data-segment-state]');
    expect(segments).toHaveLength(4);
    expect(segments[0].getAttribute('data-segment-state')).toBe('completed');
    expect(segments[1].getAttribute('data-segment-state')).toBe('reading');
    expect((segments[1].firstElementChild as HTMLElement).style.width).toBe('50%');
    expect(segments[2].getAttribute('data-segment-state')).toBe('missing');
    expect(segments[3].getAttribute('data-segment-state')).toBe('pending');
    expect(root.querySelector('[data-testid="saga-yarn-ball-indicator"]')).toBeNull();
    expect(root.querySelector('.feline-yarn-thread')).toBeNull();
  });

  it('caps visual segments when slots exceed MAX_VISIBLE_SAGA_SEGMENTS', () => {
    const slots: SagaVolumeSlot[] = Array.from(
      { length: MAX_VISIBLE_SAGA_SEGMENTS + 6 },
      (_, idx) => ({
        volumeNumber: idx + 1,
        kind: 'owned' as const,
        book: makeBook({
          id: `b-${idx + 1}`,
          status: idx < 10 ? 'completed' : 'pending',
        }),
      })
    );

    fixture.componentRef.setInput('slots', slots);
    fixture.componentRef.setInput('progressPercent', 33);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="saga-progress-capped"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-segment-state]')).toHaveLength(0);
  });

  it('renders yarn-thread and rolling yarn-ball indicator only in feline mode with safe clamping', () => {
    const slots: SagaVolumeSlot[] = [
      {
        volumeNumber: 1,
        kind: 'owned',
        book: makeBook({ id: 'b1', status: 'completed' }),
      },
      {
        volumeNumber: 2,
        kind: 'owned',
        book: makeBook({ id: 'b2', status: 'pending' }),
      },
    ];

    fixture.componentRef.setInput('slots', slots);
    fixture.componentRef.setInput('progressPercent', 140);
    fixture.componentRef.setInput('isFeline', true);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const progressBar = root.querySelector('[role="progressbar"]');
    const yarnBall = root.querySelector('[data-testid="saga-yarn-ball-indicator"]') as HTMLElement;
    expect(progressBar?.getAttribute('aria-valuenow')).toBe('100');
    expect(yarnBall).not.toBeNull();
    expect(yarnBall.getAttribute('aria-hidden')).toBe('true');
    expect(yarnBall.style.left).toContain('clamp(');
    expect(yarnBall.style.left).toContain('100%');
    expect(root.querySelector('.feline-yarn-thread')).not.toBeNull();

    fixture.componentRef.setInput('progressPercent', Number.NaN);
    fixture.detectChanges();
    expect(progressBar?.getAttribute('aria-valuenow')).toBe('0');
    expect(yarnBall.style.left).toContain('0%');
  });
});
