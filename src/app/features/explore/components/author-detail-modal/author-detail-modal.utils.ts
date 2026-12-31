import { computed } from '@angular/core';
import type { Book, BookStatus } from '@domain/books/models/book.model';
import { normalizeSearchText } from '@domain/books/utils/text-normalization.utils';
import type { ExploreBookItem, ExploreResolvedLanguage } from '../../models/explore.model';
import { partitionAuthorBooksByLanguage } from '../../utils/author-bibliography.utils';
import { buildExploreLibraryIndex } from '../../utils/explore-library-lookup.utils';
import { resolveExploreLanguage } from '../../utils/explore-providers.utils';

import type { AuthorDetailModal } from './author-detail-modal';
const BIO_PREVIEW_LIMIT = 260;
const AUTO_EXPAND_ORIGINAL_THRESHOLD = 4;

export class AuthorDetailViewModel {
  constructor(private readonly modal: AuthorDetailModal) {}
  public readonly isOfflineEffective = computed(
    () => this.modal.appPreferences.offlineMode() || this.modal.networkStatus.isOffline()
  );

  public readonly author = computed(() => this.modal.profileResult()?.author ?? null);

  public readonly displayName = computed(
    () => this.author()?.name?.trim() || this.modal.authorName().trim()
  );

  public readonly displayPhotoUrl = computed(() => {
    if (this.modal.photoError()) return null;
    return this.author()?.photoUrl ?? null;
  });

  public readonly lifespanLabel = computed(() => {
    const a = this.author();
    if (!a) return null;
    if (a.birthYear && a.deathYear) {
      return `${a.birthYear}–${a.deathYear}`;
    }
    if (a.birthYear) {
      return `${this.modal.i18n.t().explore.authorModal.bornPrefix} ${a.birthYear}`;
    }
    return null;
  });

  public readonly libraryIndex = computed<ReadonlyMap<string, BookStatus>>(() =>
    buildExploreLibraryIndex(this.modal.booksService.books())
  );

  public readonly localBooks = computed<readonly Book[]>(() => {
    const target = normalizeSearchText(this.modal.authorName());
    if (!target) return [];
    return this.modal.booksService.books().filter((book) => {
      const normalized = normalizeSearchText(book.author);
      return normalized === target || normalized.includes(target);
    });
  });

  public readonly activeLanguage = computed<ExploreResolvedLanguage>(() =>
    resolveExploreLanguage(
      this.modal.appPreferences.exploreLanguageScope(),
      this.modal.i18n.locale()
    )
  );

  public readonly discoveredBooks = computed<readonly ExploreBookItem[]>(
    () => this.modal.profileResult()?.books ?? []
  );

  public readonly partitionedBooks = computed(() =>
    partitionAuthorBooksByLanguage(this.discoveredBooks(), this.activeLanguage())
  );

  public readonly preferredBooks = computed<readonly ExploreBookItem[]>(
    () => this.partitionedBooks().preferred
  );

  public readonly otherLanguageBooks = computed<readonly ExploreBookItem[]>(
    () => this.partitionedBooks().otherLanguages
  );

  public readonly isOriginalEditionsExpanded = computed<boolean>(
    () =>
      this.modal.originalEditionsOverride() ??
      this.preferredBooks().length < AUTO_EXPAND_ORIGINAL_THRESHOLD
  );

  public readonly preferredEditionsHeading = computed(() => {
    const count = String(this.preferredBooks().length);
    const lang = this.activeLanguage();
    const copy = this.modal.i18n.t().explore.authorModal;
    if (lang === 'es') {
      return copy.preferredEditionsEs.replace('{count}', count);
    }
    if (lang === 'en') {
      return copy.preferredEditionsEn.replace('{count}', count);
    }
    return `${copy.bibliographyHeading} (${count})`;
  });

  public readonly originalEditionsHeading = computed(() =>
    this.modal.i18n
      .t()
      .explore.authorModal.originalEditionsHeading.replace(
        '{count}',
        String(this.otherLanguageBooks().length)
      )
  );

  public readonly originalEditionsToggleLabel = computed(() => {
    const copy = this.modal.i18n.t().explore.authorModal;
    return this.isOriginalEditionsExpanded()
      ? copy.hideOriginalEditions
      : copy.showOriginalEditions.replace('{count}', String(this.otherLanguageBooks().length));
  });

  public readonly worksCountLabel = computed(() => {
    const count = this.discoveredBooks().length;
    if (count <= 0) return null;
    return this.modal.i18n.t().explore.authorPanel.worksCount.replace('{count}', String(count));
  });

  public readonly isBioCollapsible = computed(() => {
    const bio = this.author()?.bio?.trim() ?? '';
    return bio.length > BIO_PREVIEW_LIMIT;
  });

  public readonly visibleBio = computed(() => {
    const bio = this.author()?.bio?.trim() ?? '';
    if (!bio) return '';
    if (this.modal.isBioExpanded() || bio.length <= BIO_PREVIEW_LIMIT) {
      return bio;
    }
    return `${bio.slice(0, BIO_PREVIEW_LIMIT).trimEnd()}…`;
  });
}
