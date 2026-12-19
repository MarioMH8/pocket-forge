import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { DuelmonCombatHistory } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { TurnOrderScenarioBuilder } from '../support/builders/turn.builders';
import CombatAccessors from '../support/helpers/combat.accessors';

/*
 * Product tests for the Phase 2 accuracy slice (#197).
 *
 * Every scenario starts from the real content contract and composes the real
 * `DuelmonCombatPlugin`, action bindings, rules, and `Gen1UseMoveMechanics`.
 * The suite covers a hit, a miss, an always-hitting Move, the random state, the
 * other action of the turn, the recorded history, repeatability, and the
 * absence of Phase 3 accuracy or evasion stages.
 */

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const MISSABLE_MOVE = 'ember-spark';
const ALWAYS_HITS_MOVE = 'ember-burst';
const FULL_ACCURACY_MOVE = 'shade';
const OPPONENT_MOVE = 'aqua-burst';
const HIT_SEED = 42;
const MISS_SEED = 4;
const MISSABLE_ACCURACY = 0.9;
const MIN_RANDOM_FACTOR = 217;
const MAX_RANDOM_FACTOR = 255;
const PLAYER_HP = 99;
const OPPONENT_HP = 104;

describe('Phase 2 accuracy product scenarios', () => {
	it('hits with a move below full accuracy and applies its normal damage', () => {
		const turn = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: HIT_SEED }),
			MISSABLE_MOVE
		);
		const [hit] = turn.actions;

		expect(hit?.actorId).toBe(PLAYER);
		expect(hit?.moveId).toBe(MISSABLE_MOVE);
		expect(hit?.missed).toBeUndefined();
		expect(hit?.damage).toBeGreaterThan(0);
		expect(hit?.effectiveness).toBe(0.5);
		expect(turn.resolution.events[0]?.type).toBe('move-used');
		expect(CombatAccessors.hpOf(turn.resolution.combat, OPPONENT)).toBeLessThan(OPPONENT_HP);
	});

	it('misses without damage or effects', () => {
		const turn = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: MISS_SEED }),
			MISSABLE_MOVE
		);
		const [miss] = turn.actions;

		expect(miss?.actorId).toBe(PLAYER);
		expect(miss?.moveId).toBe(MISSABLE_MOVE);
		expect(miss?.missed).toBe(true);
		expect(miss?.damage).toBeUndefined();
		expect(miss?.effectiveness).toBeUndefined();
		expect(turn.resolution.events[0]?.type).toBe('move-missed');
		expect(CombatAccessors.hpOf(turn.resolution.combat, OPPONENT)).toBe(OPPONENT_HP);
		expect(turn.resolution.events.map(event => event.type)).toEqual(['move-missed', 'move-used']);
	});

	it('does not consume an accuracy draw for an always-hitting or full-accuracy move', () => {
		for (const move of [ALWAYS_HITS_MOVE, FULL_ACCURACY_MOVE]) {
			const combat = TurnOrderScenarioBuilder.accuracyCombat({ playerMove: move, seed: HIT_SEED });
			const turn = TurnOrderScenarioBuilder.resolved(combat, move);
			const [firstFactor, afterFirstDamage] = combat.randomPocket.nextInt(MIN_RANDOM_FACTOR, MAX_RANDOM_FACTOR);
			const [secondFactor, afterSecondDamage] = afterFirstDamage.nextInt(MIN_RANDOM_FACTOR, MAX_RANDOM_FACTOR);

			expect(firstFactor).toBeGreaterThanOrEqual(MIN_RANDOM_FACTOR);
			expect(secondFactor).toBeGreaterThanOrEqual(MIN_RANDOM_FACTOR);
			expect(turn.actions[0]?.missed).toBeUndefined();
			expect(turn.actions[0]?.damage).toBeGreaterThan(0);
			expect(turn.resolution.combat.randomPocket.toPrimitives()).toEqual(afterSecondDamage.toPrimitives());
		}

		const alwaysHits = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({ playerMove: ALWAYS_HITS_MOVE, seed: HIT_SEED }),
			ALWAYS_HITS_MOVE
		);
		const missable = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: HIT_SEED }),
			MISSABLE_MOVE
		);

		expect(missable.resolution.combat.randomPocket.toPrimitives()).not.toEqual(
			alwaysHits.resolution.combat.randomPocket.toPrimitives()
		);
	});

	it('advances the random state for the accuracy draw and keeps it in the combat', () => {
		const combat = TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: MISS_SEED });
		const [accuracyHit, afterAccuracy] = combat.randomPocket.chance(MISSABLE_ACCURACY);
		const [, afterOpponentDamage] = afterAccuracy.nextInt(MIN_RANDOM_FACTOR, MAX_RANDOM_FACTOR);
		const turn = TurnOrderScenarioBuilder.resolved(combat, MISSABLE_MOVE);

		expect(accuracyHit).toBe(false);
		expect(turn.resolution.combat.randomPocket.toPrimitives()).toEqual(afterOpponentDamage.toPrimitives());
		expect(turn.resolution.combat.randomPocket.toPrimitives()).not.toEqual(combat.randomPocket.toPrimitives());
	});

	it('keeps a low-HP target standing when the move misses', () => {
		const combat = TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: MISS_SEED });
		const primitives = combat.toPrimitives();
		const opponent = primitives.groups
			.flatMap(group => group.combatants)
			.find(combatant => combatant.id === OPPONENT);

		if (!opponent) {
			throw new Error(`Missing combatant "${OPPONENT}"`);
		}

		opponent.attributes['hp'] = 1;

		const lowHpCombat = CombatEntity.fromPrimitives(primitives);
		const turn = TurnOrderScenarioBuilder.resolved(lowHpCombat, MISSABLE_MOVE);
		const entries = DuelmonCombatHistory.start(lowHpCombat).recordTurn(turn).entries();

		expect(turn.actions[0]?.missed).toBe(true);
		expect(CombatAccessors.hpOf(turn.resolution.combat, OPPONENT)).toBe(1);
		expect(turn.resolution.combat.status).toBe('active');
		expect(entries.some(entry => entry.kind === 'faint')).toBe(false);
	});

	it('resolves the other action when the first move misses', () => {
		const turn = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: MISS_SEED }),
			MISSABLE_MOVE
		);
		const [, response] = turn.actions;

		expect(turn.actions[0]?.missed).toBe(true);
		expect(response?.actorId).toBe(OPPONENT);
		expect(response?.moveId).toBe(OPPONENT_MOVE);
		expect(response?.damage).toBeGreaterThan(0);
		expect(CombatAccessors.hpOf(turn.resolution.combat, PLAYER)).toBeLessThan(PLAYER_HP);
	});

	it('reproduces the same hit, miss, and final state from the same start and declarations', () => {
		for (const seed of [HIT_SEED, MISS_SEED]) {
			const combat = TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed });
			const before = combat.toPrimitives();
			const first = TurnOrderScenarioBuilder.resolved(combat, MISSABLE_MOVE);
			const second = TurnOrderScenarioBuilder.resolved(combat, MISSABLE_MOVE);

			expect(first.actions).toEqual(second.actions);
			expect(first.resolution.events).toEqual(second.resolution.events);
			expect(first.resolution.combat.toPrimitives()).toEqual(second.resolution.combat.toPrimitives());
			expect(combat.toPrimitives()).toEqual(before);
		}
	});

	it('explains the miss in the history and records no damage', () => {
		const combat = TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: MISS_SEED });
		const turn = TurnOrderScenarioBuilder.resolved(combat, MISSABLE_MOVE);
		const entries = DuelmonCombatHistory.start(combat).recordTurn(turn).entries();
		const miss = entries[1];

		expect(entries.map(entry => entry.kind)).toEqual(['start', 'action', 'action']);
		expect(miss?.action).toMatchObject({ missed: true, moveId: MISSABLE_MOVE, targetId: OPPONENT });
		expect(miss?.action?.damage).toBeUndefined();
		expect(miss?.action?.effectiveness).toBeUndefined();
		expect(miss?.text).toContain('It missed.');
		expect(miss?.text).not.toContain('It dealt');
		expect(miss?.text).not.toContain('no effect');
		expect(entries.some(entry => entry.kind === 'faint')).toBe(false);
	});

	it('does not apply accuracy or evasion stages', () => {
		const plain = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({ playerMove: MISSABLE_MOVE, seed: MISS_SEED }),
			MISSABLE_MOVE
		);
		const staged = TurnOrderScenarioBuilder.resolved(
			TurnOrderScenarioBuilder.accuracyCombat({
				opponentAttributes: { evasionStage: -6 },
				playerAttributes: { accuracyStage: 6 },
				playerMove: MISSABLE_MOVE,
				seed: MISS_SEED,
			}),
			MISSABLE_MOVE
		);

		expect(staged.actions.map(action => [action.actorId, action.damage])).toEqual(
			plain.actions.map(action => [action.actorId, action.damage])
		);
		expect(staged.actions[0]?.missed).toBe(true);
		expect(staged.resolution.events).toEqual(plain.resolution.events);
		expect(CombatAccessors.hpOf(staged.resolution.combat, OPPONENT)).toBe(OPPONENT_HP);
	});
});
