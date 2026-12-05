import type { AttributeRecord } from '@pocket-forge/attribute/domain';
import type { DuelmonCombatant } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';
import { CombatantBuilder } from '../../support/builders/view.builders';

const viewWithUses = (current: number, moveId = 'ember-burst'): DuelmonCombatant => {
	const primitives = DuelmonCombatStartBuilder.primitives();
	const attributes = { ...CombatantBuilder.firstCombatant(primitives).attributes };
	const movePp = attributes['movePp'];

	if (!Array.isArray(movePp)) {
		throw new TypeError('The start combatant is missing its Move PP');
	}

	attributes['movePp'] = (movePp as AttributeRecord[]).map(record =>
		record['moveId'] === moveId ? { ...record, current } : record
	);

	return CombatantBuilder.view(CombatantBuilder.withAttributes(attributes));
};

describe('DuelmonCombatant', () => {
	it('exposes the battle attributes as typed getters', () => {
		const combatant = CombatantBuilder.view();

		expect(combatant.id).toBe('player-emberling');
		expect(combatant.groupId).toBe('player');
		expect(combatant.level).toBe(50);
		expect(combatant.hp).toBe(99);
		expect(combatant.maxHp).toBe(99);
		expect(combatant.attack).toBe(57);
		expect(combatant.defense).toBe(48);
		expect(combatant.special).toBe(65);
		expect(combatant.speed).toBe(70);
		expect(combatant.isFainted).toBe(false);
	});

	it('exposes the embedded species and loadout moves', () => {
		const combatant = CombatantBuilder.view();

		expect(combatant.species().types).toEqual(['Fire']);
		expect(combatant.moves().map(move => move.id)).toEqual(['ember-burst', 'tackle']);
	});

	it('exposes the Move PP of every known Move', () => {
		const combatant = CombatantBuilder.view();

		expect(combatant.movePp().entries).toEqual([
			{ current: 25, max: 25, moveId: 'ember-burst' },
			{ current: 35, max: 35, moveId: 'tackle' },
		]);
	});

	it('lists every known Move with uses left as available', () => {
		const combatant = CombatantBuilder.view();

		expect(combatant.availableMoves().map(move => move.id)).toEqual(['ember-burst', 'tackle']);
		expect(combatant.isMoveAvailable('ember-burst')).toBe(true);
		expect(combatant.isMoveAvailable('tackle')).toBe(true);
	});

	it('excludes a Move with no uses left from the available Moves', () => {
		const combatant = viewWithUses(0);

		expect(combatant.availableMoves().map(move => move.id)).toEqual(['tackle']);
		expect(combatant.isMoveAvailable('ember-burst')).toBe(false);
		expect(combatant.isMoveAvailable('tackle')).toBe(true);
	});

	it('keeps the unavailable Move in the full Move list', () => {
		const combatant = viewWithUses(0);

		expect(combatant.moves().map(move => move.id)).toEqual(['ember-burst', 'tackle']);
	});

	it('has no default Move when every known Move is unavailable', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const attributes = { ...CombatantBuilder.firstCombatant(primitives).attributes };
		const movePp = attributes['movePp'];

		if (!Array.isArray(movePp)) {
			throw new TypeError('The start combatant is missing its Move PP');
		}

		attributes['movePp'] = (movePp as AttributeRecord[]).map(record => ({ ...record, current: 0 }));

		const combatant = CombatantBuilder.view(CombatantBuilder.withAttributes(attributes));

		expect(combatant.availableMoves()).toEqual([]);
	});

	it('keeps every Move available when the snapshot does not track Move PP', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const attributes = { ...CombatantBuilder.firstCombatant(primitives).attributes };

		delete attributes['movePp'];

		const combatant = CombatantBuilder.view(CombatantBuilder.withAttributes(attributes));

		expect(combatant.availableMoves().map(move => move.id)).toEqual(['ember-burst', 'tackle']);
		expect(combatant.isMoveAvailable('ember-burst')).toBe(true);
	});

	it('reports a missing Move PP attribute as absent', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const attributes = { ...CombatantBuilder.firstCombatant(primitives).attributes };

		delete attributes['movePp'];

		expect(CombatantBuilder.view(CombatantBuilder.withAttributes(attributes)).optionalMovePp()).toBeUndefined();
	});

	it('reports a fainted combatant', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const attributes = { ...CombatantBuilder.firstCombatant(primitives).attributes, hp: 0 };

		expect(CombatantBuilder.view(CombatantBuilder.withAttributes(attributes)).isFainted).toBe(true);
	});

	it('throws when a battle attribute is missing', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const attributes = { ...CombatantBuilder.firstCombatant(primitives).attributes };

		delete attributes['attack'];

		expect(() => CombatantBuilder.view(CombatantBuilder.withAttributes(attributes)).attack).toThrow();
	});
});
