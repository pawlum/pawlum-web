import '../../../core/zod-config';
import * as z from 'zod';
import { AppPreferencesSchema } from '../../../core/schemas/app-preferences.schema';

export const BackupPreferencesSchema = z.object({
  locale: z.enum(['es', 'en']).optional(),
  theme: z.enum(['light', 'dark', 'amoled', 'system']).optional(),
  themePack: z.enum(['editorial', 'minimal', 'feline']).optional(),
  accent: z.enum(['blue', 'indigo', 'emerald', 'amber', 'rose']).optional(),
  desktopDockPosition: z.enum(['left', 'right', 'top', 'bottom']).optional(),
  mobileDockPosition: z.enum(['top', 'bottom']).optional(),
  catalogViewMode: z.enum(['grid', 'detailed', 'compact']).optional(),
  catalogSort: z
    .enum([
      'recent',
      'title-asc',
      'title-desc',
      'author-asc',
      'rating-desc',
      'progress-desc',
      'pages-desc',
    ])
    .optional(),
  appPreferences: AppPreferencesSchema.partial().optional(),
  confirmSuppressions: z
    .array(z.enum(['deleteReadingLog', 'unlinkSagaBook', 'manualAntiqueYear']))
    .max(16)
    .optional(),
});
