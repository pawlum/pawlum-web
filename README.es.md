<div align="center">

<img src="public/icons/icon-192x192.png" alt="Logo de Pawlum" width="72" height="72" />

# Pawlum

**Seguimiento de lectura privado y Local-First, lector de eBooks sin distracciones y estudio modular de analítica.**

🌐 [English](README.md) | **Español**

<p>
  <a href="https://pawlum.github.io/pawlum-web/">
    <img src="https://img.shields.io/badge/Demo_en_Vivo-Abrir_Pawlum-2563EB?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Abrir Demo en Vivo" />
  </a>
</p>

<p>
  <a href="https://github.com/pawlum/pawlum-web/actions/workflows/ci.yml">
    <img src="https://github.com/pawlum/pawlum-web/actions/workflows/ci.yml/badge.svg?branch=main" alt="Estado de CI" />
  </a>
  <img src="https://img.shields.io/badge/Angular-22%2B-DD0031?style=flat-square&logo=angular" alt="Angular 22+" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=flat-square&logo=tailwind-css" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript" alt="TypeScript 6.0" />
  <img src="https://img.shields.io/badge/PWA-Local--First_%26_Offline-0F766E?style=flat-square" alt="PWA Local-First y Offline" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/Licencia-AGPL--3.0-16A34A?style=flat-square" alt="Licencia AGPL-3.0" />
  </a>
</p>

</div>

---

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/dashboard-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/screenshots/dashboard-light.png" />
    <img alt="Vista previa del Panel de Pawlum" src="docs/assets/screenshots/dashboard-light.png" width="100%" />
  </picture>
</div>

---

## Características Destacadas

- **Arquitectura modular:** El shell, los servicios de dominio, el catálogo, la analítica, Explorar, el lector, los audiolibros y Ajustes se dividen en módulos especializados. La hoja global reúne estilos separados para la base, los formularios, los modales, las tarjetas y el movimiento.

- **Rendimiento del catálogo en v3.6.0:** Las pruebas en Chromium con CPU ralentizada 4× verifican el motor de desplazamiento de 60 FPS en las vistas de libros y sagas ya cargadas, con un presupuesto medio de 18,5 ms por fotograma. La carga inicial de producción ocupa menos de 850 kB sin comprimir. Las traducciones de cada sección y la búsqueda de ajustes se cargan bajo demanda.

