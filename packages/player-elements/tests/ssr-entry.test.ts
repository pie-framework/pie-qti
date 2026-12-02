import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The source entry, and the built entry the package publishes. */
const ROOT_ENTRIES = ['../src/index.ts', '../dist/index.js'];

/** A static import or re-export of a sibling chunk; dynamic imports do not run at load. */
const STATIC_CHUNK_REFERENCE = /(?:\bfrom|\bimport)\s*["'](\.\.?\/[^"']+?\.js)["']/g;

/** A sourcemap source from the Svelte runtime or a compiled `.svelte` / `.svelte.ts` module. */
const SVELTE_SOURCE = /(?:^|\/)svelte\/src\/|\.svelte(?:\.[jt]s)?$/;

/** Every built file `dist/index.js` loads at import time, itself included. */
function rootStaticGraph(): string[] {
	const entry = new URL('../dist/index.js', import.meta.url).pathname;
	expect(existsSync(entry)).toBe(true);
	const reached = new Set<string>();
	const queue = [entry];
	while (queue.length > 0) {
		const file = queue.pop()!;
		if (reached.has(file)) continue;
		reached.add(file);
		for (const match of readFileSync(file, 'utf8').matchAll(STATIC_CHUNK_REFERENCE)) {
			queue.push(join(dirname(file), match[1]!));
		}
	}
	return [...reached];
}

describe('@pie-qti/player-elements main entry', () => {
	for (const entry of ROOT_ENTRIES) {
		test(`${entry} imports without browser globals or registration side effects`, () => {
			const entryUrl = new URL(entry, import.meta.url).href;
			const script = `
				delete globalThis.window;
				delete globalThis.document;
				delete globalThis.HTMLElement;
				delete globalThis.customElements;
				const module = await import(${JSON.stringify(entryUrl)});
				if (globalThis.customElements !== undefined) throw new Error('registered custom elements');
				if (typeof module.parseAssessmentTestXml !== 'function') throw new Error('missing pure API');
				if (module.QTI_ITEM_PLAYER_TAG !== 'pie-qti-item-player') throw new Error('missing tag constant');
			`;
			const result = spawnSync(process.execPath, ['--eval', script], { encoding: 'utf8' });

			expect(result.stderr).toBe('');
			expect(result.status).toBe(0);
		});

		test(`${entry} does not define the item tag when a custom-elements registry exists`, () => {
			const entryUrl = new URL(entry, import.meta.url).href;
			const script = `
				globalThis.HTMLElement = class HTMLElement {};
				const definitions = [];
				globalThis.customElements = {
					define: (tagName) => definitions.push(tagName),
					get: () => undefined,
				};
				await import(${JSON.stringify(entryUrl)});
				if (definitions.length > 0) throw new Error('main entry registered: ' + definitions.join(','));
			`;
			const result = spawnSync(process.execPath, ['--eval', script], { encoding: 'utf8' });

			expect(result.stderr).toBe('');
			expect(result.status).toBe(0);
		});
	}

	// Compiled Svelte components set up the DOM when their module loads (svelte >= 5.59), and the
	// bundle inlines the browser build, so any Svelte in this graph breaks SSR imports of the root.
	test('dist/index.js loads no Svelte runtime or compiled component', () => {
		const maps = rootStaticGraph()
			.map((file) => `${file}.map`)
			.filter((map) => existsSync(map));
		// A map-less dist would pass vacuously.
		expect(maps.length).toBeGreaterThan(0);
		const svelteSources = maps.flatMap((map) =>
			((JSON.parse(readFileSync(map, 'utf8')) as { sources?: string[] }).sources ?? []).filter((source) =>
				SVELTE_SOURCE.test(source),
			),
		);

		expect(svelteSources).toEqual([]);
	});

	test('browser constructor entry does not register player or toolkit globals', () => {
		const entryUrl = new URL('../dist/elements.js', import.meta.url).href;
		const script = `
			const { parseHTML } = await import('linkedom');
			const dom = parseHTML('<!doctype html><html><body></body></html>');
			for (const key of ['window', 'document', 'HTMLElement', 'CustomEvent', 'Event', 'customElements', 'DOMParser', 'Document', 'Element', 'Node', 'Text', 'Comment', 'ShadowRoot', 'DocumentFragment', 'navigator']) {
				globalThis[key] = key === 'window' ? dom.window : key === 'document' ? dom.document : dom.window[key];
			}
			globalThis.CSSStyleSheet = class CSSStyleSheet {};
			await import(${JSON.stringify(entryUrl)});
			const leaked = [
				'pie-qti-item-player',
				'pie-qti-assessment-player',
				'pie-qti-section-player-splitpane',
				'pie-qti-section-player-vertical',
				'pie-qti-choice',
				'pie-nds-icon-button',
			].filter((tagName) => customElements.get(tagName));
			if (leaked.length > 0) throw new Error('elements entry registered: ' + leaked.join(','));
		`;
		const result = spawnSync(process.execPath, ['--eval', script], {
			cwd: new URL('..', import.meta.url),
			encoding: 'utf8',
		});

		expect(result.stderr).toBe('');
		expect(result.status).toBe(0);
	});
});
