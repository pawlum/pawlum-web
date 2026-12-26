import * as z from 'zod';
import { MAX_AUDIOBOOK_SPEED, MIN_AUDIOBOOK_SPEED } from '@core/models/app-preferences.model';
import { AUDIOBOOK_MAX_DURATION_SECONDS } from '@domain/books/schemas/audiobook-summary.schema';

export type PlayerPlaybackState = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

export type PlayerErrorCode =
  'NOT_FOUND' | 'NO_TRACKS' | 'PLAYBACK_FAILED' | 'LOAD_FAILED' | 'BOOKMARK_LIMIT_REACHED';

export interface AudiobookPlayerError {
  code: PlayerErrorCode;
  message: string;
}

export interface AudiobookFormatSyncPrompt {
  source: 'ebook' | 'physical';
  fraction: number;
  percent: number;
  targetSeconds: number;
  currentSeconds: number;
  currentPercent: number;
}

export type SleepTimerMode = 'off' | 'minutes' | 'end-of-chapter';

export type SleepTimerPresetMinutes = 15 | 30 | 45 | 60;

export const SLEEP_TIMER_PRESETS: readonly SleepTimerPresetMinutes[] = [15, 30, 45, 60];
export const SLEEP_TIMER_MIN_MINUTES = 1;
export const SLEEP_TIMER_MAX_MINUTES = 480;
export const SLEEP_TIMER_FADE_OUT_SECONDS = 10;
export const AUTO_REWIND_PAUSE_THRESHOLD_MS = 120_000;
export const POSITION_PERSIST_INTERVAL_MS = 10_000;
export const PREVIOUS_RESTART_THRESHOLD_SECONDS = 3;
export const PLAYER_STATE_STORAGE_KEY = 'pawlum_audiobook_player_state';

export interface SleepTimerState {
  mode: SleepTimerMode;
  remainingSeconds: number | null;
  targetTimestampMs: number | null;
  targetChapterId: string | null;
  fadeOutEnabled: boolean;
  isFadingOut: boolean;
  initialMinutes: number | null;
}

export const DEFAULT_SLEEP_TIMER_STATE: SleepTimerState = {
  mode: 'off',
  remainingSeconds: null,
  targetTimestampMs: null,
  targetChapterId: null,
  fadeOutEnabled: true,
  isFadingOut: false,
  initialMinutes: null,
};

export interface TrackLocation {
  trackIndex: number;
  trackOffsetSeconds: number;
  trackStartSeconds: number;
  trackDurationSeconds: number;
  clampedGlobalSeconds: number;
}

export interface ActiveAudiobookState {
  bookId: string;
  title: string;
  author: string;
  narrator?: string;
  sagaName?: string;
  coverUrl?: string;
  totalDurationSeconds: number;
  trackCount: number;
  positionSeconds: number;
  playbackRate: number;
  updatedAt: string;
}

export const PersistedAudiobookPlayerStateSchema = z.object({
  bookId: z.string().min(1).max(128),
  positionSeconds: z.number().min(0).max(AUDIOBOOK_MAX_DURATION_SECONDS),
  playbackRate: z.number().min(MIN_AUDIOBOOK_SPEED).max(MAX_AUDIOBOOK_SPEED),
  updatedAt: z.string().min(1).max(64),
});

export type PersistedAudiobookPlayerState = z.infer<typeof PersistedAudiobookPlayerStateSchema>;