- **100% Local-First y PWA Privada:** Tu biblioteca permanece en tu dispositivo en **IndexedDB v10** (`audiobookFiles`, `audiobookMetadata`, `settingsHandles` para sincronización con carpeta local, `metadataCache` LRU con TTL, `readingAnnotations`, `ebookFiles`, `ebookMetadata`, `bookCovers`) con transacciones ACID, validación `zod`, **Modo 100% sin conexión**, sincronización entre pestañas (`BroadcastChannel`), **Sincronización automática con carpeta local** (`window.showDirectoryPicker()` con estrategias única/fechada/ambas, rotación de instantáneas, restauración directa, aviso específico en móvil y descarga/`Web Share API` `.ZIP` alternativa), **copias `.ZIP` cifradas con OWASP `PBKDF2` + `AES-GCM-256`** e integridad SHA-256 (con empaquetado binario opcional `includeAudiobooks: false`), **migración CSV en 1 clic** desde **Goodreads**, **The StoryGraph** y **Calibre** (además de exportación CSV compatible con Goodreads), e **importación local de eReaders** desde **KOReader** (`.lua`/`.json`) y **Kobo** (`KoboReader.sqlite` vía Worker WASM `sql.js` bajo demanda + citas `.txt`/`.md`/`.json`) con vista previa y deduplicación; sin servidores ni rastreo.
- **Panel Interactivo, Relecturas, Estanterías y Biblioteca Multi-Formato:** Registra lecturas paralelas con avance rápido en línea, un calendario de **Actividad de los últimos 30 días** (huellas de gato compactas y clicables en `feline` con modal diario compacto), barra de progreso temática en **Leyendo ahora** (orejitas sutiles y ovillo de lana en `feline`), una **Estantería rápida de descubrimiento** en una sola fila sin barra de desplazamiento (estantería cálida de madera en `feline`, alternativa TBR sin conexión y `+ Guardar` en 1 clic), un **Familiar Lector Gato Naranja** opcional, discreto y arrastrable con métricas reales del día y título legible del libro actual (plegable, persistido dentro de los límites de pantalla, configurable en `/settings` y oculto en `/reader/:id`), **historial de relecturas** con paridad en analítica, **estanterías personalizadas**, **seguimiento de préstamos físicos** con devolución en 1 clic, **edición masiva en el catálogo** con transacciones ACID y Deshacer, y un widget Bento de **Recuerdo de Citas y Notas**. Gestiona ediciones **Físico, eBook y Audiolibro** a la vez con 3 vistas de catálogo, sinopsis editorial separada de citas/notas/marcadores unificados (sincronización `?cfi=` con el lector y **Tarjetas PNG de Citas** en 4 estilos × 3 formatos), libros **Descartados / Vetados** aislados con detector de duplicados, filtros avanzados y una galería visual de **Sagas y Series** (modos persistidos `Escaparate | Compacta`, portadas en abanico y estantería física, barra segmentada por volumen con ovillo/huellas/orejitas en `feline`, icono dedicado en el dock móvil, sagas **No continuadas**, Radar de Volúmenes Faltantes, búsqueda de metadatos y `SagaDetailModal` `max-w-5xl` con portadas grandes `aspect-[2/3]` y modo **Organizar** alternable).
- **Lector Integrado de eBooks y PDF Sin Distracciones (`/reader/:id`):** Adjunta archivos sin DRM (`.EPUB`, `.PDF`, `.MOBI`, `.AZW3`, `.KF8`, `.AZW`, `.FB2`, `.CBZ`, `.TXT`, `.MD`, `.HTML`/`.HTM`) localmente con `foliate-js` bajo demanda (adaptadores sanitizados para `.TXT`/`.MD`/`.HTML` y Kindle `.KF8`/`.AZW`) y un **visor nativo de `.PDF` con `pdfjs-dist`** cargado bajo demanda (worker local sin conexión, zoom, índice/TOC, búsqueda y filtros de tema de lectura). Incluye 5 temas de lectura, 4 tipografías, marcadores CFI, búsqueda en el libro, calibración multi-ancla con páginas físicas, atajos de teclado personalizables y registro automático de `ReadingLog`.
- **Conversor de Formatos 100% Local y Centro de Tareas en Segundo Plano:** Convierte archivos sin DRM de forma privada fuera del hilo principal mediante un Web Worker bajo demanda (`TXT`/`MD`/`HTML`/`FB2`/`EPUB`/`MOBI`/`AZW3`/`KF8`/`AZW` ↔ `EPUB`/`HTML`/`MD`/`TXT`/`PDF`/`FB2`/`RTF`/`MOBI` y `CBZ` → `PDF`; `PDF → EPUB` se excluye intencionadamente en la web para evitar maquetaciones defectuosas). Minimiza conversiones activas para seguir navegando y ejecuta **Descargar** o **Reemplazar eBook vinculado** directamente desde el **Centro de Tareas en Segundo Plano** (píldora en la barra superior + respaldo flotante en rutas sin cabecera, popover en escritorio y hoja inferior GPU en móvil), que también supervisa copias `.ZIP`/cifradas, sincronización con carpeta local, enriquecimiento de metadatos/portadas, importaciones de Kobo/KOReader y procesado de audiolibros con progreso en vivo, cancelación, reintento, auto-cierre configurable y **notificaciones del sistema** opcionales cuando la pestaña está en segundo plano.
- **Motor de Audiolibros Local-First y Reproductor en Segundo Plano (`/listen/:id`):** Adjunta audiolibros sin DRM (`MP3`, `M4B`, `M4A`, `OGG`, `OPUS`, `WAV`, `FLAC`) con extracción local de etiquetas ID3v2/MP4 y capítulos, verificación de cuota y reordenación de pistas. Incluye velocidad variable con tono preservado (`0.5×–3.0×`), saltos configurables, rebobinado automático tras pausas largas, **Temporizador de apagado** (`15/30/45/60` min, personalizado, fin de capítulo y atenuación de 10 s), marcadores de audio con notas, controles de pantalla de bloqueo / auriculares mediante **`Media Session API`**, mini-reproductor persistente `@defer`, vista inmersiva `100dvh` `/listen/:id` (con ovillo de lana SVG en `feline`), registro automático de sesiones en `ReadingLog` (contando para la racha con duración + tramo decimal `%` en Actividad) y **sincronización híbrida bidireccional Lectura ↔ Audiolibro** con aviso no destructivo, deshacer en 1 clic y alineación con páginas físicas sin sobrescribir `totalPages` ni inflar las estadísticas de páginas leídas.
- **Estudio de Analítica Modular (`/stats`):** 17 widgets Bento personalizables con **5 presets curados** (`Editorial`, `Minimalista`, `Hábitos y ritmo`, `Colección y sagas`, `Análisis profundo`) impulsados por Angular Signals y SVG/CSS nativo, con **mapa de actividad de 365 días** (huellas de gato SVG en `feline` y detalle diario compacto), analítica de **Propiedad y Gasto en Libros** (agrupada estrictamente por divisa con gasto del período, histórico y coste medio por libro/página), **Test de Velocidad de Lectura (PPM)** con previsiones ETA, **Historial Completo de Sesiones** (con libros clicables desde el Panel y `/stats`), **Tarjetas de Lectura PNG** con Web Share API y **Estudio para Compartir Libros y Sagas** (resúmenes sin spoilers, fichas `.json` portables y aviso legal para eBooks).
- **Centro de Descubrimiento (`/explore`):** Busca libros, autores y **sagas** sin salir de Pawlum, explora **Novedades**, **Sagas recomendadas** (sagas de tus autores + mapa bilingüe curado por género raíz, respaldo de portada del Volumen 1 desde la biblioteca local y caché remota, con el **Motor de Metadatos de Sagas v2** vía Wikidata `EntitySearch` y ordinales bidireccionales `P527`/`^P179`) y **Tendencias Top 10 → Top 50** localizadas (**Apple Books + Open Library + Google Books** con filtrado estricto de idioma, limpieza instantánea y `AbortController`), importa sagas completas en **1 clic** mediante el modal `@defer` de **Vista previa e importación masiva**, fila expandible **«Tus autores»** con contador de libros y avatares cacheados proactivamente, abre **Perfiles de Autor** enriquecidos desde `/explore`, `/books` y `/series` (ediciones priorizadas por idioma + **Sagas del autor**), inspecciona vistas previas con **añadido rápido en 1 clic**, y recibe recomendaciones locales **«Para ti»** (intercaladas multi-autor) y **«Descubre algo nuevo»** (géneros raíz aún no explorados) impulsadas por la **Taxonomía Inteligente de Géneros**.
- **Escáner ISBN Nativo y 5 Fuentes de Metadatos:** Escanea códigos con `BarcodeDetector` o `ZXing-WASM` local, combinado con una cascada progresiva de 5 proveedores (**Open Library**, **Google Books**, **Wikidata**, **Apple Books ES**, **Internet Archive / Crossref**) y compresión local de portadas en Canvas.
- **Motor Multi-Tema, Pure AMOLED, Hojas/Cajones Unificados y Tipografía Offline:** Motor CSS de 3 ejes (packs `feline` por defecto, `editorial` y `minimal` × `claro` / `oscuro` / **Pure AMOLED** / `sistema` × 5 paletas de acento WCAG AA) sin FOUC, 5 tipografías latinas `.woff2` locales (sin peticiones externas), logotipo oficial **Gato leyendo un libro** de Pawlum a todo color en todos los temas, **Familiar Lector Gato Naranja** universal, shell de escritorio acoplable en 4 bordes, dock móvil flotante (`< 768px`), **barra superior contextual** (`Ctrl+K`, llama progresiva interactiva con **Modal de Racha**, `+ Añadir libro`), **hojas inferiores y cajones laterales GPU unificados** (los modales grandes de detalle y edición se abren como cajones laterales de altura completa en escritorio, en el lado opuesto al dock lateral por defecto y configurables como `auto` / `derecha` / `izquierda` en `/settings`, mientras que los modales pequeños y medianos usan hojas inferiores), **Ancho del contenido** configurable (`estándar` / `amplio` / `fluido`), tintado adaptativo de portadas $O(1)$ (`--book-tint`), soporte estricto de movimiento reducido e intercambio en vivo **`es` / `en`**.

