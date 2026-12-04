/**
 * ZIP reading for content packages, shared by the browser and Node loaders.
 *
 * Entries are listed from the central directory without inflating anything, so callers
 * apply the archive limits before any decompression, then inflate one entry at a time.
 * An entry never inflates past its advertised uncompressed size, so the advertised total
 * bounds memory even when a header lies.
 */

import { unzipSync } from 'fflate';

export interface ZipEntryInfo {
	/** Position in the central directory; identifies the entry to `readZipEntry`. */
	index: number;
	/** Entry path as stored, decoded as UTF-8 (see `decodeEntryName`). */
	name: string;
	/** True for a directory entry (path ends in `/` or `\`). */
	directory: boolean;
	compressedSize: number;
	uncompressedSize: number;
}

/**
 * fflate decodes a name as Latin-1 unless the entry sets the UTF-8 flag (APPNOTE bit 11).
 * Many producers, macOS Archive Utility among them, write UTF-8 names without the flag, so
 * a name that is valid UTF-8 when read back as bytes is taken as UTF-8.
 */
function decodeEntryName(name: string): string {
	const codes = Array.from(name, (char) => char.charCodeAt(0));
	// Only a Latin-1 decode (every code below 0x100) with some high byte can be misread UTF-8.
	if (!codes.some((code) => code >= 0x80) || codes.some((code) => code > 0xff)) return name;
	const bytes = Uint8Array.from(codes);
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return name;
	}
}

/** Every entry in central-directory order. Throws on an archive that cannot be read. */
export function listZipEntries(archive: Uint8Array): ZipEntryInfo[] {
	const entries: ZipEntryInfo[] = [];
	unzipSync(archive, {
		filter: (file) => {
			entries.push({
				index: entries.length,
				name: decodeEntryName(file.name),
				directory: /[/\\]$/.test(file.name),
				compressedSize: file.size,
				uncompressedSize: file.originalSize,
			});
			return false;
		},
	});
	return entries;
}

/** Inflates one entry listed by `listZipEntries`. */
export function readZipEntry(archive: Uint8Array, entry: ZipEntryInfo): Uint8Array {
	let index = -1;
	let selected: string | undefined;
	const files = unzipSync(archive, {
		filter: (file) => {
			index += 1;
			if (index !== entry.index) return false;
			selected = file.name;
			return true;
		},
	});
	const data = selected === undefined ? undefined : files[selected];
	if (!data) throw new Error(`Zip entry not found: ${entry.name}`);
	return data;
}
