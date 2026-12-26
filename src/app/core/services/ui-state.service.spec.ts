import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { UiStateService } from './ui-state.service';

const SIDEBAR_STORAGE_KEY = 'bookstack_sidebar_collapsed';

describe('UiStateService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('overflow-hidden', 'overscroll-none');
    document.body.classList.remove('overflow-hidden', 'overscroll-none');
  });

  afterEach(() => {
    document.documentElement.classList.remove('overflow-hidden', 'overscroll-none');
    document.body.classList.remove('overflow-hidden', 'overscroll-none');
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('should default to expanded sidebar when localStorage is empty', () => {
    const service = TestBed.inject(UiStateService);
    expect(service.isSidebarCollapsed()).toBe(false);
  });

  it('should fall back safely when localStorage contains corrupted JSON (regression)', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    localStorage.setItem(SIDEBAR_STORAGE_KEY, '{not-valid-json');

    expect(() => TestBed.inject(UiStateService)).not.toThrow();
    const service = TestBed.inject(UiStateService);
    expect(service.isSidebarCollapsed()).toBe(false);
  });

  it('should restore saved boolean preference and persist toggles', () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, JSON.stringify(true));

    const service = TestBed.inject(UiStateService);
    expect(service.isSidebarCollapsed()).toBe(true);

    service.toggleSidebar();
    TestBed.flushEffects();

    expect(service.isSidebarCollapsed()).toBe(false);
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('false');
  });

  it('should reference-count html and body scroll locks with overscroll-none for stacked modals (regression)', () => {
    const service = TestBed.inject(UiStateService);

    service.acquireScrollLock();
    expect(document.documentElement.classList.contains('overflow-hidden')).toBe(true);
    expect(document.documentElement.classList.contains('overscroll-none')).toBe(true);
    expect(document.body.classList.contains('overflow-hidden')).toBe(true);
    expect(document.body.classList.contains('overscroll-none')).toBe(true);

    service.acquireScrollLock();
    expect(document.documentElement.classList.contains('overflow-hidden')).toBe(true);
    expect(document.body.classList.contains('overflow-hidden')).toBe(true);

    // Releasing the inner modal must keep scroll locked while the outer modal remains open.
    service.releaseScrollLock();
    expect(document.documentElement.classList.contains('overflow-hidden')).toBe(true);
    expect(document.documentElement.classList.contains('overscroll-none')).toBe(true);
    expect(document.body.classList.contains('overflow-hidden')).toBe(true);
    expect(document.body.classList.contains('overscroll-none')).toBe(true);

    service.releaseScrollLock();
    expect(document.documentElement.classList.contains('overflow-hidden')).toBe(false);
    expect(document.documentElement.classList.contains('overscroll-none')).toBe(false);
    expect(document.body.classList.contains('overflow-hidden')).toBe(false);
    expect(document.body.classList.contains('overscroll-none')).toBe(false);

    // Extra releases should remain idempotent and never go negative.
    service.releaseScrollLock();
    service.acquireScrollLock();
    expect(document.documentElement.classList.contains('overflow-hidden')).toBe(true);
    expect(document.body.classList.contains('overflow-hidden')).toBe(true);
    service.releaseScrollLock();
    expect(document.documentElement.classList.contains('overflow-hidden')).toBe(false);
    expect(document.documentElement.classList.contains('overscroll-none')).toBe(false);
    expect(document.body.classList.contains('overflow-hidden')).toBe(false);
    expect(document.body.classList.contains('overscroll-none')).toBe(false);
  });

  it('should manage toast message, optional tone, action, and dismissal cleanly', () => {
    const service = TestBed.inject(UiStateService);
    const onAction = vi.fn();

    service.showToast('Guardado', {
      tone: 'success',
      actionLabel: 'Deshacer',
      onAction,
      durationMs: 0,
    });
    expect(service.toastMessage()).toBe('Guardado');
    expect(service.toastTone()).toBe('success');
    expect(service.toastAction()?.label).toBe('Deshacer');

    service.triggerToastAction();
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(service.toastMessage()).toBeNull();
    expect(service.toastTone()).toBe('default');
    expect(service.toastAction()).toBeNull();
  });
});
