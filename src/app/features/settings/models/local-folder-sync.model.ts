export type FsPermissionMode = 'read' | 'readwrite';

export type FsPermissionState = 'granted' | 'denied' | 'prompt';

export interface FsWritableFileStream {
  write(data: Blob | BufferSource | string): Promise<void>;
  close(): Promise<void>;
  abort?(reason?: unknown): Promise<void>;
}

export interface FsFileHandle {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<File>;
  createWritable(options?: { keepExistingData?: boolean }): Promise<FsWritableFileStream>;
}

export interface FsDirectoryHandle {
  readonly kind: 'directory';
  readonly name: string;
  queryPermission(descriptor?: { mode?: FsPermissionMode }): Promise<FsPermissionState>;
  requestPermission(descriptor?: { mode?: FsPermissionMode }): Promise<FsPermissionState>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandle>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  values(): AsyncIterable<FsFileHandle | FsDirectoryHandle>;
}

export interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: FsPermissionMode;
  }) => Promise<FsDirectoryHandle>;
}

export interface PersistedDirectoryHandleRecord {
  id: string;
  handle: FsDirectoryHandle;
  name: string;
  linkedAt: string;
}

export type FolderSyncPermissionStatus =
  'unsupported' | 'unlinked' | 'granted' | 'prompt' | 'denied';

export interface FolderSyncExecutionResult {
  filesWritten: string[];
  prunedFiles: string[];
  syncedAt: string;
  encrypted: boolean;
  includeEbooks: boolean;
  includeAudiobooks: boolean;
}

export interface FolderBackupCandidate {
  name: string;
  lastModified: number;
  sizeBytes: number;
  encrypted: boolean;
  handle: FsFileHandle;
}
