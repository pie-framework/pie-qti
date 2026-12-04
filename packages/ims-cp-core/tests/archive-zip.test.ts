import { describe, expect, test } from 'bun:test';
import { strToU8, zipSync } from 'fflate';
import { listZipEntries, readZipEntry } from '../src/archive/zip';

/** Offset of the first central-directory header, from the end-of-central-directory record. */
function centralDirectoryOffset(archive: Uint8Array): number {
	const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
	return view.getUint32(archive.byteLength - 22 + 16, true);
}

describe('listZipEntries', () => {
	test('lists entries in central-directory order without inflating them', () => {
		const archive = zipSync({
			'imsmanifest.xml': strToU8('<manifest/>'),
			'items/': new Uint8Array(0),
			'items/a.xml': strToU8('A'.repeat(1000)),
		});

		const entries = listZipEntries(archive);

		expect(entries.map((entry) => [entry.index, entry.name, entry.directory])).toEqual([
			[0, 'imsmanifest.xml', false],
			[1, 'items/', true],
			[2, 'items/a.xml', false],
		]);
		expect(entries[2]?.uncompressedSize).toBe(1000);
		expect(entries[2]?.compressedSize).toBeLessThan(1000);
	});

	test('reads a UTF-8 name the producer did not flag as UTF-8', () => {
		const archive = zipSync({ 'é.xml': strToU8('<x/>') });
		const flagOffset = centralDirectoryOffset(archive) + 8;
		archive[flagOffset + 1] = (archive[flagOffset + 1] as number) & ~0x08;

		expect(listZipEntries(archive)[0]?.name).toBe('é.xml');
	});

	test('throws on bytes that are not a zip archive', () => {
		expect(() => listZipEntries(new Uint8Array(32))).toThrow();
	});
});

describe('readZipEntry', () => {
	test('inflates the selected entry only', () => {
		const archive = zipSync({ 'a.txt': strToU8('first'), 'b.txt': strToU8('second') });
		const entries = listZipEntries(archive);

		expect(new TextDecoder().decode(readZipEntry(archive, entries[1]!))).toBe('second');
	});

	test('never inflates past the advertised uncompressed size', () => {
		const archive = zipSync({ 'bomb.txt': strToU8('A'.repeat(100_000)) });
		const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
		view.setUint32(centralDirectoryOffset(archive) + 24, 10, true);

		const [entry] = listZipEntries(archive);

		expect(entry?.uncompressedSize).toBe(10);
		expect(readZipEntry(archive, entry!).byteLength).toBe(10);
	});
});
