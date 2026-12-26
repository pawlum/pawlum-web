import { EbookMetadataMergePolicy } from './ebook-storage.model';
import { AnalyticsLayoutPreferences, getAnalyticsLayoutPreset } from './analytics-layout.model';
import { CustomKeyboardShortcuts } from './keyboard-shortcuts.model';
import { DEFAULT_THEME_PACK, ThemePackId } from './theme-pack.model';
import { FamiliarVisibilityMode } from './reading-familiar.model';

export type { EbookMetadataMergePolicy } from './ebook-storage.model';

export type EbookReaderTheme = 'auto' | 'paper' | 'sepia' | 'night' | 'midnight';

export type EbookReaderLayout = 'paginated' | 'scrolled';

export type EbookReaderFontFamily = 'serif' | 'sans' | 'mono' | 'dyslexic';

export type EbookReaderTextAlign = 'left' | 'justify';

export interface EbookReaderPreferences {
  theme: EbookReaderTheme;
  layout: EbookReaderLayout;
  fontFamily: EbookReaderFontFamily;
  fontSizePx: number;
  lineHeight: number;
  marginPx: number;
  textAlign: EbookReaderTextAlign;
  autoHideHud: boolean;
}

export const DEFAULT_EBOOK_READER_PREFERENCES: EbookReaderPreferences = {
  theme: 'paper',
  layout: 'paginated',
  fontFamily: 'serif',
  fontSizePx: 18,
  lineHeight: 1.6,
  marginPx: 40,
  textAlign: 'justify',
  autoHideHud: true,
};

export type ConfigurableMetadataProvider =
  'googlebooks' | 'openlibrary' | 'applebooks' | 'wikidata' | 'archive';

export const CONFIGURABLE_METADATA_PROVIDERS: readonly ConfigurableMetadataProvider[] = [
  'googlebooks',
  'openlibrary',
  'applebooks',
  'wikidata',
  'archive',
];

export interface MetadataProviderPreference {
  id: ConfigurableMetadataProvider;
  enabled: boolean;
}

export type ReducedMotionPreference = 'system' | 'reduce';

export type ContentWidthPreference = 'standard' | 'wide' | 'fluid';

export type ModalDrawerSidePreference = 'auto' | 'right' | 'left';

export type CoverMaxDimension = 300 | 360 | 400 | 600;

export type MetadataSearchQuota = 4 | 8 | 12;

export type MetadataAutoSyncFrequency = 'off' | 'daily' | 'weekly' | 'monthly';

export type FolderSyncFrequency = 'off' | 'daily' | 'weekly';

export type FolderSyncFileStrategy = 'rolling' | 'dated' | 'both';

export const DEFAULT_FOLDER_SYNC_MAX_SNAPSHOTS = 5;
export const MIN_FOLDER_SYNC_MAX_SNAPSHOTS = 2;
export const MAX_FOLDER_SYNC_MAX_SNAPSHOTS = 30;

export type ExploreRefreshFrequency = 'daily' | 'weekly' | 'manual' | 'off';

export type ExploreLanguageScope = 'app' | 'es' | 'en' | 'global';

export type DefaultBookFormat = 'physical' | 'ebook' | 'audiobook';

export type AudiobookSkipInterval = 10 | 15 | 30;

export const AUDIOBOOK_SKIP_INTERVALS: readonly AudiobookSkipInterval[] = [10, 15, 30];
export const DEFAULT_AUDIOBOOK_SPEED = 1.0;
export const MIN_AUDIOBOOK_SPEED = 0.5;
export const MAX_AUDIOBOOK_SPEED = 3.0;
export const DEFAULT_AUDIOBOOK_AUTO_REWIND_SECONDS = 5;
export const MIN_AUDIOBOOK_AUTO_REWIND_SECONDS = 0;
export const MAX_AUDIOBOOK_AUTO_REWIND_SECONDS = 30;

export type DefaultBookStatus = 'pending' | 'reading';

export type RatingReminderInterval = 'off' | '1d' | '3d' | '7d';

export type BackgroundTaskAutoDismiss = '5s' | '10s' | 'manual';

export const DEFAULT_PURCHASE_CURRENCY = 'EUR';

export const DEFAULT_READING_SPEED_WPM = 250;
export const MIN_READING_SPEED_WPM = 80;
export const MAX_READING_SPEED_WPM = 1000;

