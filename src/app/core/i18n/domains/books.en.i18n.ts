import type { BooksI18n } from './books.i18n';
import { EN_BOOKS_CATALOG } from './books/books-catalog.en.i18n';
import { EN_BOOKS_FORM } from './books/books-form.en.i18n';
import { EN_BOOKS_DETAIL } from './books/books-detail.en.i18n';

export const EN_BOOKS: BooksI18n = {
  ...EN_BOOKS_CATALOG,
  ...EN_BOOKS_FORM,
  ...EN_BOOKS_DETAIL,
};
