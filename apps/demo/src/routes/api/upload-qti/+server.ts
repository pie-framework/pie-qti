/**
 * API endpoint for uploading QTI ZIP files: extracts the package under the shared
 * archive limits, resolves its manifest, and returns the main QTI resource.
 */

export const prerender = false;

import { MemoryStorageBackend, openPackage } from '@pie-qti/ims-cp-browser';
import { error, isHttpError, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Tighter than the library defaults: the demo only handles small sample packages. */
const UPLOAD_LIMITS = {
	maxCompressedSize: 20 * 1024 * 1024,
	maxTotalUncompressedSize: 50 * 1024 * 1024,
	maxFileSize: 10 * 1024 * 1024,
	maxEntries: 500,
	maxFiles: 500,
	maxCompressionRatio: 100,
};

interface QtiPackageData {
	type: 'assessment' | 'item';
	identifier: string;
	/** Text files only, by package-relative path. */
	files: Record<string, string>;
	mainFile: string;
	resources: { identifier: string; type: string; href?: string }[];
}

export const POST: RequestHandler = async ({ request }) => {
	try {
		const file = (await request.formData()).get('file');
		if (!(file instanceof File)) {
			throw error(400, 'No file provided');
		}
		if (!file.name.endsWith('.zip')) {
			throw error(400, 'File must be a ZIP file');
		}
		if (file.size > UPLOAD_LIMITS.maxCompressedSize) {
			throw error(413, `File exceeds ${UPLOAD_LIMITS.maxCompressedSize} bytes`);
		}

		let pkg: Awaited<ReturnType<typeof openPackage>>;
		try {
			pkg = await openPackage(file, { ...UPLOAD_LIMITS, storage: new MemoryStorageBackend() });
		} catch (err) {
			throw error(400, err instanceof Error ? err.message : 'Not a readable content package');
		}

		const { manifest } = pkg;
		const main = manifest.tests[0] ?? manifest.items[0];
		if (!main?.hrefResolved) {
			throw error(400, 'No QTI resources found in manifest');
		}
		const mainXml = pkg.readText(main.hrefResolved);
		if (mainXml === null) {
			throw error(400, `Main QTI file not found: ${main.hrefResolved}`);
		}

		const files: Record<string, string> = {};
		for (const entry of pkg.files.values()) {
			if (entry.type === 'text') files[entry.path] = entry.content as string;
		}

		const data: QtiPackageData = {
			type: manifest.tests.includes(main) ? 'assessment' : 'item',
			identifier: main.identifier,
			files,
			mainFile: main.hrefResolved,
			resources: [...manifest.resources.values()].map(({ identifier, type, hrefResolved }) => ({
				identifier,
				type,
				href: hrefResolved,
			})),
		};

		return json({ success: true, data, mainXml });
	} catch (err) {
		if (isHttpError(err)) throw err;
		console.error('Error processing QTI ZIP:', err);
		throw error(500, 'Failed to process QTI ZIP file');
	}
};
