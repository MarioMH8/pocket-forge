import { Combat } from '@pocket-forge/combat/domain';
import type { DuelmonCombatTurnResult } from '@pocket-forge/duelmon/domain';
import { DuelmonCombatHistory } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import CombatInputBuilder from '../support/builders/combat-input.builders';
import DuelmonCombatBuilder from '../support/builders/duelmon-combat.builders';
import { CombatBuilder } from '../support/builders/turn.builders';
import CombatAccessors from '../support/helpers/combat.accessors';

/*
 * Product tests for the stat-stage slice of story #233.
 *
 * Every scenario starts from the real content contract and composes the real
 * turn service, plugin, action bindings, and history. A stage-changing Move runs
 * first; the next turn then resolves against the real successor state. The
 * control snapshot is the same successor with the stage put back to zero, so the
 * two turns share the random state and only the stage differs.
 */

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const OPPONENT_MOVE = 'aqua-burst';
const OPPONENT_TACKLE = 'tackle';
const ACCURACY_SEED = 1;
const MOVES: readonly string[] = [
	'agility',
	'aqua-burst',
	'ember-burst',
	'ember-spark',
	'growl',
	'sand-attack',
	'swords-dance',
	'tackle',
];

/**
 * Scenario helpers shared by the product scenarios.
 */
class StageScenario {
	/**
	 * Reads the damage one actor dealt in a resolved turn.
	 *
	 * @param turn - Resolved turn.
	 * @param actorId - Acting combatant.
	 * @returns The damage, or `undefined` when the action dealt none.
	 */
	static damageOf(turn: DuelmonCombatTurnResult, actorId: string): number | undefined {
		return turn.actions.find(action => action.actorId === actorId)?.damage;
	}

	/**
	 * Reads the order of the actors in a resolved turn.
	 *
	 * @param turn - Resolved turn.
	 * @returns The actor identifiers in resolution order.
	 */
	static orderOf(turn: DuelmonCombatTurnResult): readonly string[] {
		return turn.actions.map(action => action.actorId);
	}

	/**
	 * Resolves one declared turn, one Move per side, and unwraps the result.
	 *
	 * @param combat - Combat that starts the turn.
	 * @param playerMove - Move declared by the player.
	 * @param playerTarget - Target of the player's Move.
	 * @param opponentMove - Move declared by the opponent.
	 * @returns The resolved turn.
	 * @throws {Error} When the turn fails.
	 */
	static resolve(
		combat: Combat,
		playerMove: string,
		playerTarget: string,
		opponentMove: string = OPPONENT_MOVE
	): DuelmonCombatTurnResult {
		const result = CombatBuilder.turn(undefined, undefined, MOVES).resolve(combat, [
			CombatInputBuilder.input(PLAYER, playerMove, playerTarget),
			CombatInputBuilder.input(OPPONENT, opponentMove, PLAYER),
		]);

		if (result.isLeft()) {
			throw new Error(
				result
					.getLeft()
					.map(error => error.message)
					.join(', ')
			);
		}

		return result.getRight();
	}
}

