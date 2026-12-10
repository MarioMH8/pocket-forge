import type { AttributeValues } from '@pocket-forge/attribute/domain';
import { describe, expect, it } from 'bun:test';

import DuelmonCombatBuilder from '../../support/builders/duelmon-combat.builders';
import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';
import { CombatantBuilder } from '../../support/builders/view.builders';
import CombatAccessors from '../../support/helpers/combat.accessors';
import { CombatStateAccessors } from '../../support/helpers/combat-state.accessors';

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

	it('exposes the six stages, the status, and the counters from the started state', () => {
		const combatant = CombatantBuilder.view();

		expect(combatant.statStages()).toEqual({
			accuracy: 0,
			attack: 0,
			defense: 0,
			evasion: 0,
			special: 0,
			speed: 0,
		});
		expect(combatant.status).toBe('none');
		expect(combatant.sleepTurns).toBe(0);
		expect(combatant.toxicCounter).toBe(0);
	});

	it('exposes non-zero stages, status, and counters', () => {
		const combatant = CombatantBuilder.withState({
			accuracyStage: -2,
			attackStage: 3,
			defenseStage: -1,
			evasionStage: 1,
			sleepTurns: 3,
			specialStage: 2,
			speedStage: 0,
			status: 'sleep',
			toxicCounter: 0,
		});

		expect(combatant.statStages()).toEqual({
			accuracy: -2,
			attack: 3,
			defense: -1,
			evasion: 1,
			special: 2,
			speed: 0,
		});
		expect(combatant.attackStage).toBe(3);
		expect(combatant.status).toBe('sleep');
		expect(combatant.sleepTurns).toBe(3);
		expect(combatant.toxicCounter).toBe(0);
	});

	it('saturates a stage or counter outside the declared range', () => {
		const combatant = CombatantBuilder.withState({
			attackStage: 9,
			sleepTurns: -1,
			toxicCounter: 99,
		});

		expect(combatant.attackStage).toBe(6);
		expect(combatant.sleepTurns).toBe(0);
		expect(combatant.toxicCounter).toBe(15);
	});

	it('reads a snapshot without the Phase 3 state as the initial state', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const source = CombatantBuilder.firstCombatant(primitives).attributes;
		const attributes: AttributeValues = {};

		for (const [key, value] of Object.entries(source)) {
			if (!CombatStateAccessors.internalKeys().includes(key)) {
				attributes[key] = value;
			}
		}

		const legacy = CombatantBuilder.view(CombatantBuilder.withAttributes(attributes));

		expect(legacy.statStages()).toEqual({
			accuracy: 0,
			attack: 0,
			defense: 0,
			evasion: 0,
			special: 0,
			speed: 0,
		});
		expect(legacy.status).toBe('none');
		expect(legacy.sleepTurns).toBe(0);
		expect(legacy.toxicCounter).toBe(0);
	});

	it('rejects an unknown or malformed primary status', () => {
		expect(() => CombatantBuilder.withState({ status: 'confusion' }).status).toThrow('invalid status');
		expect(() => CombatantBuilder.withState({ status: 5 }).status).toThrow('invalid status');
	});

	it('rejects a malformed stage or counter instead of coercing it', () => {
		expect(() => CombatantBuilder.withState({ attackStage: 'high' }).attackStage).toThrow('invalid "attackStage"');
		expect(() => CombatantBuilder.withState({ sleepTurns: 'three' }).sleepTurns).toThrow('invalid "sleepTurns"');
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
		const combat = DuelmonCombatBuilder.withoutMovePp(DuelmonCombatStartBuilder.combat());
		const combatant = CombatAccessors.combatant(combat, PLAYER);

		expect(combatant.availableMoves().map(move => move.id)).toEqual([PLAYER_MOVE, OTHER_MOVE]);
		expect(combatant.isMoveAvailable(PLAYER_MOVE)).toBe(true);
	});

	it('reports a missing Move PP attribute as absent', () => {
		const combat = DuelmonCombatBuilder.withoutMovePp(DuelmonCombatStartBuilder.combat());

		expect(CombatAccessors.combatant(combat, PLAYER).optionalMovePp()).toBeUndefined();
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
