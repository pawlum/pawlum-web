import '../zod-config';
import * as z from 'zod';
import { getAnalyticsLayoutPreset } from '../models/analytics-layout.model';
import {
  AppPreferences,
  AudiobookSkipInterval,
  CONFIGURABLE_METADATA_PROVIDERS,
  ConfigurableMetadataProvider,
  CoverMaxDimension,
  DEFAULT_APP_PREFERENCES,
  DEFAULT_AUDIOBOOK_AUTO_REWIND_SECONDS,
  DEFAULT_AUDIOBOOK_SPEED,
  DEFAULT_EBOOK_READER_PREFERENCES,
  DEFAULT_FOLDER_SYNC_MAX_SNAPSHOTS,
  DEFAULT_READING_SPEED_WPM,
  EbookReaderPreferences,
  MAX_AUDIOBOOK_AUTO_REWIND_SECONDS,
  MAX_AUDIOBOOK_SPEED,
  MAX_FOLDER_SYNC_MAX_SNAPSHOTS,
  MAX_READING_SPEED_WPM,
  MetadataProviderPreference,
  MetadataSearchQuota,
  MIN_AUDIOBOOK_AUTO_REWIND_SECONDS,
  MIN_AUDIOBOOK_SPEED,
  MIN_FOLDER_SYNC_MAX_SNAPSHOTS,
  MIN_READING_SPEED_WPM,
} from '../models/app-preferences.model';
import {
  CustomKeyboardShortcuts,
  isShortcutActionId,
  isValidShortcutBinding,
  normalizeShortcutBinding,
} from '../models/keyboard-shortcuts.model';
import { parseAnalyticsLayoutPreferences } from './analytics-layout.schema';

const ConfigurableMetadataProviderSchema = z.enum([
  'googlebooks',
  'openlibrary',
  'applebooks',
  'wikidata',
  'archive',
]);

const MetadataProviderPreferenceSchema = z.object({
  id: ConfigurableMetadataProviderSchema,
  enabled: z.boolean(),
});

const ReducedMotionPreferenceSchema = z.enum(['system', 'reduce']);
const ContentWidthPreferenceSchema = z.enum(['standard', 'wide', 'fluid']);
export const ModalDrawerSidePreferenceSchema = z.enum(['auto', 'right', 'left']);
const ThemePackIdSchema = z.enum(['editorial', 'minimal', 'feline']);
const FamiliarVisibilityModeSchema = z.enum(['auto', 'always', 'hidden']);
const MetadataAutoSyncFrequencySchema = z.enum(['off', 'daily', 'weekly', 'monthly']);
const FolderSyncFrequencySchema = z.enum(['off', 'daily', 'weekly']);
const FolderSyncFileStrategySchema = z.enum(['rolling', 'dated', 'both']);
const ExploreRefreshFrequencySchema = z.enum(['daily', 'weekly', 'manual', 'off']);
const ExploreLanguageScopeSchema = z.enum(['app', 'es', 'en', 'global']);
const DefaultBookFormatSchema = z.enum(['physical', 'ebook', 'audiobook']);
const DefaultBookStatusSchema = z.enum(['pending', 'reading']);
const RatingReminderIntervalSchema = z.enum(['off', '1d', '3d', '7d']);
const BackgroundTaskAutoDismissSchema = z.enum(['5s', '10s', 'manual']);
const ISO_CURRENCY_CODE_REGEX = /^[A-Z]{3}$/;
const EbookMetadataMergePolicySchema = z.enum(['ask', 'fill-empty', 'never']);
const EbookReaderThemeSchema = z.enum(['auto', 'paper', 'sepia', 'night', 'midnight']);
const EbookReaderLayoutSchema = z.enum(['paginated', 'scrolled']);
const EbookReaderFontFamilySchema = z.enum(['serif', 'sans', 'mono', 'dyslexic']);
const EbookReaderTextAlignSchema = z.enum(['left', 'justify']);

const MIN_READER_FONT_SIZE = 12;
const MAX_READER_FONT_SIZE = 32;
const MIN_READER_LINE_HEIGHT = 1.1;
const MAX_READER_LINE_HEIGHT = 2.4;
const MIN_READER_MARGIN = 8;
const MAX_READER_MARGIN = 96;

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
  decimals = 0
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(max, Math.max(min, value));
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

