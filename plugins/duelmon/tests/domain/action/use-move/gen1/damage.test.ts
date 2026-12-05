import { Gen1Damage } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

const BASE_INPUT = {
	attack: 100,
	defense: 100,
	level: 50,
	power: 80,
	randomFactor: 255,
	stab: false,
	typeMultipliers: [1],
} as const;

describe('Gen1Damage.calculate', () => {
	it('computes the Gen 1 base damage with integer truncation', () => {
		expect(Gen1Damage.calculate(BASE_INPUT).amount).toBe(37);
		expect(Gen1Damage.calculate({ ...BASE_INPUT, randomFactor: 217 }).amount).toBe(31);
	});

	it('truncates at each step of the formula', () => {
		expect(
			Gen1Damage.calculate({
				attack: 50,
				defense: 60,
				level: 5,
				power: 40,
				randomFactor: 255,
				stab: false,
				typeMultipliers: [1],
			}).amount
		).toBe(4);
	});

	it('applies the STAB multiplier', () => {
		expect(Gen1Damage.calculate({ ...BASE_INPUT, stab: true }).amount).toBe(55);
	});

	it('applies type effectiveness', () => {
		expect(Gen1Damage.calculate({ ...BASE_INPUT, typeMultipliers: [2] }).amount).toBe(74);
		expect(Gen1Damage.calculate({ ...BASE_INPUT, typeMultipliers: [0.5] }).amount).toBe(18);
	});

	it('truncates after each defender-type multiplier', () => {
		// Ice against Water/Flying: floor(37 * 0.5) = 18, then floor(18 * 2) = 36.
		expect(Gen1Damage.calculate({ ...BASE_INPUT, typeMultipliers: [0.5, 2] }).amount).toBe(36);
		expect(Gen1Damage.calculate({ ...BASE_INPUT, typeMultipliers: [2, 0.5] }).amount).toBe(37);
	});

	it('returns zero for an immune matchup', () => {
		expect(Gen1Damage.calculate({ ...BASE_INPUT, typeMultipliers: [0] }).amount).toBe(0);
		expect(Gen1Damage.calculate({ ...BASE_INPUT, typeMultipliers: [1, 0] }).amount).toBe(0);
	});

	it('deals at least one damage to a non-immune target', () => {
		expect(
			Gen1Damage.calculate({
				attack: 1,
				defense: 255,
				level: 1,
				power: 1,
				randomFactor: 217,
				stab: false,
				typeMultipliers: [0.5],
			}).amount
		).toBe(1);
	});
});
