import type { EbookConverterCopy } from './ebook-converter.i18n';

export const EN_EBOOK_CONVERTER_COPY: EbookConverterCopy = {
  badge: '100% local',
  modalTitle: 'Convert eBook format',
  modalSubtitle:
    'Convert this file privately on your device, then download it or replace the linked eBook.',
  closeModalAria: 'Close format converter',
  panelTitle: 'Local eBook format converter',
  panelDescription:
    'Convert DRM-free files between EPUB, MOBI/AZW3, FB2, HTML, MD, TXT, CBZ, RTF (download-only), and PDF directly in your browser.',
  sourceLabel: 'Source file',
  targetFormatLabel: 'Target format',
  pdfPageSizeLabel: 'PDF page size',
  pdfPageSizeA4: 'A4 (210 × 297 mm)',
  pdfPageSizeLetter: 'Letter (8.5 × 11 in)',
  convertAction: 'Convert now',
  convertingLabel: 'Converting locally...',
  cancelAction: 'Cancel',
  minimizeAction: 'Continue in background',
  minimizedToast: 'Conversion running in the background. Track progress in the task bar.',
  downloadAction: 'Download file',
  replaceAction: 'Replace linked eBook',
  replaceLinkedAction: 'Replace eBook',
  convertAnotherAction: 'Convert another file',
  taskTitleTemplate: 'Converting {name} to .{format}',
  taskDoneTitleTemplate: 'Converted {name} to .{format}',
  doneTitle: 'Conversion complete',
  doneSubtitle: 'Your converted file is ready.',
  rtfDownloadOnlyNotice:
    '.RTF files are download-only and cannot replace the linked file in Pawlum’s reader.',
  replacedToast: 'Linked eBook replaced. Physical pages and annotations were preserved.',
  downloadedToast: 'Converted file downloaded.',
  confirmReplaceTitle: 'Replace linked eBook?',
  confirmReplaceMessage:
    'The previous file will be replaced with the converted version. Your physical page count, current page, and annotations will remain intact.',
  confirmLabel: 'Replace',
  keepOriginalLabel: 'Cancel',
  pdfExcludedTitle: 'PDF conversion excluded in web',
  pdfExcludedDescription:
    'Fixed-layout PDF → EPUB reflow is intentionally excluded in the web client to avoid lossy or broken output. You can read .PDF files natively in Pawlum’s reader.',
  openInReaderAction: 'Open PDF in reader',
  drmNoticeTitle: 'DRM-free files only',
  drmNoticeDescription:
    'All processing runs on your device (local Web Worker). DRM-protected files or files larger than 100 MB cannot be converted.',
  dropzoneTitle: 'Drop an eBook or document here',
  dropzoneActiveTitle: 'Release the file to load it',
  dropzoneHint:
    'Supported formats: EPUB, MOBI, AZW3, KF8, AZW, FB2, CBZ, HTML, MD, and TXT (max 100 MB).',
  selectFileAction: 'Choose file',
  clearFileAria: 'Clear selected file',
  loadingSourceLabel: 'Loading linked file...',
  sourceMissingError: 'The linked binary file was not found in local storage.',
  unsupportedFormatError: 'This file format is not supported by the local converter.',
  drmProtectedError: 'This file is DRM-protected and cannot be converted in Pawlum.',
  fileTooLargeError: 'This file exceeds the 100 MB limit for in-browser conversion.',
  cancelledMessage: 'Conversion cancelled.',
  conversionFailedError: 'Could not complete the conversion. Check that the file is not corrupted.',
  stages: {
    reading: 'Reading file...',
    parsing: 'Parsing content...',
    generating: 'Generating output file...',
    finalizing: 'Finalizing...',
  },
  limitationsToggle: 'Formats & limitations',
  limitationsNote:
    'DRM-free files only (max 100 MB). PDF → EPUB conversion is excluded on web to avoid lossy reflow; .PDF files open natively in the reader. .RTF outputs are download-only.',
};