export interface AppPreferences {
  themePack: ThemePackId;
  adaptiveCoverTint: boolean;
  keyboardShortcutsEnabled: boolean;
  customKeyboardShortcuts: CustomKeyboardShortcuts;
  reducedMotion: ReducedMotionPreference;
  contentWidth: ContentWidthPreference;
  modalDrawerSide: ModalDrawerSidePreference;
  defaultBookFormat: DefaultBookFormat;
  defaultBookStatus: DefaultBookStatus;
  ratingReminderInterval: RatingReminderInterval;
  defaultPurchaseCurrency: string;
  showCardQuickActions: boolean;
  showCardProgressBar: boolean;
  showDashboardQuoteRecall: boolean;
  showDashboardDiscoveryShelf: boolean;
  showTopHeader: boolean;
  readingFamiliarMode: FamiliarVisibilityMode;
  readingFamiliarCollapsed: boolean;
  trackReadingTime: boolean;
  readingSpeedWpm: number;
  offlineMode: boolean;
  metadataProviders: MetadataProviderPreference[];
  scannerPreferPhotoMode: boolean;
  scannerAutoTorch: boolean;
  coverMaxDimension: CoverMaxDimension;
  coverQuality: number;
  metadataSearchQuota: MetadataSearchQuota;
  metadataAutoSyncFrequency: MetadataAutoSyncFrequency;
  lastMetadataAutoSyncAt: string | null;
  includePreferencesInBackup: boolean;
  lastBackupExportedAt: string | null;
  folderSyncFrequency: FolderSyncFrequency;
  folderSyncFileStrategy: FolderSyncFileStrategy;
  folderSyncMaxSnapshots: number;
  folderSyncIncludeEbooks: boolean;
  folderSyncIncludeAudiobooks: boolean;
  folderSyncEncryptBackups: boolean;
  lastFolderSyncAt: string | null;
  analyticsLayout: AnalyticsLayoutPreferences;
  ebookMetadataMergePolicy: EbookMetadataMergePolicy;
  ebookPreservePhysicalPages: boolean;
  ebookAutoLogSessions: boolean;
  readerPreferences: EbookReaderPreferences;
  audiobookDefaultSpeed: number;
  audiobookSkipBackwardSeconds: AudiobookSkipInterval;
  audiobookSkipForwardSeconds: AudiobookSkipInterval;
  audiobookAutoRewindSeconds: number;
  audiobookAutoLogSessions: boolean;
  audiobookSyncWithEbook: boolean;
  exploreRefreshFrequency: ExploreRefreshFrequency;
  exploreLanguageScope: ExploreLanguageScope;
  exploreRecommendationsEnabled: boolean;
  backgroundTaskAutoDismiss: BackgroundTaskAutoDismiss;
  backgroundSystemNotifications: boolean;
}

export const DEFAULT_METADATA_PROVIDERS: readonly MetadataProviderPreference[] =
  CONFIGURABLE_METADATA_PROVIDERS.map((id) => ({ id, enabled: true }));

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  themePack: DEFAULT_THEME_PACK,
  adaptiveCoverTint: true,
  keyboardShortcutsEnabled: true,
  customKeyboardShortcuts: {},
  reducedMotion: 'system',
  contentWidth: 'standard',
  modalDrawerSide: 'auto',
  defaultBookFormat: 'physical',
  defaultBookStatus: 'pending',
  ratingReminderInterval: '1d',
  defaultPurchaseCurrency: DEFAULT_PURCHASE_CURRENCY,
  showCardQuickActions: true,
  showCardProgressBar: true,
  showDashboardQuoteRecall: true,
  showDashboardDiscoveryShelf: true,
  showTopHeader: true,
  readingFamiliarMode: 'auto',
  readingFamiliarCollapsed: false,
  trackReadingTime: true,
  readingSpeedWpm: DEFAULT_READING_SPEED_WPM,
  offlineMode: false,
  metadataProviders: DEFAULT_METADATA_PROVIDERS.map((provider) => ({ ...provider })),
  scannerPreferPhotoMode: false,
  scannerAutoTorch: false,
  coverMaxDimension: 360,
  coverQuality: 0.7,
  metadataSearchQuota: 8,
  metadataAutoSyncFrequency: 'off',
  lastMetadataAutoSyncAt: null,
  includePreferencesInBackup: true,
  lastBackupExportedAt: null,
  folderSyncFrequency: 'off',
  folderSyncFileStrategy: 'rolling',
  folderSyncMaxSnapshots: DEFAULT_FOLDER_SYNC_MAX_SNAPSHOTS,
  folderSyncIncludeEbooks: false,
  folderSyncIncludeAudiobooks: false,
  folderSyncEncryptBackups: false,
  lastFolderSyncAt: null,
  analyticsLayout: getAnalyticsLayoutPreset('editorial'),
  ebookMetadataMergePolicy: 'ask',
  ebookPreservePhysicalPages: true,
  ebookAutoLogSessions: true,
  readerPreferences: { ...DEFAULT_EBOOK_READER_PREFERENCES },
  audiobookDefaultSpeed: DEFAULT_AUDIOBOOK_SPEED,
  audiobookSkipBackwardSeconds: 15,
  audiobookSkipForwardSeconds: 30,
  audiobookAutoRewindSeconds: DEFAULT_AUDIOBOOK_AUTO_REWIND_SECONDS,
  audiobookAutoLogSessions: true,
  audiobookSyncWithEbook: true,
  exploreRefreshFrequency: 'daily',
  exploreLanguageScope: 'app',
  exploreRecommendationsEnabled: true,
  backgroundTaskAutoDismiss: '5s',
  backgroundSystemNotifications: false,
};
