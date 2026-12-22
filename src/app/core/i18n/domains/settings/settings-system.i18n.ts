export interface SettingsSystemI18n {
  privacyScanner: {
    offlineCardTitle: string;
    offlineCardDescription: string;
    offlineToggleLabel: string;
    offlineToggleDescription: string;
    offlineStatusActive: string;
    offlineStatusOnline: string;
    providersCardTitle: string;
    providersCardDescription: string;
    providersOfflineHint: string;
    providersAllDisabledWarning: string;
    providersResetOrder: string;
    providerMoveUpAria: string;
    providerMoveDownAria: string;
    providerToggleAria: string;
    providers: {
      googlebooks: { name: string; description: string };
      openlibrary: { name: string; description: string };
      applebooks: { name: string; description: string };
      wikidata: { name: string; description: string };
      archive: { name: string; description: string };
    };
    scannerCardTitle: string;
    scannerCardDescription: string;
    cameraConsentLabel: string;
    cameraConsentGranted: string;
    cameraConsentNotGranted: string;
    cameraConsentRevoke: string;
    cameraConsentRevokedDone: string;
    rememberedCameraLabel: string;
    rememberedCameraStored: string;
    rememberedCameraNone: string;
    rememberedCameraForget: string;
    rememberedCameraForgottenDone: string;
    preferPhotoModeLabel: string;
    preferPhotoModeDescription: string;
    autoTorchLabel: string;
    autoTorchDescription: string;
  };
  dangerZone: {
    sectionTitle: string;
    sectionDescription: string;
    clearLogsTitle: string;
    clearLogsDescription: string;
    clearLogsAction: string;
    factoryResetTitle: string;
    factoryResetDescription: string;
    factoryResetAction: string;
    modalClearLogsTitle: string;
    modalClearLogsMessage: string;
    modalFactoryResetTitle: string;
    modalFactoryResetMessage: string;
    modalBackupFirstAction: string;
    modalBackupDownloaded: string;
    modalConfirmClearLogsAction: string;
    modalConfirmFactoryResetAction: string;
    modalCancelAction: string;
    clearLogsSuccess: string;
    factoryResetSuccess: string;
  };
  advanced: {
    compressionTitle: string;
    compressionDescription: string;
    maxDimensionLabel: string;
    maxDimensionUnit: string;
    qualityLabel: string;
    compressionHint: string;
    quotaTitle: string;
    quotaDescription: string;
    quotaLabel: string;
    quotaOptionSuffix: string;
    resetsTitle: string;
    resetsDescription: string;
    clearColorCacheTitle: string;
    clearColorCacheDescription: string;
    clearColorCacheAction: string;
    clearColorCacheConfirmTitle: string;
    clearColorCacheConfirmMessage: string;
    clearColorCacheConfirmAction: string;
    clearColorCacheSuccess: string;
    clearLogsTitle: string;
    clearLogsDescription: string;
    clearLogsAction: string;
    clearLogsConfirmTitle: string;
    clearLogsConfirmMessage: string;
    clearLogsConfirmAction: string;
    clearLogsSuccess: string;
    resetPrefsTitle: string;
    resetPrefsDescription: string;
    resetPrefsAction: string;
    resetPrefsConfirmTitle: string;
    resetPrefsConfirmMessage: string;
    resetPrefsConfirmAction: string;
    resetPrefsSuccess: string;
    cancelAction: string;
    dismissStatusLabel: string;
    diagnosticsTitle: string;
    diagnosticsDescription: string;
    diagnosticsPrivacyNote: string;
    diagnosticsAction: string;
    diagnosticsExporting: string;
    diagnosticsSuccess: string;
    installTitle: string;
    installDescription: string;
    installAction: string;
    installingAction: string;
    installAccepted: string;
    installDismissed: string;
  };
}

