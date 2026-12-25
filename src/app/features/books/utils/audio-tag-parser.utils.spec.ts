import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  AudioFormatError,
  detectAudioFormat,
  extractId3v2Buffer,
  extractMp4MoovBuffer,
  extractQuickTimeChaptersFromBlob,
  parseId3v2Tags,
  parseMp4AudioTags,
  probeAudioDuration,
} from './audio-tag-parser.utils';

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

function u64be(value: number): Uint8Array {
  const hi = Math.floor(value / 0x100000000);
  const lo = value >>> 0;
  return concatBytes(u32be(hi), u32be(lo));
}

function u16be(value: number): Uint8Array {
  return new Uint8Array([(value >> 8) & 0xff, value & 0xff]);
}

function ascii(text: string): Uint8Array {
  return new Uint8Array([...text].map((ch) => ch.charCodeAt(0) & 0xff));
}

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function buildId3Frame(id: string, payload: Uint8Array, version: 3 | 4 = 3): Uint8Array {
  const size = version === 4 ? encodeSynchsafe32(payload.byteLength) : u32be(payload.byteLength);
  return concatBytes(ascii(id), size, new Uint8Array([0, 0]), payload);
}

function buildId3Tag(frames: Uint8Array[], version: 3 | 4 = 3): ArrayBuffer {
  const body = concatBytes(...frames);
  const header = concatBytes(
    ascii('ID3'),
    new Uint8Array([version, 0, 0]),
    encodeSynchsafe32(body.byteLength)
  );
  return concatBytes(header, body).buffer;
}

function mp4Box(type: string, payload: Uint8Array): Uint8Array {
  return concatBytes(u32be(8 + payload.byteLength), ascii(type), payload);
}

function mp4IlstText(type: string, text: string): Uint8Array {
  const dataPayload = concatBytes(u32be(1), u32be(0), utf8(text));
  return mp4Box(type, mp4Box('data', dataPayload));
}

