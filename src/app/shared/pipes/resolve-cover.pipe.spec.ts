import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { CoverBlobService } from '../../core/services/cover-blob.service';
import { ResolveCoverPipe } from './resolve-cover.pipe';

describe('ResolveCoverPipe', () => {
  it('retains each IDB cover once and releases it on change and destruction', () => {
    const cover = {
      retainCover: vi.fn(),
      releaseCover: vi.fn(),
      getResolvedCover: vi.fn((url?: string) => url ?? ''),
    };
    TestBed.configureTestingModule({
      providers: [ResolveCoverPipe, { provide: CoverBlobService, useValue: cover }],
    });
    const pipe = TestBed.inject(ResolveCoverPipe);
    expect(pipe.transform('idb-cover://one')).toBe('idb-cover://one');
    pipe.transform('idb-cover://one');
    expect(cover.retainCover).toHaveBeenCalledTimes(1);
    pipe.transform('idb-cover://two');
    expect(cover.releaseCover).toHaveBeenCalledWith('one');
    expect(cover.retainCover).toHaveBeenCalledWith('two');
    expect(pipe.transform('https://example.com/cover.jpg')).toBe('https://example.com/cover.jpg');
    expect(cover.releaseCover).toHaveBeenCalledWith('two');
    pipe.transform('idb-cover://three');
    TestBed.resetTestingModule();
    expect(cover.releaseCover).toHaveBeenCalledWith('three');
  });
});
