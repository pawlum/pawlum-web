import { DOCUMENT, DestroyRef, Injectable, effect, inject, signal } from '@angular/core';
import type { BookStatus } from '@core/models/book-status.model';
import { StorageAdapterService } from './storage-adapter.service';

export interface CreateBookPrefill {
  seriesName?: string;
  seriesVolumeNumber?: number;
  openEbookImport?: boolean;
  title?: string;
  author?: string;
  isbn?: string;
  publisher?: string;
  publicationYear?: number;
  totalPages?: number;
  synopsis?: string;
  genres?: string[];
  coverUrl?: string;
  status?: BookStatus;
}

export type ToastTone = 'default' | 'success' | 'info' | 'warning' | 'error';

export interface ToastOptions {
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  durationMs?: number;
  tone?: ToastTone;
}

export interface ToastAction {
  label: string;
  onAction: () => void | Promise<void>;
}

@Injectable({
  providedIn: 'root',
})
export class UiStateService {
  private readonly storage = inject(StorageAdapterService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly STORAGE_KEY = 'bookstack_sidebar_collapsed';
  private scrollLockCount = 0;
  private toastTimeoutId: ReturnType<typeof setTimeout> | null = null;

  // Expanded by default on desktop/tablet unless a saved preference exists
  readonly isSidebarCollapsed = signal<boolean>(this.getInitialValue());
  readonly isCreateModalOpen = signal<boolean>(false);
  readonly createModalPrefill = signal<CreateBookPrefill | null>(null);
  readonly selectedAuthorName = signal<string | null>(null);
  readonly toastMessage = signal<string | null>(null);
  readonly toastAction = signal<ToastAction | null>(null);
  readonly toastTone = signal<ToastTone>('default');

  constructor() {
    effect(() => {
      if (typeof this.storage.setItem === 'function') {
        this.storage.setItem(this.STORAGE_KEY, this.isSidebarCollapsed());
      }
    });

    this.destroyRef.onDestroy(() => {
      if (this.toastTimeoutId !== null) {
        clearTimeout(this.toastTimeoutId);
        this.toastTimeoutId = null;
      }
    });
  }

  private getInitialValue(): boolean {
    if (typeof this.storage.getItem !== 'function') {
      return false;
    }
    const stored = this.storage.getItem<unknown>(this.STORAGE_KEY);
    return typeof stored === 'boolean' ? stored : false;
  }

  toggleSidebar(): void {
    this.isSidebarCollapsed.update((val) => !val);
  }

  resetSidebarPreference(): void {
    this.isSidebarCollapsed.set(false);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(this.STORAGE_KEY);
      } catch {
        // Ignore storage access errors
      }
    }
  }

  openCreateModal(prefill?: CreateBookPrefill): void {
    this.createModalPrefill.set(prefill ?? null);
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal(): void {
    this.isCreateModalOpen.set(false);
    this.createModalPrefill.set(null);
  }

  openAuthorModal(authorName: string): void {
    const trimmed = authorName.trim();
    if (!trimmed) {
      return;
    }
    this.selectedAuthorName.set(trimmed);
  }

  closeAuthorModal(): void {
    this.selectedAuthorName.set(null);
  }

  acquireScrollLock(): void {
    this.scrollLockCount += 1;
    if (this.scrollLockCount === 1) {
      this.document.documentElement?.classList.add('overflow-hidden', 'overscroll-none');
      this.document.body?.classList.add('overflow-hidden', 'overscroll-none');
    }
  }

  releaseScrollLock(): void {
    if (this.scrollLockCount > 0) {
      this.scrollLockCount -= 1;
    }
    if (this.scrollLockCount === 0) {
      this.document.documentElement?.classList.remove('overflow-hidden', 'overscroll-none');
      this.document.body?.classList.remove('overflow-hidden', 'overscroll-none');
    }
  }

  showToast(message: string, durationOrOptions: number | ToastOptions = 4000): void {
    if (this.toastTimeoutId !== null) {
      clearTimeout(this.toastTimeoutId);
      this.toastTimeoutId = null;
    }

    const options: ToastOptions =
      typeof durationOrOptions === 'number' ? { durationMs: durationOrOptions } : durationOrOptions;
    const durationMs = options.durationMs ?? (options.onAction ? 5000 : 4000);

    this.toastMessage.set(message);
    this.toastTone.set(options.tone ?? 'default');
    if (options.actionLabel && options.onAction) {
      this.toastAction.set({
        label: options.actionLabel,
        onAction: options.onAction,
      });
    } else {
      this.toastAction.set(null);
    }

    if (durationMs > 0) {
      this.toastTimeoutId = setTimeout(() => {
        this.toastMessage.set(null);
        this.toastAction.set(null);
        this.toastTone.set('default');
        this.toastTimeoutId = null;
      }, durationMs);
    }
  }

  triggerToastAction(): void {
    const action = this.toastAction();
    this.dismissToast();
    if (action) {
      void Promise.resolve(action.onAction()).catch(() => {
        // Restore errors are surfaced by the owning service.
      });
    }
  }

  dismissToast(): void {
    if (this.toastTimeoutId !== null) {
      clearTimeout(this.toastTimeoutId);
      this.toastTimeoutId = null;
    }
    this.toastMessage.set(null);
    this.toastAction.set(null);
    this.toastTone.set('default');
  }
}
