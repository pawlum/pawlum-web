import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'dashboard',
    loadComponent: () =>
      import('./features/dashboard/pages/dashboard-page/dashboard-page').then(
        (m) => m.DashboardPage
      ),
  },
  {
    path: 'books',
    title: 'books',
    loadComponent: () =>
      import('./features/books/pages/books-page/books-page').then((m) => m.BooksPage),
  },
  {
    path: 'series',
    title: 'series',
    loadComponent: () =>
      import('./features/series/pages/series-page/series-page').then((m) => m.SeriesPage),
  },
  {
    path: 'stats',
    title: 'stats',
    loadComponent: () =>
      import('./features/analytics/pages/stats-page/stats-page').then((m) => m.StatsPage),
  },
  {
    path: 'explore',
    title: 'explore',
    loadComponent: () =>
      import('./features/explore/pages/explore-page/explore-page').then((m) => m.ExplorePage),
  },
  {
    path: 'settings',
    title: 'settings',
    loadComponent: () =>
      import('./features/settings/pages/settings-page/settings-page').then((m) => m.SettingsPage),
  },
  {
    path: 'about',
    title: 'about',
    loadComponent: () =>
      import('./features/about/pages/about-page/about-page').then((m) => m.AboutPage),
  },
  {
    path: 'reader/:id',
    title: 'reader',
    loadComponent: () =>
      import('./features/reader/pages/reader-page/reader-page').then((m) => m.ReaderPageComponent),
  },
  {
    path: 'listen/:id',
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
