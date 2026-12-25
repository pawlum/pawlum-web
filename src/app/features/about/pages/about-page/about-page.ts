import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  LucideCode2,
  LucideDatabase,
  LucideDownload,
  LucideDynamicIcon,
  LucideExternalLink,
  LucideFileText,
  LucideGitBranch,
  LucideGlobe,
  LucideScale,
  LucideShieldAlert,
  LucideShieldCheck,
  LucideSparkles,
  LucideTag,
} from '../../../../core/icons/lucide-icons';
import { BrandLogoComponent } from '../../../../core/components/brand-logo/brand-logo';
import { AboutI18nService } from '../../i18n/about-i18n.service';
import { PwaLifecycleService } from '../../../../core/services/pwa-lifecycle.service';
import packageJson from '../../../../../../package.json';

@Component({
  selector: 'app-about-page',
  standalone: true,
  imports: [LucideDynamicIcon, BrandLogoComponent],
  templateUrl: './about-page.html',
  providers: [AboutI18nService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutPage {
  protected readonly i18n = inject(AboutI18nService);
  protected readonly pwaLifecycle = inject(PwaLifecycleService);

  protected readonly Code2 = LucideCode2;
  protected readonly Database = LucideDatabase;
  protected readonly Download = LucideDownload;
  protected readonly ExternalLink = LucideExternalLink;
  protected readonly FileText = LucideFileText;
  protected readonly GitBranch = LucideGitBranch;
  protected readonly Globe = LucideGlobe;
  protected readonly Scale = LucideScale;
  protected readonly ShieldAlert = LucideShieldAlert;
  protected readonly ShieldCheck = LucideShieldCheck;
  protected readonly Sparkles = LucideSparkles;
  protected readonly Tag = LucideTag;

  protected readonly avatarLoadFailed = signal(false);
  protected readonly techPills = ['Angular 22+', 'Tailwind CSS v4', 'IndexedDB', 'PWA'] as const;
  protected readonly appVersion = `v${packageJson.version}`;
}
