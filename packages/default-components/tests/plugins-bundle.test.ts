import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';

const SRC_DIR = fileURLToPath(new URL('../src', import.meta.url));

/** Tags declared by `<svelte:options customElement="...">` anywhere in src. */
function sourceCustomElementTags(): string[] {
	const tags: string[] = [];
	for (const entry of readdirSync(SRC_DIR, { recursive: true, withFileTypes: true })) {
		if (!entry.isFile() || !entry.name.endsWith('.svelte')) continue;
		const source = readFileSync(join(entry.parentPath, entry.name), 'utf8');
		for (const match of source.matchAll(/<svelte:options\s+customElement=["']([^"']+)["']/g)) {
			tags.push(match[1]);
		}
	}
	return tags.sort();
}

const EXPECTED_PLUGIN_TAGS = [
	'pie-qti-choice',
	'pie-qti-slider',
	'pie-qti-order',
	'pie-qti-match',
	'pie-qti-associate',
	'pie-qti-gap-match',
	'pie-qti-hotspot',
	'pie-qti-hottext',
	'pie-qti-media',
	'pie-qti-custom',
	'pie-qti-portable-custom',
	'pie-qti-end-attempt',
	'pie-qti-position-object',
	'pie-qti-graphic-gap-match',
	'pie-qti-graphic-order',
	'pie-qti-graphic-associate',
	'pie-qti-select-point',
	'pie-qti-extended-text',
	'pie-qti-upload',
	'pie-qti-drawing',
	'pie-qti-catalog-popup',
] as const;

describe('compiled plugin bundle', () => {
	it('expects every custom element declared in the component sources', () => {
		expect([...EXPECTED_PLUGIN_TAGS].sort()).toEqual(sourceCustomElementTags());
	});

	it('imports the published plugins entry and registers default custom elements', async () => {
		const { CustomEvent, Element, HTMLElement, Node, Text, customElements, document, window } = parseHTML(
			'<!doctype html><html><body></body></html>'
		);
		const previousGlobals = {
			CustomEvent: globalThis.CustomEvent,
			Element: globalThis.Element,
			HTMLElement: globalThis.HTMLElement,
			Node: globalThis.Node,
			Text: globalThis.Text,
			customElements: globalThis.customElements,
			document: globalThis.document,
			window: globalThis.window,
		};

		try {
			Object.assign(globalThis, {
				CustomEvent,
				Element,
				HTMLElement,
				Node,
				Text,
				customElements,
				document,
				window,
			});

			await import('../dist/plugins.js');

			for (const tagName of EXPECTED_PLUGIN_TAGS) {
				expect(customElements.get(tagName)).toBeDefined();
			}
		} finally {
			Object.assign(globalThis, previousGlobals);
		}
	});
});