const EbookReaderPreferencesSchema = z.object({
  theme: EbookReaderThemeSchema.catch(DEFAULT_EBOOK_READER_PREFERENCES.theme),
  layout: EbookReaderLayoutSchema.catch(DEFAULT_EBOOK_READER_PREFERENCES.layout),
  fontFamily: EbookReaderFontFamilySchema.catch(DEFAULT_EBOOK_READER_PREFERENCES.fontFamily),
  fontSizePx: z
    .unknown()
    .optional()
    .transform((v) =>
      clampNumber(
        v,
        MIN_READER_FONT_SIZE,
        MAX_READER_FONT_SIZE,
        DEFAULT_EBOOK_READER_PREFERENCES.fontSizePx
      )
    ),
  lineHeight: z
    .unknown()
    .optional()
    .transform((v) =>
      clampNumber(
        v,
        MIN_READER_LINE_HEIGHT,
        MAX_READER_LINE_HEIGHT,
        DEFAULT_EBOOK_READER_PREFERENCES.lineHeight,
        2
      )
    ),
  marginPx: z
    .unknown()
    .optional()
    .transform((v) =>
      clampNumber(
        v,
        MIN_READER_MARGIN,
        MAX_READER_MARGIN,
        DEFAULT_EBOOK_READER_PREFERENCES.marginPx
      )
    ),
  textAlign: EbookReaderTextAlignSchema.catch(DEFAULT_EBOOK_READER_PREFERENCES.textAlign),
  autoHideHud: z.boolean().catch(DEFAULT_EBOOK_READER_PREFERENCES.autoHideHud),
});

function parseEbookReaderPreferences(raw: unknown): EbookReaderPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_EBOOK_READER_PREFERENCES };
  }
  const parsed = EbookReaderPreferencesSchema.safeParse(raw);
  return parsed.success ? parsed.data : { ...DEFAULT_EBOOK_READER_PREFERENCES };
}

const CoverMaxDimensionSchema = z
  .number()
  .refine((v): v is CoverMaxDimension => v === 300 || v === 360 || v === 400 || v === 600);

const MetadataSearchQuotaSchema = z
  .number()
  .refine((v): v is MetadataSearchQuota => v === 4 || v === 8 || v === 12);

const AudiobookSkipIntervalSchema = z
  .number()
  .refine((v): v is AudiobookSkipInterval => v === 10 || v === 15 || v === 30);

const MIN_COVER_QUALITY = 0.5;
const MAX_COVER_QUALITY = 0.95;

function clampCoverQuality(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_APP_PREFERENCES.coverQuality;
  }
  const clamped = Math.min(MAX_COVER_QUALITY, Math.max(MIN_COVER_QUALITY, value));
  return Math.round(clamped * 100) / 100;
}

function normalizeMetadataProviders(raw: unknown): MetadataProviderPreference[] {
  const seen = new Set<ConfigurableMetadataProvider>();
  const normalized: MetadataProviderPreference[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw.slice(0, 64)) {
      const parsed = MetadataProviderPreferenceSchema.safeParse(item);
      if (parsed.success && !seen.has(parsed.data.id)) {
        seen.add(parsed.data.id);
        normalized.push({ id: parsed.data.id, enabled: parsed.data.enabled });
      }
    }
  }

  for (const providerId of CONFIGURABLE_METADATA_PROVIDERS) {
    if (!seen.has(providerId)) {
      normalized.push({ id: providerId, enabled: true });
    }
  }

  return normalized;
}

function parseCustomKeyboardShortcuts(raw: unknown): CustomKeyboardShortcuts {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: CustomKeyboardShortcuts = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isShortcutActionId(key) && isValidShortcutBinding(value)) {
      result[key] = normalizeShortcutBinding(value);
    }
  }
  return result;
}

