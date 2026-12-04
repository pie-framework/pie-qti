/**
 * Image dimensions read from file headers, for the formats QTI content carries: PNG, JPEG,
 * GIF, WebP, SVG and BMP.
 *
 * The bytes come from ingested content packages and are attacker-controlled, so every read
 * is bounds-checked and the one loop (JPEG segments) advances at least two bytes per step.
 * Anything else, or a header that does not hold up, is reported as unmeasurable rather than
 * guessed at.
 */

export type MeasuredImageType = 'png' | 'jpg' | 'gif' | 'webp' | 'svg' | 'bmp';

export interface MeasuredImage {
	width: number;
	height: number;
	type: MeasuredImageType;
}

/** Thrown when the bytes are not an image this reader measures, or the header is malformed. */
export class UnmeasurableImageError extends Error {}

class Reader {
	constructor(readonly bytes: Uint8Array) {}

	private need(offset: number, length: number): void {
		if (offset < 0 || offset + length > this.bytes.length) {
			throw new UnmeasurableImageError('truncated image header');
		}
	}

	u8(offset: number): number {
		this.need(offset, 1);
		return this.bytes[offset] as number;
	}

	u16be(offset: number): number {
		return (this.u8(offset) << 8) | this.u8(offset + 1);
	}

	u16le(offset: number): number {
		return this.u8(offset) | (this.u8(offset + 1) << 8);
	}

	u24le(offset: number): number {
		return this.u16le(offset) | (this.u8(offset + 2) << 16);
	}

	u32be(offset: number): number {
		return this.u16be(offset) * 0x10000 + this.u16be(offset + 2);
	}

	i32le(offset: number): number {
		return this.u16le(offset) | (this.u16le(offset + 2) << 16);
	}

	ascii(offset: number, length: number): string {
		if (offset + length > this.bytes.length) return '';
		return String.fromCharCode(...this.bytes.subarray(offset, offset + length));
	}
}

function png(r: Reader): MeasuredImage {
	// Apple's CgBI variant puts its own chunk ahead of IHDR.
	const ihdr = r.ascii(12, 4) === 'CgBI' ? 28 : 12;
	if (r.ascii(ihdr, 4) !== 'IHDR') throw new UnmeasurableImageError('PNG without an IHDR chunk');
	return { width: r.u32be(ihdr + 4), height: r.u32be(ihdr + 8), type: 'png' };
}

const JPEG_STANDALONE = new Set([0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7]);
const JPEG_START_OF_FRAME = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

function jpeg(r: Reader): MeasuredImage {
	let offset = 2;
	while (offset < r.bytes.length) {
		if (r.u8(offset) !== 0xff) throw new UnmeasurableImageError('JPEG segment without a marker');
		let marker = r.u8(offset + 1);
		// Fill bytes: any run of 0xFF before the marker code.
		while (marker === 0xff) {
			offset += 1;
			marker = r.u8(offset + 1);
		}
		if (JPEG_START_OF_FRAME.has(marker)) {
			return { width: r.u16be(offset + 7), height: r.u16be(offset + 5), type: 'jpg' };
		}
		if (marker === 0xd9 || marker === 0xda) break;
		if (JPEG_STANDALONE.has(marker)) {
			offset += 2;
			continue;
		}
		const length = r.u16be(offset + 2);
		if (length < 2) throw new UnmeasurableImageError('JPEG segment with an invalid length');
		offset += 2 + length;
	}
	throw new UnmeasurableImageError('JPEG without a frame header');
}

function gif(r: Reader): MeasuredImage {
	return { width: r.u16le(6), height: r.u16le(8), type: 'gif' };
}

