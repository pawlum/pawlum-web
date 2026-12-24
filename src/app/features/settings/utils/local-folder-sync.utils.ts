import {
  FolderSyncFrequency,
  MAX_FOLDER_SYNC_MAX_SNAPSHOTS,
  MIN_FOLDER_SYNC_MAX_SNAPSHOTS,
} from '@core/models/app-preferences.model';
import { DirectoryPickerWindow, FolderBackupCandidate } from '../models/local-folder-sync.model';

export const ROLLING_BACKUP_ZIP_FILENAME = 'pawlum-backup.zip';
export const ROLLING_BACKUP_ENC_FILENAME = 'pawlum-backup.enc.json';

const DATED_BACKUP_REGEX = /^pawlum-backup-(\d{4}-\d{2}-\d{2})\.(zip|enc\.json)$/;
const MOBILE_UA_REGEX =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_WEEK = 7 * MS_PER_DAY;

export function isMobileOrTouchEnvironment(win?: Window | null, nav?: Navigator | null): boolean {
  const targetWin = win === undefined ? (typeof window !== 'undefined' ? window : null) : win;
  const targetNav = nav === undefined ? (typeof navigator !== 'undefined' ? navigator : null) : nav;

  if (!targetWin && !targetNav) {
    return false;
  }

  try {
    if (typeof targetWin?.matchMedia === 'function') {
      const coarse = targetWin.matchMedia('(pointer: coarse)').matches;
      const noHover = targetWin.matchMedia('(hover: none)').matches;
      if (coarse && noHover) {
        return true;
      }
    }
  } catch {
    // Ignore matchMedia errors in restricted environments
  }

  if (targetNav) {
    const navWithUaData = targetNav as Navigator & {
      userAgentData?: { mobile?: boolean };
    };
    if (navWithUaData.userAgentData?.mobile === true) {
      return true;
    }
    if (typeof targetNav.userAgent === 'string' && MOBILE_UA_REGEX.test(targetNav.userAgent)) {
      return true;
    }
  }

  return false;
}

export function isFileSystemAccessSupported(win?: Window | null): boolean {
  const target = (win ??
    (typeof window !== 'undefined' ? window : null)) as DirectoryPickerWindow | null;
  if (!target || typeof target.showDirectoryPicker !== 'function') {
    return false;
  }
  const hostname = target.location?.hostname ?? '';
  const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  return Boolean(target.isSecureContext || isLocalhost);
}

export function isFolderSyncDue(
  frequency: FolderSyncFrequency,
  lastSyncAt: string | null,
  nowMs: number = Date.now()
): boolean {
  if (frequency === 'off') {
    return false;
  }
  if (!lastSyncAt) {
    return true;
  }
  const lastMs = Date.parse(lastSyncAt);
  if (!Number.isFinite(lastMs)) {
    return true;
  }
  const threshold = frequency === 'daily' ? MS_PER_DAY : MS_PER_WEEK;
  return nowMs - lastMs >= threshold;
}

export function buildRollingBackupFilename(encrypted: boolean): string {
  return encrypted ? ROLLING_BACKUP_ENC_FILENAME : ROLLING_BACKUP_ZIP_FILENAME;
}

export function buildDatedBackupFilename(encrypted: boolean, date: Date = new Date()): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const ext = encrypted ? 'enc.json' : 'zip';
  return `pawlum-backup-${year}-${month}-${day}.${ext}`;
}

export function parseDatedBackupFilename(
  name: string
): { dateStamp: string; encrypted: boolean } | null {
  const match = DATED_BACKUP_REGEX.exec(name);
  if (!match) {
    return null;
  }
  return {
    dateStamp: match[1],
    encrypted: match[2] === 'enc.json',
  };
}

export function isPawlumBackupFilename(name: string): boolean {
  if (name === ROLLING_BACKUP_ZIP_FILENAME || name === ROLLING_BACKUP_ENC_FILENAME) {
    return true;
  }
  return parseDatedBackupFilename(name) !== null;
}

export function selectSnapshotsToPrune(
  filenames: readonly string[],
  maxSnapshots: number
): string[] {
  const clampedMax = Math.min(
    MAX_FOLDER_SYNC_MAX_SNAPSHOTS,
    Math.max(MIN_FOLDER_SYNC_MAX_SNAPSHOTS, Math.floor(maxSnapshots))
  );

  const datedEntries: Array<{ name: string; dateStamp: string; encrypted: boolean }> = [];
  for (const name of filenames) {
    const parsed = parseDatedBackupFilename(name);
    if (parsed) {
      datedEntries.push({ name, dateStamp: parsed.dateStamp, encrypted: parsed.encrypted });
    }
  }

  datedEntries.sort((a, b) => {
    if (a.dateStamp !== b.dateStamp) {
      return a.dateStamp > b.dateStamp ? -1 : 1;
    }
    if (a.encrypted !== b.encrypted) {
      return a.encrypted ? -1 : 1;
    }
    return a.name > b.name ? -1 : a.name < b.name ? 1 : 0;
  });

  if (datedEntries.length <= clampedMax) {
    return [];
  }

  return datedEntries.slice(clampedMax).map((entry) => entry.name);
}

export function pickLatestRestoreCandidate(
  candidates: readonly FolderBackupCandidate[]
): FolderBackupCandidate | null {
  const valid = candidates.filter((candidate) => isPawlumBackupFilename(candidate.name));
  if (valid.length === 0) {
    return null;
  }

  return [...valid].sort((a, b) => {
    if (a.lastModified !== b.lastModified) {
      return b.lastModified - a.lastModified;
    }
    const parsedA = parseDatedBackupFilename(a.name);
    const parsedB = parseDatedBackupFilename(b.name);
    if (parsedA && parsedB && parsedA.dateStamp !== parsedB.dateStamp) {
      return parsedA.dateStamp > parsedB.dateStamp ? -1 : 1;
    }
    const isRollingA =
      a.name === ROLLING_BACKUP_ZIP_FILENAME || a.name === ROLLING_BACKUP_ENC_FILENAME;
    const isRollingB =
      b.name === ROLLING_BACKUP_ZIP_FILENAME || b.name === ROLLING_BACKUP_ENC_FILENAME;
    if (isRollingA !== isRollingB) {
      return isRollingA ? -1 : 1;
    }
    return a.name > b.name ? -1 : a.name < b.name ? 1 : 0;
  })[0];
}