export const AppPreferencesSchema = z.object({
  themePack: ThemePackIdSchema.catch(DEFAULT_APP_PREFERENCES.themePack),
  adaptiveCoverTint: z.boolean().catch(DEFAULT_APP_PREFERENCES.adaptiveCoverTint),
  keyboardShortcutsEnabled: z.boolean().catch(DEFAULT_APP_PREFERENCES.keyboardShortcutsEnabled),
  customKeyboardShortcuts: z
    .unknown()
    .optional()
    .transform((val) => parseCustomKeyboardShortcuts(val)),
  reducedMotion: ReducedMotionPreferenceSchema.catch(DEFAULT_APP_PREFERENCES.reducedMotion),
  contentWidth: ContentWidthPreferenceSchema.catch(DEFAULT_APP_PREFERENCES.contentWidth),
  modalDrawerSide: ModalDrawerSidePreferenceSchema.catch(DEFAULT_APP_PREFERENCES.modalDrawerSide),
  defaultBookFormat: DefaultBookFormatSchema.catch(DEFAULT_APP_PREFERENCES.defaultBookFormat),
  defaultBookStatus: DefaultBookStatusSchema.catch(DEFAULT_APP_PREFERENCES.defaultBookStatus),
  ratingReminderInterval: RatingReminderIntervalSchema.catch(
    DEFAULT_APP_PREFERENCES.ratingReminderInterval
  ),
  defaultPurchaseCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(ISO_CURRENCY_CODE_REGEX)
    .catch(DEFAULT_APP_PREFERENCES.defaultPurchaseCurrency),
  showCardQuickActions: z.boolean().catch(DEFAULT_APP_PREFERENCES.showCardQuickActions),
  showCardProgressBar: z.boolean().catch(DEFAULT_APP_PREFERENCES.showCardProgressBar),
  showDashboardQuoteRecall: z.boolean().catch(DEFAULT_APP_PREFERENCES.showDashboardQuoteRecall),
  showDashboardDiscoveryShelf: z
    .boolean()
    .catch(DEFAULT_APP_PREFERENCES.showDashboardDiscoveryShelf),
  showTopHeader: z.boolean().catch(DEFAULT_APP_PREFERENCES.showTopHeader),
  readingFamiliarMode: FamiliarVisibilityModeSchema.catch(
    DEFAULT_APP_PREFERENCES.readingFamiliarMode
  ),
  readingFamiliarCollapsed: z.boolean().catch(DEFAULT_APP_PREFERENCES.readingFamiliarCollapsed),
  trackReadingTime: z.boolean().catch(DEFAULT_APP_PREFERENCES.trackReadingTime),
  readingSpeedWpm: z
    .unknown()
    .optional()
    .transform((val) =>
      clampNumber(val, MIN_READING_SPEED_WPM, MAX_READING_SPEED_WPM, DEFAULT_READING_SPEED_WPM)
    ),
  offlineMode: z.boolean().catch(DEFAULT_APP_PREFERENCES.offlineMode),
  metadataProviders: z
    .unknown()
    .optional()
    .transform((val) => normalizeMetadataProviders(val)),
  scannerPreferPhotoMode: z.boolean().catch(DEFAULT_APP_PREFERENCES.scannerPreferPhotoMode),
  scannerAutoTorch: z.boolean().catch(DEFAULT_APP_PREFERENCES.scannerAutoTorch),
  coverMaxDimension: CoverMaxDimensionSchema.catch(DEFAULT_APP_PREFERENCES.coverMaxDimension),
  coverQuality: z
    .unknown()
    .optional()
    .transform((val) => clampCoverQuality(val)),
  metadataSearchQuota: MetadataSearchQuotaSchema.catch(DEFAULT_APP_PREFERENCES.metadataSearchQuota),
  metadataAutoSyncFrequency: MetadataAutoSyncFrequencySchema.catch(
    DEFAULT_APP_PREFERENCES.metadataAutoSyncFrequency
  ),
  lastMetadataAutoSyncAt: z
    .string()
    .max(64)
    .nullable()
    .catch(DEFAULT_APP_PREFERENCES.lastMetadataAutoSyncAt),
  includePreferencesInBackup: z.boolean().catch(DEFAULT_APP_PREFERENCES.includePreferencesInBackup),
  lastBackupExportedAt: z
    .string()
    .max(64)
    .nullable()
    .catch(DEFAULT_APP_PREFERENCES.lastBackupExportedAt),
  folderSyncFrequency: FolderSyncFrequencySchema.catch(DEFAULT_APP_PREFERENCES.folderSyncFrequency),
  folderSyncFileStrategy: FolderSyncFileStrategySchema.catch(
    DEFAULT_APP_PREFERENCES.folderSyncFileStrategy
  ),
  folderSyncMaxSnapshots: z
    .unknown()
    .optional()
    .transform((val) =>
      clampNumber(
        val,
        MIN_FOLDER_SYNC_MAX_SNAPSHOTS,
        MAX_FOLDER_SYNC_MAX_SNAPSHOTS,
        DEFAULT_FOLDER_SYNC_MAX_SNAPSHOTS
      )
    ),
  folderSyncIncludeEbooks: z.boolean().catch(DEFAULT_APP_PREFERENCES.folderSyncIncludeEbooks),
  folderSyncIncludeAudiobooks: z
    .boolean()
    .catch(DEFAULT_APP_PREFERENCES.folderSyncIncludeAudiobooks),
  folderSyncEncryptBackups: z.boolean().catch(DEFAULT_APP_PREFERENCES.folderSyncEncryptBackups),
  lastFolderSyncAt: z.string().max(64).nullable().catch(DEFAULT_APP_PREFERENCES.lastFolderSyncAt),
  analyticsLayout: z
    .unknown()
    .optional()
    .transform((val) => parseAnalyticsLayoutPreferences(val)),
  ebookMetadataMergePolicy: EbookMetadataMergePolicySchema.catch(
    DEFAULT_APP_PREFERENCES.ebookMetadataMergePolicy
  ),
  ebookPreservePhysicalPages: z.boolean().catch(DEFAULT_APP_PREFERENCES.ebookPreservePhysicalPages),
  ebookAutoLogSessions: z.boolean().catch(DEFAULT_APP_PREFERENCES.ebookAutoLogSessions),
  readerPreferences: z
    .unknown()
    .optional()
    .transform((val) => parseEbookReaderPreferences(val)),
  audiobookDefaultSpeed: z
    .unknown()
    .optional()
    .transform((val) =>
      clampNumber(val, MIN_AUDIOBOOK_SPEED, MAX_AUDIOBOOK_SPEED, DEFAULT_AUDIOBOOK_SPEED, 2)
    ),
  audiobookSkipBackwardSeconds: AudiobookSkipIntervalSchema.catch(
    DEFAULT_APP_PREFERENCES.audiobookSkipBackwardSeconds
  ),
  audiobookSkipForwardSeconds: AudiobookSkipIntervalSchema.catch(
    DEFAULT_APP_PREFERENCES.audiobookSkipForwardSeconds
  ),
  audiobookAutoRewindSeconds: z
    .unknown()
    .optional()
    .transform((val) =>
      clampNumber(
        val,
        MIN_AUDIOBOOK_AUTO_REWIND_SECONDS,
        MAX_AUDIOBOOK_AUTO_REWIND_SECONDS,
        DEFAULT_AUDIOBOOK_AUTO_REWIND_SECONDS
      )
    ),
  audiobookAutoLogSessions: z.boolean().catch(DEFAULT_APP_PREFERENCES.audiobookAutoLogSessions),
  audiobookSyncWithEbook: z.boolean().catch(DEFAULT_APP_PREFERENCES.audiobookSyncWithEbook),
  exploreRefreshFrequency: ExploreRefreshFrequencySchema.catch(
    DEFAULT_APP_PREFERENCES.exploreRefreshFrequency
  ),
  exploreLanguageScope: ExploreLanguageScopeSchema.catch(
    DEFAULT_APP_PREFERENCES.exploreLanguageScope
  ),
  exploreRecommendationsEnabled: z
    .boolean()
    .catch(DEFAULT_APP_PREFERENCES.exploreRecommendationsEnabled),
  backgroundTaskAutoDismiss: BackgroundTaskAutoDismissSchema.catch(
    DEFAULT_APP_PREFERENCES.backgroundTaskAutoDismiss
  ),
  backgroundSystemNotifications: z
    .boolean()
    .catch(DEFAULT_APP_PREFERENCES.backgroundSystemNotifications),
});

export function parseAppPreferences(raw: unknown): AppPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ...DEFAULT_APP_PREFERENCES,
      metadataProviders: DEFAULT_APP_PREFERENCES.metadataProviders.map((p) => ({ ...p })),
      analyticsLayout: getAnalyticsLayoutPreset('editorial'),
      readerPreferences: { ...DEFAULT_EBOOK_READER_PREFERENCES },
    };
  }

  const parsed = AppPreferencesSchema.safeParse(raw);
  if (parsed.success) {
    return parsed.data;
  }

  return {
    ...DEFAULT_APP_PREFERENCES,
    metadataProviders: DEFAULT_APP_PREFERENCES.metadataProviders.map((p) => ({ ...p })),
    analyticsLayout: getAnalyticsLayoutPreset('editorial'),
    readerPreferences: { ...DEFAULT_EBOOK_READER_PREFERENCES },
  };
}
