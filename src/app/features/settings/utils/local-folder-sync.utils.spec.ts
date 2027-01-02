import { describe, expect, it, vi } from 'vitest';
import { FolderBackupCandidate, FsFileHandle } from '../models/local-folder-sync.model';
import {
  buildDatedBackupFilename,
  buildRollingBackupFilename,
  isFileSystemAccessSupported,
  isFolderSyncDue,
  isMobileOrTouchEnvironment,
  isPawlumBackupFilename,
  parseDatedBackupFilename,
  pickLatestRestoreCandidate,
  selectSnapshotsToPrune,
} from './local-folder-sync.utils';

function createCandidate(
  name: string,
  lastModified: number,
  encrypted = false
): FolderBackupCandidate {
  const handle: FsFileHandle = {
    kind: 'file',
    name,
    getFile: vi.fn(),
    createWritable: vi.fn(),
  };
  return { name, lastModified, sizeBytes: 1024, encrypted, handle };
}

describe('local-folder-sync.utils', () => {
  describe('isFileSystemAccessSupported', () => {
    it('returns true when showDirectoryPicker is available in a secure context', () => {
      const mockWin = {
        showDirectoryPicker: vi.fn(),
        isSecureContext: true,
        location: { hostname: 'example.com' },
      } as unknown as Window;
      expect(isFileSystemAccessSupported(mockWin)).toBe(true);
    });

    it('returns true on localhost even if isSecureContext is false', () => {
      const mockWin = {
        showDirectoryPicker: vi.fn(),
        isSecureContext: false,
        location: { hostname: 'localhost' },
      } as unknown as Window;
      expect(isFileSystemAccessSupported(mockWin)).toBe(true);
    });

    it('returns false when showDirectoryPicker is missing or insecure remote origin', () => {
      expect(isFileSystemAccessSupported(null)).toBe(false);
      expect(
        isFileSystemAccessSupported({
          isSecureContext: true,
          location: { hostname: 'example.com' },
        } as unknown as Window)
      ).toBe(false);
      expect(
        isFileSystemAccessSupported({
          showDirectoryPicker: vi.fn(),
          isSecureContext: false,
          location: { hostname: 'example.com' },
        } as unknown as Window)
      ).toBe(false);
    });
  });

  describe('isMobileOrTouchEnvironment', () => {
    it('returns false when both window and navigator are null', () => {
      expect(isMobileOrTouchEnvironment(null, null)).toBe(false);
    });

    it('returns true when pointer is coarse and hover is none', () => {
      const mockWin = {
        matchMedia: (query: string) => ({
          matches: query === '(pointer: coarse)' || query === '(hover: none)',
        }),
      } as unknown as Window;
      const mockNav = {
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64)',
      } as unknown as Navigator;
      expect(isMobileOrTouchEnvironment(mockWin, mockNav)).toBe(true);
    });

    it('returns true when userAgentData.mobile is true', () => {
      const mockWin = {
        matchMedia: () => ({ matches: false }),
      } as unknown as Window;
      const mockNav = {
        userAgent: 'Mozilla/5.0',
        userAgentData: { mobile: true },
      } as unknown as Navigator;
      expect(isMobileOrTouchEnvironment(mockWin, mockNav)).toBe(true);
    });

    it('returns true for Android and iPhone user agents even if matchMedia throws', () => {
      const mockWin = {
        matchMedia: () => {
          throw new Error('not supported');
        },
      } as unknown as Window;
      expect(
        isMobileOrTouchEnvironment(mockWin, {
          userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 10)',
        } as unknown as Navigator)
      ).toBe(true);
      expect(
        isMobileOrTouchEnvironment(mockWin, {
          userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
        } as unknown as Navigator)
      ).toBe(true);
    });

    it('returns false for desktop browsers with fine pointer and hover', () => {
      const mockWin = {
        matchMedia: () => ({ matches: false }),
      } as unknown as Window;
      const mockNav = {
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/135.0',
        userAgentData: { mobile: false },
      } as unknown as Navigator;
      expect(isMobileOrTouchEnvironment(mockWin, mockNav)).toBe(false);
    });
  });

  describe('isFolderSyncDue', () => {
    const baseMs = Date.parse('2026-12-24T12:00:00.000Z');

    it('returns false when frequency is off', () => {
      expect(isFolderSyncDue('off', null, baseMs)).toBe(false);
    });

    it('returns true when never synced or invalid timestamp', () => {
      expect(isFolderSyncDue('daily', null, baseMs)).toBe(true);
      expect(isFolderSyncDue('weekly', 'not-a-date', baseMs)).toBe(true);
    });

    it('evaluates daily and weekly thresholds accurately', () => {
      const twentyThreeHoursAgo = new Date(baseMs - 23 * 60 * 60 * 1000).toISOString();
      const twentyFiveHoursAgo = new Date(baseMs - 25 * 60 * 60 * 1000).toISOString();
      const sixDaysAgo = new Date(baseMs - 6 * 24 * 60 * 60 * 1000).toISOString();
      const eightDaysAgo = new Date(baseMs - 8 * 24 * 60 * 60 * 1000).toISOString();

      expect(isFolderSyncDue('daily', twentyThreeHoursAgo, baseMs)).toBe(false);
      expect(isFolderSyncDue('daily', twentyFiveHoursAgo, baseMs)).toBe(true);
      expect(isFolderSyncDue('weekly', sixDaysAgo, baseMs)).toBe(false);
      expect(isFolderSyncDue('weekly', eightDaysAgo, baseMs)).toBe(true);
    });
  });

  describe('filename builders and parsers', () => {
    it('builds rolling and dated filenames for plain and encrypted backups', () => {
      expect(buildRollingBackupFilename(false)).toBe('pawlum-backup.zip');
      expect(buildRollingBackupFilename(true)).toBe('pawlum-backup.enc.json');

      const sampleDate = new Date(2026, 0, 5, 10, 30, 0);
      expect(buildDatedBackupFilename(false, sampleDate)).toBe('pawlum-backup-2026-01-05.zip');
      expect(buildDatedBackupFilename(true, sampleDate)).toBe('pawlum-backup-2026-01-05.enc.json');
    });

    it('parses only strict Pawlum dated filenames', () => {
      expect(parseDatedBackupFilename('pawlum-backup-2026-12-24.zip')).toEqual({
        dateStamp: '2026-12-24',
        encrypted: false,
      });
      expect(parseDatedBackupFilename('pawlum-backup-2026-12-24.enc.json')).toEqual({
        dateStamp: '2026-12-24',
        encrypted: true,
      });
      expect(parseDatedBackupFilename('pawlum-backup.zip')).toBeNull();
      expect(parseDatedBackupFilename('pawlum-backup-2026-12-24.json')).toBeNull();
      expect(parseDatedBackupFilename('notes-2026-12-24.zip')).toBeNull();
    });

    it('identifies Pawlum backup filenames strictly', () => {
      expect(isPawlumBackupFilename('pawlum-backup.zip')).toBe(true);
      expect(isPawlumBackupFilename('pawlum-backup.enc.json')).toBe(true);
      expect(isPawlumBackupFilename('pawlum-backup-2026-12-24.zip')).toBe(true);
      expect(isPawlumBackupFilename('pawlum-backup-2026-12-24.enc.json')).toBe(true);
      expect(isPawlumBackupFilename('vacation.zip')).toBe(false);
      expect(isPawlumBackupFilename('pawlum-backup.zip.bak')).toBe(false);
    });
  });

  describe('selectSnapshotsToPrune', () => {
    it('returns oldest excess dated snapshots while never pruning rolling or unrelated files', () => {
      const files = [
        'pawlum-backup.zip',
        'pawlum-backup.enc.json',
        'family-photos.zip',
        'pawlum-backup-2026-12-01.zip',
        'pawlum-backup-2026-12-02.zip',
        'pawlum-backup-2026-12-03.zip',
        'pawlum-backup-2026-12-04.zip',
      ];
      expect(selectSnapshotsToPrune(files, 2)).toEqual([
        'pawlum-backup-2026-12-02.zip',
        'pawlum-backup-2026-12-01.zip',
      ]);
      expect(selectSnapshotsToPrune(files, 5)).toEqual([]);
    });

    it('clamps maxSnapshots to minimum 2', () => {
      const files = [
        'pawlum-backup-2026-12-01.zip',
        'pawlum-backup-2026-12-02.zip',
        'pawlum-backup-2026-12-03.zip',
      ];
      expect(selectSnapshotsToPrune(files, 0)).toEqual(['pawlum-backup-2026-12-01.zip']);
    });
  });

  describe('pickLatestRestoreCandidate', () => {
    it('ignores unrelated files and picks newest by lastModified then dateStamp/rolling', () => {
      expect(pickLatestRestoreCandidate([createCandidate('random.zip', 9999)])).toBeNull();

      const olderRolling = createCandidate('pawlum-backup.zip', 1000);
      const newerDated = createCandidate('pawlum-backup-2026-12-20.zip', 2000);
      expect(pickLatestRestoreCandidate([olderRolling, newerDated])?.name).toBe(
        'pawlum-backup-2026-12-20.zip'
      );

      const tiedOlder = createCandidate('pawlum-backup-2026-12-10.zip', 5000);
      const tiedNewer = createCandidate('pawlum-backup-2026-12-24.enc.json', 5000, true);
      expect(pickLatestRestoreCandidate([tiedOlder, tiedNewer])?.name).toBe(
        'pawlum-backup-2026-12-24.enc.json'
      );

      const tiedRolling = createCandidate('pawlum-backup.zip', 5000);
      expect(pickLatestRestoreCandidate([tiedRolling, tiedOlder])?.name).toBe('pawlum-backup.zip');
    });
  });
});
