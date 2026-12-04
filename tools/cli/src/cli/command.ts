/**
 * Command model for the CLI: each command declares its flags and arguments statically and
 * implements `run()`. Parsing uses `node:util` `parseArgs`; help text is generated from the
 * same declarations.
 */

import { parseArgs } from 'node:util';

export type StringFlag = {
	type: 'string';
	char?: string;
	description: string;
	required?: boolean;
	default?: string;
};
export type IntegerFlag = {
	type: 'integer';
	char?: string;
	description: string;
	required?: boolean;
	default?: number;
};
export type BooleanFlag = {
	type: 'boolean';
	char?: string;
	description: string;
	default?: boolean;
	/** Also accept `--no-<name>` to set the flag false. */
	allowNo?: boolean;
};
export type FlagSpec = StringFlag | IntegerFlag | BooleanFlag;

export type ArgSpec = {
	description: string;
	required?: boolean;
	/** Take this and every remaining positional argument. Only the last argument may set it. */
	multiple?: boolean;
};

export const Flags = {
	string: <const O extends Omit<StringFlag, 'type'>>(options: O) => ({ type: 'string', ...options }) as const,
	integer: <const O extends Omit<IntegerFlag, 'type'>>(options: O) => ({ type: 'integer', ...options }) as const,
	boolean: <const O extends Omit<BooleanFlag, 'type'>>(options: O) => ({ type: 'boolean', ...options }) as const,
};

export const Args = {
	string: <const O extends ArgSpec>(options: O) => options,
};

type FlagValue<F> = F extends { type: 'boolean' }
	? boolean
	: F extends { required: true } | { default: string | number }
		? F extends { type: 'integer' }
			? number
			: string
		: F extends { type: 'integer' }
			? number | undefined
			: string | undefined;

type ArgValue<A> = A extends { multiple: true }
	? string[]
	: A extends { required: true }
		? string
		: string | undefined;

export type ParsedFlags<F> = { -readonly [K in keyof F]: FlagValue<F[K]> };
export type ParsedArgs<A> = { -readonly [K in keyof A]: ArgValue<A[K]> };

/** A failure the user can act on: printed as `Error: <message>` and exits with `exitCode`. */
export class CommandError extends Error {
	constructor(
		message: string,
		readonly exitCode = 2
	) {
		super(message);
	}
}

/** Thrown by `Command.exit` to end the run with a status code. */
export class ExitRequest extends Error {
	constructor(readonly exitCode: number) {
		super(`exit ${exitCode}`);
	}
}

export interface CommandClass {
	new (argv: string[], invocation: Invocation): Command;
	description: string;
	examples: string[];
	flags: Record<string, FlagSpec>;
	args: Record<string, ArgSpec>;
}

/** How the command was called, for help text. */
export interface Invocation {
	bin: string;
	id: string;
}

export abstract class Command {
	static description = '';
	/** Argument strings shown after `$ <bin> <command>` in help. */
	static examples: string[] = [];
	static flags: Record<string, FlagSpec> = {};
	static args: Record<string, ArgSpec> = {};

	constructor(
		protected readonly argv: string[],
		protected readonly invocation: Invocation
	) {}

	abstract run(): Promise<void>;

	log(message = ''): void {
		process.stdout.write(`${message}\n`);
	}

	warn(message: string): void {
		process.stderr.write(`Warning: ${message}\n`);
	}

	error(message: string, options: { exit?: number } = {}): never {
		throw new CommandError(message, options.exit ?? 2);
	}

	exit(code = 0): never {
		throw new ExitRequest(code);
	}

	async parse<C extends { flags: Record<string, FlagSpec>; args: Record<string, ArgSpec> }>(
		command: C
	): Promise<{ flags: ParsedFlags<C['flags']>; args: ParsedArgs<C['args']> }> {
		return parseCommandLine(command, this.argv) as {
			flags: ParsedFlags<C['flags']>;
			args: ParsedArgs<C['args']>;
		};
	}
}

export function parseCommandLine(
	command: { flags: Record<string, FlagSpec>; args: Record<string, ArgSpec> },
	argv: string[]
): { flags: Record<string, unknown>; args: Record<string, unknown> } {
	const options: Record<string, { type: 'string' | 'boolean'; short?: string }> = {};
	for (const [name, spec] of Object.entries(command.flags)) {
		options[name] = {
			type: spec.type === 'boolean' ? 'boolean' : 'string',
			...(spec.char ? { short: spec.char } : {}),
		};
		if (spec.type === 'boolean' && spec.allowNo) options[`no-${name}`] = { type: 'boolean' };
	}

	let parsed: ReturnType<typeof parseArgs>;
	try {
		parsed = parseArgs({ args: argv, options, allowPositionals: true, strict: true });
	} catch (error) {
		throw new CommandError((error as Error).message);
	}
	const values = parsed.values as Record<string, string | boolean | undefined>;

	const flags: Record<string, unknown> = {};
	for (const [name, spec] of Object.entries(command.flags)) {
		const raw = values[name];
		if (spec.type === 'boolean') {
			flags[name] = values[`no-${name}`] === true ? false : ((raw as boolean | undefined) ?? spec.default ?? false);
			continue;
		}
		if (raw === undefined) {
			if (spec.required) throw new CommandError(`Missing required flag --${name}`);
			flags[name] = spec.default;
			continue;
		}
		if (spec.type === 'integer') {
			if (!/^-?\d+$/.test(raw as string)) {
				throw new CommandError(`Expected an integer for --${name} but received: ${raw}`);
			}
			flags[name] = Number.parseInt(raw as string, 10);
			continue;
		}
		flags[name] = raw;
	}

	const positionals = [...parsed.positionals];
	const args: Record<string, unknown> = {};
	for (const [name, spec] of Object.entries(command.args)) {
		if (spec.multiple) {
			if (spec.required && positionals.length === 0) {
				throw new CommandError(`Missing required argument ${name.toUpperCase()}`);
			}
			args[name] = positionals.splice(0);
			continue;
		}
		const value = positionals.shift();
		if (value === undefined && spec.required) {
			throw new CommandError(`Missing required argument ${name.toUpperCase()}`);
		}
		args[name] = value;
	}
	if (positionals.length > 0) {
		throw new CommandError(`Unexpected argument: ${positionals[0]}`);
	}

	return { flags, args };
}
