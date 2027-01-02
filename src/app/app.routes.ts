import { Routes } from '@angular/router';
import { lazyI18nResolver } from './core/i18n/lazy-i18n.resolver';

export const routes: Routes = [
  {
    path: '',
    resolve: { i18n: lazyI18nResolver('books') },
    title: 'dashboard',
    loadComponent: () =>
      import('./features/dashboard/pages/dashboard-page/dashboard-page').then(
        (m) => m.DashboardPage
      ),
  },
  {
    path: 'books',
    resolve: { i18n: lazyI18nResolver('books') },
    title: 'books',
    loadComponent: () =>
      import('./features/books/pages/books-page/books-page').then((m) => m.BooksPage),
  },
  {
    path: 'series',
    resolve: { i18n: lazyI18nResolver('books', 'series') },
    title: 'series',
    loadComponent: () =>
      import('./features/series/pages/series-page/series-page').then((m) => m.SeriesPage),
  },
  {
    path: 'stats',
    resolve: { i18n: lazyI18nResolver('books', 'analytics') },
    title: 'stats',
    loadComponent: () =>
      import('./features/analytics/pages/stats-page/stats-page').then((m) => m.StatsPage),
  },
  {
    path: 'explore',
    resolve: { i18n: lazyI18nResolver('books', 'explore') },
    title: 'explore',
    loadComponent: () =>
      import('./features/explore/pages/explore-page/explore-page').then((m) => m.ExplorePage),
  },
  {
    path: 'settings',
    resolve: { i18n: lazyI18nResolver('books', 'settings') },
    title: 'settings',
    loadComponent: () =>
      import('./features/settings/pages/settings-page/settings-page').then((m) => m.SettingsPage),
  },
  {
    path: 'about',
    resolve: { i18n: lazyI18nResolver('books') },
    title: 'about',
    loadComponent: () =>
      import('./features/about/pages/about-page/about-page').then((m) => m.AboutPage),
  },
  {
    path: 'reader/:id',
    resolve: { i18n: lazyI18nResolver('books', 'reader') },
    title: 'reader',
    loadComponent: () =>
      import('./features/reader/pages/reader-page/reader-page').then((m) => m.ReaderPageComponent),
  },
  {
    path: 'listen/:id',
    resolve: { i18n: lazyI18nResolver('books', 'reader') },
    title: 'listen',
    loadComponent: () =>
      import('./features/audiobook/pages/listen-page/listen-page').then(
        (m) => m.ListenPageComponent
      ),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
