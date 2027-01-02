import {
  FsDirectoryHandle,
  DirectoryPickerWindow,
  FsFileHandle,
  FolderBackupCandidate,
  FsPermissionMode,
  FsPermissionState,
} from '../models/local-folder-sync.model';
import {
  buildDatedBackupFilename,
  buildRollingBackupFilename,
  isPawlumBackupFilename,
  pickLatestRestoreCandidate,
  selectSnapshotsToPrune,
} from './local-folder-sync.utils';

export type FolderSyncErrorCode =
  | 'UNSUPPORTED'
  | 'NOT_LINKED'
  | 'PERMISSION_DENIED'
  | 'PASSPHRASE_REQUIRED'
  | 'SYNC_IN_PROGRESS'
  | 'RESTORE_IN_PROGRESS'
  | 'WRITE_FAILED'
  | 'NO_BACKUP_FOUND';

export class FolderSyncError extends Error {
  constructor(
    readonly code: FolderSyncErrorCode,
    message?: string,
    options?: ErrorOptions
  ) {
    super(message ?? code, options);
    this.name = 'FolderSyncError';
  }
}

export function isFsDirectoryHandle(value: unknown): value is FsDirectoryHandle {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<FsDirectoryHandle>;
  return (
    candidate.kind === 'directory' &&
    typeof candidate.name === 'string' &&
    typeof candidate.queryPermission === 'function' &&
    typeof candidate.requestPermission === 'function' &&
    typeof candidate.getFileHandle === 'function' &&
    typeof candidate.removeEntry === 'function' &&
    typeof candidate.values === 'function'
  );
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === 'AbortError'
    : typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        (error as { name?: unknown }).name === 'AbortError';
}

export function isNotFoundError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === 'NotFoundError'
    : typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        (error as { name?: unknown }).name === 'NotFoundError';
}

export async function writeFileAtomically(
  dirHandle: FsDirectoryHandle,
  filename: string,
  payload: string | Uint8Array
): Promise<void> {
  let writable: Awaited<ReturnType<FsFileHandle['createWritable']>> | null = null;
  try {
    const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
    writable = await fileHandle.createWritable();
    const data: string | BufferSource =
      typeof payload === 'string' ? payload : (payload as unknown as BufferSource);
    await writable.write(data);
    await writable.close();
  } catch (error) {
    if (writable?.abort) {
      try {
        await writable.abort();
      } catch {
        // Ignore abort cleanup failures
      }
    }
    throw new FolderSyncError('WRITE_FAILED', `Failed to write ${filename}`, { cause: error });
  }
}

export async function listDirectoryFilenames(dirHandle: FsDirectoryHandle): Promise<string[]> {
  const filenames: string[] = [];
  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file') {
      filenames.push(entry.name);
    }
  }
  return filenames;
}

export async function pruneSnapshots(
  handle: FsDirectoryHandle,
  maxSnapshots: number
): Promise<string[]> {
  const prunedFiles: string[] = [];
  const names = await listDirectoryFilenames(handle);
  for (const oldName of selectSnapshotsToPrune(names, maxSnapshots)) {
    try {
      await handle.removeEntry(oldName);
      prunedFiles.push(oldName);
    } catch (error) {
      if (!isNotFoundError(error)) throw error;
    }
  }
  return prunedFiles;
}

export async function readLatestSnapshot(handle: FsDirectoryHandle): Promise<File> {
  const candidates: FolderBackupCandidate[] = [];
  const filesByName = new Map<string, File>();
  for await (const entry of handle.values()) {
    if (entry.kind !== 'file' || !isPawlumBackupFilename(entry.name)) continue;
    const file = await entry.getFile();
    filesByName.set(entry.name, file);
    candidates.push({
      name: entry.name,
      lastModified: file.lastModified,
      sizeBytes: file.size,
      encrypted: entry.name.endsWith('.enc.json'),
      handle: entry,
    });
  }
  const latest = pickLatestRestoreCandidate(candidates);
  if (!latest) throw new FolderSyncError('NO_BACKUP_FOUND');
  return filesByName.get(latest.name) ?? (await latest.handle.getFile());
}

export async function probeFolderPermission(
  handle: FsDirectoryHandle,
  interactive: boolean,
  mode: FsPermissionMode
): Promise<FsPermissionState> {
  let state = await handle.queryPermission({ mode });
  if (state !== 'granted' && interactive) state = await handle.requestPermission({ mode });
  return state;
}

export async function writeSnapshots(
  handle: FsDirectoryHandle,
  payload: string | Uint8Array,
  encrypted: boolean,
  strategy: 'rolling' | 'dated' | 'both',
  maxSnapshots: number
): Promise<{ filesWritten: string[]; prunedFiles: string[] }> {
  const filesToWrite =
    strategy === 'rolling'
      ? [buildRollingBackupFilename(encrypted)]
      : strategy === 'dated'
        ? [buildDatedBackupFilename(encrypted)]
        : [buildRollingBackupFilename(encrypted), buildDatedBackupFilename(encrypted)];
  const filesWritten: string[] = [];
  for (const filename of filesToWrite) {
    await writeFileAtomically(handle, filename, payload);
    filesWritten.push(filename);
  }
  const prunedFiles =
    strategy === 'dated' || strategy === 'both' ? await pruneSnapshots(handle, maxSnapshots) : [];
  return { filesWritten, prunedFiles };
}

export async function pickBackupDirectory(
  win: DirectoryPickerWindow
): Promise<FsDirectoryHandle | null> {
  try {
    return await win.showDirectoryPicker!({ id: 'pawlum-backups', mode: 'readwrite' });
  } catch (error) {
    if (isAbortError(error)) return null;
    throw error;
  }
}

export async function loadSavedFolder(
  load: () => Promise<unknown>
): Promise<{ handle: FsDirectoryHandle | null; permission: FsPermissionState | 'unlinked' }> {
  try {
    const stored = await load();
    if (isFsDirectoryHandle(stored))
      return { handle: stored, permission: await stored.queryPermission({ mode: 'readwrite' }) };
  } catch {
    /* Treat inaccessible saved handles as unlinked. */
  }
  return { handle: null, permission: 'unlinked' };
}
