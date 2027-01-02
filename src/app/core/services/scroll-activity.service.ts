import { isPlatformBrowser } from '@angular/common';
import { DOCUMENT, DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

const SCROLL_IDLE_MS = 110;
const SCROLL_ACTIVATION_WINDOW_MS = 150;
const SCROLL_ACTIVATION_PX = 12;

@Injectable({ providedIn: 'root' })
export class ScrollActivityService {
  private readonly scrolling = signal(false);
  readonly isScrolling = this.scrolling.asReadonly();

  constructor() {
    const document = inject(DOCUMENT);
    const destroyRef = inject(DestroyRef);
    const window = document.defaultView;
    if (!isPlatformBrowser(inject(PLATFORM_ID)) || !window) {
      return;
    }

    const root = document.documentElement;
    let lastScrollY = window.scrollY;
    let lastScrollTime = -Infinity;
    let idleTimer: number | undefined;
    let idleDeadline = 0;
    let hoveredCard: Element | null = null;
    let suspendedCard: Element | null = null;

    // Update only the affected card so scroll activation does not invalidate the entire gallery.
    const setHoveredCard = (card: Element | null): void => {
      if (hoveredCard !== card) {
        hoveredCard?.classList.remove('catalog-hover-active');
        card?.classList.add('catalog-hover-active');
        hoveredCard = card;
      }
    };

    const release = (restoreHover: boolean): void => {
      window.clearTimeout(idleTimer);
      idleTimer = undefined;
      if (this.scrolling()) {
        root.classList.remove('pawlum-scrolling');
        this.scrolling.set(false);
        suspendedCard?.classList.remove('catalog-hover-suspended');
        suspendedCard = null;
        if (restoreHover) {
          setHoveredCard(document.querySelector('.catalog-hover-card:hover'));
        }
      }
    };

    const onIdle = (): void => {
      const remaining = idleDeadline - window.performance.now();
      if (remaining > 0) {
        idleTimer = window.setTimeout(onIdle, Math.ceil(remaining));
        return;
      }

      lastScrollY = window.scrollY;
      release(true);
    };

    const onScroll = (event: Event): void => {
      // Hot path: no layout-dependent reads or timer allocation while the gesture is active.
      idleDeadline = window.performance.now() + SCROLL_IDLE_MS;
      if (this.scrolling()) {
        lastScrollTime = event.timeStamp;
        return;
      }

      const scrollY = window.scrollY;
      const displacement = Math.abs(scrollY - lastScrollY);
      const consecutive = event.timeStamp - lastScrollTime <= SCROLL_ACTIVATION_WINDOW_MS;
      lastScrollY = scrollY;
      lastScrollTime = event.timeStamp;

      if (displacement > SCROLL_ACTIVATION_PX || consecutive) {
        root.classList.add('pawlum-scrolling');
        this.scrolling.set(true);
        suspendedCard = hoveredCard;
        suspendedCard?.classList.add('catalog-hover-suspended');
        setHoveredCard(null);
        idleTimer = window.setTimeout(onIdle, SCROLL_IDLE_MS);
      }
    };

    const onPointerOver = (event: PointerEvent): void => {
      if (!this.scrolling() && window.scrollY === lastScrollY && event.pointerType !== 'touch') {
        const target = event.target;
        setHoveredCard(target instanceof Element ? target.closest('.catalog-hover-card') : null);
      }
    };

    const onPointerOut = (event: PointerEvent): void => {
      if (!event.relatedTarget) {
        setHoveredCard(null);
      }
    };

    const onPointerDown = (event: PointerEvent): void => {
      lastScrollY = window.scrollY;
      lastScrollTime = -Infinity;
      release(false);
      onPointerOver(event);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
    window.addEventListener('pointerover', onPointerOver, { passive: true });
    window.addEventListener('pointerout', onPointerOut, { passive: true });

    destroyRef.onDestroy(() => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerover', onPointerOver);
      window.removeEventListener('pointerout', onPointerOut);
      release(false);
      setHoveredCard(null);
    });
  }
}
