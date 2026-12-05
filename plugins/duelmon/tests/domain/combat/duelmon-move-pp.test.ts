import type { AttributeValues } from '@pocket-forge/attribute/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { DuelmonCombatAttributes, DuelmonMovePp } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { MoveBuilder } from '../../support/builders/catalog.builders';
import DuelmonCombatBuilder from '../../support/builders/duelmon-combat.builders';
import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';
import CombatAccessors from '../../support/helpers/combat.accessors';

const ENTRIES = [
	{ current: 25, max: 25, moveId: 'ember-burst' },
	{ current: 17, max: 35, moveId: 'tackle' },
] as const;

describe('DuelmonMovePp', () => {
	it('defines one required record per Move with its current and maximum uses', () => {
		const definition = DuelmonMovePp.DEFINITION;

		expect(definition.key).toBe('movePp');
		expect(definition.type).toBe('array');
		expect(definition.required).toBe(true);
		expect(definition.constraints.maxLength).toBe(4);
		expect(definition.constraints.itemDefinition?.constraints.fields?.map(field => field.key)).toEqual([
			'moveId',
			'current',
			'max',
		]);
	});

	it('hydrates plain records and serializes them back', () => {
		const state = DuelmonMovePp.fromPrimitives(ENTRIES);

		expect(state.entries).toEqual(ENTRIES);
		expect(state.toPrimitives()).toEqual(ENTRIES);
	});

	it('reads one Move record', () => {
		const state = DuelmonMovePp.fromPrimitives(ENTRIES);

		expect(state.entry('tackle')).toEqual(ENTRIES[1]);
		expect(state.entry('shade')).toBeUndefined();
	});

	it('builds one record per known Move from the catalog maximum', () => {
		const moves = [MoveBuilder.catalogMove('ember-burst'), MoveBuilder.catalogMove('tackle')];
		const state = DuelmonMovePp.fromMoves(moves);

		expect(state.toPrimitives()).toEqual([
			{ current: 25, max: 25, moveId: 'ember-burst' },
			{ current: 35, max: 35, moveId: 'tackle' },
		]);
	});

	it('reads the state from a combatant attribute map', () => {
		const values: AttributeValues = { [DuelmonMovePp.KEY]: [...ENTRIES] };

		expect(DuelmonMovePp.fromValues(values, 'DuelmonCombatant "player"').entries).toEqual(ENTRIES);
	});

	it('does not expose its internal records', () => {
		const state = DuelmonMovePp.fromPrimitives(ENTRIES);
		const primitives = state.toPrimitives() as unknown as { current: number }[];
		const [first] = primitives;

		if (!first) {
			throw new Error('Missing first Move PP record');
		}

		first.current = 0;

		expect(state.entries[0]?.current).toBe(25);
	});

	it('rejects a repeated Move', () => {
		expect(() => DuelmonMovePp.fromPrimitives([...ENTRIES, { current: 35, max: 35, moveId: 'tackle' }])).toThrow(
			'more than once'
		);
	});

	it('rejects current uses above the maximum', () => {
		expect(() => DuelmonMovePp.fromPrimitives([{ current: 36, max: 35, moveId: 'tackle' }])).toThrow(
			'above the maximum'
		);
	});

	it('rejects fractional uses', () => {
		expect(() => DuelmonMovePp.fromPrimitives([{ current: 1.5, max: 2, moveId: 'tackle' }])).toThrow(
			'whole current and maximum uses'
		);
	});

	it('rejects malformed records and a missing attribute', () => {
		expect(() => DuelmonMovePp.fromPrimitives([{ current: 25, max: 25, moveId: '' }] as never)).toThrow('moveId');

		expect(() => DuelmonMovePp.fromValues({}, 'DuelmonCombatant "player"')).toThrow('movePp');
	});
});

describe('DuelmonCombatAttributes.consumeMovePp', () => {
	it('spends one use of the used Move without mutating the input', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const before = structuredClone(primitives);
		const next = CombatEntity.fromPrimitives(
			DuelmonCombatAttributes.consumeMovePp(primitives, 'player-emberling', 'ember-burst')
		);

		expect(CombatAccessors.movePpCurrent(next, 'player-emberling', 'ember-burst')).toBe(24);
		expect(primitives).toEqual(before);
	});

	it('does not spend another Move or another combatant', () => {
		const next = CombatEntity.fromPrimitives(
			DuelmonCombatAttributes.consumeMovePp(
				DuelmonCombatStartBuilder.primitives(),
				'player-emberling',
				'ember-burst'
			)
		);

		expect(CombatAccessors.movePpCurrent(next, 'player-emberling', 'tackle')).toBe(35);
		expect(CombatAccessors.movePpCurrent(next, 'opponent-aquafin', 'aqua-burst')).toBe(25);
		expect(CombatAccessors.movePpCurrent(next, 'opponent-aquafin', 'tackle')).toBe(35);
	});

	it('clamps the current uses at zero', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(
			DuelmonCombatStartBuilder.combat(),
			'player-emberling',
			'ember-burst',
			0
		);
		const next = CombatEntity.fromPrimitives(
			DuelmonCombatAttributes.consumeMovePp(combat.toPrimitives(), 'player-emberling', 'ember-burst')
		);

		expect(CombatAccessors.movePpCurrent(next, 'player-emberling', 'ember-burst')).toBe(0);
	});

	it('leaves the state unchanged when the Move has no record', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const before = structuredClone(primitives);

		expect(DuelmonCombatAttributes.consumeMovePp(primitives, 'player-emberling', 'shade')).toEqual(primitives);
		expect(primitives).toEqual(before);
	});
});
