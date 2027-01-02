import { ShortcutActionId } from '../../../models/keyboard-shortcuts.model';

export interface SettingsShortcutsCopy {
  toggleLabel: string;
  toggleDescription: string;
  expand: string;
  collapse: string;
  scopeGlobal: string;
  scopeReader: string;
  captureHint: string;
  pressKeyPrompt: string;
  pressModifierPrompt: string;
  cancelCapture: string;
  customBadge: string;
  resetOne: string;
  resetAll: string;
  reservedKeyError: string;
  conflictErrorPrefix: string;
  conflictErrorSuffix: string;
  actions: Record<ShortcutActionId, string>;
}

export const ES_SETTINGS_SHORTCUTS: SettingsShortcutsCopy = {
  toggleLabel: 'Personalizar atajos de teclado',
  toggleDescription: 'Reasigna teclas para la biblioteca global y el lector de eBooks.',
  expand: 'Configurar',
  collapse: 'Ocultar',
  scopeGlobal: 'Global / Biblioteca',
  scopeReader: 'Lector de eBooks',
  captureHint: 'Pulsa un atajo para capturar una nueva tecla. Pulsa Esc para cancelar.',
  pressKeyPrompt: 'Pulsa una tecla…',
  pressModifierPrompt: 'Mantén el modificador y pulsa otra tecla…',
  cancelCapture: 'Cancelar captura',
  customBadge: 'Personalizado',
  resetOne: 'Restablecer atajo',
  resetAll: 'Restablecer todos',
  reservedKeyError: 'Esa tecla está reservada por el sistema y no puede asignarse.',
  conflictErrorPrefix: 'Esa combinación ya está asignada a:',
  conflictErrorSuffix: 'Elige otra tecla o cancela.',
  actions: {
    commandPalette: 'Abrir paleta de comandos',
    newBook: 'Añadir nuevo libro',
    focusSearch: 'Enfocar búsqueda del catálogo',
    shortcutsHelp: 'Abrir ayuda de atajos',
    readerNextPage: 'Página siguiente',
    readerPrevPage: 'Página anterior',
    readerToggleHud: 'Mostrar u ocultar controles (HUD)',
    readerToggleToc: 'Abrir índice de capítulos',
    readerToggleSearch: 'Buscar en el libro',
    readerToggleBookmarks: 'Abrir marcadores',
    readerToggleAppearance: 'Abrir panel de apariencia',
    readerToggleFullscreen: 'Pantalla completa',
  },
};