function webp(r: Reader): MeasuredImage {
	const chunk = r.ascii(12, 4);
	if (chunk === 'VP8 ') {
		return { width: r.u16le(26) & 0x3fff, height: r.u16le(28) & 0x3fff, type: 'webp' };
	}
	if (chunk === 'VP8L') {
		if (r.u8(20) !== 0x2f) throw new UnmeasurableImageError('WebP lossless without its signature');
		const b1 = r.u8(21);
		const b2 = r.u8(22);
		const b3 = r.u8(23);
		const b4 = r.u8(24);
		return {
			width: 1 + (((b2 & 0x3f) << 8) | b1),
			height: 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6)),
			type: 'webp',
		};
	}
	if (chunk === 'VP8X') {
		return { width: 1 + r.u24le(24), height: 1 + r.u24le(27), type: 'webp' };
	}
	throw new UnmeasurableImageError(`WebP with an unknown first chunk "${chunk}"`);
}

function bmp(r: Reader): MeasuredImage {
	return { width: r.i32le(18), height: Math.abs(r.i32le(22)), type: 'bmp' };
}

/** CSS pixels per unit, as browsers resolve absolute lengths (and the initial font size for em/ex). */
const SVG_UNITS: Record<string, number> = {
	'': 1,
	px: 1,
	in: 96,
	cm: 96 / 2.54,
	mm: 96 / 25.4,
	pt: 96 / 72,
	pc: 16,
	em: 16,
	ex: 8,
};

/** Only the document's start is read: the root `<svg>` tag precedes any content. */
const SVG_SCAN_LENGTH = 64 * 1024;
const SVG_ROOT = /<svg\s(?:[^>"']|"[^"]*"|'[^']*')*>/;

function svgLength(value: string | undefined): number | undefined {
	const match = value?.trim().match(/^([0-9]*\.?[0-9]+(?:e[+-]?\d+)?)([a-z]*)$/i);
	const scale = match ? SVG_UNITS[(match[2] as string).toLowerCase()] : undefined;
	if (!match || scale === undefined) return undefined;
	return Math.round(Number(match[1]) * scale);
}

function svgAttribute(tag: string, name: string): string | undefined {
	const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
	return match ? (match[1] ?? match[2]) : undefined;
}

function svg(text: string): MeasuredImage {
	const root = text.match(SVG_ROOT)?.[0];
	if (!root) throw new UnmeasurableImageError('SVG without a root element');

	const width = svgLength(svgAttribute(root, 'width'));
	const height = svgLength(svgAttribute(root, 'height'));
	if (width !== undefined && height !== undefined) return { width, height, type: 'svg' };

	const viewBox = svgAttribute(root, 'viewBox')
		?.trim()
		.split(/[\s,]+/)
		.map(Number);
	const [, , boxWidth, boxHeight] = viewBox ?? [];
	if (
		viewBox?.length !== 4 ||
		!Number.isFinite(boxWidth) ||
		!Number.isFinite(boxHeight) ||
		!boxWidth ||
		!boxHeight
	) {
		throw new UnmeasurableImageError('SVG without width, height or a usable viewBox');
	}
	const ratio = (boxWidth as number) / (boxHeight as number);
	if (width !== undefined) return { width, height: Math.floor(width / ratio), type: 'svg' };
	if (height !== undefined) return { width: Math.floor(height * ratio), height, type: 'svg' };
	return { width: Math.round(boxWidth as number), height: Math.round(boxHeight as number), type: 'svg' };
}

/** Width, height and format of an image; throws `UnmeasurableImageError` otherwise. */
export function measureImage(bytes: Uint8Array): MeasuredImage {
	const r = new Reader(bytes);
	if (r.ascii(0, 8) === '\x89PNG\r\n\x1a\n') return png(r);
	if (r.u8(0) === 0xff && r.u8(1) === 0xd8) return jpeg(r);
	const head = r.ascii(0, 6);
	if (head === 'GIF87a' || head === 'GIF89a') return gif(r);
	if (r.ascii(0, 4) === 'RIFF' && r.ascii(8, 4) === 'WEBP') return webp(r);
	if (r.ascii(0, 2) === 'BM') return bmp(r);

	const text = new TextDecoder().decode(bytes.subarray(0, SVG_SCAN_LENGTH));
	if (/<svg[\s>]/.test(text)) return svg(text);
	throw new UnmeasurableImageError('unsupported image format');
}