describe('audio-tag-parser.utils', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('detectAudioFormat', () => {
    it('detects all supported audiobook extensions and MIME types', () => {
      expect(detectAudioFormat('book.mp3')).toBe('mp3');
      expect(detectAudioFormat('book.M4B')).toBe('m4b');
      expect(detectAudioFormat('book.m4a')).toBe('m4a');
      expect(detectAudioFormat('book.ogg')).toBe('ogg');
      expect(detectAudioFormat('book.oga')).toBe('ogg');
      expect(detectAudioFormat('book.opus')).toBe('opus');
      expect(detectAudioFormat('book.wav')).toBe('wav');
      expect(detectAudioFormat('book.flac')).toBe('flac');
      expect(detectAudioFormat({ name: 'track', type: 'audio/mpeg' })).toBe('mp3');
      expect(detectAudioFormat({ name: 'track', type: 'audio/flac' })).toBe('flac');
      expect(detectAudioFormat({ name: 'track', type: 'audio/x-m4b' })).toBe('m4b');
    });

    it('throws AudioFormatError for unsupported formats', () => {
      expect(() => detectAudioFormat('document.pdf')).toThrowError(AudioFormatError);
      expect(() => detectAudioFormat({ name: 'notes.txt', type: 'text/plain' })).toThrowError(
        AudioFormatError
      );
    });
  });

  describe('ID3v2 parsing', () => {
    it('parses ID3v2.3 text frames, APIC cover, and CHAP chapters', () => {
      const chapSub = buildId3Frame('TIT2', concatBytes(new Uint8Array([3]), utf8('Prologue')), 3);
      const chap2Sub = buildId3Frame(
        'TIT2',
        concatBytes(new Uint8Array([3]), utf8('Chapter 1')),
        3
      );
      const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

      const buffer = buildId3Tag(
        [
          buildId3Frame('TIT2', concatBytes(new Uint8Array([3]), utf8('Dune'))),
          buildId3Frame('TPE1', concatBytes(new Uint8Array([3]), utf8('Scott Brick'))),
          buildId3Frame('TPE2', concatBytes(new Uint8Array([3]), utf8('Frank Herbert'))),
          buildId3Frame('TALB', concatBytes(new Uint8Array([3]), utf8('Dune Unabridged'))),
          buildId3Frame('TYER', concatBytes(new Uint8Array([0]), ascii('1965'))),
          buildId3Frame(
            'APIC',
            concatBytes(
              new Uint8Array([0]),
              ascii('image/jpeg'),
              new Uint8Array([0, 3, 0]),
              jpegBytes
            )
          ),
          // Intentionally out of order to verify sorting
          buildId3Frame(
            'CHAP',
            concatBytes(
              ascii('ch2'),
              new Uint8Array([0]),
              u32be(12000),
              u32be(25000),
              u32be(0xffffffff),
              u32be(0xffffffff),
              chap2Sub
            )
          ),
          buildId3Frame(
            'CHAP',
            concatBytes(
              ascii('ch1'),
              new Uint8Array([0]),
              u32be(0),
              u32be(12000),
              u32be(0xffffffff),
              u32be(0xffffffff),
              chapSub
            )
          ),
        ],
        3
      );

      const parsed = parseId3v2Tags(buffer);
      expect(parsed.title).toBe('Dune');
      expect(parsed.artist).toBe('Scott Brick');
      expect(parsed.albumArtist).toBe('Frank Herbert');
      expect(parsed.album).toBe('Dune Unabridged');
      expect(parsed.publicationYear).toBe(1965);
      expect(parsed.coverBlob?.type).toBe('image/jpeg');
      expect(parsed.coverBlob?.size).toBe(jpegBytes.byteLength);
      expect(parsed.chapters).toEqual([
        { title: 'Prologue', startSeconds: 0, endSeconds: 12 },
        { title: 'Chapter 1', startSeconds: 12, endSeconds: 25 },
      ]);
    });

    it('parses ID3v2.4 synchsafe frames and UTF-16LE text', () => {
      const text = 'Solaris';
      const utf16le = new Uint8Array(2 + text.length * 2);
      utf16le[0] = 0xff;
      utf16le[1] = 0xfe;
      for (let i = 0; i < text.length; i++) {
        utf16le[2 + i * 2] = text.charCodeAt(i);
        utf16le[3 + i * 2] = 0;
      }

      const buffer = buildId3Tag(
        [
          buildId3Frame('TIT2', concatBytes(new Uint8Array([1]), utf16le), 4),
          buildId3Frame('TDRC', concatBytes(new Uint8Array([3]), utf8('1961-05-01')), 4),
        ],
        4
      );

      const parsed = parseId3v2Tags(buffer);
      expect(parsed.title).toBe('Solaris');
      expect(parsed.publicationYear).toBe(1961);
    });

    it('extracts only the ID3v2 slice and handles malformed input safely', async () => {
      const tag = new Uint8Array(
        buildId3Tag([buildId3Frame('TIT2', concatBytes(new Uint8Array([3]), utf8('Test')))])
      );
      const audioPayload = new Uint8Array(500).fill(0xaa);
      const file = new Blob([concatBytes(tag, audioPayload)], { type: 'audio/mpeg' });

      const sliced = await extractId3v2Buffer(file);
      expect(sliced).not.toBeNull();
      expect(sliced!.byteLength).toBe(tag.byteLength);
      expect(parseId3v2Tags(new ArrayBuffer(4)).chapters).toEqual([]);
    });
  });

  describe('MP4 / M4B / M4A parsing', () => {
    it('parses ilst metadata, covr artwork, and Nero chpl chapters', async () => {
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const ilst = mp4Box(
        'ilst',
        concatBytes(
          mp4IlstText('\u00a9nam', 'The Hobbit'),
          mp4IlstText('\u00a9ART', 'Rob Inglis'),
          mp4IlstText('aART', 'J. R. R. Tolkien'),
          mp4IlstText('\u00a9alb', 'The Hobbit Audiobook'),
          mp4IlstText('\u00a9day', '1937-09-21'),
          mp4Box('covr', mp4Box('data', concatBytes(u32be(14), u32be(0), pngBytes)))
        )
      );
      const meta = mp4Box('meta', concatBytes(u32be(0), ilst));
      const ch1 = concatBytes(u64be(0), new Uint8Array([7]), utf8('Opening'));
      const ch2 = concatBytes(u64be(150_000_000), new Uint8Array([6]), utf8('Riddle'));
      const chpl = mp4Box(
        'chpl',
        concatBytes(new Uint8Array([1, 0, 0, 0, 0, 0, 0, 0, 2]), ch1, ch2)
      );
      const udta = mp4Box('udta', concatBytes(meta, chpl));
      const moov = mp4Box('moov', udta);
      const ftyp = mp4Box('ftyp', concatBytes(ascii('M4B '), u32be(0)));
      const file = new Blob([concatBytes(ftyp, moov, mp4Box('mdat', new Uint8Array(64)))], {
        type: 'audio/mp4',
      });

      const moovBuf = await extractMp4MoovBuffer(file);
      expect(moovBuf).not.toBeNull();
      const parsed = parseMp4AudioTags(moovBuf!);
      expect(parsed.title).toBe('The Hobbit');
      expect(parsed.artist).toBe('Rob Inglis');
      expect(parsed.albumArtist).toBe('J. R. R. Tolkien');
      expect(parsed.album).toBe('The Hobbit Audiobook');
      expect(parsed.publicationYear).toBe(1937);
      expect(parsed.coverBlob?.type).toBe('image/png');
      expect(parsed.chapters).toEqual([
        { title: 'Opening', startSeconds: 0, endSeconds: 15 },
        { title: 'Riddle', startSeconds: 15 },
      ]);
    });

    it('extracts QuickTime text chapter tracks referenced by tref -> chap', async () => {
      const sample1 = concatBytes(u16be(5), utf8('Intro'));
      const sample2 = concatBytes(u16be(6), utf8('Part 2'));
      const ftyp = mp4Box('ftyp', concatBytes(ascii('M4B '), u32be(0)));

      // Audio track (id=1) referencing chapter text track (id=2)
      const audioTkhd = mp4Box(
        'tkhd',
        concatBytes(new Uint8Array([0, 0, 0, 0]), u32be(0), u32be(0), u32be(1))
      );
      const audioTref = mp4Box('tref', mp4Box('chap', u32be(2)));
      const audioTrak = mp4Box('trak', concatBytes(audioTkhd, audioTref));

      // Pre-compute mdat offset later after building placeholder moov
      const buildMoov = (offset1: number, offset2: number) => {
        const textTkhd = mp4Box(
          'tkhd',
          concatBytes(new Uint8Array([0, 0, 0, 0]), u32be(0), u32be(0), u32be(2))
        );
        const hdlr = mp4Box('hdlr', concatBytes(u32be(0), u32be(0), ascii('text')));
        const mdhd = mp4Box(
          'mdhd',
          concatBytes(new Uint8Array([0, 0, 0, 0]), u32be(0), u32be(0), u32be(1000))
        );
        const stts = mp4Box(
          'stts',
          concatBytes(u32be(0), u32be(2), u32be(1), u32be(5000), u32be(1), u32be(7000))
        );
        const stsz = mp4Box(
          'stsz',
          concatBytes(
            u32be(0),
            u32be(0),
            u32be(2),
            u32be(sample1.byteLength),
            u32be(sample2.byteLength)
          )
        );
        const stco = mp4Box(
          'stco',
          concatBytes(u32be(0), u32be(2), u32be(offset1), u32be(offset2))
        );
        const stbl = mp4Box('stbl', concatBytes(stts, stsz, stco));
        const minf = mp4Box('minf', stbl);
        const mdia = mp4Box('mdia', concatBytes(mdhd, hdlr, minf));
        const textTrak = mp4Box('trak', concatBytes(textTkhd, mdia));
        return mp4Box('moov', concatBytes(audioTrak, textTrak));
      };

      const placeholderMoov = buildMoov(0, 0);
      const mdatDataStart = ftyp.byteLength + placeholderMoov.byteLength + 8;
      const moov = buildMoov(mdatDataStart, mdatDataStart + sample1.byteLength);
      const mdat = mp4Box('mdat', concatBytes(sample1, sample2));
      const file = new Blob([concatBytes(ftyp, moov, mdat)], { type: 'audio/mp4' });

      const moovBuf = await extractMp4MoovBuffer(file);
      expect(moovBuf).not.toBeNull();
      const chapters = await extractQuickTimeChaptersFromBlob(file, moovBuf!);
      expect(chapters).toEqual([
        { title: 'Intro', startSeconds: 0, endSeconds: 5 },
        { title: 'Part 2', startSeconds: 5, endSeconds: 12 },
      ]);
    });
  });

  describe('probeAudioDuration', () => {
    it('resolves duration on loadedmetadata and revokes object URL', async () => {
      const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-audio');
      const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

      const listeners = new Map<string, EventListener>();
      const fakeAudio = {
        preload: '',
        duration: 185.456,
        addEventListener: vi.fn((name: string, cb: EventListener) => listeners.set(name, cb)),
        removeEventListener: vi.fn((name: string) => listeners.delete(name)),
        set src(_v: string) {
          queueMicrotask(() => listeners.get('loadedmetadata')?.(new Event('loadedmetadata')));
        },
        get src() {
          return '';
        },
      } as unknown as HTMLAudioElement;

      const origCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
        if (tag === 'audio') return fakeAudio;
        return origCreateElement(tag);
      });

      const duration = await probeAudioDuration(
        new Blob([new Uint8Array(8)], { type: 'audio/ogg' })
      );
      expect(duration).toBe(185.46);
      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(revokeSpy).toHaveBeenCalledWith('blob:mock-audio');
    });

    it('returns 0 and revokes object URL on error', async () => {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:bad-audio');
      const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

      const listeners = new Map<string, EventListener>();
      const fakeAudio = {
        preload: '',
        duration: Number.NaN,
        addEventListener: vi.fn((name: string, cb: EventListener) => listeners.set(name, cb)),
        removeEventListener: vi.fn((name: string) => listeners.delete(name)),
        set src(_v: string) {
          queueMicrotask(() => listeners.get('error')?.(new Event('error')));
        },
        get src() {
          return '';
        },
      } as unknown as HTMLAudioElement;

      const origCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
        if (tag === 'audio') return fakeAudio;
        return origCreateElement(tag);
      });

      const duration = await probeAudioDuration(
        new Blob([new Uint8Array(8)], { type: 'audio/wav' })
      );
      expect(duration).toBe(0);
      expect(revokeSpy).toHaveBeenCalledWith('blob:bad-audio');
    });
  });
});
