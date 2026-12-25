export type SagaSortOption =
  | 'recent'
  | 'completed-first'
  | 'progress-desc'
  | 'volumes-desc'
  | 'volumes-asc'
  | 'missing-desc'
  | 'pages-desc'
  | 'rating-desc'
  | 'title-asc'
  | 'title-desc';

export const SAGA_SORT_OPTIONS: readonly SagaSortOption[] = [
  'recent',
  'completed-first',
  'progress-desc',
  'volumes-desc',
  'volumes-asc',
  'missing-desc',
  'pages-desc',
  'rating-desc',
  'title-asc',
  'title-desc',
];

export const DEFAULT_SAGA_SORT: SagaSortOption = 'recent';

export function isSagaSortOption(value: unknown): value is SagaSortOption {
  return typeof value === 'string' && (SAGA_SORT_OPTIONS as readonly string[]).includes(value);
}

export type SagaViewMode = 'showcase' | 'compact';

export const SAGA_VIEW_MODES: readonly SagaViewMode[] = ['showcase', 'compact'];

export const DEFAULT_SAGA_VIEW_MODE: SagaViewMode = 'showcase';

export function isSagaViewMode(value: unknown): value is SagaViewMode {
  return typeof value === 'string' && (SAGA_VIEW_MODES as readonly string[]).includes(value);
}
