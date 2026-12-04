/**
 * When the libxml2 wasm processor cannot run, xmldom's fatal errors decide well-formedness,
 * so a mismatched tag still never reaches the structural or schema tiers.
 */

import { describe, expect, mock, test } from 'bun:test';

mock.module('xmllint-wasm', () => ({
  memoryPages: { MiB: 16, GiB: 16384 },
  validateXML: async () => {
    throw new Error('wasm unavailable');
  },
}));

const { validateQti } = await import('../../src/utils/qti-validator');

const item = (body: string) => `<?xml version="1.0" encoding="UTF-8"?>
<assessmentItem xmlns="http://www.imsglobal.org/xsd/imsqti_v2p2" identifier="i1" title="T">
${body}
</assessmentItem>`;

describe('well-formedness without the libxml2 processor', () => {
  test('rejects a mismatched tag', async () => {
    const result = await validateQti(item('<itemBody><p>dangling</itemBody>'), { xsd: false });

    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.level).toBe('fatal');
    expect(result.errors[0]?.message).toContain('not well-formed');
    expect(result.warnings.some((w) => w.message.includes('could not run'))).toBe(true);
  });

  test('accepts a well-formed item and says the strict parse did not run', async () => {
    const result = await validateQti(item('<itemBody><p>ok</p></itemBody>'), { xsd: false });

    expect(result.valid).toBe(true);
    expect(result.warnings.some((w) => w.message.includes('could not run'))).toBe(true);
  });
});
