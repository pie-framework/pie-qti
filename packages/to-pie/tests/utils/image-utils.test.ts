import { describe, expect, test } from 'bun:test';
import { getImageDimensionsFromBuffer } from '../../src/utils/image-utils';

/**
 * Crafted buffers that hang image-size's ICNS, JXL and HEIF parsers (GHSA-w3rx-r6r6-pgpr,
 * GHSA-5p2g-fcmc-qvqq). The converter does not measure those formats, so these must return
 * rather than spin. Each test fails by timing out if that regresses.
 */
describe('getImageDimensionsFromBuffer with crafted input', () => {
  test('refuses an ICNS buffer with a zero-length entry, naming why', () => {
    const buf = Buffer.alloc(32);
    buf.write('icns', 0, 'ascii');
    buf.writeUInt32BE(32, 4); // file length
    buf.write('ic07', 8, 'ascii'); // entry type
    buf.writeUInt32BE(0, 12); // entry length of 0 never advances the offset

    const result = getImageDimensionsFromBuffer(buf);

    expect(result.dimensions).toBeNull();
    expect(result.reason).toContain('not an image this converter measures');
  });

  test('refuses a JXL container with a zero-size box, naming why', () => {
    const buf = Buffer.alloc(48);
    buf.writeUInt32BE(12, 0); // signature box size
    buf.write('JXL ', 4, 'ascii');
    buf.writeUInt32BE(0x0d0a870a, 8);
    buf.writeUInt32BE(20, 12); // ftyp box size
    buf.write('ftyp', 16, 'ascii');
    buf.write('jxl ', 20, 'ascii'); // brand
    buf.writeUInt32BE(0, 32); // zero-size jxlp box never advances the offset
    buf.write('jxlp', 36, 'ascii');

    const result = getImageDimensionsFromBuffer(buf);

    expect(result.dimensions).toBeNull();
    expect(result.reason).toContain('not an image this converter measures');
  });

  test('refuses a HEIF buffer with a zero-size box, naming why', () => {
    const buf = Buffer.alloc(40);
    buf.writeUInt32BE(20, 0); // ftyp box size
    buf.write('ftyp', 4, 'ascii');
    buf.write('heic', 8, 'ascii'); // brand
    buf.writeUInt32BE(0, 20); // zero-size meta box
    buf.write('meta', 24, 'ascii');

    const result = getImageDimensionsFromBuffer(buf);

    expect(result.dimensions).toBeNull();
    expect(result.reason).toContain('not an image this converter measures');
  });

  test('still measures a supported format', () => {
    // 1x1 PNG
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
      'base64',
    );

    expect(getImageDimensionsFromBuffer(png)).toEqual({ dimensions: { width: 1, height: 1, type: 'png' } });
  });

  test('refuses a JPEG whose segment length would not advance', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x00, 0x00, 0x00]);

    const result = getImageDimensionsFromBuffer(jpeg);

    expect(result.dimensions).toBeNull();
    expect(result.reason).toContain('invalid length');
  });
});

describe('getImageDimensionsFromBuffer', () => {
  test.each([
    ['GIF', Buffer.from('R0lGODlhAwACAIAAAP///wAAACwAAAAAAwACAAACAoRRADs=', 'base64'), { width: 3, height: 2, type: 'gif' }],
    [
      'SVG with units',
      Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="1in" height="48pt"/>'),
      { width: 96, height: 64, type: 'svg' },
    ],
    [
      'SVG with a viewBox and one length',
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" viewBox="0 0 400 100"></svg>'),
      { width: 200, height: 50, type: 'svg' },
    ],
    [
      'WebP lossless',
      Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvBEAAAAcQ/Y/+ByIA', 'base64'),
      { width: 5, height: 2, type: 'webp' },
    ],
  ])('measures %s', (_, bytes, dimensions) => {
    expect(getImageDimensionsFromBuffer(bytes)).toEqual({ dimensions });
  });
});
