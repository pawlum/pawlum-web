import { ES_BOOKS_CATALOG, BooksCatalogI18n } from './books/books-catalog.i18n';
import { ES_BOOKS_FORM, BooksFormI18n } from './books/books-form.i18n';
import { ES_BOOKS_DETAIL, BooksDetailI18n } from './books/books-detail.i18n';

export interface BooksI18n extends BooksCatalogI18n, BooksFormI18n, BooksDetailI18n {}

export const ES_BOOKS: BooksI18n = {
  ...ES_BOOKS_CATALOG,
  ...ES_BOOKS_FORM,
  ...ES_BOOKS_DETAIL,
};
