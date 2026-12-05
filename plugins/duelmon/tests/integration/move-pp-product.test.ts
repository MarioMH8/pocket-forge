import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { DuelmonCombat, DuelmonCombatHistory } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { CombatStartBuilder } from '../support/builders/combat-start.builders';
import DuelmonCombatBuilder from '../support/builders/duelmon-combat.builders';
import { TurnOrderScenarioBuilder } from '../support/builders/turn.builders';
import CombatAccessors from '../support/helpers/combat.accessors';

/*
 * Product tests for the Phase 2 Move PP slice (#203).
 *
 * Most scenarios start from the real content contract and compose the real
 * `DuelmonCombatPlugin`, action bindings, rules, and `Gen1UseMoveMechanics`.
 * The loadout, hit, miss, history, and zero-use scenarios rebuild the start
 * snapshot through the shared builders to control content and PP.
 * The suite covers initialization, a hit, a miss, per-Move and per-combatant
 * isolation, serialization, the recorded history, and the absence of the
 * zero-use block that belongs to the next story.
 */

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';
const MISSABLE_MOVE = 'ember-spark';
const TACKLE = 'tackle';
const HIT_SEED = 42;
const MISS_SEED = 4;
const CATALOG_PP: Readonly<Record<string, number>> = {
	'aqua-burst': 25,
	'ember-burst': 25,
	'ember-spark': 25,
	tackle: 35,
};

describe('Move PP product scenarios', () => {
	it('starts every known Move with its current and maximum uses', () => {
		const combat = CombatStartBuilder.started();
		const combatants = DuelmonCombat.fromCombat(combat)
			.groups()
			.flatMap(group => group.combatants());

		for (const combatant of combatants) {
			const movePp = combatant.movePp();

			for (const move of combatant.moves()) {
				const expected = CATALOG_PP[move.id];

				if (expected === undefined) {
					throw new Error(`Missing expected PP for "${move.id}"`);
				}

				expect(movePp.entry(move.id)).toEqual({
					current: expected,
					max: expected,
					moveId: move.id,
				});
			}
		}
	});

	it('spends one use on a hit without touching another Move or combatant', () => {
		const turn = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.combat({ seed: HIT_SEED }),
			PLAYER_MOVE,
			OPPONENT_MOVE
		);
		const combat = turn.resolution.combat;

		expect(turn.actions.map(action => action.actorId)).toEqual([PLAYER, OPPONENT]);
		expect(turn.actions[0]?.missed).toBeUndefined();
		expect(CombatAccessors.movePpCurrent(combat, PLAYER, PLAYER_MOVE)).toBe(24);
		expect(CombatAccessors.movePpCurrent(combat, PLAYER, TACKLE)).toBe(35);
		expect(CombatAccessors.movePpCurrent(combat, OPPONENT, OPPONENT_MOVE)).toBe(24);
		expect(CombatAccessors.movePpCurrent(combat, OPPONENT, TACKLE)).toBe(35);
	});

	it('keeps the uses of each combatant when both use the same Move', () => {
		const turn = TurnOrderScenarioBuilder.resolved(CombatStartBuilder.started(), TACKLE, TACKLE);

		expect(CombatAccessors.movePpCurrent(turn.resolution.combat, PLAYER, TACKLE)).toBe(34);
		expect(CombatAccessors.movePpCurrent(turn.resolution.combat, OPPONENT, TACKLE)).toBe(34);
	});

	it('does not restore spent uses on the next turn', () => {
		const first = TurnOrderScenarioBuilder.resolved(CombatStartBuilder.started(), PLAYER_MOVE, OPPONENT_MOVE);
		const second = TurnOrderScenarioBuilder.resolved(first.resolution.combat, TACKLE, TACKLE);
		const combat = second.resolution.combat;

		expect(CombatAccessors.movePpCurrent(combat, PLAYER, PLAYER_MOVE)).toBe(24);
		expect(CombatAccessors.movePpCurrent(combat, PLAYER, TACKLE)).toBe(34);
		expect(CombatAccessors.movePpCurrent(combat, OPPONENT, OPPONENT_MOVE)).toBe(24);
		expect(CombatAccessors.movePpCurrent(combat, OPPONENT, TACKLE)).toBe(34);
	});

	it('spends one use when the Move misses', () => {
		const combat = TurnOrderScenarioBuilder.combat({
			player: { speed: 100 },
			playerMoves: [MISSABLE_MOVE, TACKLE],
			seed: MISS_SEED,
		});
		const turn = TurnOrderScenarioBuilder.resolved(combat, MISSABLE_MOVE, OPPONENT_MOVE);

		expect(turn.actions[0]?.actorId).toBe(PLAYER);
		expect(turn.actions[0]?.missed).toBe(true);
		expect(CombatAccessors.movePpCurrent(turn.resolution.combat, PLAYER, MISSABLE_MOVE)).toBe(24);
		expect(CombatAccessors.movePpCurrent(turn.resolution.combat, PLAYER, TACKLE)).toBe(35);
	});

	it('keeps the spent uses in the state and across serialization', () => {
		const start = CombatStartBuilder.started();
		const turn = TurnOrderScenarioBuilder.resolved(start, PLAYER_MOVE, OPPONENT_MOVE);
		const successor = turn.resolution.combat;
		const restored = CombatEntity.fromPrimitives(successor.toPrimitives());
		const history = DuelmonCombatHistory.start(start).recordTurn(turn);
		const restoredHistory = DuelmonCombatHistory.fromPrimitives(history.toPrimitives());

		expect(restored.toPrimitives()).toEqual(successor.toPrimitives());
		expect(CombatAccessors.movePpCurrent(restored, PLAYER, PLAYER_MOVE)).toBe(24);
		expect(CombatAccessors.movePpCurrent(restored, OPPONENT, OPPONENT_MOVE)).toBe(24);
		expect(restoredHistory.toPrimitives()).toEqual(history.toPrimitives());
	});

	it('records the remaining uses of every resolved action', () => {
		const start = CombatStartBuilder.started();
		const turn = TurnOrderScenarioBuilder.resolved(start, PLAYER_MOVE, OPPONENT_MOVE);
		const entries = DuelmonCombatHistory.start(start).recordTurn(turn).entries();

		expect(entries.map(entry => entry.kind)).toEqual(['start', 'action', 'action']);
		expect(entries[1]?.text).toContain('ember-burst has 24/25 uses left.');
		expect(entries[2]?.text).toContain('aqua-burst has 24/25 uses left.');
		expect(entries[1]?.text).toContain('PP 24/25');
	});

	it('still declares and resolves a Move with zero uses in this story', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, PLAYER_MOVE, 0);
		const turn = TurnOrderScenarioBuilder.resolved(combat, PLAYER_MOVE, OPPONENT_MOVE);

		expect(turn.actions[0]?.actorId).toBe(PLAYER);
		expect(turn.actions[0]?.moveId).toBe(PLAYER_MOVE);
		expect(turn.actions[0]?.missed).toBeUndefined();
		expect(turn.actions[1]?.actorId).toBe(OPPONENT);
		expect(CombatAccessors.movePpCurrent(turn.resolution.combat, PLAYER, PLAYER_MOVE)).toBe(0);
	});
});
