import { describe, expect, it } from 'bun:test';
import { roundToDecimalPlaces, roundToSignificantFigures } from '../src/eval/decimal-round.js';

describe('roundToDecimalPlaces', () => {
	const cases: Array<[number, number, number]> = [
		[3.175, 2, 3.18],
		[1.005, 2, 1.01],
		[2.5, 0, 3],
		[-2.5, 0, -3],
		[9.995, 2, 10],
		[0.0049, 2, 0],
		[1e-7, 6, 0],
		[5e-7, 6, 0.000001],
		[1.5e21, 2, 1.5e21],
		[12.3, 4, 12.3],
	];
	for (const [x, places, expected] of cases) {
		it(`${x} to ${places} places is ${expected}`, () => {
			expect(roundToDecimalPlaces(x, places)).toBe(expected);
		});
	}

	it('keeps the sign of a negative value that rounds to zero', () => {
		expect(Object.is(roundToDecimalPlaces(-0.0049, 2), -0)).toBe(true);
	});

	it('is NaN for non-finite input or negative places', () => {
		expect(roundToDecimalPlaces(Number.POSITIVE_INFINITY, 2)).toBeNaN();
		expect(roundToDecimalPlaces(1.5, -1)).toBeNaN();
	});
});

describe('roundToSignificantFigures', () => {
	const cases: Array<[number, number, number]> = [
		[3.175, 3, 3.18],
		[999.5, 3, 1000],
		[0.00012345, 3, 0.000123],
		[-123456, 2, -120000],
		[0.045, 1, 0.05],
		[0, 3, 0],
		[1.5e21, 1, 2e21],
	];
	for (const [x, figures, expected] of cases) {
		it(`${x} to ${figures} figures is ${expected}`, () => {
			expect(roundToSignificantFigures(x, figures)).toBe(expected);
		});
	}

	it('is NaN below one figure', () => {
		expect(roundToSignificantFigures(12, 0)).toBeNaN();
	});
});
