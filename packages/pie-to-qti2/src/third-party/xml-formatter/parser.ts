/**
 * Vendored from xml-parser-xo 4.1.6 (https://github.com/chrisbottin/xml-parser-xo), trimmed to
 * the non-strict parse without node filtering that ./format.ts needs.
 *
 * The MIT License (MIT)
 *
 * Copyright 2020 Chris Bottin (https://github.com/chrisbottin)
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

export type XmlParserProcessingInstructionNode = {
	type: 'ProcessingInstruction';
	name: string;
	content: string;
};

export type XmlParserElementNode = {
	type: 'Element';
	name: string;
	attributes: Record<string, string>;
	children: XmlParserElementChildNode[] | null;
};

export type XmlParserTextNode = { type: 'Text'; content: string };
export type XmlParserCDATANode = { type: 'CDATA'; content: string };
export type XmlParserCommentNode = { type: 'Comment'; content: string };
export type XmlParserDocumentTypeNode = { type: 'DocumentType'; content: string };

export type XmlParserElementChildNode =
	| XmlParserTextNode
	| XmlParserElementNode
	| XmlParserCDATANode
	| XmlParserCommentNode
	| XmlParserProcessingInstructionNode;

export type XmlParserDocumentChildNode = XmlParserDocumentTypeNode | XmlParserElementChildNode;

export type XmlParserResult = {
	declaration: XmlParserProcessingInstructionNode | null;
	root: XmlParserElementNode;
	children: XmlParserDocumentChildNode[];
};

export class ParsingError extends Error {
	public readonly cause: string;

	public constructor(message: string, cause: string) {
		super(message);
		this.cause = cause;
	}
}

/** Parse state: the unconsumed remainder of the document. */
class Cursor {
	constructor(public xml: string) {}

	/** Match `re` and advance past the match length. */
	match(re: RegExp): RegExpMatchArray | undefined {
		const m = this.xml.match(re);
		if (m) {
			this.xml = this.xml.slice(m[0].length);
			return m;
		}
		return undefined;
	}

	eos(): boolean {
		return this.xml.length === 0;
	}

	is(prefix: string): boolean {
		return this.xml.indexOf(prefix) === 0;
	}
}

function nextChild(c: Cursor): XmlParserElementChildNode | undefined {
	return element(c) || text(c) || comment(c) || cdata(c) || processingInstruction(c);
}

function nextRootChild(c: Cursor): XmlParserDocumentChildNode | undefined {
	c.match(/\s*/);
	return element(c) || comment(c) || doctype(c) || processingInstruction(c);
}

function processingInstruction(c: Cursor): XmlParserProcessingInstructionNode | undefined {
	const m = c.match(/^<\?([\w-:.]+)\s*/);
	if (!m) return undefined;

	const node: XmlParserProcessingInstructionNode = {
		name: m[1] as string,
		type: 'ProcessingInstruction',
		content: '',
	};

	const endMarkerIndex = c.xml.indexOf('?>');
	if (endMarkerIndex > -1) {
		node.content = c.xml.substring(0, endMarkerIndex).trim();
		c.xml = c.xml.slice(endMarkerIndex);
	} else {
		throw new ParsingError('Failed to parse XML', 'ProcessingInstruction closing tag not found');
	}

	c.match(/\?>/);
	return node;
}

function element(c: Cursor): XmlParserElementNode | undefined {
	const m = c.match(/^<([^?!</>\s]+)\s*/);
	if (!m) return undefined;

	const node: XmlParserElementNode = {
		type: 'Element',
		name: m[1] as string,
		attributes: {},
		children: [],
	};

	while (!(c.eos() || c.is('>') || c.is('?>') || c.is('/>'))) {
		const attr = attribute(c);
		if (!attr) return undefined;
		node.attributes[attr.name] = attr.value;
	}

	if (c.match(/^\s*\/>/)) {
		node.children = null;
		return node;
	}

	c.match(/\??>/);

	const children: XmlParserElementChildNode[] = [];
	let child = nextChild(c);
	while (child) {
		children.push(child);
		child = nextChild(c);
	}
	node.children = children;

	c.match(/^<\/[\p{L}\p{M}\w\-:.]+\s*>/u);
	return node;
}

function doctype(c: Cursor): XmlParserDocumentTypeNode | undefined {
	const m =
		c.match(/^<!DOCTYPE\s+\S+\s+SYSTEM[^>]*>/) ||
		c.match(/^<!DOCTYPE\s+\S+\s+PUBLIC[^>]*>/) ||
		c.match(/^<!DOCTYPE\s+\S+\s*\[[^\]]*]>/) ||
		c.match(/^<!DOCTYPE\s+\S+\s*>/);
	return m ? { type: 'DocumentType', content: m[0] } : undefined;
}

function cdata(c: Cursor): XmlParserCDATANode | undefined {
	if (!c.xml.startsWith('<![CDATA[')) return undefined;
	const endPositionStart = c.xml.indexOf(']]>');
	if (endPositionStart === -1) return undefined;
	const endPositionFinish = endPositionStart + 3;
	const node: XmlParserCDATANode = { type: 'CDATA', content: c.xml.substring(0, endPositionFinish) };
	c.xml = c.xml.slice(endPositionFinish);
	return node;
}

function comment(c: Cursor): XmlParserCommentNode | undefined {
	const m = c.match(/^<!--[\s\S]*?-->/);
	return m ? { type: 'Comment', content: m[0] } : undefined;
}

function text(c: Cursor): XmlParserTextNode | undefined {
	const m = c.match(/^([^<]+)/);
	return m ? { type: 'Text', content: m[1] as string } : undefined;
}

function attribute(c: Cursor): { name: string; value: string } | undefined {
	const m = c.match(/([^=]+)\s*=\s*("[^"]*"|'[^']*'|[^>\s]+)\s*/);
	if (!m) return undefined;
	return {
		name: (m[1] as string).trim(),
		value: (m[2] as string).trim().replace(/^['"]|['"]$/g, ''),
	};
}

/** Parse the given XML string into a node tree. */
export function parseXml(xml: string): XmlParserResult {
	const c = new Cursor(xml.trim());
	const declaration = processingInstruction(c) ?? null;
	const children: XmlParserDocumentChildNode[] = [];
	let root: XmlParserElementNode | undefined;

	let child = nextRootChild(c);
	while (child) {
		if (child.type === 'Element') {
			if (root) throw new Error('Found multiple root nodes');
			root = child;
		}
		children.push(child);
		child = nextRootChild(c);
	}

	if (!root) throw new ParsingError('Failed to parse XML', 'Root Element not found');
	if (c.xml.length !== 0) throw new ParsingError('Failed to parse XML', 'Not Well-Formed XML');

	return { declaration, root, children };
}
