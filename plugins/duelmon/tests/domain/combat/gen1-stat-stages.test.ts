import { Gen1StatStages } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

const STAGE_PERCENTAGES = [25, 28, 33, 40, 50, 66, 100, 150, 200, 250, 300, 350, 400];

describe('Gen1StatStages', () => {
	it('maps the six stages to the Gen 1 stat percentages', () => {
		const multipliers = [];

		for (let stage = Gen1StatStages.MIN; stage <= Gen1StatStages.MAX; stage += 1) {
			multipliers.push(Gen1StatStages.statMultiplier(stage));
		}

		expect(multipliers.map(multiplier => multiplier.numerator)).toEqual(STAGE_PERCENTAGES);
		expect(multipliers.every(multiplier => multiplier.denominator === 100)).toBe(true);
	});

	it('truncates the effective stat after applying the stage', () => {
		expect(Gen1StatStages.stat(100, -1)).toBe(66);
		expect(Gen1StatStages.stat(100, 2)).toBe(200);
		expect(Gen1StatStages.stat(57, -1)).toBe(37);
		expect(Gen1StatStages.stat(48, 2)).toBe(96);
	});

	it('applies a delta and saturates it at the -6 and +6 bounds', () => {
		expect(Gen1StatStages.apply(0, 1)).toBe(1);
		expect(Gen1StatStages.apply(4, 3)).toBe(6);
		expect(Gen1StatStages.apply(-5, -2)).toBe(-6);
		expect(Gen1StatStages.apply(6, 2)).toBe(6);
		expect(Gen1StatStages.apply(-6, -1)).toBe(-6);
	});

	it('clamps a stage to the declared range', () => {
		expect(Gen1StatStages.clamp(9)).toBe(6);
		expect(Gen1StatStages.clamp(-9)).toBe(-6);
		expect(Gen1StatStages.clamp(3)).toBe(3);
	});

	it('rejects a stage or delta that is not an integer', () => {
		expect(() => Gen1StatStages.stat(100, 1.5)).toThrow('Gen 1 stage must be an integer, received 1.5');
		expect(() => Gen1StatStages.apply(0, 0.5)).toThrow('Gen 1 stage delta must be an integer, received 0.5');
		expect(() => Gen1StatStages.accuracyStage(0.5, 0)).toThrow(
			'Gen 1 accuracy stage must be an integer, received 0.5'
		);
	});

	it('combines accuracy and evasion into one saturated stage', () => {
		expect(Gen1StatStages.accuracyStage(-1, 0)).toBe(-1);
		expect(Gen1StatStages.accuracyStage(0, 2)).toBe(-2);
		expect(Gen1StatStages.accuracyStage(-6, 6)).toBe(-6);
		expect(Gen1StatStages.accuracyStage(6, -6)).toBe(6);
	});

	it('resolves the accuracy multiplier for positive and negative stages', () => {
		expect(Gen1StatStages.accuracyMultiplier(0)).toEqual({ denominator: 3, numerator: 3 });
		expect(Gen1StatStages.accuracyMultiplier(1)).toEqual({ denominator: 3, numerator: 4 });
		expect(Gen1StatStages.accuracyMultiplier(-1)).toEqual({ denominator: 4, numerator: 3 });
		expect(Gen1StatStages.accuracyMultiplier(6)).toEqual({ denominator: 3, numerator: 9 });
		expect(Gen1StatStages.accuracyMultiplier(-6)).toEqual({ denominator: 9, numerator: 3 });
	});

	it('resolves the effective accuracy and clamps it between 1 and 100', () => {
		expect(Gen1StatStages.accuracy(90, 0, 0)).toBe(90);
		expect(Gen1StatStages.accuracy(90, -1, 0)).toBe(67);
		expect(Gen1StatStages.accuracy(90, 0, 1)).toBe(67);
		expect(Gen1StatStages.accuracy(90, 1, 0)).toBe(100);
		expect(Gen1StatStages.accuracy(10, -6, 0)).toBe(3);
	});

	it('maps dataset stat keys, collapsing special attack and special defense', () => {
		expect(Gen1StatStages.statOf('atk')).toBe('attack');
		expect(Gen1StatStages.statOf('def')).toBe('defense');
		expect(Gen1StatStages.statOf('spa')).toBe('special');
		expect(Gen1StatStages.statOf('spd')).toBe('special');
		expect(Gen1StatStages.statOf('spe')).toBe('speed');
		expect(Gen1StatStages.statOf('accuracy')).toBe('accuracy');
		expect(Gen1StatStages.statOf('evasion')).toBe('evasion');
		expect(Gen1StatStages.statOf('hp')).toBeUndefined();
	});

	it('accepts the neutral stat name as an alias of the dataset key', () => {
		expect(Gen1StatStages.statOf('attack')).toBe('attack');
		expect(Gen1StatStages.statOf('defense')).toBe('defense');
		expect(Gen1StatStages.statOf('special')).toBe('special');
		expect(Gen1StatStages.statOf('speed')).toBe('speed');
	});

	it('resolves the battle attribute key of every stage', () => {
		expect(Gen1StatStages.attributeKey('attack')).toBe('attackStage');
		expect(Gen1StatStages.attributeKey('defense')).toBe('defenseStage');
		expect(Gen1StatStages.attributeKey('special')).toBe('specialStage');
		expect(Gen1StatStages.attributeKey('speed')).toBe('speedStage');
		expect(Gen1StatStages.attributeKey('accuracy')).toBe('accuracyStage');
		expect(Gen1StatStages.attributeKey('evasion')).toBe('evasionStage');
	});

	it('resolves the stat back from a stage attribute key', () => {
		expect(Gen1StatStages.statOfAttributeKey('attackStage')).toBe('attack');
		expect(Gen1StatStages.statOfAttributeKey('defenseStage')).toBe('defense');
		expect(Gen1StatStages.statOfAttributeKey('specialStage')).toBe('special');
		expect(Gen1StatStages.statOfAttributeKey('speedStage')).toBe('speed');
		expect(Gen1StatStages.statOfAttributeKey('accuracyStage')).toBe('accuracy');
		expect(Gen1StatStages.statOfAttributeKey('evasionStage')).toBe('evasion');
		expect(Gen1StatStages.statOfAttributeKey('hp')).toBeUndefined();
	});

	it('recognises the stage attribute keys and rejects any other key', () => {
		expect(Gen1StatStages.isStageAttributeKey('attackStage')).toBe(true);
		expect(Gen1StatStages.isStageAttributeKey('evasionStage')).toBe(true);
		expect(Gen1StatStages.isStageAttributeKey('attack')).toBe(false);
		expect(Gen1StatStages.isStageAttributeKey('status')).toBe(false);
	});
});
