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
        'Your library, reading logs, series, and locally attached eBook files (ebookFiles IndexedDB store) live exclusively on your device.',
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
      catalog: 'Catalog & Sagas management with rich editorial metadata',
      sessions:
        'Integrated distraction-free eBook reader (EPUB, MOBI, AZW3, FB2, CBZ), bookmarks, and reading session tracking',
      analytics: 'Bento Analytics Studio and shareable editorial reading cards',
      organization: '5-source metadata lookup and local camera barcode scanner',
      theme: 'Data Health auditor and automatic cover & metadata enrichment',
      persistence:
        'Adaptive cover tinting, light/dark themes, and 4-edge Dock shell backed by IndexedDB',
    },
    privacyTitle: 'Privacy & Device Permissions',
    privacyIntro:
      'Pawlum minimizes data exposure, includes a strict 100% Offline Mode, and only requests permissions when you explicitly trigger optional features:',
    privacyItems: {
      localStorageTitle: 'Local Storage (IndexedDB & LocalStorage):',
      localStorageText:
        'All your books, locally attached binary eBooks (ebookFiles store), reading sessions, goals, and preferences stay on your device with zero-telemetry local execution until you export or clear them in Settings.',
      externalLookupTitle: 'External Metadata Queries (Opt-In):',
      externalLookupText:
        'Triggered only when you manually run an ISBN/title lookup or enrichment. Sends only your search query and standard HTTP request headers (IP address) to Open Library (Internet Archive), Google Books API, Apple Books (iTunes Search API), Wikidata (SPARQL / Wikimedia Commons), Internet Archive Advanced Search, and Crossref API with credentials: "omit" and referrerPolicy: "no-referrer".',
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
      'Optional metadata provided by Open Library (Internet Archive), Google Books API, Apple Books (iTunes Search API), Wikidata (SPARQL / Wikimedia Commons), Internet Archive Advanced Search, and Crossref API. Built with Angular, Tailwind CSS v4, Zod, foliate-js, and barcode-detector (zxing-wasm).',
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
