/**
 * Browser-based ZIP package extraction and manifest resolution
 */

import { parseManifest } from '@pie-qti/ims-cp-core/manifest-parser';
import type { ParsedManifest } from '@pie-qti/ims-cp-core/manifest-parser';
import { DEFAULT_ARCHIVE_EXTRACTION_LIMITS, exceedsCompressionRatio, resolveArchiveLimit, resolveCheckedPackagePath } from '@pie-qti/ims-cp-core';
import { listZipEntries, readZipEntry } from '@pie-qti/ims-cp-core/archive-zip';
import { toPosixPath, dirname } from './path-utils.js';
import type { VirtualFile, ExtractOptions } from './types.js';

/**
 * Check if a file path indicates a text file (should be stored as string)
 */
function isTextFile(path: string): boolean {
	const ext = path.split('.').pop()?.toLowerCase();
	return ['xml', 'html', 'htm', 'txt', 'json', 'css', 'js', 'svg', 'md'].includes(ext || '');
}

/**
 * Extract all files from a ZIP package
 */
export async function extractPackage(
	file: File,
	options: ExtractOptions = {},
): Promise<{ files: Map<string, VirtualFile>; manifestXml: string; manifestPath: string }> {
	const maxFileSize = resolveArchiveLimit(options.maxFileSize, 50 * 1024 * 1024, 'maxFileSize');
	const maxCompressedSize = resolveArchiveLimit(
		options.maxCompressedSize,
		DEFAULT_ARCHIVE_EXTRACTION_LIMITS.maxCompressedSize,
		'maxCompressedSize',
	);
	const maxTotalUncompressedSize = resolveArchiveLimit(
		options.maxTotalUncompressedSize,
		DEFAULT_ARCHIVE_EXTRACTION_LIMITS.maxTotalUncompressedSize,
		'maxTotalUncompressedSize',
	);
	const maxEntries = resolveArchiveLimit(
		options.maxEntries,
		DEFAULT_ARCHIVE_EXTRACTION_LIMITS.maxEntries,
		'maxEntries',
		true,
	);
	const maxFiles = resolveArchiveLimit(options.maxFiles, 1000, 'maxFiles', true);
	const maxCompressionRatio = resolveArchiveLimit(
		options.maxCompressionRatio,
		DEFAULT_ARCHIVE_EXTRACTION_LIMITS.maxCompressionRatio,
		'maxCompressionRatio',
	);
	const compressedInputSize = getInputSize(file);
	if (compressedInputSize !== null && compressedInputSize > maxCompressedSize) {
		throw new Error(`Package exceeds maximum compressed size (${maxCompressedSize} bytes)`);
	}

	const archive = await readInputBytes(file);
	const entries = listZipEntries(archive);
	const files = new Map<string, VirtualFile>();

	let fileCount = 0;
	let advertisedTotalSize = 0;
	let actualTotalSize = 0;

	// Reject from central-directory metadata before inflating any entry. Actual
	// output is checked again below because metadata must not be trusted alone.
	if (entries.length > maxEntries) {
		throw new Error(`Package exceeds maximum entry count (${maxEntries})`);
	}
	for (const entry of entries) {
		if (entry.directory) continue;
		const name = toPosixPath(entry.name);
		if (
			!Number.isSafeInteger(entry.uncompressedSize) ||
			entry.uncompressedSize < 0 ||
			!Number.isSafeInteger(entry.compressedSize) ||
			entry.compressedSize < 0
		) {
			throw new Error(`Zip entry has invalid size metadata: ${name}`);
		}
		if (entry.uncompressedSize > maxFileSize) {
			throw new Error(`File ${name} exceeds maximum file size (${maxFileSize} bytes)`);
		}
		advertisedTotalSize += entry.uncompressedSize;
		if (advertisedTotalSize > maxTotalUncompressedSize) {
			throw new Error(
				`Package exceeds maximum total uncompressed size (${maxTotalUncompressedSize} bytes)`,
			);
		}
		if (exceedsCompressionRatio(entry.uncompressedSize, entry.compressedSize, maxCompressionRatio)) {
			throw new Error(`File ${name} exceeds maximum compression ratio (${maxCompressionRatio})`);
		}
	}

	const textDecoder = new TextDecoder();
	for (const entry of entries) {
		if (entry.directory) continue;

		const posixPath = toPosixPath(entry.name);
		if (!resolveCheckedPackagePath(undefined, posixPath)) {
			continue;
		}

		fileCount++;
		if (fileCount > maxFiles) {
			throw new Error(`Package exceeds maximum file count (${maxFiles})`);
		}

		// An entry never inflates past its advertised size, which the checks above bounded.
		const data = readZipEntry(archive, entry);
		actualTotalSize += data.byteLength;
		if (actualTotalSize > maxTotalUncompressedSize) {
			throw new Error(
				`Package exceeds maximum total uncompressed size (${maxTotalUncompressedSize} bytes)`,
			);
		}

		if (isTextFile(posixPath)) {
			files.set(posixPath, {
				path: posixPath,
				content: textDecoder.decode(data),
				type: 'text',
				size: data.byteLength,
			});
		} else {
			files.set(posixPath, {
				path: posixPath,
				content: new Blob([data as Uint8Array<ArrayBuffer>]),
				type: 'binary',
				size: data.byteLength,
			});
		}
	}

	// Find and read manifest
	const manifestPath = findManifestInFiles(files);
	if (!manifestPath) {
		throw new Error('No imsmanifest.xml found in package');
	}

	const manifestFile = files.get(manifestPath);
	if (!manifestFile || manifestFile.type !== 'text') {
		throw new Error('Manifest file is not readable');
	}

	const manifestXml = manifestFile.content as string;

	return { files, manifestXml, manifestPath };
}

