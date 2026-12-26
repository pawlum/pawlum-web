export interface EbookConverterCopy {
  badge: string;
  modalTitle: string;
  modalSubtitle: string;
  closeModalAria: string;
  panelTitle: string;
  panelDescription: string;
  sourceLabel: string;
  targetFormatLabel: string;
  pdfPageSizeLabel: string;
  pdfPageSizeA4: string;
  pdfPageSizeLetter: string;
  convertAction: string;
  convertingLabel: string;
  cancelAction: string;
  minimizeAction: string;
  minimizedToast: string;
  downloadAction: string;
  replaceAction: string;
  replaceLinkedAction: string;
  convertAnotherAction: string;
  taskTitleTemplate: string;
  taskDoneTitleTemplate: string;
  doneTitle: string;
  doneSubtitle: string;
  rtfDownloadOnlyNotice: string;
  replacedToast: string;
  downloadedToast: string;
  confirmReplaceTitle: string;
  confirmReplaceMessage: string;
  confirmLabel: string;
  keepOriginalLabel: string;
  pdfExcludedTitle: string;
  pdfExcludedDescription: string;
  openInReaderAction: string;
  drmNoticeTitle: string;
  drmNoticeDescription: string;
  dropzoneTitle: string;
  dropzoneActiveTitle: string;
  dropzoneHint: string;
  selectFileAction: string;
  clearFileAria: string;
  loadingSourceLabel: string;
  sourceMissingError: string;
  unsupportedFormatError: string;
  drmProtectedError: string;
  fileTooLargeError: string;
  cancelledMessage: string;
  conversionFailedError: string;
  stages: {
    reading: string;
    parsing: string;
    generating: string;
    finalizing: string;
  };
  limitationsToggle: string;
  limitationsNote: string;
}

export const ES_EBOOK_CONVERTER_COPY: EbookConverterCopy = {
  badge: '100% local',
  modalTitle: 'Convertir formato de eBook',
  modalSubtitle:
    'Convierte este archivo sin subirlo a ningún servidor y descarga o reemplaza el archivo vinculado.',
  closeModalAria: 'Cerrar conversor de formato',
  panelTitle: 'Conversor local de formatos eBook',
  panelDescription:
    'Convierte archivos sin DRM entre EPUB, MOBI/AZW3, FB2, HTML, MD, TXT, CBZ, RTF (solo descarga) y PDF directamente en tu navegador.',
  sourceLabel: 'Archivo de origen',
  targetFormatLabel: 'Formato de destino',
  pdfPageSizeLabel: 'Tamaño de página PDF',
  pdfPageSizeA4: 'A4 (210 × 297 mm)',
  pdfPageSizeLetter: 'Carta / Letter (8.5 × 11 in)',
  convertAction: 'Convertir ahora',
  convertingLabel: 'Convirtiendo en local...',
  cancelAction: 'Cancelar',
  minimizeAction: 'Seguir en segundo plano',
  minimizedToast: 'Conversión en segundo plano. Sigue el progreso en la barra de tareas.',
  downloadAction: 'Descargar archivo',
  replaceAction: 'Reemplazar eBook vinculado',
  replaceLinkedAction: 'Reemplazar eBook',
  convertAnotherAction: 'Convertir otro archivo',
  taskTitleTemplate: 'Convertir {name} a .{format}',
  taskDoneTitleTemplate: '{name} convertido a .{format}',
  doneTitle: 'Conversión completada',
  doneSubtitle: 'Tu archivo convertido está listo.',
  rtfDownloadOnlyNotice:
    'El formato .RTF es solo para descarga y no puede reemplazar el archivo vinculado en el lector de Pawlum.',
  replacedToast:
    'eBook vinculado reemplazado. Tus páginas físicas y anotaciones se han conservado.',
  downloadedToast: 'Archivo convertido descargado.',
  confirmReplaceTitle: '¿Reemplazar el eBook vinculado?',
  confirmReplaceMessage:
    'El archivo anterior se sustituirá por la versión convertida. Tus páginas físicas totales, la página actual y tus anotaciones se conservarán intactas.',
  confirmLabel: 'Reemplazar',
  keepOriginalLabel: 'Cancelar',
  pdfExcludedTitle: 'Conversión desde PDF no disponible en web',
  pdfExcludedDescription:
    'La conversión PDF → EPUB con reflujo se ha excluido intencionadamente en el cliente web para evitar resultados rotos o con pérdida de maquetación. Puedes leer archivos .PDF de forma nativa en el lector de Pawlum.',
  openInReaderAction: 'Abrir PDF en el lector',
  drmNoticeTitle: 'Solo archivos sin DRM',
  drmNoticeDescription:
    'Todo el procesamiento ocurre en tu dispositivo (Web Worker local). Los archivos protegidos con DRM o mayores de 100 MB no se pueden convertir.',
  dropzoneTitle: 'Arrastra un eBook o documento aquí',
  dropzoneActiveTitle: 'Suelta el archivo para cargarlo',
  dropzoneHint:
    'Formatos compatibles: EPUB, MOBI, AZW3, KF8, AZW, FB2, CBZ, HTML, MD y TXT (máx. 100 MB).',
  selectFileAction: 'Elegir archivo',
  clearFileAria: 'Quitar archivo seleccionado',
  loadingSourceLabel: 'Cargando archivo vinculado...',
  sourceMissingError: 'No se encontró el archivo binario vinculado en el almacenamiento local.',
  unsupportedFormatError: 'Este formato de archivo no es compatible con el conversor local.',
  drmProtectedError: 'Este archivo tiene protección DRM y no puede convertirse en Pawlum.',
  fileTooLargeError: 'El archivo supera el límite de 100 MB para conversión en el navegador.',
  cancelledMessage: 'Conversión cancelada.',
  conversionFailedError:
    'No se pudo completar la conversión. Comprueba que el archivo no esté dañado.',
  stages: {
    reading: 'Leyendo archivo...',
    parsing: 'Analizando contenido...',
    generating: 'Generando archivo de destino...',
    finalizing: 'Finalizando...',
  },
  limitationsToggle: 'Ver formatos y limitaciones',
  limitationsNote:
    'Solo se admiten archivos sin DRM (máx. 100 MB). La conversión PDF → EPUB se excluye en web para evitar reflujos con pérdida; puedes leer .PDF de forma nativa en el lector. Los archivos .RTF son solo para descarga.',
};
