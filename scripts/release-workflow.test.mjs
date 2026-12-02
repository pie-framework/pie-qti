import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const workflowSource = readFileSync(new URL('../.github/workflows/release.yml', import.meta.url), 'utf8');

/** Runs the detect step's pending-changeset condition in a scratch repo holding `files`. */
function detectsPendingChangesets(files) {
	const condition = workflowSource.match(/^\s*if (find \.changeset .+); then$/m)?.[1];
	expect(condition).toBeDefined();
	const root = mkdtempSync(join(tmpdir(), 'release-detect-'));
	try {
		for (const file of files) {
			mkdirSync(join(root, file, '..'), { recursive: true });
			writeFileSync(join(root, file), '---\n---\n');
		}
		return spawnSync('bash', ['-c', condition], { cwd: root }).status === 0;
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

describe('release workflow', () => {
	// The glob it replaced matched README.md, so every push ran the publish script unchecked.
	test('counts only pending changesets, not the README or consumed prerelease changesets', () => {
		expect(detectsPendingChangesets(['.changeset/README.md', '.changeset/pre/consumed.md'])).toBe(false);
		expect(detectsPendingChangesets(['.changeset/README.md', '.changeset/pending.md'])).toBe(true);
	});

	test('uses publish necessity instead of version diff alone for automatic publish runs', () => {
		expect(workflowSource).toContain('should_publish');
		expect(workflowSource).toContain("steps.detect.outputs.should_publish == 'true'");
	});

	// A failed post-publish check must not skip the back-merge: 0.1.25's closure check failed on
	// replica lag after every package had published.
	test('opens the back-merge PR after any publish, whatever the checks before it did', () => {
		const step = workflowSource.slice(workflowSource.indexOf('- name: Open master -> develop back-merge PR'));
		const header = step.slice(0, step.indexOf('run: |'));
		// biome-ignore lint/suspicious/noTemplateCurlyInString: asserting the workflow's literal GitHub Actions `${{ }}` expression syntax
		expect(header).toContain("if: ${{ !cancelled() && steps.changesets.outputs.published == 'true' }}");
		expect(header).toContain('continue-on-error: true');
		expect(step).toContain('--base develop');
		expect(step).toContain('--head master');
	});
});