async function readInputBytes(input: unknown): Promise<Uint8Array> {
	if (input instanceof Uint8Array) return input;
	if (input instanceof ArrayBuffer) return new Uint8Array(input);
	if (typeof (input as Blob)?.arrayBuffer === 'function') {
		return new Uint8Array(await (input as Blob).arrayBuffer());
	}
	throw new Error('Package input must be a File, Blob, ArrayBuffer or Uint8Array');
}

function getInputSize(input: unknown): number | null {
	if (typeof (input as { size?: unknown })?.size === 'number') {
		return (input as { size: number }).size;
	}
	if (typeof (input as { byteLength?: unknown })?.byteLength === 'number') {
		return (input as { byteLength: number }).byteLength;
	}
	return null;
}


/**
 * Find imsmanifest.xml in the extracted files
 */
function findManifestInFiles(files: Map<string, VirtualFile>): string | null {
	// Check root first
	if (files.has('imsmanifest.xml')) {
		return 'imsmanifest.xml';
	}

	// Scan directories (breadth-first)
	const queue: string[] = [''];
	const visited = new Set<string>();

	while (queue.length > 0) {
		const dir = queue.shift()!;
		if (visited.has(dir)) continue;
		visited.add(dir);

		// Check for manifest in this directory
		const manifestPath = dir ? `${dir}/imsmanifest.xml` : 'imsmanifest.xml';
		if (files.has(manifestPath)) {
			return manifestPath;
		}

		// Find subdirectories
		const prefix = dir ? `${dir}/` : '';
		for (const filePath of files.keys()) {
			if (!filePath.startsWith(prefix)) continue;
			const remainder = filePath.slice(prefix.length);
			const slashIndex = remainder.indexOf('/');
			if (slashIndex > 0) {
				const subdir = `${prefix}${remainder.slice(0, slashIndex)}`;
				if (!visited.has(subdir)) {
					queue.push(subdir);
				}
			}
		}
	}

	return null;
}

/**
 * Resolved manifest resource with file paths
 */
export interface ResolvedManifestResource {
	identifier: string;
	type: string;
	/** Main href resolved to package-relative POSIX path */
	hrefResolved?: string;
	/** All resource files resolved to package-relative POSIX paths */
	filesResolved: string[];
	/** Original xml:base if any */
	xmlBase?: string;
	/** Locale if detected */
	locale?: string;
}

/**
 * Resolved manifest with path resolution
 */
export interface ResolvedManifest {
	identifier: string;
	xmlBase?: string;
	/** Manifest file location (package-relative POSIX path) */
	manifestPath: string;
	/** All resources by identifier */
	resources: Map<string, ResolvedManifestResource>;
	/** QTI assessment items */
	items: ResolvedManifestResource[];
	/** QTI passages */
	passages: ResolvedManifestResource[];
	/** QTI tests */
	tests: ResolvedManifestResource[];
	/**
	 * Shared catalog files (manifest resource type `imsqti_catalog_xmlv3p0`):
	 * glossary and support entries shared across items, per QTI 3.0 §6.3.
	 */
	sharedCatalogs: ResolvedManifestResource[];
}

/**
 * Parse manifest and resolve all resource paths
 */
export async function loadResolvedManifest(
	manifestXml: string,
	manifestPath: string
): Promise<ResolvedManifest> {
	// Parse manifest XML
	const parsed: ParsedManifest = parseManifest(manifestXml, '.');

	// Calculate base path for the manifest
	const manifestRelDir = dirname(manifestPath === 'imsmanifest.xml' ? '' : manifestPath);
	const manifestBase = manifestRelDir === '.' ? '' : manifestRelDir;
	const baseManifest = checkedBase(manifestBase, parsed.xmlBase);

	// Resolve resource paths
	const resolveResource = (r: any): ResolvedManifestResource => {
		const baseResource = baseManifest === null ? null : checkedBase(baseManifest, r.xmlBase);
		const hrefResolved = checkedJoin(baseResource, r.href);
		const filesResolved = (r.files ?? []).flatMap((filePath: string) => {
			const resolved = checkedJoin(baseResource, filePath);
			return resolved ? [resolved] : [];
		});

		return {
			identifier: r.identifier,
			type: r.type || 'unknown',
			hrefResolved,
			filesResolved,
			xmlBase: r.xmlBase,
			locale: r.locale,
		};
	};

	const resources = new Map<string, ResolvedManifestResource>();
	for (const [id, r] of parsed.resources.entries()) {
		resources.set(id, resolveResource(r));
	}

	const items = parsed.items.map(resolveResource);
	const passages = parsed.passages.map(resolveResource);
	const tests = parsed.tests.map(resolveResource);
	const sharedCatalogs = [...resources.values()].filter(
		(resource) => resource.type === 'imsqti_catalog_xmlv3p0',
	);

	return {
		identifier: parsed.identifier || 'unknown',
		xmlBase: parsed.xmlBase,
		manifestPath,
		resources,
		items,
		passages,
		tests,
		sharedCatalogs,
	};
}

function checkedBase(basePath: string, href: string | undefined): string | null {
	if (!basePath) return href ? checkedJoin('', href) ?? null : '';
	if (!href) return basePath;
	return checkedJoin(basePath, href) ?? null;
}

function checkedJoin(basePath: string | null, href: string | undefined): string | undefined {
	if (basePath === null) return undefined;
	if (!href) return undefined;
	return resolveCheckedPackagePath(basePath, href) ?? undefined;
}
