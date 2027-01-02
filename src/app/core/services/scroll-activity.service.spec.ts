import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScrollActivityService } from './scroll-activity.service';

describe('ScrollActivityService', () => {
  let scrollY: number;
  let timeStamp: number;
  const readScrollY = vi.fn(() => scrollY);

  beforeEach(() => {
    vi.useFakeTimers();
    scrollY = 0;
    timeStamp = 0;
    readScrollY.mockClear();
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(readScrollY);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function scrollTo(y: number, elapsed = 0): void {
    vi.advanceTimersByTime(elapsed);
    scrollY = y;
    timeStamp += elapsed;
    const event = new Event('scroll');
    Object.defineProperty(event, 'timeStamp', { value: timeStamp });
    window.dispatchEvent(event);
  }

  it('ignores a single small nudge and activates after two events within 150 ms', () => {
    const service = TestBed.inject(ScrollActivityService);
    scrollTo(12);
    expect(service.isScrolling()).toBe(false);
    scrollTo(18, 151);
    expect(service.isScrolling()).toBe(false);
    scrollTo(21, 140);
    expect(service.isScrolling()).toBe(true);
    expect(document.documentElement.classList.contains('pawlum-scrolling')).toBe(true);
  });

  it('activates after a displacement over 12 px and releases 110 ms after the last event', () => {
    const service = TestBed.inject(ScrollActivityService);
    scrollTo(15);
    expect(service.isScrolling()).toBe(true);
    scrollTo(1, 100);
    vi.advanceTimersByTime(109);
    expect(service.isScrolling()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(service.isScrolling()).toBe(false);
    expect(document.documentElement.classList.contains('pawlum-scrolling')).toBe(false);
  });

  it('skips scroll position reads during a sustained gesture', () => {
    const service = TestBed.inject(ScrollActivityService);
    scrollTo(20);
    const readsOnActivation = readScrollY.mock.calls.length;

    scrollTo(52, 60);
    scrollTo(84, 60);
    expect(readScrollY).toHaveBeenCalledTimes(readsOnActivation);
    expect(service.isScrolling()).toBe(true);

    vi.advanceTimersByTime(110);
    expect(service.isScrolling()).toBe(false);
    expect(readScrollY).toHaveBeenCalledTimes(readsOnActivation + 1);
  });

  it('releases immediately on pointerdown and resets the activation window', () => {
    const service = TestBed.inject(ScrollActivityService);
    scrollTo(20);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(service.isScrolling()).toBe(false);
    expect(document.documentElement.classList.contains('pawlum-scrolling')).toBe(false);
    scrollTo(24, 10);
    expect(service.isScrolling()).toBe(false);
  });

  it('updates hover only on the current catalog card and restores it on pointerdown', () => {
    TestBed.inject(ScrollActivityService);
    const first = document.createElement('article');
    const second = document.createElement('article');
    first.className = second.className = 'catalog-hover-card';
    document.body.append(first, second);

    try {
      first.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      expect(first.classList.contains('catalog-hover-active')).toBe(true);

      // Browsers can dispatch pointerover for the newly exposed card before scroll.
      scrollY = 20;
      second.dispatchEvent(
        new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })
      );
      expect(first.classList.contains('catalog-hover-active')).toBe(true);
      expect(second.classList.contains('catalog-hover-active')).toBe(false);

      scrollTo(20);
      expect(first.classList.contains('catalog-hover-suspended')).toBe(true);
      second.dispatchEvent(
        new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })
      );
      expect(document.querySelector('.catalog-hover-active')).toBeNull();

      second.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' })
      );
      expect(first.classList.contains('catalog-hover-suspended')).toBe(false);
      expect(document.querySelector('.catalog-hover-active')).toBe(second);

      second.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
      expect(document.querySelector('.catalog-hover-active')).toBeNull();
    } finally {
      first.remove();
      second.remove();
    }
  });

  it('releases the document class and removes the timer and both listeners on destroy', () => {
    const removeListener = vi.spyOn(window, 'removeEventListener');
    const service = TestBed.inject(ScrollActivityService);
    scrollTo(20);
    TestBed.resetTestingModule();
    expect(service.isScrolling()).toBe(false);
    expect(document.documentElement.classList.contains('pawlum-scrolling')).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(removeListener).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith('pointerdown', expect.any(Function), true);
    expect(removeListener).toHaveBeenCalledWith('pointerover', expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith('pointerout', expect.any(Function));
    scrollTo(40);
    expect(service.isScrolling()).toBe(false);
  });

  it('registers no listeners on the server', () => {
    const addListener = vi.spyOn(window, 'addEventListener');
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    expect(TestBed.inject(ScrollActivityService).isScrolling()).toBe(false);
    expect(
      addListener.mock.calls.filter(([name]) => name === 'scroll' || name === 'pointerdown')
    ).toEqual([]);
  });
});
