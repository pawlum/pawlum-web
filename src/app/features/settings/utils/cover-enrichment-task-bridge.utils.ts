import { WritableSignal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { BackgroundTaskHandle } from '@core/models/background-task.model';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { formatTaskTemplate } from '@core/utils/background-task-format.utils';
import { CoverEnrichmentMode, CoverEnrichmentState } from '../models/cover-enrichment.model';

export class CoverEnrichmentTaskBridge {
  private activeTaskHandle: BackgroundTaskHandle | null = null;
  constructor(
    private readonly state: WritableSignal<CoverEnrichmentState>,
    private readonly i18n: I18nService,
    private readonly backgroundTasks: BackgroundTaskService,
    private readonly cancel: () => void
  ) {}
  beginQueue(mode: CoverEnrichmentMode, totalCount: number): void {
    this.activeTaskHandle = null;
    if (totalCount > 0) {
      const p = this.i18n.t().backgroundTasks.pipelines;
      const title =
        mode === 'isbn-strict'
          ? p.enrichmentIsbnTitle
          : mode === 'title-author-strict'
            ? p.enrichmentStrictTitle
            : p.enrichmentIntegralTitle;
      this.activeTaskHandle = this.backgroundTasks.startTask({
        category: 'enrichment',
        title,
        subtitle: `0/${totalCount}`,
        progress: 0,
        onCancel: () => this.cancel(),
      });
    }
  }

  finishQueue(cancelRequested: boolean): void {
    if (cancelRequested) {
      this.cancelActiveTask();
      return;
    }
    const handle = this.activeTaskHandle;
    if (!handle) return;
    this.activeTaskHandle = null;
    const s = this.state();
    const p = this.i18n.t().backgroundTasks.pipelines;
    handle.update({ title: p.enrichmentDoneTitle });
    handle.complete({
      subtitle: formatTaskTemplate(p.enrichmentSummaryTemplate, {
        updated: s.updatedItems.length,
        processed: s.processedCount,
        total: s.totalCount,
      }),
    });
  }

  cancelActiveTask(): void {
    const handle = this.activeTaskHandle;
    if (!handle) return;
    this.activeTaskHandle = null;
    const s = this.state();
    const p = this.i18n.t().backgroundTasks.pipelines;
    handle.cancel(
      formatTaskTemplate(p.enrichmentCancelledSubtitle, {
        processed: s.processedCount,
        total: s.totalCount,
      })
    );
  }

  failActiveTask(error: unknown, onRetry: () => void | Promise<void>): void {
    const handle = this.activeTaskHandle;
    if (!handle) return;
    this.activeTaskHandle = null;
    const p = this.i18n.t().backgroundTasks.pipelines;
    const message =
      error instanceof Error && error.message ? error.message : p.enrichmentFailedFallback;
    handle.fail(message, { onRetry });
  }

  syncTaskProgress(): void {
    const handle = this.activeTaskHandle;
    if (!handle) return;
    const s = this.state();
    const progress = s.totalCount > 0 ? Math.round((s.processedCount / s.totalCount) * 100) : null;
    handle.update({ progress, subtitle: `${s.processedCount}/${s.totalCount}` });
  }
}