---

## Galería Visual

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/screenshots/catalog-desktop.png" alt="Vista de Catálogo de Pawlum" width="100%" />
      <br />
      <sub><strong>Catálogo Versátil</strong> — 3 modos de vista, renderizado progresivo y filtros avanzados</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/screenshots/analytics-desktop.png" alt="Estudio de Analítica de Pawlum" width="100%" />
      <br />
      <sub><strong>Estudio de Analítica</strong> — 17 widgets Bento personalizables y mapa de 365 días</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/screenshots/reader-desktop.png" alt="Lector Integrado de Pawlum" width="100%" />
      <br />
      <sub><strong>Lector Sin Distracciones</strong> — Lector local EPUB/PDF/CBZ/MOBI/TXT/MD con registro automático</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/screenshots/mobile-showcase.png" alt="Experiencia Móvil de Pawlum" width="100%" />
      <br />
      <sub><strong>Paridad Mobile-First</strong> — Dock flotante en 2 bordes, cero desbordamiento hasta 320px</sub>
    </td>
  </tr>
</table>

---

El panel de detalle de sagas utiliza secciones independientes para la presentación, la organización de volúmenes y la edición de metadatos.

## Inicio Rápido

```bash
git clone https://github.com/pawlum/pawlum-web.git
cd pawlum-web && git checkout develop
npm install
npm run dev
```

