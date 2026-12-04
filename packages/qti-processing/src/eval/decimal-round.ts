/**
 * Half-up decimal rounding of a float, done on its shortest round-trip decimal form so 3.175
 * rounds to 3.18 the way an author reading the item expects, where binary arithmetic gives 3.17.
 * Halves round away from zero, matching QTI roundTo and `ROUND_HALF_UP` in general-purpose
 * decimal libraries.
 */

/** A finite non-negative decimal as `coefficient × 10^exponent`, coefficient without leading zeros. */
interface DecimalParts {
	coefficient: string;
	exponent: number;
}

function toDecimalParts(magnitude: number): DecimalParts {
	const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(magnitude));
	if (!match) throw new RangeError(`Not a finite decimal: ${magnitude}`);
	const [, whole, fraction = '', exponent = '0'] = match;
	const coefficient = `${whole}${fraction}`.replace(/^0+(?=\d)/, '');
	return { coefficient, exponent: Number(exponent) - fraction.length };
}

/** Drops the lowest `count` digits of the coefficient, rounding half up. */
function dropDigits(parts: DecimalParts, count: number): number {
	const padded = parts.coefficient.padStart(count + 1, '0');
	const keep = padded.length - count;
	let kept = BigInt(padded.slice(0, keep));
	if (padded.charCodeAt(keep) >= 53 /* '5' */) kept += 1n;
	return Number(`${kept}e${parts.exponent + count}`);
}

function signed(x: number, magnitude: number): number {
	return x < 0 || Object.is(x, -0) ? -magnitude : magnitude;
}

/** Rounds `x` half up to `places` digits after the decimal point. NaN for non-finite input. */
export function roundToDecimalPlaces(x: number, places: number): number {
	if (!Number.isFinite(x) || !Number.isInteger(places) || places < 0) return NaN;
	const parts = toDecimalParts(Math.abs(x));
	const excess = -places - parts.exponent;
	if (excess <= 0) return x;
	return signed(x, dropDigits(parts, excess));
}

/** Rounds `x` half up to `figures` significant digits. NaN for non-finite input or `figures < 1`. */
export function roundToSignificantFigures(x: number, figures: number): number {
	if (!Number.isFinite(x) || !Number.isInteger(figures) || figures < 1) return NaN;
	const parts = toDecimalParts(Math.abs(x));
	if (parts.coefficient === '0') return x;
	const excess = parts.coefficient.length - figures;
	if (excess <= 0) return x;
	return signed(x, dropDigits(parts, excess));
}