export const ES_SETTINGS_SYSTEM: SettingsSystemI18n = {
  privacyScanner: {
    offlineCardTitle: 'Modo Offline 100%',
    offlineCardDescription:
      'Bloquea por completo cualquier petición de red saliente a catálogos públicos y servidores de portadas.',
    offlineToggleLabel: 'Activar Modo Offline 100%',
    offlineToggleDescription:
      'Solo funcionarán las funciones locales: creación manual, subida de portadas, escáner ISBN local, IndexedDB y copias de seguridad.',
    offlineStatusActive: '100% Offline Activo',
    offlineStatusOnline: 'Catálogos Públicos Permitidos',
    providersCardTitle: 'Proveedores de metadatos públicos (5 fuentes)',
    providersCardDescription:
      'Activa o desactiva cada catálogo público y ordena su prioridad al fusionar resultados y portadas.',
    providersOfflineHint:
      'El Modo Offline 100% está activo. Tu configuración de proveedores se conserva para cuando vuelvas a permitir consultas.',
    providersAllDisabledWarning:
      'Todos los proveedores están desactivados. No se realizarán búsquedas externas hasta activar al menos uno.',
    providersResetOrder: 'Restaurar orden por defecto',
    providerMoveUpAria: 'Subir prioridad de',
    providerMoveDownAria: 'Bajar prioridad de',
    providerToggleAria: 'Activar o desactivar',
    providers: {
      googlebooks: {
        name: 'Google Books',
        description: 'Amplia cobertura comercial, sinopsis y portadas de alta resolución.',
      },
      openlibrary: {
        name: 'Open Library',
        description: 'Catálogo abierto con ISBN por lotes, páginas medianas y ediciones.',
      },
      applebooks: {
        name: 'Apple Books ES',
        description: 'Ediciones minoristas en español con portadas limpias.',
      },
      wikidata: {
        name: 'Wikidata',
        description: 'Datos estructurados abiertos, sagas y volúmenes en español.',
      },
      archive: {
        name: 'Internet Archive / Crossref',
        description: 'Archivo histórico, ediciones descatalogadas y libros académicos.',
      },
    },
    scannerCardTitle: 'Privacidad de cámara y escáner ISBN',
    scannerCardDescription:
      'Gestiona el consentimiento local de cámara, el sensor trasero recordado y el comportamiento inicial del escáner.',
    cameraConsentLabel: 'Consentimiento local de cámara',
    cameraConsentGranted: 'Concedido en este navegador',
    cameraConsentNotGranted: 'Sin consentimiento guardado',
    cameraConsentRevoke: 'Revocar consentimiento',
    cameraConsentRevokedDone: 'Consentimiento de cámara restablecido',
    rememberedCameraLabel: 'Sensor trasero recordado',
    rememberedCameraStored: 'Sensor guardado:',
    rememberedCameraNone: 'Ningún sensor trasero recordado',
    rememberedCameraForget: 'Olvidar cámara recordada',
    rememberedCameraForgottenDone: 'Sensor trasero olvidado',
    preferPhotoModeLabel: 'Preferir modo foto al abrir el escáner',
    preferPhotoModeDescription:
      'No inicia la cámara en vivo automáticamente; muestra primero la subida de foto local.',
    autoTorchLabel: 'Encender linterna automáticamente',
    autoTorchDescription:
      'Activa el flash LED al abrir una cámara trasera compatible con linterna.',
  },
  dangerZone: {
    sectionTitle: 'Zona de peligro',
    sectionDescription:
      'Acciones destructivas irreversibles sobre los datos almacenados localmente en este dispositivo.',
    clearLogsTitle: 'Borrar sesiones de lectura',
    clearLogsDescription:
      'Elimina todo el historial de sesiones de lectura pero conserva tu catálogo de libros.',
    clearLogsAction: 'Borrar sesiones',
    factoryResetTitle: 'Restablecer aplicación de fábrica',
    factoryResetDescription:
      'Elimina todos los libros, portadas, sesiones, metas y preferencias locales.',
    factoryResetAction: 'Restablecer todo',
    modalClearLogsTitle: '¿Borrar todas las sesiones de lectura?',
    modalClearLogsMessage:
      'Se eliminarán todas las sesiones registradas y las métricas de actividad. Tu catálogo de libros se mantendrá intacto.',
    modalFactoryResetTitle: '¿Restablecer Pawlum de fábrica?',
    modalFactoryResetMessage:
      'Esta acción eliminará permanentemente todos tus libros, portadas, sesiones de lectura, metas y ajustes locales.',
    modalBackupFirstAction: 'Descargar copia JSON primero',
    modalBackupDownloaded: 'Copia JSON descargada',
    modalConfirmClearLogsAction: 'Sí, borrar sesiones',
    modalConfirmFactoryResetAction: 'Sí, restablecer todo',
    modalCancelAction: 'Cancelar',
    clearLogsSuccess: 'Historial de sesiones de lectura eliminado.',
    factoryResetSuccess: 'Aplicación restablecida a su estado inicial.',
  },
  advanced: {
    compressionTitle: 'Optimización y compresión de portadas',
    compressionDescription:
      'Ajusta la resolución máxima y la calidad WebP/JPEG para equilibrar nitidez visual y espacio en IndexedDB.',
    maxDimensionLabel: 'Resolución máxima (lado mayor)',
    maxDimensionUnit: 'px',
    qualityLabel: 'Calidad de compresión',
    compressionHint:
      'Los cambios se aplican a las portadas nuevas que subas o enriquezcas; las portadas existentes no se modifican.',
    quotaTitle: 'Cuota de búsqueda de metadatos',
    quotaDescription:
      'Limita cuántos resultados devuelve cada consulta al añadir libros por ISBN o título.',
    quotaLabel: 'Resultados por búsqueda',
    quotaOptionSuffix: 'resultados',
    resetsTitle: 'Restablecimientos selectivos',
    resetsDescription:
      'Limpia cachés temporales o reinicia preferencias sin borrar tus libros, portadas ni sagas.',
    clearColorCacheTitle: 'Limpiar caché de colores de portada',
    clearColorCacheDescription:
      'Elimina las paletas cromáticas cacheadas en localStorage; se recalcularán automáticamente al navegar.',
    clearColorCacheAction: 'Limpiar caché',
    clearColorCacheConfirmTitle: '¿Limpiar caché de colores?',
    clearColorCacheConfirmMessage:
      'Se borrarán las paletas de color extraídas de portadas en localStorage. Tus libros y portadas no se verán afectados.',
    clearColorCacheConfirmAction: 'Sí, limpiar caché',
    clearColorCacheSuccess: 'Caché de colores de portada limpiada correctamente.',
    clearLogsTitle: 'Borrar solo historial de sesiones de lectura',
    clearLogsDescription:
      'Elimina únicamente los registros diarios de lectura manteniendo intactos todos tus libros y sagas.',
    clearLogsAction: 'Borrar sesiones',
    clearLogsConfirmTitle: '¿Borrar todo el historial de sesiones?',
    clearLogsConfirmMessage:
      'Se eliminarán permanentemente todas las sesiones de lectura registradas. Tus libros, portadas y sagas se conservarán intactos.',
    clearLogsConfirmAction: 'Sí, borrar sesiones',
    clearLogsSuccess: 'Historial de sesiones de lectura eliminado.',
    resetPrefsTitle: 'Restablecer todas las preferencias por defecto',
    resetPrefsDescription:
      'Devuelve tema, acento, dock, vista del catálogo, escáner, compresión y avisos a sus valores iniciales.',
    resetPrefsAction: 'Restablecer preferencias',
    resetPrefsConfirmTitle: '¿Restablecer preferencias de la aplicación?',
    resetPrefsConfirmMessage:
      'Se restaurarán las preferencias visuales, de lectura, privacidad y compresión a sus valores predeterminados. Tu biblioteca no se tocará.',
    resetPrefsConfirmAction: 'Sí, restablecer',
    resetPrefsSuccess: 'Todas las preferencias se han restablecido a sus valores por defecto.',
    cancelAction: 'Cancelar',
    dismissStatusLabel: 'Cerrar aviso',
    diagnosticsTitle: 'Informe técnico de diagnóstico',
    diagnosticsDescription:
      'Descarga una instantánea JSON con métricas de entorno, almacenamiento, escáner y preferencias para depuración.',
    diagnosticsPrivacyNote:
      'Estrictamente anónimo: nunca incluye títulos de libros, autores, ISBN, notas ni nombres de sagas.',
    diagnosticsAction: 'Exportar informe de diagnóstico (.json)',
    diagnosticsExporting: 'Generando informe...',
    diagnosticsSuccess: 'Informe técnico de diagnóstico descargado correctamente.',
    installTitle: 'Instalar Pawlum como aplicación',
    installDescription:
      'Instala Pawlum en tu dispositivo para acceso directo sin barras del navegador y apertura nativa de archivos .epub y .cbz.',
    installAction: 'Instalar Pawlum',
    installingAction: 'Instalando...',
    installAccepted: 'Pawlum se ha instalado correctamente en tu dispositivo.',
    installDismissed: 'Instalación cancelada. Puedes volver a intentarlo cuando quieras.',
  },
};
