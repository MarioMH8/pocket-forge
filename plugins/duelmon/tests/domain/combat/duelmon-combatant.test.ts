import { describe, expect, it } from 'bun:test';

import DuelmonCombatBuilder from '../../support/builders/duelmon-combat.builders';
import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';
import { CombatantBuilder } from '../../support/builders/view.builders';
import CombatAccessors from '../../support/helpers/combat.accessors';

const PLAYER = 'player-emberling';
const PLAYER_MOVE = 'ember-burst';
const OTHER_MOVE = 'tackle';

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
		const combat = DuelmonCombatBuilder.withMovePpCurrent(
			DuelmonCombatStartBuilder.combat(),
			PLAYER,
			PLAYER_MOVE,
			0
		);
		const combatant = CombatAccessors.combatant(combat, PLAYER);

		expect(combatant.availableMoves().map(move => move.id)).toEqual([OTHER_MOVE]);
		expect(combatant.isMoveAvailable(PLAYER_MOVE)).toBe(false);
		expect(combatant.isMoveAvailable(OTHER_MOVE)).toBe(true);
	});

	it('keeps the unavailable Move in the full Move list', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(
			DuelmonCombatStartBuilder.combat(),
			PLAYER,
			PLAYER_MOVE,
			0
		);
		const combatant = CombatAccessors.combatant(combat, PLAYER);

		expect(combatant.moves().map(move => move.id)).toEqual([PLAYER_MOVE, OTHER_MOVE]);
	});

	it('has no default Move when every known Move is unavailable', () => {
		const withoutPlayerMove = DuelmonCombatBuilder.withMovePpCurrent(
			DuelmonCombatStartBuilder.combat(),
			PLAYER,
			PLAYER_MOVE,
			0
		);
		const combat = DuelmonCombatBuilder.withMovePpCurrent(withoutPlayerMove, PLAYER, OTHER_MOVE, 0);

		expect(CombatAccessors.combatant(combat, PLAYER).availableMoves()).toEqual([]);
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
