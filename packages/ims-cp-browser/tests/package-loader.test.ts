import { describe, expect, test } from 'bun:test';
import { strToU8, zipSync } from 'fflate';
import { extractPackage, loadResolvedManifest } from '../src/package-loader.js';

/** A zip of text entries; stored unless `deflate` is set. */
function zip(entries: Record<string, string>, deflate = false): Uint8Array {
	return zipSync(
		Object.fromEntries(Object.entries(entries).map(([name, text]) => [name, strToU8(text)])),
		{ level: deflate ? 6 : 0 },
	);
}

describe('loadResolvedManifest', () => {
	test('rejects unsafe manifest href and file paths', async () => {
		const manifest = await loadResolvedManifest(
			`<manifest identifier="unsafe">
        <resources>
          <resource identifier="item1" type="imsqti_item_xmlv3p0" href="../../../secret.xml">
            <file href="%252e%252e/secret.css"/>
            <file href="items/item.xml"/>
          </resource>
        </resources>
      </manifest>`,
			'imsmanifest.xml'
		);

		const item = manifest.resources.get('item1');
		expect(item?.hrefResolved).toBeUndefined();
		expect(item?.filesResolved).toEqual(['items/item.xml']);
	});

	test('rejects unsafe xml:base before resolving resource files', async () => {
		const manifest = await loadResolvedManifest(
			`<manifest identifier="unsafe-base" xml:base="%252e%252e">
        <resources>
          <resource identifier="item1" type="imsqti_item_xmlv3p0" href="items/item.xml">
            <file href="items/item.xml"/>
          </resource>
        </resources>
      </manifest>`,
			'imsmanifest.xml'
		);

		const item = manifest.resources.get('item1');
		expect(item?.hrefResolved).toBeUndefined();
		expect(item?.filesResolved).toEqual([]);
	});

	test('skips unsafe ZIP entries before storing package files', async () => {
		const data = zip({
			'imsmanifest.xml': '<manifest identifier="safe"><resources/></manifest>',
			'%252e%252e/secret.txt': 'secret',
			'items/item.xml': '<assessmentItem/>',
		});

		const extracted = await extractPackage(data as unknown as File, { maxFiles: 10 });

		expect(extracted.files.has('imsmanifest.xml')).toBe(true);
		expect(extracted.files.has('items/item.xml')).toBe(true);
		expect([...extracted.files.keys()]).not.toContain('%252e%252e/secret.txt');
	});

	test('fails closed when only unsafe manifest entries are present', async () => {
		const data = zip({
			'%252e%252e/imsmanifest.xml': '<manifest identifier="unsafe"><resources/></manifest>',
		});

		await expect(extractPackage(data as unknown as File, { maxFiles: 10 })).rejects.toThrow(
			'No imsmanifest.xml found in package'
		);
	});

	test('rejects ZIP entries that exceed the maximum file size', async () => {
		const data = zip({
			'imsmanifest.xml': '<manifest id="s"/>',
			'items/large.txt': 'x'.repeat(1024),
		});

		await expect(extractPackage(data as unknown as File, { maxFiles: 10, maxFileSize: 128 })).rejects.toThrow(
			'items/large.txt exceeds maximum file size'
		);
	});

	test('rejects compressed input before parsing when its byte size exceeds the limit', async () => {
		const data = zip({
			'imsmanifest.xml': '<manifest identifier="safe"><resources/></manifest>',
		});

		await expect(
			extractPackage(data as unknown as File, { maxCompressedSize: data.byteLength - 1 }),
		).rejects.toThrow('maximum compressed size');
	});

	test('rejects packages whose cumulative uncompressed size exceeds the limit', async () => {
		const data = zip(
			{
				'imsmanifest.xml': '<manifest identifier="safe"><resources/></manifest>',
				'items/one.txt': 'a'.repeat(100),
				'items/two.txt': 'b'.repeat(100),
			},
			true,
		);

		await expect(
			extractPackage(data as unknown as File, { maxTotalUncompressedSize: 150 }),
		).rejects.toThrow('maximum total uncompressed size');
	});

	test('rejects packages that exceed the entry count limit', async () => {
		const data = zip({
			'imsmanifest.xml': '<manifest identifier="safe"><resources/></manifest>',
			'items/item.xml': '<assessmentItem/>',
		});

		await expect(extractPackage(data as unknown as File, { maxEntries: 1 })).rejects.toThrow(
			'maximum entry count',
		);
	});

	test('rejects highly compressed entries that exceed the ratio limit', async () => {
		const data = zip(
			{
				'imsmanifest.xml': '<manifest identifier="safe"><resources/></manifest>',
				'items/repetitive.txt': 'A'.repeat(16 * 1024),
			},
			true,
		);

		await expect(
			extractPackage(data as unknown as File, { maxCompressionRatio: 10 }),
		).rejects.toThrow('maximum compression ratio');
	});
});

describe('shared catalog discovery (G-15)', () => {
	test('surfaces manifest resources of type imsqti_catalog_xmlv3p0', async () => {
		const manifest = await loadResolvedManifest(
			`<manifest identifier="shared">
        <resources>
          <resource identifier="item1" type="imsqti_item_xmlv3p0" href="items/item.xml"/>
          <resource identifier="glossary" type="imsqti_catalog_xmlv3p0" href="catalogs/shared.xml"/>
        </resources>
      </manifest>`,
			'imsmanifest.xml'
		);

		expect(manifest.sharedCatalogs).toHaveLength(1);
		expect(manifest.sharedCatalogs[0].identifier).toBe('glossary');
		expect(manifest.sharedCatalogs[0].hrefResolved).toBe('catalogs/shared.xml');
	});
});
