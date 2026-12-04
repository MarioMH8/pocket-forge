import { DuelmonCombatStartMother } from '@pocket-forge/duelmon/mother/domain';
import { describe, expect, it } from 'bun:test';

import { CombatantFixture } from '../../support/fixtures/view.fixtures';

describe('DuelmonCombatant', () => {
	it('exposes the battle attributes as typed getters', () => {
		const combatant = CombatantFixture.view();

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
		const combatant = CombatantFixture.view();

		expect(combatant.species().types).toEqual(['Fire']);
		expect(combatant.moves().map(move => move.id)).toEqual(['ember-burst', 'tackle']);
	});

	it('reports a fainted combatant', () => {
		const primitives = DuelmonCombatStartMother.primitives();
		const attributes = { ...CombatantFixture.firstCombatant(primitives).attributes, hp: 0 };

		expect(CombatantFixture.view(CombatantFixture.withAttributes(attributes)).isFainted).toBe(true);
	});

	it('throws when a battle attribute is missing', () => {
		const primitives = DuelmonCombatStartMother.primitives();
		const attributes = { ...CombatantFixture.firstCombatant(primitives).attributes };

		delete attributes['attack'];

		expect(() => CombatantFixture.view(CombatantFixture.withAttributes(attributes)).attack).toThrow();
	});
});
