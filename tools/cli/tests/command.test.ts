import { describe, expect, test } from 'bun:test';
import { Args, CommandError, Flags, parseCommandLine } from '../src/cli/command';

const command = {
	flags: {
		output: Flags.string({ char: 'o', description: 'Output', required: true }),
		format: Flags.string({ description: 'Format', default: 'qti22:pie' }),
		maxParallel: Flags.integer({ description: 'Parallel', default: 10 }),
		cleanupTemp: Flags.boolean({ description: 'Cleanup', default: true, allowNo: true }),
		pretty: Flags.boolean({ char: 'p', description: 'Pretty' }),
	},
	args: {
		inputs: Args.string({ description: 'Inputs', required: true, multiple: true }),
	},
};

describe('parseCommandLine', () => {
	test('applies defaults, short flags and repeated positionals', () => {
		expect(parseCommandLine(command, ['a.zip', 'b.zip', '-o', 'out', '-p'])).toEqual({
			flags: { output: 'out', format: 'qti22:pie', maxParallel: 10, cleanupTemp: true, pretty: true },
			args: { inputs: ['a.zip', 'b.zip'] },
		});
	});

	test('reads --no- negations and integers', () => {
		const { flags } = parseCommandLine(command, ['a.zip', '--output=out', '--no-cleanupTemp', '--maxParallel', '3']);

		expect(flags.cleanupTemp).toBe(false);
		expect(flags.maxParallel).toBe(3);
	});

	test.each([
		[['-o', 'out'], 'Missing required argument INPUTS'],
		[['a.zip'], 'Missing required flag --output'],
		[['a.zip', '-o', 'out', '--maxParallel', 'many'], 'Expected an integer for --maxParallel'],
		[['a.zip', '-o', 'out', '--unknown'], "Unknown option '--unknown'"],
	])('rejects %j', (argv, message) => {
		expect(() => parseCommandLine(command, argv)).toThrow(CommandError);
		expect(() => parseCommandLine(command, argv)).toThrow(message);
	});

	test('rejects a positional beyond the declared arguments', () => {
		const single = { flags: {}, args: { input: Args.string({ description: 'Input', required: true }) } };

		expect(() => parseCommandLine(single, ['a.xml', 'b.xml'])).toThrow('Unexpected argument: b.xml');
	});
});
