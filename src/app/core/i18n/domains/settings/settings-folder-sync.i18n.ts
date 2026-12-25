export interface SettingsFolderSyncI18n {
  folderSync: {
    title: string;
    description: string;
    statusUnsupported: string;
    statusUnlinked: string;
    permissionGranted: string;
    permissionPrompt: string;
    permissionDenied: string;
    unsupportedTitle: string;
    unsupportedDescription: string;
    unsupportedMobileTitle: string;
    unsupportedMobileDescription: string;
    fallbackShareBtn: string;
    fallbackShareSuccess: string;
    fallbackShareError: string;
    fallbackDownloadBtn: string;
    fallbackDownloadSuccess: string;
    fallbackDownloadError: string;
    linkFolderBtn: string;
    changeFolderBtn: string;
    unlinkFolderBtn: string;
    folderLabel: string;
    lastSyncLabel: string;
    lastSyncNever: string;
    reauthBannerTitle: string;
    reauthBannerDescription: string;
    reauthActionBtn: string;
    syncNowBtn: string;
    syncingBtn: string;
    restoreFromFolderBtn: string;
    restoringBtn: string;
    passphraseLabel: string;
    passphrasePlaceholder: string;
    passphraseHint: string;
    passphraseRequiredError: string;
    confirmEncryptedSyncBtn: string;
    cancelBtn: string;
    showPassphraseAria: string;
    hidePassphraseAria: string;
    frequencyLabel: string;
    frequencyOff: string;
    frequencyDaily: string;
    frequencyWeekly: string;
    strategyLabel: string;
    strategyRolling: string;
    strategyDated: string;
    strategyBoth: string;
    maxSnapshotsLabel: string;
    maxSnapshotsOption: string;
    includeEbooksLabel: string;
    includeEbooksDescription: string;
    includeAudiobooksLabel: string;
    includeAudiobooksDescription: string;
    encryptLabel: string;
    encryptDescription: string;
    linkSuccess: string;
    linkError: string;
    unlinkSuccess: string;
    syncSuccess: string;
    syncSuccessPruned: string;
    syncErrorPermission: string;
    syncErrorGeneric: string;
    restoreLoaded: string;
    restoreErrorNoBackup: string;
    restoreErrorPermission: string;
    restoreErrorGeneric: string;
  };
}

export const ES_SETTINGS_FOLDER_SYNC: SettingsFolderSyncI18n = {
  folderSync: {
    title: 'Sincronización con carpeta local',
    description:
      'Guarda copias .ZIP automáticas o en 1 clic en una carpeta local sincronizada con Dropbox, Nextcloud, Syncthing, iCloud Drive o Google Drive Desktop.',
    statusUnsupported: 'No compatible',
    statusUnlinked: 'Sin vincular',
    permissionGranted: 'Permiso activo',
    permissionPrompt: 'Requiere permiso',
    permissionDenied: 'Permiso denegado',
    unsupportedTitle: 'Navegador sin acceso directo a carpetas',
    unsupportedDescription:
      'La File System Access API aún no está disponible en Firefox ni en Safari de escritorio. Requiere un navegador de escritorio basado en Chromium (Chrome, Edge o Brave). Mientras tanto, puedes descargar o compartir una copia .ZIP manual.',
    unsupportedMobileTitle: 'No disponible en navegadores móviles',
    unsupportedMobileDescription:
      'Ningún navegador móvil en Android o iOS (incluidos Brave, Chrome y Safari) ofrece aún acceso persistente a carpetas locales. Comparte o descarga una copia .ZIP en un toque para guardarla en Google Drive, Nextcloud, Syncthing, iCloud Drive o Archivos.',
    fallbackShareBtn: 'Compartir copia .ZIP',
    fallbackShareSuccess: 'Copia .ZIP compartida correctamente.',
    fallbackShareError: 'No se pudo compartir la copia .ZIP en este momento.',
    fallbackDownloadBtn: 'Descargar copia .ZIP ahora',
    fallbackDownloadSuccess: 'Copia .ZIP descargada correctamente.',
    fallbackDownloadError: 'No se pudo generar la copia .ZIP en este momento.',
    linkFolderBtn: 'Vincular carpeta local',
    changeFolderBtn: 'Cambiar carpeta',
    unlinkFolderBtn: 'Desvincular',
    folderLabel: 'Carpeta',
    lastSyncLabel: 'Última sincronización',
    lastSyncNever: 'Nunca',
    reauthBannerTitle: 'Sincronización pendiente',
    reauthBannerDescription:
      'Reautoriza el acceso a tu carpeta o introduce tu frase de paso para completar la copia programada.',
    reauthActionBtn: 'Reautorizar y sincronizar',
    syncNowBtn: 'Sincronizar ahora',
    syncingBtn: 'Sincronizando…',
    restoreFromFolderBtn: 'Restaurar desde carpeta',
    restoringBtn: 'Leyendo…',
    passphraseLabel: 'Frase de paso de cifrado',
    passphrasePlaceholder: 'Introduce tu frase de paso',
    passphraseHint: 'Se solicita en cada sincronización y nunca se guarda en el dispositivo.',
    passphraseRequiredError: 'Introduce una frase de paso para cifrar la copia.',
    confirmEncryptedSyncBtn: 'Cifrar y sincronizar',
    cancelBtn: 'Cancelar',
    showPassphraseAria: 'Mostrar frase de paso',
    hidePassphraseAria: 'Ocultar frase de paso',
    frequencyLabel: 'Frecuencia automática',
    frequencyOff: 'Desactivada (solo manual)',
    frequencyDaily: 'Diaria',
    frequencyWeekly: 'Semanal',
    strategyLabel: 'Estrategia de archivos',
    strategyRolling: 'Sobrescribir archivo único',
    strategyDated: 'Instantáneas fechadas con rotación',
    strategyBoth: 'Archivo único + instantáneas fechadas',
    maxSnapshotsLabel: 'Máximo de instantáneas',
    maxSnapshotsOption: 'Conservar {count}',
    includeEbooksLabel: 'Incluir archivos eBook',
    includeEbooksDescription: 'Añade EPUB/PDF locales a cada copia (más pesada y lenta).',
    includeAudiobooksLabel: 'Incluir archivos de audio',
    includeAudiobooksDescription:
      'Desactivado por defecto. Añade pistas de audiolibro locales a cada copia (puede ocupar varios GB).',
    encryptLabel: 'Cifrar copias (AES-GCM)',
    encryptDescription:
      'Protege cada copia con contraseña (PBKDF2-SHA256). Nunca se almacena en el navegador.',
    linkSuccess: 'Carpeta vinculada: {name}.',
    linkError: 'No se pudo vincular la carpeta seleccionada.',
    unlinkSuccess: 'Carpeta desvinculada correctamente.',
    syncSuccess: 'Sincronización completada ({files}).',
    syncSuccessPruned:
      'Sincronización completada ({files}). Instantáneas antiguas eliminadas: {count}.',
    syncErrorPermission: 'Permiso de escritura denegado para la carpeta vinculada.',
    syncErrorGeneric: 'No se pudo completar la sincronización con la carpeta local.',
    restoreLoaded:
      'Copia cargada desde la carpeta ({name}). Revisa la vista previa de importación.',
    restoreErrorNoBackup: 'No se encontró ninguna copia de Pawlum en la carpeta vinculada.',
    restoreErrorPermission: 'Permiso de lectura denegado para la carpeta vinculada.',
    restoreErrorGeneric: 'No se pudo leer la copia de la carpeta vinculada.',
  },
};
