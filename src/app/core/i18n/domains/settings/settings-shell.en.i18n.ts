import type { SettingsShellI18n } from './settings-shell.i18n';

export const EN_SETTINGS_SHELL: SettingsShellI18n = {
  title: 'Settings',
  subtitle: 'Configure your local Pawlum preferences.',
  languageLabel: 'Active language',
  spanishOption: 'Spanish (es)',
  englishOption: 'English (en)',
  tabs: {
    navAriaLabel: 'Settings categories',
    general: 'General & Appearance',
    catalog: 'Catalog & Reading',
    data: 'Data & Backups',
    privacy: 'Privacy & Scanner',
    advanced: 'Advanced & System',
  },
  search: {
    placeholder: 'Search settings (e.g. language, offline, encryption, compression)...',
    ariaLabel: 'Search settings',
    clearLabel: 'Clear search',
    resultsLabel: 'Search results',
    emptyTitle: 'No matching settings found',
    emptyDescription:
      'Try different keywords such as language, theme, backups, offline, or encryption.',
  },
  backupReminder: {
    title: 'Backup reminder',
    description:
      'More than 30 days have passed since your last local backup, or you have not exported one yet.',
    exportAction: 'Export backup',
    dismissAction: 'Dismiss reminder',
  },
  preferences: {
    sectionTitle: 'Interface preferences',
    sectionDescription:
      'Customize language, visual theme, accent color, motion, and dock position.',
    themeLabel: 'Color mode',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeAmoled: 'Pure AMOLED',
    themeSystem: 'System',
    themePackLabel: 'Visual style & typography',
    themePackDescription:
      'Each style applies its own surface palette, geometry, and 100% offline local font pairing.',
    themePackActiveBadge: 'Active',
    themePackDefaultAccentHint: 'Recommended',
    themePacks: {
      editorial: {
        name: 'Editorial',
        description: 'Warm paper surfaces, classic serif headings, and magazine balance.',
        fontLabel: 'Newsreader + Plus Jakarta Sans',
      },
      minimal: {
        name: 'Minimal',
        description: 'Crisp hairlines, tighter radii, and zero resting shadows.',
        fontLabel: 'Instrument Sans + IBM Plex Mono',
      },
      feline: {
        name: 'Feline',
        description: 'Cozy parchment warmth, soft curves, and espresso dark accents.',
        fontLabel: 'Fraunces + Plus Jakarta Sans',
      },
    },
    accentLabel: 'Accent color',
    accents: {
      blue: 'Classic Blue',
      indigo: 'Indigo',
      emerald: 'Emerald',
      amber: 'Editorial Amber',
      rose: 'Rose',
    },
    desktopDockLabel: 'Desktop dock',
    mobileDockLabel: 'Mobile dock',
    adaptiveTintLabel: 'Adaptive cover tinting',
    adaptiveTintDescription:
      'Applies a subtle chromatic halo (--book-tint) extracted from each cover to cards and sagas.',
    dashboardQuoteRecallLabel: 'Quote & note recall on Home',
    dashboardQuoteRecallDescription:
      'Show a random recall card on the dashboard when you have saved quotes, notes, or bookmarks.',
    dashboardDiscoveryShelfLabel: 'Quick discovery shelf on Home',
    dashboardDiscoveryShelfDescription:
      'Show a bottom shelf with local recommendations or pending books from your library.',
    showTopHeaderLabel: 'Show top quick-action bar',
    showTopHeaderDescription:
      'Show quick search, active streak, and the add-book button on Home, Library, Series, Explore, and Stats.',
    readingFamiliarLabel: 'Reading companion mascot',
    readingFamiliarDescription:
      'Shows a discreet orange cat across all themes with your real daily reading telemetry. Always hidden inside the reader.',
    readingFamiliarAuto: 'Auto (All themes)',
    readingFamiliarAlways: 'Always visible',
    readingFamiliarHidden: 'Hidden',
    keyboardShortcutsLabel: 'Keyboard shortcuts & command palette',
    keyboardShortcutsDescription:
      'Enable Ctrl/Cmd+K quick search and single-key shortcuts (N, /, ?) outside text inputs.',
    reducedMotionLabel: 'Motion & animations',
    reducedMotionDescription:
      'Reduce interface transitions and motion effects or follow your system preference.',
    reducedMotionSystem: 'System',
    reducedMotionReduce: 'Reduced',
    contentWidthLabel: 'Content width',
    contentWidthDescription:
      'Adjust the maximum workspace width on large and ultrawide desktop displays.',
    contentWidthStandard: 'Standard',
    contentWidthWide: 'Wide',
    contentWidthFluid: 'Fluid',
    modalDrawerSideLabel: 'Side drawer position',
    modalDrawerSideDescription:
      'Auto opens large panels (book, form, series) opposite the desktop lateral dock.',
    modalDrawerSideAuto: 'Auto',
    modalDrawerSideRight: 'Right',
    modalDrawerSideLeft: 'Left',
    defaultViewLabel: 'Catalog view',
    viewGrid: 'Grid',
    viewDetailed: 'Detailed',
    viewCompact: 'Compact',
  },
  backgroundTasks: {
    sectionTitle: 'Background task notifications',
    sectionDescription:
      'Control how long completed tasks stay visible and opt in to native system alerts.',
    autoDismissLabel: 'Auto-dismiss completed tasks',
    autoDismissDescription: 'Failed tasks stay pinned until you dismiss or retry them.',
    autoDismiss5s: 'After 5 seconds',
    autoDismiss10s: 'After 10 seconds',
    autoDismissManual: 'Manual (keep visible)',
    systemNotificationsLabel: 'Background system notifications',
    systemNotificationsDescription:
      'Send a native notification only when this tab is hidden and a task completes or fails.',
    permissionDeniedHint:
      'Notification permission was denied by the browser. Enable it in site settings to use this option.',
    unsupportedHint: 'This browser does not support system notifications.',
  },
};