<details>
<summary><strong>Stack Tecnológico y Arquitectura</strong></summary>

Los cajones y formularios de libros, metadatos, escáner y analizadores se organizan en módulos específicos con interfaces públicas estables.

- **Framework:** Angular 22+ (Standalone Components, Signals, `@if`/`@for`, `OnPush`, `@defer`, Lazy Routes)
- **Estilos:** Tailwind CSS v4 (`@tailwindcss/postcss`) y tokens semánticos `@theme`
- **Validación y Seguridad:** `zod` (`jitless` compatible con CSP), Política de Seguridad de Contenidos estricta, sanitizador XHTML/HTML para eBooks (`script-src 'none'`), Web Crypto (`PBKDF2` + `AES-GCM-256`)
- **Almacenamiento Local y Web Workers:** IndexedDB v10 (`audiobookFiles`, `audiobookMetadata`, `settingsHandles`, `metadataCache`, `readingAnnotations`, `ebookFiles`, `ebookMetadata`, caché LRU `ObjectURL` para `bookCovers`) + Web Workers dedicados para `.ZIP`/CSV/cifrado, importación SQLite y conversión local de formatos
- **Motores de eBook, PDF y Códigos:** `foliate-js`, `pdfjs-dist` (worker local sin conexión) y `ZXing-WASM` local (`barcode-detector`) cargados bajo demanda
- **Iconos y Calidad:** Registro SVG puro de Lucide (`src/app/core/icons/`), Vitest 5, Playwright E2E, ESLint + `angular-eslint`, Prettier

</details>

<details>
<summary><strong>Comandos de Calidad y Verificación</strong></summary>

| Comando                      | Descripción                                                                               |
| :--------------------------- | :---------------------------------------------------------------------------------------- |
| `npm run verify:quiet`       | Puerta optimizada en tokens (auto-fix formato/lint + salida compacta de validación/build) |
| `npm run verify`             | Puerta de calidad completa (`check` + `lint` + `format` + `test` + `build`)               |
| `npm run verify:fast`        | Validación rápida (`check` + `lint` + `format` + `test`)                                  |
| `npm run test:file -- <f>`   | Ejecutar Vitest sobre un único archivo spec sin ruido de progreso                         |
| `npm run check`              | Comprobación estricta de tipos TypeScript (`app` y `spec`)                                |
| `npm run lint`               | ESLint + `angular-eslint` + reglas de accesibilidad en plantillas                         |
| `npm run format`             | Verificación de Prettier y ordenamiento de clases Tailwind v4                             |
| `npm test`                   | Ejecutar suite unitaria y de componentes con Vitest                                       |
| `npm run test:e2e`           | Ejecutar pruebas End-to-End en navegador con Playwright                                   |
| `npm run screenshots:readme` | Generador Playwright bajo demanda para las capturas en `docs/assets/screenshots/`         |
| `npm run build`              | Compilación de producción en `dist/pawlum/browser`                                        |

</details>

<details>
<summary><strong>Flujo de Ramas y Documentación Técnica</strong></summary>

- **`main`:** Rama de producción desplegada automáticamente en GitHub Pages mediante Pull Requests verificados desde `develop`.
- **`develop`:** Rama principal de integración para el desarrollo diario (`feat/*`, `fix/*`, `refactor/*`, `docs/*`).
- **Documentación Técnica (en inglés):** [`AGENTS.md`](AGENTS.md), [`CONTEXT.md`](CONTEXT.md), [`docs/TASKS.md`](docs/TASKS.md), [`docs/ROADMAP.md`](docs/ROADMAP.md) y [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md).

</details>

---

## Contribuciones, Comunidad y Licencia

¡Las contribuciones, reportes de errores e ideas son bienvenidos! Consulta la [Guía de Contribución](CONTRIBUTING.md) y el [Código de Conducta](CODE_OF_CONDUCT.md) antes de abrir un Pull Request, o revisa la [Política de Seguridad](SECURITY.md) para reportar vulnerabilidades.

¿Tienes sugerencias o comentarios? Abre un [Issue en GitHub](https://github.com/pawlum/pawlum-web/issues/new/choose) o únete a [GitHub Discussions](https://github.com/pawlum/pawlum-web/discussions).

Distribuido bajo la licencia [AGPL-3.0](LICENSE).
