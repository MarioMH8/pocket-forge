import { AttributeMap } from '@pocket-forge/attribute/domain';
import { Gen1BattleState } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

const STAGE_KEYS = [
	'accuracyStage',
	'attackStage',
	'defenseStage',
	'evasionStage',
	'specialStage',
	'speedStage',
] as const;

describe('Gen1BattleState', () => {
	it('defines the six stat stages in the -6..+6 range with zero as initial value', () => {
		expect(Object.keys(Gen1BattleState.STAGE_DEFINITIONS)).toEqual([
			'accuracy',
			'attack',
			'defense',
			'evasion',
			'special',
			'speed',
		]);

		for (const stat of Gen1BattleState.STATS) {
			const definition = Gen1BattleState.STAGE_DEFINITIONS[stat];

			expect(definition.key).toBe(Gen1BattleState.STAGE_ATTRIBUTE_KEYS[stat]);
			expect(definition.type).toBe('number');
			expect(definition.required).toBe(true);
			expect(definition.defaultValue).toBe(0);
			expect(definition.constraints).toMatchObject({ max: 6, min: -6 });
		}
	});

	it('defines one primary status with the Gen 1 values and none as initial value', () => {
		const definition = Gen1BattleState.STATUS_DEFINITION;

		expect(definition.key).toBe('status');
		expect(definition.type).toBe('enum');
		expect(definition.required).toBe(true);
		expect(definition.defaultValue).toBe('none');
		expect(definition.constraints.validValues).toEqual([
			'none',
			'burn',
			'freeze',
			'paralysis',
			'poison',
			'sleep',
			'toxic',
		]);
	});

	it('defines the sleep turns and toxic counter with their initial values', () => {
		expect(Gen1BattleState.SLEEP_TURNS_DEFINITION).toMatchObject({
			defaultValue: 0,
			key: 'sleepTurns',
			required: true,
			type: 'number',
		});
		expect(Gen1BattleState.SLEEP_TURNS_DEFINITION.constraints).toMatchObject({ max: 7, min: 0 });
		expect(Gen1BattleState.TOXIC_COUNTER_DEFINITION).toMatchObject({
			defaultValue: 0,
			key: 'toxicCounter',
			required: true,
			type: 'number',
		});
		expect(Gen1BattleState.TOXIC_COUNTER_DEFINITION.constraints).toMatchObject({ max: 15, min: 0 });
	});

	it('composes every definition in the battle state bundle', () => {
		expect(Gen1BattleState.DEFINITIONS.map(definition => definition.key)).toEqual([
			...STAGE_KEYS,
			'status',
			'sleepTurns',
			'toxicCounter',
		]);
	});

	it('starts every combatant with zero stages, no status, and zero counters', () => {
		expect(Gen1BattleState.initialValues()).toEqual({
			accuracyStage: 0,
			attackStage: 0,
			defenseStage: 0,
			evasionStage: 0,
			sleepTurns: 0,
			specialStage: 0,
			speedStage: 0,
			status: 'none',
			toxicCounter: 0,
		});
	});

	it('is validated by the attribute schema and survives serialization', () => {
		const values = Gen1BattleState.initialValues();
		const map = AttributeMap.create(values, [...Gen1BattleState.DEFINITIONS], 'Combatant');
		const serialized = structuredClone(map.toPrimitives());

		expect(serialized).toEqual(values);
	});

	it('accepts the stage boundaries and rejects values outside them', () => {
		for (const stat of Gen1BattleState.STATS) {
			const definition = Gen1BattleState.STAGE_DEFINITIONS[stat];

			expect(definition.validateValue(-6)).toBeUndefined();
			expect(definition.validateValue(6)).toBeUndefined();
			expect(definition.validateValue(-7)?.message).toContain('below minimum');
			expect(definition.validateValue(7)?.message).toContain('exceeds maximum');
		}
	});

	it('rejects unknown statuses and counter values outside their range', () => {
		expect(Gen1BattleState.STATUS_DEFINITION.validateValue('none')).toBeUndefined();
		expect(Gen1BattleState.STATUS_DEFINITION.validateValue('confusion')).toBeDefined();
		expect(Gen1BattleState.SLEEP_TURNS_DEFINITION.validateValue(0)).toBeUndefined();
		expect(Gen1BattleState.SLEEP_TURNS_DEFINITION.validateValue(7)).toBeUndefined();
		expect(Gen1BattleState.SLEEP_TURNS_DEFINITION.validateValue(8)).toBeDefined();
		expect(Gen1BattleState.TOXIC_COUNTER_DEFINITION.validateValue(15)).toBeUndefined();
		expect(Gen1BattleState.TOXIC_COUNTER_DEFINITION.validateValue(16)).toBeDefined();
	});

	it('does not expose the shared initial values', () => {
		const values = Gen1BattleState.initialValues();

		values['status'] = 'burn';

		expect(Gen1BattleState.initialValues()['status']).toBe('none');
	});

	it('recognizes the Gen 1 primary statuses', () => {
		for (const status of ['none', 'burn', 'freeze', 'paralysis', 'poison', 'sleep', 'toxic']) {
			expect(Gen1BattleState.isStatus(status)).toBe(true);
		}

		expect(Gen1BattleState.isStatus('confusion')).toBe(false);
	});
});
