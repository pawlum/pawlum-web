import { FormBuilder } from '@angular/forms';
import { EN_TRANSLATIONS } from '../../../core/i18n/i18n-test-dictionaries';
import { ES_TRANSLATIONS } from '../../../core/i18n/i18n-test-dictionaries';
import { Book } from '@domain/books/models/book.model';
import { BookMetadataCandidate } from '../models/book-metadata.model';
import {
  BOOK_STATUS_VALUES,
  buildBookPayloadFromForm,
  buildBookSeriesPayload,
  buildMetadataFormPatch,
  canonicalizeBookFormat,
  createBookFormGroup,
  getCompletedAutofillValues,
  normalizeBookFormat,
  normalizeBookRating,
  normalizeTranslatorList,
  patchBookToForm,
  translateBookFormat,
} from './book-form.utils';

describe('book-form.utils', () => {
  it('should expose all five book status values in order', () => {
    expect(BOOK_STATUS_VALUES).toEqual([
      'pending',
      'reading',
      'completed',
      'abandoned',
      'discarded',
    ]);
  });

  it('should compute completion autofill defaults only when status is completed', () => {
    expect(
      getCompletedAutofillValues({
        status: 'reading',
        totalPages: 300,
        currentPage: 50,
        totalChapters: 12,
        currentChapter: 2,
        endDate: '',
      })
    ).toEqual({});

    const completed = getCompletedAutofillValues({
      status: 'completed',
      totalPages: 300,
      currentPage: 50,
      totalChapters: 12,
      currentChapter: 2,
      endDate: '',
    });
    expect(completed.currentPage).toBe(300);
    expect(completed.currentChapter).toBe(12);
    expect(completed.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('should normalize format strings and BookFormat objects safely', () => {
    expect(normalizeBookFormat(undefined)).toBe('Físico');
    expect(normalizeBookFormat('  ')).toBe('Físico');
    expect(normalizeBookFormat('Audiolibro')).toBe('Audiolibro');
    expect(normalizeBookFormat({ id: 'digital', name: 'Digital' })).toBe('Digital');
  });

  it('should canonicalize known format aliases while preserving custom formats', () => {
    expect(canonicalizeBookFormat('E-Book')).toBe('Ebook');
    expect(canonicalizeBookFormat('e-book')).toBe('Ebook');
    expect(canonicalizeBookFormat('ebook')).toBe('Ebook');
    expect(canonicalizeBookFormat({ id: 'digital', name: 'Digital' })).toBe('Ebook');
    expect(canonicalizeBookFormat('physical')).toBe('Físico');
    expect(canonicalizeBookFormat('fisico')).toBe('Físico');
    expect(canonicalizeBookFormat('audiobook')).toBe('Audiolibro');
    expect(canonicalizeBookFormat('Edición Ilustrada')).toBe('Edición Ilustrada');
  });

  it('should translate standard stored book formats into active locale labels', () => {
    expect(translateBookFormat('Físico', EN_TRANSLATIONS.bookForm.formats)).toBe('Physical');
    expect(translateBookFormat('Audiolibro', EN_TRANSLATIONS.bookForm.formats)).toBe('Audiobook');
    expect(translateBookFormat('Ebook', ES_TRANSLATIONS.bookForm.formats)).toBe('Ebook');
    expect(translateBookFormat('Custom', EN_TRANSLATIONS.bookForm.formats)).toBe('Custom');
    expect(translateBookFormat(undefined, EN_TRANSLATIONS.bookForm.formats)).toBe('');
  });

  it('should clamp rating values into valid bounds and reject non-numbers', () => {
    expect(normalizeBookRating(undefined)).toBeUndefined();
    expect(normalizeBookRating(Number.NaN)).toBeUndefined();
    expect(normalizeBookRating(-4)).toBe(0);
    expect(normalizeBookRating(14)).toBe(10);
    expect(normalizeBookRating(8.5)).toBe(8.5);
  });

  it('should build BookSeries payload cleanly when enabled with a non-empty name', () => {
    expect(
      buildBookSeriesPayload({ enabled: false, name: 'Cosmere', volumeNumber: 1 })
    ).toBeUndefined();
    expect(buildBookSeriesPayload({ enabled: true, name: '   ', volumeNumber: 1 })).toBeUndefined();

    const created = buildBookSeriesPayload({
      enabled: true,
      name: '  El Archivo de las Tormentas ',
      volumeNumber: 2,
      existingSeriesId: 'series-123',
    });
    expect(created).toEqual({
      id: 'series-123',
      name: 'El Archivo de las Tormentas',
      volumeNumber: 2,
    });
  });

  describe('buildMetadataFormPatch', () => {
    const candidate: BookMetadataCandidate = {
      id: 'ol:9780141036144',
      title: '1984',
      author: 'George Orwell',
      isbn: '9780141036144',
      publisher: 'Penguin Books',
      publicationYear: 2008,
      totalPages: 336,
      coverUrl: 'data:image/webp;base64,abc',
      source: 'merged',
    };

    it('should overwrite all non-empty public fields in overwrite-public mode', () => {
      const patch = buildMetadataFormPatch(
        {
          title: 'Old Title',
          author: 'Old Author',
          isbn: '111',
          publisher: 'Old Pub',
          publicationYear: 1990,
          totalPages: 100,
          coverUrl: 'https://example.com/old.jpg',
        },
        candidate,
        'overwrite-public'
      );

      expect(patch).toEqual({
        title: '1984',
        author: 'George Orwell',
        isbn: '9780141036144',
        publisher: 'Penguin Books',
        publicationYear: 2008,
        totalPages: 336,
        coverUrl: 'data:image/webp;base64,abc',
      });
    });

    it('should preserve existing values and only populate empty or zero fields in fill-empty mode', () => {
      const patch = buildMetadataFormPatch(
        {
          title: 'Mi edición anotada de 1984',
          author: 'George Orwell',
          isbn: '',
          publisher: '   ',
          publicationYear: null,
          totalPages: 0,
          coverUrl: '',
        },
        candidate,
        'fill-empty'
      );

      expect(patch).toEqual({
        isbn: '9780141036144',
        publisher: 'Penguin Books',
        publicationYear: 2008,
        totalPages: 336,
        coverUrl: 'data:image/webp;base64,abc',
      });
      expect(patch.title).toBeUndefined();
      expect(patch.author).toBeUndefined();
    });

    it('should omit undefined or empty candidate fields even in overwrite-public mode', () => {
      const patch = buildMetadataFormPatch(
        {
          title: 'Existing',
          author: 'Existing Author',
          publisher: 'Existing Pub',
        },
        {
          id: 'gb:1',
          title: 'New Title',
          author: 'New Author',
          source: 'googlebooks',
        },
        'overwrite-public'
      );

      expect(patch).toEqual({
        title: 'New Title',
        author: 'New Author',
      });
    });

    it('should patch seriesName, seriesOrder, and genre in fill-empty and overwrite-public modes', () => {
      const richCandidate: BookMetadataCandidate = {
        ...candidate,
        seriesName: 'The Stormlight Archive',
        seriesOrder: 1,
        genre: ['Fantasy', 'Epic'],
      };

      const fillEmptyPatch = buildMetadataFormPatch(
        {
          title: 'Existing Title',
          seriesName: '',
          seriesOrder: null,
          genre: [],
        },
        richCandidate,
        'fill-empty'
      );
      expect(fillEmptyPatch.seriesName).toBe('The Stormlight Archive');
      expect(fillEmptyPatch.seriesOrder).toBe(1);
      expect(fillEmptyPatch.genre).toEqual(['Fantasy', 'Epic']);

      const preservedPatch = buildMetadataFormPatch(
        {
          seriesName: 'My Custom Series',
          seriesOrder: 3,
          genre: ['Sci-Fi'],
        },
        richCandidate,
        'fill-empty'
      );
      expect(preservedPatch.seriesName).toBeUndefined();
      expect(preservedPatch.seriesOrder).toBeUndefined();
      expect(preservedPatch.genre).toBeUndefined();

      const overwritePatch = buildMetadataFormPatch(
        {
          seriesName: 'My Custom Series',
          seriesOrder: 3,
          genre: ['Sci-Fi'],
        },
        richCandidate,
        'overwrite-public'
      );
      expect(overwritePatch.seriesName).toBe('The Stormlight Archive');
      expect(overwritePatch.seriesOrder).toBe(1);
      expect(overwritePatch.genre).toEqual(['Fantasy', 'Epic']);
    });

    it('fills synopsis from metadata candidate without overwriting user synopsis in fill-empty mode and never touches notes', () => {
      const candidateWithSynopsis: BookMetadataCandidate = {
        id: 'gb:syn',
        title: 'Dune',
        author: 'Frank Herbert',
        synopsis: 'Sinopsis editorial oficial de Dune.',
        source: 'googlebooks',
      };

      const emptyPatch = buildMetadataFormPatch(
        {
          title: 'Dune',
          synopsis: '',
        },
        candidateWithSynopsis,
        'fill-empty'
      );
      expect(emptyPatch.synopsis).toBe('Sinopsis editorial oficial de Dune.');
      expect('notes' in emptyPatch).toBe(false);

      const preservedPatch = buildMetadataFormPatch(
        {
          title: 'Dune',
          synopsis: 'Mi propia sinopsis editada.',
        },
        candidateWithSynopsis,
        'fill-empty'
      );
      expect(preservedPatch.synopsis).toBeUndefined();
      expect('notes' in preservedPatch).toBe(false);

      const overwritePatch = buildMetadataFormPatch(
        {
          title: 'Dune',
          synopsis: 'Mi propia sinopsis editada.',
        },
        candidateWithSynopsis,
        'overwrite-public'
      );
      expect(overwritePatch.synopsis).toBe('Sinopsis editorial oficial de Dune.');
      expect('notes' in overwritePatch).toBe(false);
    });
  });

  describe('extended metadata form helpers (Phase 30E.2)', () => {
    const fb = new FormBuilder();

    it('normalizes translator lists with trimming, deduplication, and max bounds', () => {
      expect(normalizeTranslatorList(['  Ana Pérez ', 'ana perez', '', 'Carlos Ruiz'])).toEqual([
        'Ana Pérez',
        'Carlos Ruiz',
      ]);

      const tooMany = Array.from({ length: 20 }, (_, i) => `Translator ${i + 1}`);
      expect(normalizeTranslatorList(tooMany)).toHaveLength(15);
    });

    it('validates purchasePrice, purchaseCurrency, and purchaseDate bounds', () => {
      const form = createBookFormGroup(fb, {
        defaultPurchaseCurrency: 'usd',
        maxAllowedYear: 2027,
      });

      expect(form.controls.purchaseCurrency.value).toBe('USD');

      form.patchValue({
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 412,
        purchasePrice: -5,
      });
      expect(form.controls.purchasePrice.invalid).toBe(true);

      form.patchValue({ purchasePrice: 19.99, purchaseCurrency: 'EU' });
      expect(form.controls.purchaseCurrency.invalid).toBe(true);

      form.patchValue({ purchaseCurrency: 'EUR', purchaseDate: '2035-01-10' });
      expect(form.hasError('purchaseDateExceedsMaxYear')).toBe(true);

      form.patchValue({ purchaseDate: '2026-05-12' });
      expect(form.valid).toBe(true);
    });

    it('patches and builds extended Book metadata cleanly', () => {
      const form = createBookFormGroup(fb, { defaultPurchaseCurrency: 'EUR' });
      const sample: Book = {
        id: 'b-30e',
        title: 'The Left Hand of Darkness',
        author: 'Ursula K. Le Guin',
        isbn: '9780441478125',
        asin: 'B00YBA7PGW',
        language: 'English',
        translators: ['Francisco Torres Oliver'],
        publisher: 'Ace',
        publicationYear: 1969,
        literaryCategory: 'fiction',
        ownershipStatus: 'owned',
        purchasePrice: 14.5,
        purchaseCurrency: 'GBP',
        purchaseDate: '2026-02-14',
        totalPages: 304,
        currentPage: 100,
        status: 'reading',
        format: 'Físico',
        createdAt: '2026-02-14T10:00:00.000Z',
        updatedAt: '2026-02-14T10:00:00.000Z',
      };

      patchBookToForm(form, sample);
      expect(form.controls.asin.value).toBe('B00YBA7PGW');
      expect(form.controls.language.value).toBe('English');
      expect(form.controls.literaryCategory.value).toBe('fiction');
      expect(form.controls.ownershipStatus.value).toBe('owned');
      expect(form.controls.purchasePrice.value).toBe(14.5);
      expect(form.controls.purchaseCurrency.value).toBe('GBP');
      expect(form.controls.purchaseDate.value).toBe('2026-02-14');

      form.patchValue({ purchaseCurrency: 'usd' });
      const payload = buildBookPayloadFromForm(form, {
        genres: ['Sci-Fi'],
        shelves: ['Favorites'],
        translators: [' Francisco Torres Oliver ', 'francisco torres oliver'],
        fallbackLentDate: '2026-02-14',
      });

      expect(payload.asin).toBe('B00YBA7PGW');
      expect(payload.language).toBe('English');
      expect(payload.translators).toEqual(['Francisco Torres Oliver']);
      expect(payload.literaryCategory).toBe('fiction');
      expect(payload.ownershipStatus).toBe('owned');
      expect(payload.purchasePrice).toBe(14.5);
      expect(payload.purchaseCurrency).toBe('USD');
      expect(payload.purchaseDate).toBe('2026-02-14');
    });

    it('omits dangling purchaseCurrency when purchasePrice is empty', () => {
      const form = createBookFormGroup(fb, { defaultPurchaseCurrency: 'EUR' });
      form.patchValue({
        title: 'Solaris',
        author: 'Stanisław Lem',
        totalPages: 250,
        purchasePrice: null,
      });

      const payload = buildBookPayloadFromForm(form, {
        genres: [],
        shelves: [],
        translators: [],
        fallbackLentDate: '2026-02-14',
      });

      expect(payload.purchasePrice).toBeUndefined();
      expect(payload.purchaseCurrency).toBeUndefined();
    });
  });
});
