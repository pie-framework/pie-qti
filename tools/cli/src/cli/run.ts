/**
 * Entry point: dispatches `pie-transform <command> [...]` to its command and prints help.
 */

import { readFileSync } from 'node:fs';
import AnalyzeQti from '../commands/analyze-qti.js';
import BatchTransform from '../commands/batch-transform.js';
import DiscoverQti from '../commands/discover-qti.js';
import Transform from '../commands/transform.js';
import { type CommandClass, CommandError, ExitRequest } from './command.js';

const BIN = 'pie-transform';

const COMMANDS: Record<string, CommandClass> = {
	'analyze-qti': AnalyzeQti,
	'batch-transform': BatchTransform,
	'discover-qti': DiscoverQti,
	transform: Transform,
};

function version(): string {
	const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
		version: string;
	};
	return pkg.version;
}

function rootHelp(): string {
	const width = Math.max(...Object.keys(COMMANDS).map((id) => id.length));
	const lines = Object.entries(COMMANDS).map(
		([id, command]) => `  ${id.padEnd(width)}  ${command.description}`
	);
	return [
		'QTI ↔ PIE transformations',
		'',
		'USAGE',
		`  $ ${BIN} COMMAND`,
		'',
		'COMMANDS',
		...lines,
		'',
		`Run \`${BIN} COMMAND --help\` for a command's arguments, flags and examples.`,
	].join('\n');
}

export function commandHelp(id: string, command: CommandClass): string {
	const argNames = Object.entries(command.args).map(([name, spec]) => {
		const label = `${name.toUpperCase()}${spec.multiple ? '...' : ''}`;
		return spec.required ? label : `[${label}]`;
	});
	const lines = [command.description, '', 'USAGE', `  $ ${BIN} ${id} ${argNames.join(' ')} [FLAGS]`.trimEnd()];

	const args = Object.entries(command.args);
	if (args.length > 0) {
		const width = Math.max(...args.map(([name]) => name.length));
		lines.push('', 'ARGUMENTS');
		for (const [name, spec] of args) lines.push(`  ${name.toUpperCase().padEnd(width)}  ${spec.description}`);
	}

	const flags = Object.entries(command.flags).map(([name, spec]) => {
		const short = spec.char ? `-${spec.char}, ` : '    ';
		const value = spec.type === 'boolean' ? '' : '=<value>';
		const negation = spec.type === 'boolean' && spec.allowNo ? `|--no-${name}` : '';
		const defaults = spec.default === undefined ? '' : ` (default: ${spec.default})`;
		const required = spec.type !== 'boolean' && spec.required ? ' (required)' : '';
		return [`${short}--${name}${negation}${value}`, `${spec.description}${required}${defaults}`] as const;
	});
	flags.push(['-h, --help', 'Show this help']);
	const width = Math.max(...flags.map(([label]) => label.length));
	lines.push('', 'FLAGS');
	for (const [label, description] of flags) lines.push(`  ${label.padEnd(width)}  ${description}`);

	if (command.examples.length > 0) {
		lines.push('', 'EXAMPLES');
		for (const example of command.examples) lines.push(`  $ ${BIN} ${id} ${example}`);
	}
	return lines.join('\n');
}

/** Runs the CLI over `argv` (without the node and script paths); resolves to the exit code. */
export async function run(argv: string[] = process.argv.slice(2)): Promise<number> {
	const [first, ...rest] = argv;

	if (first === undefined || first === '--help' || first === '-h') {
		process.stdout.write(`${rootHelp()}\n`);
		return 0;
	}
	if (first === '--version' || first === '-v') {
		process.stdout.write(`${version()}\n`);
		return 0;
	}
	if (first === 'help') {
		const target = rest[0];
		const command = target === undefined ? undefined : COMMANDS[target];
		process.stdout.write(`${command && target ? commandHelp(target, command) : rootHelp()}\n`);
		return 0;
	}

	const command = COMMANDS[first];
	if (!command) {
		process.stderr.write(`Error: unknown command "${first}"\n\n${rootHelp()}\n`);
		return 2;
	}
	if (rest.includes('--help') || rest.includes('-h')) {
		process.stdout.write(`${commandHelp(first, command)}\n`);
		return 0;
	}

	try {
		await new command(rest, { bin: BIN, id: first }).run();
		return 0;
	} catch (error) {
		if (error instanceof ExitRequest) return error.exitCode;
		if (error instanceof CommandError) {
			process.stderr.write(`Error: ${error.message}\n`);
			return error.exitCode;
		}
		process.stderr.write(`${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
		return 1;
	}
}