describe('Stat stage product scenarios', () => {
	it('lowers the rival Attack with Growl and the later physical damage', () => {
		const combat = CombatBuilder.combatWithKnownMoves(PLAYER, ['growl', OPPONENT_TACKLE]);
		const first = StageScenario.resolve(combat, 'growl', OPPONENT);
		const afterGrowl = first.resolution.combat;

		expect(CombatAccessors.combatant(afterGrowl, OPPONENT).attackStage).toBe(-1);

		const control = DuelmonCombatBuilder.withCombatantAttributes(afterGrowl, OPPONENT, { attackStage: 0 });
		const lowered = StageScenario.resolve(afterGrowl, OPPONENT_TACKLE, OPPONENT, OPPONENT_TACKLE);
		const plain = StageScenario.resolve(control, OPPONENT_TACKLE, OPPONENT, OPPONENT_TACKLE);

		expect(StageScenario.damageOf(lowered, OPPONENT) ?? 0).toBeLessThan(
			StageScenario.damageOf(plain, OPPONENT) ?? 0
		);
	});

	it('raises the user Attack with Swords Dance and the later physical damage', () => {
		const combat = CombatBuilder.combatWithKnownMoves(PLAYER, ['swords-dance', OPPONENT_TACKLE]);
		const first = StageScenario.resolve(combat, 'swords-dance', PLAYER);
		const afterDance = first.resolution.combat;

		expect(CombatAccessors.combatant(afterDance, PLAYER).attackStage).toBe(2);

		const control = DuelmonCombatBuilder.withCombatantAttributes(afterDance, PLAYER, { attackStage: 0 });
		const boosted = StageScenario.resolve(afterDance, OPPONENT_TACKLE, OPPONENT);
		const plain = StageScenario.resolve(control, OPPONENT_TACKLE, OPPONENT);

		expect(StageScenario.damageOf(boosted, PLAYER) ?? 0).toBeGreaterThan(
			StageScenario.damageOf(plain, PLAYER) ?? 0
		);
	});

	it('saturates a stage at +6 and -6 without recording a change', () => {
		const combat = CombatBuilder.combatWithKnownMoves(PLAYER, ['growl', 'swords-dance']);
		const maxed = DuelmonCombatBuilder.withCombatantAttributes(combat, PLAYER, { attackStage: 6 });
		const raised = StageScenario.resolve(maxed, 'swords-dance', PLAYER);
		const raisedEntry = DuelmonCombatHistory.start(maxed)
			.recordTurn(raised)
			.entries()
			.find(entry => entry.action?.moveId === 'swords-dance');

		expect(CombatAccessors.combatant(raised.resolution.combat, PLAYER).attackStage).toBe(6);
		expect(raised.actions[0]?.stageChanges).toEqual([]);
		expect(raisedEntry?.action?.stages).toBeUndefined();

		const lowest = DuelmonCombatBuilder.withCombatantAttributes(combat, OPPONENT, { attackStage: -6 });
		const lowered = StageScenario.resolve(lowest, 'growl', OPPONENT);

		expect(CombatAccessors.combatant(lowered.resolution.combat, OPPONENT).attackStage).toBe(-6);
		expect(lowered.actions[0]?.stageChanges).toEqual([]);
	});

	it('changes the turn order with the Speed stage of Agility', () => {
		const combat = DuelmonCombatBuilder.withCombatantAttributes(
			CombatBuilder.combatWithKnownMoves(PLAYER, ['agility', OPPONENT_TACKLE]),
			OPPONENT,
			{ speed: 100 }
		);
		const first = StageScenario.resolve(combat, 'agility', PLAYER, OPPONENT_TACKLE);

		expect(StageScenario.orderOf(first)).toEqual([OPPONENT, PLAYER]);
		expect(CombatAccessors.combatant(first.resolution.combat, PLAYER).speedStage).toBe(2);

		const second = StageScenario.resolve(first.resolution.combat, OPPONENT_TACKLE, OPPONENT, OPPONENT_TACKLE);

		expect(StageScenario.orderOf(second)).toEqual([PLAYER, OPPONENT]);
		expect(second.actions.map(action => action.speed)).toEqual([140, 100]);
	});

	it('changes the hit check with the lowered accuracy of Sand Attack', () => {
		const seeded = DuelmonCombatBuilder.withCombatantMoves(
			CombatBuilder.combatWithKnownMoves(PLAYER, ['sand-attack', OPPONENT_TACKLE]),
			OPPONENT,
			['ember-spark', OPPONENT_TACKLE]
		);
		const withSeed = Combat.fromPrimitives({
			...seeded.toPrimitives(),
			randomPocket: { seed: ACCURACY_SEED, state: ACCURACY_SEED },
		});
		const first = StageScenario.resolve(withSeed, 'sand-attack', OPPONENT, OPPONENT_TACKLE);
		const afterSand = first.resolution.combat;

		expect(CombatAccessors.combatant(afterSand, OPPONENT).accuracyStage).toBe(-1);

		const control = DuelmonCombatBuilder.withCombatantAttributes(afterSand, OPPONENT, { accuracyStage: 0 });
		const lowered = StageScenario.resolve(afterSand, OPPONENT_TACKLE, OPPONENT, 'ember-spark');
		const plain = StageScenario.resolve(control, OPPONENT_TACKLE, OPPONENT, 'ember-spark');
		const loweredMissed = lowered.actions.find(action => action.actorId === OPPONENT)?.missed;
		const plainMissed = plain.actions.find(action => action.actorId === OPPONENT)?.missed;

		expect(plainMissed).toBeUndefined();
		expect(loweredMissed).toBe(true);
	});

	it('explains the stage change in the history', () => {
		const combat = CombatBuilder.combatWithKnownMoves(PLAYER, ['growl']);
		const turn = StageScenario.resolve(combat, 'growl', OPPONENT);
		const recorded = DuelmonCombatHistory.start(combat).recordTurn(turn);
		const entry = recorded.entries().find(candidate => candidate.action?.moveId === 'growl');

		expect(entry?.action?.stages).toEqual([
			{ after: -1, attributeKey: 'attackStage', before: 0, targetId: OPPONENT },
		]);
		expect(entry?.text).toContain('attack fell by 1 (stage 0 → -1).');
	});

	it('applies no status or secondary effect with a stage change', () => {
		const combat = CombatBuilder.combatWithKnownMoves(PLAYER, ['growl']);
		const turn = StageScenario.resolve(combat, 'growl', OPPONENT);
		const opponent = CombatAccessors.combatant(turn.resolution.combat, OPPONENT);

		expect(opponent.status).toBe('none');
		expect(opponent.sleepTurns).toBe(0);
		expect(opponent.toxicCounter).toBe(0);

		const flare = CombatBuilder.combatWithKnownMoves(PLAYER, ['flare']);
		const rejected = CombatBuilder.turn(undefined, undefined, MOVES).resolve(flare, [
			CombatInputBuilder.input(PLAYER, 'flare', OPPONENT),
			CombatInputBuilder.input(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		expect(rejected.isLeft()).toBe(true);
		expect(
			rejected.isLeft() ? rejected.getLeft().some(error => error.message.includes('secondary effect')) : false
		).toBe(true);
	});
});
