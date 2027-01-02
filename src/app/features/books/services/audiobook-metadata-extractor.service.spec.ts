import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUDIOBOOK_MAX_TRACKS } from '@domain/books/schemas/audiobook.schema';
import { BackgroundTaskService } from '@core/services/background-task.service';
import { AudiobookMetadataExtractorService } from './audiobook-metadata-extractor.service';
import { ImageOptimizerService } from './image-optimizer.service';
import {
  AudiobookExtractorError,
  buildAudiobookAttachment,
  cleanTrackTitleFromFileName,
  evaluateQuotaHeadroom,
  formatAudioDuration,
  formatAudioFileSize,
  naturalCompareFileNames,
} from '../utils/audiobook-attach.utils';

function concatBytes(...arrays: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = arrays.reduce((sum, a) => sum + a.byteLength, 0);
  const buffer = new ArrayBuffer(total);
  const out = new Uint8Array(buffer);
  let pos = 0;
  for (const a of arrays) {
    out.set(a, pos);
    pos += a.byteLength;
  }
  return out;
}

function encodeSynchsafe32(value: number): Uint8Array {
  return new Uint8Array([
    (value >> 21) & 0x7f,
    (value >> 14) & 0x7f,
    (value >> 7) & 0x7f,
    value & 0x7f,
  ]);
}

function u32be(value: number): Uint8Array {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setUint32(0, value, false);
  return buf;
}

function ascii(text: string): Uint8Array {
  return new Uint8Array([...text].map((ch) => ch.charCodeAt(0) & 0xff));
}

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function buildId3Frame(id: string, payload: Uint8Array): Uint8Array {
  return concatBytes(ascii(id), u32be(payload.byteLength), new Uint8Array([0, 0]), payload);
}

function buildMp3WithId3(name: string, frames: Uint8Array[]): File {
  const body = concatBytes(...frames);
  const header = concatBytes(
    ascii('ID3'),
    new Uint8Array([3, 0, 0]),
    encodeSynchsafe32(body.byteLength)
  );
  return new File([concatBytes(header, body, new Uint8Array(10))], name, { type: 'audio/mpeg' });
}

function mockAudioDurationByUrl(durations: Map<string, number>): void {
  const urlByBlob = new WeakMap<Blob, string>();
  let seq = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation((obj) => {
    const file = obj as File;
    const url = `blob:test-${++seq}-${file.name ?? 'audio'}`;
    if (obj instanceof Blob) urlByBlob.set(obj, url);
    return url;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

  const origCreateElement = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    if (tag !== 'audio') return origCreateElement(tag);
    const listeners = new Map<string, EventListener>();
    let currentUrl = '';
    const fakeAudio = {
      preload: '',
      get duration() {
        for (const [needle, value] of durations.entries()) {
          if (currentUrl.includes(needle)) return value;
        }
        return 42.5;
      },
      addEventListener: vi.fn((name: string, cb: EventListener) => listeners.set(name, cb)),
      removeEventListener: vi.fn((name: string) => listeners.delete(name)),
      set src(v: string) {
        currentUrl = v;
        if (v) queueMicrotask(() => listeners.get('loadedmetadata')?.(new Event('loadedmetadata')));
      },
      get src() {
        return currentUrl;
      },
    } as unknown as HTMLAudioElement;
    return fakeAudio;
  });
}

