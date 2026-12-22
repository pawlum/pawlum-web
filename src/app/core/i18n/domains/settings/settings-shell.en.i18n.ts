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
    themeLabel: 'Visual theme',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeSystem: 'System',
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
    defaultViewLabel: 'Catalog view',
    viewGrid: 'Grid',
    viewDetailed: 'Detailed',
    viewCompact: 'Compact',
  },
};
