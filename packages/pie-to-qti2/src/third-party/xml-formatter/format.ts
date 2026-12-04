/**
 * Vendored from xml-formatter 3.7.1 (https://github.com/chrisbottin/xml-formatter), trimmed to
 * the options QtiBuilder.format passes: indentation, collapsed text content, line separator and
 * the self-closing tag style. Throws on unparseable input.
 *
 * The MIT License (MIT)
 *
 * Copyright 2019 Chris Bottin (https://github.com/chrisbottin)
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software
 * and associated documentation files (the "Software"), to deal in the Software without restriction,
 * including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
 * and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do
 * so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
 * LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
 * IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
 * WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
 * SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */

import {
	parseXml,
	type XmlParserDocumentChildNode,
	type XmlParserElementChildNode,
	type XmlParserElementNode,
	type XmlParserProcessingInstructionNode,
} from './parser.js';

export type XmlFormatOptions = {
	/** Indentation per level. Default four spaces. */
	indentation?: string;
	/** Keep an element's text on the element's line when it holds at least one text node. */
	collapseContent?: boolean;
	/** Default `\r\n`. */
	lineSeparator?: string;
	/** End self-closing tags with ` />` rather than `/>`. */
	whiteSpaceAtEndOfSelfclosingTag?: boolean;
};

type State = {
	content: string;
	level: number;
	indentation: string;
	lineSeparator: string;
	collapseContent: boolean;
	selfClosingTag: string;
};

function newLine(state: State): void {
	if (!state.indentation && !state.lineSeparator) return;
	state.content += state.lineSeparator;
	for (let i = 0; i < state.level; i++) state.content += state.indentation;
}

function processNode(node: XmlParserDocumentChildNode, state: State, preserveSpace: boolean): void {
	if (node.type === 'Element') {
		processElementNode(node, state, preserveSpace);
	} else if (node.type === 'ProcessingInstruction') {
		processProcessingInstruction(node, state, preserveSpace);
	} else {
		processContent(node.content, state, preserveSpace);
	}
}

function processContent(content: string, state: State, preserveSpace: boolean): void {
	if (!preserveSpace) {
		const trimmedContent = content.trim();
		if (state.lineSeparator || trimmedContent.length === 0) content = trimmedContent;
	}
	if (content.length > 0) {
		if (!preserveSpace && state.content.length > 0) newLine(state);
		state.content += content;
	}
}

function processElementNode(node: XmlParserElementNode, state: State, preserveSpace: boolean): void {
	if (!preserveSpace && state.content.length > 0) newLine(state);

	state.content += `<${node.name}`;
	for (const [name, value] of Object.entries(node.attributes)) {
		state.content += ` ${name}="${value.replace(/"/g, '&quot;')}"`;
	}

	if (node.children === null) {
		state.content += state.selfClosingTag;
		return;
	}
	if (node.children.length === 0) {
		state.content += `></${node.name}>`;
		return;
	}

	const nodeChildren = node.children;
	state.content += '>';
	state.level++;

	let nodePreserveSpace = node.attributes['xml:space'] === 'preserve' || preserveSpace;

	if (!nodePreserveSpace && state.collapseContent) {
		let containsTextNodes = false;
		let containsTextNodesWithLineBreaks = false;
		let containsNonTextNodes = false;

		nodeChildren.forEach((child: XmlParserElementChildNode, index: number) => {
			if (child.type === 'Text') {
				if (child.content.includes('\n')) {
					containsTextNodesWithLineBreaks = true;
					child.content = child.content.trim();
				} else if ((index === 0 || index === nodeChildren.length - 1) && !preserveSpace) {
					// A whitespace-only text node at the start or end is dropped when formatting.
					if (child.content.trim().length === 0) child.content = '';
				}
				if (child.content.trim().length > 0 || nodeChildren.length === 1) containsTextNodes = true;
			} else if (child.type === 'CDATA') {
				containsTextNodes = true;
			} else {
				containsNonTextNodes = true;
			}
		});

		if (containsTextNodes && (!containsNonTextNodes || !containsTextNodesWithLineBreaks)) {
			nodePreserveSpace = true;
		}
	}

	for (const child of nodeChildren) processNode(child, state, preserveSpace || nodePreserveSpace);

	state.level--;
	if (!preserveSpace && !nodePreserveSpace) newLine(state);
	state.content += `</${node.name}>`;
}

function processProcessingInstruction(
	node: XmlParserProcessingInstructionNode,
	state: State,
	preserveSpace: boolean
): void {
	if (!preserveSpace && state.content.length > 0) newLine(state);
	state.content += `<?${node.name} ${node.content.trim()}?>`;
}

/** Re-indents the given XML for human reading. */
export function formatXml(xml: string, options: XmlFormatOptions = {}): string {
	const lineSeparator = options.lineSeparator ?? '\r\n';
	const state: State = {
		content: '',
		level: 0,
		indentation: options.indentation ?? '    ',
		lineSeparator,
		collapseContent: options.collapseContent === true,
		selfClosingTag: options.whiteSpaceAtEndOfSelfclosingTag ? ' />' : '/>',
	};

	const parsed = parseXml(xml);
	if (parsed.declaration) processProcessingInstruction(parsed.declaration, state, false);
	for (const child of parsed.children) processNode(child, state, false);

	if (!lineSeparator) return state.content;
	return state.content.replace(/\r\n/g, '\n').replace(/\n/g, lineSeparator);
}
