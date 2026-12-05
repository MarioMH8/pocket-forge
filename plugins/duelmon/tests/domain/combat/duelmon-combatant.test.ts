import { describe, expect, it } from 'bun:test';

import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';
import { CombatantBuilder } from '../../support/builders/view.builders';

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
