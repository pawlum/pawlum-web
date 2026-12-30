import type { AboutI18n } from './about.i18n';

export const EN_ABOUT: AboutI18n = {
  about: {
    title: 'About Pawlum',
    subtitle: 'Reading tracker built around the Local-First philosophy',
    manifestoTitle: 'Local-First Manifesto',
    manifestoIntroPrefix: 'Engineered under ',
    manifestoIntroStrong: 'Local-First principles:',
    manifestoPoints: {
      localDataTitle: 'Local data:',
      localDataText:
        'Your library stays on your device: books, readingLogs, readingAnnotations, ebookFiles, audiobookFiles and bookCovers are stored locally; settingsHandles retains optional access to a folder for local backups. Background task notifications are optional.',
      privacyTitle: 'Zero tracking:',
      privacyText:
        'Zero telemetry, cloud accounts, or trackers. Opt-in metadata lookups run on demand without credentials.',
      performanceTitle: 'Instant:',
      performanceText: 'Immediate access to your collection with zero network latency.',
      independenceTitle: '100% offline:',
      independenceText:
        'Full reading tracking and eBook reading offline, backed by a strict 100% Offline Mode toggle that blocks all external network calls.',
      portabilityTitle: 'Portability & encryption:',
      portabilityText:
        'Export and import lightweight/full JSON, RFC 4180 CSV, portable .ZIP bundles (covers + optional eBooks), Calibre-style structured eBooks .ZIP exports, and PBKDF2 + AES-GCM-256 encrypted backups (.enc.json).',
    },
    authorshipTitle: 'Authorship',
    authorMotto: 'Learn and let learn.',
    githubProfileLabel: 'GitHub',
    githubProfileAria: 'Aitor Gallego-Casilda Romero GitHub profile',
    personalWebsiteLabel: 'Personal Website',
    personalWebsiteAria: 'Aitor Gallego-Casilda Romero personal website',
    instagramLabel: 'Instagram',
    instagramAria: 'Aitor Gallego-Casilda Romero Instagram profile',
    sourceCodeLabel: 'Source Code',
    githubRepoAria: 'Pawlum source code on GitHub',
    feedbackLabel: 'Report a bug or suggest a feature',
    feedbackAria: 'Open GitHub issue chooser in a new tab to report a bug or suggest a feature',
    featuresTitle: 'Features',
    features: {
      catalog: 'Editorial catalog, Explore and Sagas Showcase',
      sessions:
        'DRM-free eBook reader for EPUB, PDF (pdfjs-dist), MOBI, AZW3, KF8, AZW, FB2, CBZ, TXT, MD and HTML; local audiobooks at /listen/:id with Media Session and hybrid progress sync',
      analytics: 'Bento Analytics Studio and shareable editorial reading cards',
      organization:
        'Local format converter in a Web Worker and non-blocking Background Tasks Center',
      theme: 'Local Kobo (SQLite via sql.js) and KOReader import; data health auditing',
      persistence:
        'Three theme packs (Feline, Editorial and Minimal), Reading Familiar and adaptive cover tinting',
    },
    privacyTitle: 'Privacy & Device Permissions',
    privacyIntro:
      'Pawlum minimizes data exposure, includes a strict 100% Offline Mode, and only requests permissions when you explicitly trigger optional features:',
    privacyItems: {
      localStorageTitle: 'Local Storage (IndexedDB & LocalStorage):',
      localStorageText:
        'Data stays on your device until exported or cleared. Optional File System Access API permission allows local folder snapshots without uploading them; optional local task notifications appear only when the tab is hidden.',
      externalLookupTitle: 'External Metadata Queries (Opt-In):',
      externalLookupText:
        'Triggered only when you manually run an ISBN/title lookup or enrichment. Sends only your search query and standard HTTP request headers (IP address) to Open Library (Internet Archive), Google Books API, Apple Books (iTunes Search API), Wikidata (SPARQL / Wikimedia Commons), Internet Archive Advanced Search, Crossref API, and es.wikipedia.org / en.wikipedia.org with credentials: "omit" and referrerPolicy: "no-referrer".',
      cameraAccessTitle: 'Camera Access (Opt-In):',
      cameraAccessText:
        'Used exclusively in-browser via native BarcodeDetector or local zxing-wasm to decode ISBN barcodes locally. Video frames are never transmitted or stored.',
    },
    legalTitle: 'Legal Notice, License & Attributions',
    licenseHeading: 'AGPL-3.0 License — Copyright © 2026 Aitor Gallego-Casilda Romero',
    licenseSummary:
      'This project is open-source software licensed under the GNU Affero General Public License v3.0 (AGPL-3.0). See the full license text in the GitHub repository.',
    warrantyNotice:
      'The software is provided "as is", without warranty of any kind. Remember to export periodic backups (JSON, CSV, .ZIP, or PBKDF2 + AES-GCM-256 encrypted .enc.json) from Settings.',
    attributionsHeading: 'Third-Party APIs & Open-Source Stack',
    attributionsText:
      'Optional metadata provided by Open Library (Internet Archive), Google Books API, Apple Books (iTunes Search API), Wikidata (SPARQL / Wikimedia Commons), Internet Archive Advanced Search, and Crossref API. Built with Angular, Tailwind CSS v4, Zod, foliate-js, barcode-detector (zxing-wasm), pdfjs-dist (Mozilla PDF.js), and sql.js (SQLite WASM).',
    trademarkDisclaimer:
      'Goodreads, The StoryGraph, and Calibre are trademarks of their respective owners. Pawlum is an independent open-source project with no affiliation or endorsement.',
    ossTitle: 'Open Source & Community',
    ossSubtitle: 'Repository governance documents, security policy, and direct channels.',
    ossLicenseLabel: 'License (AGPL-3.0)',
    ossContributingLabel: 'Contributing Guide',
    ossCodeOfConductLabel: 'Code of Conduct',
    ossSecurityLabel: 'Security Policy',
    ossReleasesLabel: 'Releases & Changelog',
    footerTagline: 'Built with care. Yours forever.',
    installTitle: 'Install application',
    installDescription:
      'Add Pawlum to your desktop or home screen to launch it as a standalone app.',
    installAction: 'Install Pawlum',
    installingAction: 'Installing...',
  },
};
