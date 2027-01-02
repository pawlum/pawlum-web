import { WritableSignal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { formatTaskTemplate } from '@core/utils/background-task-format.utils';
import {
  FolderSyncPermissionStatus,
  FsDirectoryHandle,
  FsPermissionMode,
} from '../models/local-folder-sync.model';
import { FolderSyncError, readLatestSnapshot } from './local-folder-sync-io.utils';

export interface FolderRestoreContext {
  isSupported: () => boolean;
  isRestoring: WritableSignal<boolean>;
  initialize: () => Promise<void>;
  readonly directoryHandle: FsDirectoryHandle | null;
  ensurePermission: (
    interactive: boolean,
    mode: FsPermissionMode
  ) => Promise<FolderSyncPermissionStatus>;
  i18n: I18nService;
  backgroundTasks: BackgroundTaskService;
  readLatestBackupFile: () => Promise<File>;
}

export async function readLatestBackupFile(ctx: FolderRestoreContext): Promise<File> {
  if (!ctx.isSupported()) {
    throw new FolderSyncError('UNSUPPORTED');
  }
  if (ctx.isRestoring()) {
    throw new FolderSyncError('RESTORE_IN_PROGRESS');
  }

  ctx.isRestoring.set(true);
  try {
    await ctx.initialize();
    const handle = ctx.directoryHandle;
    if (!handle) {
      throw new FolderSyncError('NOT_LINKED');
    }

    const permission = await ctx.ensurePermission(true, 'read');
    if (permission !== 'granted') {
      throw new FolderSyncError('PERMISSION_DENIED');
    }

    const p = ctx.i18n.t().backgroundTasks.pipelines;
    const task = ctx.backgroundTasks.startTask({
      category: 'folder-sync',
      title: p.folderSyncRestoreTitle,
      subtitle: handle.name,
      progress: null,
      onRetry: async () => {
        await ctx.readLatestBackupFile();
      },
    });

    try {
      const chosen = await readLatestSnapshot(handle);
      task.update({ title: p.folderSyncRestoreDoneTitle });
      task.complete({
        subtitle: formatTaskTemplate(p.folderSyncSummaryTemplate, {
          file: chosen.name,
          folder: handle.name,
        }),
      });
      return chosen;
    } catch (error: unknown) {
      const message =
        error instanceof Error && error.message ? error.message : p.folderSyncFailedFallback;
      task.fail(message, {
        onRetry: async () => {
          await ctx.readLatestBackupFile();
        },
      });
      throw error;
    }
  } finally {
    ctx.isRestoring.set(false);
  }
}