describe('AudiobookMetadataExtractorService & audiobook-attach.utils', () => {
  let service: AudiobookMetadataExtractorService;
  let optimizeSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    optimizeSpy = vi.fn().mockResolvedValue('data:image/webp;base64,MOCK');
    TestBed.configureTestingModule({
      providers: [
        AudiobookMetadataExtractorService,
        { provide: ImageOptimizerService, useValue: { optimize: optimizeSpy } },
      ],
    });
    service = TestBed.inject(AudiobookMetadataExtractorService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('natural-sorts filenames numerically', () => {
    const names = ['chapter_10.mp3', 'chapter_2.mp3', 'chapter_01.mp3', 'chapter_1.mp3'];
    expect(names.sort(naturalCompareFileNames)).toEqual([
      'chapter_1.mp3',
      'chapter_01.mp3',
      'chapter_2.mp3',
      'chapter_10.mp3',
    ]);
  });

  it('formats durations, file sizes, and track titles', () => {
    expect(formatAudioDuration(0)).toBe('0:00');
    expect(formatAudioDuration(75)).toBe('1:15');
    expect(formatAudioDuration(3665)).toBe('1:01:05');
    expect(formatAudioFileSize(0)).toBe('0 B');
    expect(formatAudioFileSize(1536)).toBe('1.50 KB');
    expect(formatAudioFileSize(25 * 1024 * 1024)).toBe('25.0 MB');
    expect(cleanTrackTitleFromFileName('01_The_Begin.mp3')).toBe('01 The Begin');
  });

  it('evaluates storage quota headroom accurately', () => {
    expect(evaluateQuotaHeadroom(100, null, null)).toEqual({ status: 'ok', remainingBytes: null });
    expect(evaluateQuotaHeadroom(500, 600, 1000)).toEqual({
      status: 'exceeded',
      remainingBytes: 400,
    });
    expect(evaluateQuotaHeadroom(920, 0, 1000).status).toBe('warning');
    expect(evaluateQuotaHeadroom(100 * 1024 * 1024, 0, 2 * 1024 * 1024 * 1024).status).toBe('ok');
  });

  it('validates empty, unsupported, and oversized track lists', () => {
    expect(() => service.validateFiles([])).toThrowError(AudiobookExtractorError);
    expect(() =>
      service.validateFiles([new File(['x'], 'bad.pdf', { type: 'application/pdf' })])
    ).toThrowError(AudiobookExtractorError);

    const tooMany = Array.from(
      { length: AUDIOBOOK_MAX_TRACKS + 1 },
      (_, i) => new File(['x'], `t${i}.mp3`, { type: 'audio/mpeg' })
    );
    expect(() => service.validateFiles(tooMany)).toThrowError(AudiobookExtractorError);
  });

  it('extracts multi-track MP3 bundle sorted naturally with aggregated chapters', async () => {
    mockAudioDurationByUrl(
      new Map([
        ['ch_01', 60],
        ['ch_02', 120],
        ['ch_10', 90],
      ])
    );

    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    const id3Frames = [
      buildId3Frame('TALB', concatBytes(new Uint8Array([3]), utf8('Foundation'))),
      buildId3Frame('TPE1', concatBytes(new Uint8Array([3]), utf8('Larry McKeever'))),
      buildId3Frame('TPE2', concatBytes(new Uint8Array([3]), utf8('Isaac Asimov'))),
      buildId3Frame('TYER', concatBytes(new Uint8Array([0]), ascii('1951'))),
      buildId3Frame(
        'APIC',
        concatBytes(new Uint8Array([0]), ascii('image/jpeg'), new Uint8Array([0, 3, 0]), jpegBytes)
      ),
    ];

    const files = [
      buildMp3WithId3('ch_10.mp3', id3Frames),
      buildMp3WithId3('ch_01.mp3', id3Frames),
      buildMp3WithId3('ch_02.mp3', id3Frames),
    ];

    const result = await service.extractBundle(files);
    expect(result.tracks.map((t) => t.file.name)).toEqual(['ch_01.mp3', 'ch_02.mp3', 'ch_10.mp3']);
    expect(result.extracted.title).toBe('Foundation');
    expect(result.extracted.author).toBe('Isaac Asimov');
    expect(result.extracted.narrator).toBe('Larry McKeever');
    expect(result.extracted.publicationYear).toBe(1951);
    expect(result.extracted.coverDataUrl).toBe('data:image/webp;base64,MOCK');
    expect(optimizeSpy).toHaveBeenCalledTimes(1);
    expect(result.extracted.durationSeconds).toBe(270);
    expect(result.extracted.hasEmbeddedChapters).toBe(false);
    expect(result.extracted.chapters).toEqual([
      { id: 'ch-1', title: 'ch 01', startSeconds: 0, endSeconds: 60, trackIndex: 0 },
      { id: 'ch-2', title: 'ch 02', startSeconds: 60, endSeconds: 180, trackIndex: 1 },
      { id: 'ch-3', title: 'ch 10', startSeconds: 180, endSeconds: 270, trackIndex: 2 },
    ]);

    const attachment = buildAudiobookAttachment('book-1', result.tracks, {
      narrator: 'Larry McKeever',
      uploadedAt: '2026-01-01T00:00:00.000Z',
    });
    expect(attachment.trackRecords.length).toBe(3);
    expect(attachment.metadata.totalDurationSeconds).toBe(270);
    expect(attachment.metadata.totalSizeBytes).toBe(files.reduce((sum, f) => sum + f.size, 0));
    expect(attachment.summary.chaptersCount).toBe(3);
    expect(attachment.summary.trackCount).toBe(3);
  });

  it('handles OGG, OPUS, FLAC, and WAV duration-only fallback cleanly', async () => {
    mockAudioDurationByUrl(new Map());

    for (const [name, type] of [
      ['sample.ogg', 'audio/ogg'],
      ['sample.opus', 'audio/opus'],
      ['sample.flac', 'audio/flac'],
      ['sample.wav', 'audio/wav'],
    ] as const) {
      const result = await service.extractBundle([new File([new Uint8Array(4)], name, { type })]);
      expect(result.extracted.durationSeconds).toBe(42.5);
      expect(result.extracted.chapters).toHaveLength(1);
      expect(result.extracted.hasEmbeddedChapters).toBe(false);
    }

    const backgroundTasks = TestBed.inject(BackgroundTaskService);
    expect(backgroundTasks.tasks().some((t) => t.category === 'audiobook')).toBe(true);
    expect(
      backgroundTasks.tasks().every((t) => t.category === 'audiobook' && t.status === 'completed')
    ).toBe(true);
  });
});
