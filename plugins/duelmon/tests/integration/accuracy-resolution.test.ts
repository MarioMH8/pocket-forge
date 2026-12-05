import { describe, expect, it } from 'bun:test';

import { TurnOrderScenarioBuilder } from '../support/builders/turn.builders';
import CombatAccessors from '../support/helpers/combat.accessors';

/*
 * Integration coverage for the Phase 2 accuracy path (#195).
 *
 * These scenarios start from the real content contract and use the real
 * `DuelmonCombatPlugin`, action bindings, rules, and `Gen1UseMoveMechanics`.
 * They prove the miss branch: no damage or faint, the other action still
 * resolves, the combat random state advances and is kept, the result repeats,
 * and accuracy or evasion stages are not applied.
 */

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const MISSABLE_MOVE = 'ember-spark';
const OPPONENT_MOVE = 'aqua-burst';
const MISS_SEED = 4;
const HIT_SEED = 42;
const MISSABLE_ACCURACY = 0.9;
const MIN_RANDOM_FACTOR = 217;
const MAX_RANDOM_FACTOR = 255;
const PLAYER_HP = 99;
const OPPONENT_HP = 104;

describe('Phase 2 accuracy resolution', () => {
	it('applies no damage or faint when the move misses', () => {
		const turn = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: MISS_SEED }),
			MISSABLE_MOVE
		);
		const [miss] = turn.actions;

		expect(miss?.actorId).toBe(PLAYER);
		expect(miss?.moveId).toBe(MISSABLE_MOVE);
		expect(miss?.damage).toBeUndefined();
		expect(miss?.effectiveness).toBeUndefined();
		expect(turn.resolution.events[0]?.type).toBe('move-missed');
		expect(CombatAccessors.hpOf(turn.resolution.combat, OPPONENT)).toBe(OPPONENT_HP);
		expect(turn.resolution.combat.status).toBe('active');
	});

	it('resolves the other action after the first move misses', () => {
		const turn = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: MISS_SEED }),
			MISSABLE_MOVE
		);
		const [miss, response] = turn.actions;

		expect(miss?.actorId).toBe(PLAYER);
		expect(miss?.damage).toBeUndefined();
		expect(response?.actorId).toBe(OPPONENT);
		expect(response?.moveId).toBe(OPPONENT_MOVE);
		expect(response?.damage).toBeGreaterThan(0);
		expect(CombatAccessors.hpOf(turn.resolution.combat, PLAYER)).toBeLessThan(PLAYER_HP);
		expect(turn.resolution.events.map(event => event.type)).toEqual(['move-missed', 'move-used']);
	});

	it('resolves a hit normally with the same move and content', () => {
		const turn = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: HIT_SEED }),
			MISSABLE_MOVE
		);
		const [hit] = turn.actions;

		expect(hit?.actorId).toBe(PLAYER);
		expect(hit?.damage).toBeGreaterThan(0);
		expect(hit?.effectiveness).toBe(0.5);
		expect(turn.resolution.events[0]?.type).toBe('move-used');
		expect(CombatAccessors.hpOf(turn.resolution.combat, OPPONENT)).toBeLessThan(OPPONENT_HP);
	});

	it('advances the random state for the miss and keeps it in the successor combat', () => {
		const combat = TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: MISS_SEED });
		const [accuracyHit, afterAccuracy] = combat.randomPocket.chance(MISSABLE_ACCURACY);
		const [, afterOpponentDamage] = afterAccuracy.nextInt(MIN_RANDOM_FACTOR, MAX_RANDOM_FACTOR);
		const turn = TurnOrderScenarioBuilder.resolved(combat, MISSABLE_MOVE);

		expect(accuracyHit).toBe(false);
		expect(turn.resolution.combat.randomPocket.toPrimitives()).toEqual(afterOpponentDamage.toPrimitives());
		expect(turn.resolution.combat.randomPocket.toPrimitives()).not.toEqual(combat.randomPocket.toPrimitives());
	});

	it('produces the same result from the same start and declarations', () => {
		const combat = TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: MISS_SEED });
		const before = combat.toPrimitives();
		const first = TurnOrderScenarioBuilder.resolved(combat, MISSABLE_MOVE);
		const second = TurnOrderScenarioBuilder.resolved(combat, MISSABLE_MOVE);

		expect(first.actions).toEqual(second.actions);
		expect(first.resolution.events).toEqual(second.resolution.events);
		expect(first.resolution.combat.toPrimitives()).toEqual(second.resolution.combat.toPrimitives());
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('does not apply accuracy or evasion stages', () => {
		const plain = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: MISS_SEED }),
			MISSABLE_MOVE
		);
		const staged = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({
				opponentAttributes: { evasionStage: 6 },
				playerAttributes: { accuracyStage: -6 },
				playerMove: MISSABLE_MOVE,
				seed: MISS_SEED,
			}),
			MISSABLE_MOVE
		);

		expect(staged.actions.map(action => [action.actorId, action.moveId, action.damage])).toEqual(
			plain.actions.map(action => [action.actorId, action.moveId, action.damage])
		);
		expect(staged.resolution.events).toEqual(plain.resolution.events);
		expect(CombatAccessors.hpOf(staged.resolution.combat, OPPONENT)).toBe(
			CombatAccessors.hpOf(plain.resolution.combat, OPPONENT)
		);
	});
});
